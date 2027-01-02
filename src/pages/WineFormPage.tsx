import { Barcode, ChevronDown, Type, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { AboutWine } from '../components/AboutWine';
import { BarcodeScanner } from '../components/BarcodeScanner';
import { LabelSnap, snapTile } from '../components/LabelSnap';
import { Stepper, TagInput } from '../components/Inputs';
import { PhotoChoices } from '../components/PhotoChoices';
import { PhotoPicker } from '../components/PhotoPicker';
import { RatingPicker } from '../components/Rating';
import { useToast } from '../components/Toast';
import { createWine, db, emptyDraft, updateWine } from '../db';
import { adoptWant } from '../lib/lists';
import { useWines } from '../hooks';
import { COMMON_COUNTRIES, COMMON_GRAPES, STYLES } from '../lib/constants';
import { photoFromUrl, shownPhoto } from '../lib/image';
import { lookupBarcode } from '../lib/imageSearch';
import { LabelReadError, lookUpLabel, readingToDraft, type LabelReading, type WineLookup } from '../lib/labelReader';
import { tally } from '../lib/filters';
import type { WineDraft } from '../types';

const THIS_YEAR = new Date().getFullYear();

export interface AddPrefill {
  draft?: Partial<WineDraft>;
}

export function WineFormPage() {
  const { id } = useParams();
  const editing = Boolean(id);
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const wines = useWines();
  const prefill = (location.state as AddPrefill | null)?.draft;
  const findPhoto = Boolean((location.state as { findPhoto?: boolean } | null)?.findPhoto);

  const [draft, setDraft] = useState<WineDraft | null>(editing ? null : { ...emptyDraft(), ...prefill });
  const [vintageText, setVintageText] = useState(prefill?.vintage != null ? String(prefill.vintage) : '');
  const [priceText, setPriceText] = useState(prefill?.price != null ? String(prefill.price) : '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [scanning, setScanning] = useState(false);
  // Opens the web photo search (bumped when the label check found no photo).
  const [photoSearch, setPhotoSearch] = useState(0);
  const [lookingUp, setLookingUp] = useState(false);
  // Result of the online check, kept on screen (not just a pop-up).
  const [lookupNote, setLookupNote] = useState<string | null>(null);
  const [photoChoices, setPhotoChoices] = useState<WineLookup['candidates']>([]);
  const snapFill = useRef<{ style: WineDraft['style']; grapes: string[] } | null>(null);

  useEffect(() => {
    if (!id) return;
    db.wines.get(id).then((w) => {
      if (!w) {
        navigate('/', { replace: true });
        return;
      }
      const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = w;
      setDraft(rest);
      setVintageText(w.vintage !== null ? String(w.vintage) : '');
      setPriceText(w.price !== null ? String(w.price) : '');
    });
  }, [id, navigate]);

  const suggestions = useMemo(() => {
    const all = wines ?? [];
    const merge = (mine: string[], common: string[]) => {
      const seen = new Set(mine.map((s) => s.toLowerCase()));
      return [...mine, ...common.filter((c) => !seen.has(c.toLowerCase()))];
    };
    return {
      countries: merge(tally(all.map((w) => w.country)).map((t) => t.value), COMMON_COUNTRIES),
      regions: tally(all.map((w) => w.region)).map((t) => t.value),
      grapes: merge(tally(all.flatMap((w) => w.grapes)).map((t) => t.value), COMMON_GRAPES),
      producers: tally(all.map((w) => w.producer)).map((t) => t.value),
      stores: tally(all.map((w) => w.store)).map((t) => t.value),
    };
  }, [wines]);

  if (!draft) return null;

  const set = (patch: Partial<WineDraft>) => setDraft((d) => (d ? { ...d, ...patch } : d));
  const nv = vintageText === 'NV';

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    // Text fields can arrive as null from synced data; treat that as empty rather than failing silently.
    const text = (s: string | null | undefined) => (s ?? '').trim();
    const producer = text(draft.producer);
    const name = text(draft.name);
    if (!producer && !name) {
      setError('Add a producer or wine name so you can find it later.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const v = vintageText.trim();
    const vintage = v === 'NV' ? 'NV' : v ? Number(v) : null;
    if (typeof vintage === 'number' && (!Number.isInteger(vintage) || vintage < 1800 || vintage > THIS_YEAR + 1)) {
      setError(`Vintage should be a year between 1800 and ${THIS_YEAR + 1}, or NV.`);
      return;
    }
    const p = priceText.trim().replace(/[^0-9.]/g, '');
    const price = p ? Number(p) : null;
    if (price !== null && (isNaN(price) || price < 0)) {
      setError('Price should be a number.');
      return;
    }
    const clean: WineDraft = {
      ...draft,
      producer,
      name,
      vintage,
      price,
      country: text(draft.country),
      region: text(draft.region),
      store: text(draft.store),
      notes: text(draft.notes),
      barcode: text(draft.barcode),
    };
    setSaving(true);
    try {
      if (id) {
        // Renamed to a different wine: Palate's take described the old one, so it's written again.
        const before = await db.wines.get(id);
        const same = before && before.producer === clean.producer && before.name === clean.name && before.vintage === clean.vintage;
        // Never overwrite a take written while this form was open.
        const { take: _take, ...rest } = clean;
        await updateWine(id, same ? rest : { ...rest, take: null });
        toast('Changes saved');
        navigate(`/wine/${id}`, { replace: true });
      } else {
        // On the Want to try list? Fill in that entry so it keeps where it was suggested.
        const adopted = await adoptWant(clean);
        if (adopted) toast('Moved from your Want to try list');
        const newId = adopted ?? (await createWine(clean));
        toast('Added to your wines');
        navigate(`/wine/${newId}`, { replace: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Couldn’t save. Try again.');
      setSaving(false);
    }
  };

  const onLabelRead = async (reading: LabelReading, file: File) => {
    if (!reading.is_wine_label) return;
    const found = readingToDraft(reading);
    // Your snap is only for reading the label; it's never kept as the bottle's photo.
    const needPhoto = !shownPhoto(draft.photo, draft.photoLocked);
    // Fill only what's still empty, so nothing you typed is overwritten.
    setDraft((d) => {
      if (!d) return d;
      const next = { ...d };
      for (const [k, v] of Object.entries(found) as [keyof WineDraft, never][]) {
        const cur = next[k] as unknown;
        const empty = cur === '' || cur === null || (Array.isArray(cur) && cur.length === 0);
        const has = !(v === '' || v === null || (Array.isArray(v) && (v as unknown[]).length === 0));
        if (empty && has) (next as Record<string, unknown>)[k] = v;
      }
      return next;
    });
    if (!vintageText && found.vintage != null) setVintageText(String(found.vintage));
    toast(reading.confidence === 'high' ? 'Filled in from the label' : 'Filled in from the label — please double-check');

    // Then confirm style/grapes (Palate's catalog, else online) and find a photo of the same bottle.
    snapFill.current = { style: found.style ?? null, grapes: found.grapes ?? [] };
    setLookingUp(true);
    setLookupNote(null);
    setPhotoChoices([]);
    try {
      const outcome = await lookUpLabel(reading, file, needPhoto);
      if (!outcome.ok) {
        setLookupNote(`Couldn’t confirm colour and grapes online (${outcome.reason}). Left blank — check the label.`);
        if (needPhoto) setPhotoSearch(Date.now());
        return;
      }
      const l = outcome.lookup;
      const clean = needPhoto && l.photo ? await photoFromUrl(l.photo.url, { name: l.photo.siteName, pageUrl: l.photo.pageUrl, title: l.photo.title }) : null;
      setDraft((d) => {
        if (!d) return d;
        const next = { ...d };
        const filled = snapFill.current;
        // Only replace values the label reading put there (or left empty), never your own edits.
        if (l.style !== 'unknown' && (d.style === null || d.style === filled?.style)) next.style = l.style;
        if (l.grapes.length && (d.grapes.length === 0 || d.grapes.join() === filled?.grapes.join())) next.grapes = l.grapes;
        if (clean && !shownPhoto(d.photo, d.photoLocked)) {
          next.photo = clean;
          next.photoLocked = false; // found for you: yours to approve
        }
        if (l.about && !d.about) next.about = l.about;
        if (l.region && !d.region.trim()) next.region = l.region;
        if (l.country && !d.country.trim()) next.country = l.country;
        return next;
      });
      if (l.fromCatalog) toast(clean ? `Found in Palate’s catalog, with a photo from ${l.photo!.siteName}` : 'Found in Palate’s catalog');
      else toast(clean ? `Checked online, with a photo from ${l.photo!.siteName}` : `Details checked online (${l.sourceName})`);
      if (!clean && needPhoto) {
        // No sure match: offer the near-misses, or open the photo search.
        if (l.candidates.length) {
          setPhotoChoices(l.candidates);
          setLookupNote(`${l.photoNote ? `${l.photoNote} ` : ''}Pick the right bottle below, or search for another.`);
        } else {
          if (l.photoNote) setLookupNote(l.photoNote);
          setPhotoSearch(Date.now());
        }
      }
    } catch (e) {
      if (e instanceof LabelReadError) setLookupNote(e.message);
    } finally {
      setLookingUp(false);
    }
  };

  // A scanned barcode: open the wine if you have it, else fill in what the barcode database knows.
  const onBarcode = async (code: string) => {
    set({ barcode: code });
    if (editing) {
      toast('Barcode added');
      return;
    }
    const mine = wines?.find((w) => w.barcode === code);
    if (mine) {
      toast('You already have this one');
      navigate(`/wine/${mine.id}`, { replace: true });
      return;
    }
    const nothing = () => {
      toast('Barcode added — type the name from the label');
      document.getElementById('producer')?.focus();
    };
    let found: Awaited<ReturnType<typeof lookupBarcode>> = null;
    try {
      found = await lookupBarcode(code);
    } catch {
      /* offline */
    }
    if (!found || (!found.brand && !found.title)) return nothing();
    const photo = found.candidate && !draft.photo
      ? await photoFromUrl(found.candidate.url, { name: found.candidate.sourceName, pageUrl: found.candidate.pageUrl, title: found.candidate.title }).catch(() => null)
      : null;
    setDraft((d) =>
      d
        ? {
            ...d,
            producer: d.producer || found.brand,
            name: d.name || found.title.replace(new RegExp(`^${found.brand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*`, 'i'), '').trim(),
            photo: d.photo ?? photo,
          }
        : d,
    );
    toast('Filled in from the barcode — please check it');
  };

  return (
    <form className="form" onSubmit={onSubmit} noValidate>
      <div className="form-top">
        <button type="button" className="icon-btn" onClick={() => navigate(-1)} aria-label="Close">
          <X size={20} strokeWidth={1.7} />
        </button>
      </div>
      <header className="form-intro">
        <div className="eyebrow">{editing ? 'Edit wine' : 'Add a wine'}</div>
        <h1 className="headline form-headline">
          {editing ? (
            <>
              Edit the <em>details.</em>
            </>
          ) : (
            <>
              What are you <em>pouring?</em>
            </>
          )}
        </h1>
      </header>

      {error && (
        <div className="form-error" role="alert">
          {error}
        </div>
      )}

      {!editing && (
        <div className="add-ways">
          <LabelSnap className="snap-tile big" onRead={onLabelRead}>
            {snapTile('Claude reads the producer, vintage, region and grapes, and fills in the rest for you.')}
          </LabelSnap>
          <div className="check-tiles">
            <button type="button" className="tone-tile" onClick={() => setScanning(true)}>
              <Barcode size={20} strokeWidth={1.6} />
              <span>
                Scan barcode<small>Free · instant</small>
              </span>
            </button>
            <button type="button" className="tone-tile" onClick={() => document.getElementById('producer')?.focus()}>
              <Type size={20} strokeWidth={1.6} />
              <span>
                Type it in<small>Below</small>
              </span>
            </button>
          </div>
        </div>
      )}

      <h2 className="title-lg form-section-title">The details</h2>

      {lookingUp && <div className="callout info">Looking this wine up and finding a clean photo of the bottle…</div>}
      {lookupNote && <div className="callout">{lookupNote}</div>}
      <PhotoChoices
        candidates={photoChoices}
        onPick={async (c) => {
          setPhotoChoices([]);
          setLookupNote(`Getting the photo from ${c.siteName}…`);
          const p = await photoFromUrl(c.url, { name: c.siteName, pageUrl: c.pageUrl, title: c.title });
          set({ photo: p, photoLocked: true });
          setLookupNote(null);
          toast(`Using the photo from ${c.siteName}`);
        }}
      />

      <PhotoPicker
        autoSearch={findPhoto}
        openSearch={photoSearch}
        photo={draft.photo}
        wine={draft}
        // A photo you picked, or removing one, is your decision: the finder leaves it alone.
        onChange={(photo) => set({ photo, photoLocked: true })}
        expected={{ producer: draft.producer, name: draft.name, vintage: draft.vintage }}
      />

      <div className="field">
        <label htmlFor="producer">Producer</label>
        <input
          id="producer"
          className="input"
          list="producer-list"
          value={draft.producer}
          onChange={(e) => set({ producer: e.target.value })}
          placeholder="e.g. Ridge Vineyards"
          autoComplete="off"
          autoCapitalize="words"
        />
        <datalist id="producer-list">
          {suggestions.producers.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      </div>

      <div className="field">
        <label htmlFor="name">Wine / cuvée</label>
        <input
          id="name"
          className="input"
          value={draft.name}
          onChange={(e) => set({ name: e.target.value })}
          placeholder="e.g. Lytton Springs"
          autoComplete="off"
          autoCapitalize="words"
        />
      </div>

      <div className="two-col">
        <div className="field">
          <label htmlFor="vintage">Vintage</label>
          <div className="vintage-row">
            <input
              id="vintage"
              className="input"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={4}
              placeholder={String(THIS_YEAR - 3)}
              value={nv ? '' : vintageText}
              disabled={nv}
              onChange={(e) => {
                const t = e.target.value.replace(/\D/g, '').slice(0, 4);
                setVintageText(t);
                set({ vintage: t.length === 4 ? Number(t) : null });
              }}
            />
            <button
              type="button"
              className="nv-toggle"
              aria-pressed={nv}
              aria-label="Non-vintage"
              onClick={() => {
                setVintageText(nv ? '' : 'NV');
                set({ vintage: nv ? null : 'NV' });
              }}
            >
              NV
            </button>
          </div>
        </div>
        <div className="field">
          <label htmlFor="price">Price</label>
          <div className="input-prefix">
            <span>$</span>
            <input
              id="price"
              className="input"
              inputMode="decimal"
              placeholder="0"
              value={priceText}
              onChange={(e) => setPriceText(e.target.value.replace(/[^0-9.]/g, ''))}
            />
          </div>
        </div>
      </div>

      <div className="field">
        <span className="label">How was it?</span>
        <RatingPicker compact value={draft.rating} onChange={(rating) => set({ rating })} />
      </div>

      <div className="field">
        <label htmlFor="notes">Your notes</label>
        <textarea
          id="notes"
          className="textarea"
          value={draft.notes}
          onChange={(e) => set({ notes: e.target.value })}
          placeholder="What did it taste like? Would you buy it again?"
        />
      </div>

      <details className="more" open={editing}>
        <summary>
          More details — grapes, region, store, cellar <ChevronDown size={16} />
        </summary>
        <div className="more-body">
          <div className="field">
            <span className="label">Style</span>
            <div className="chip-group" role="group" aria-label="Style">
              {STYLES.map((s) => (
                <button key={s.value} type="button" className="chip" aria-pressed={draft.style === s.value} onClick={() => set({ style: draft.style === s.value ? null : s.value })}>
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="tone-card cellar-card">
            <div>
              <div className="cellar-title">In my cellar</div>
              <div className="small muted">How many you have on hand right now</div>
            </div>
            <Stepper value={draft.owned} onChange={(owned) => set({ owned })} label="bottles owned" />
          </div>

          <div className="two-col">
            <div className="field">
              <label htmlFor="country">Country</label>
              <input id="country" className="input" list="country-list" value={draft.country} onChange={(e) => set({ country: e.target.value })} autoComplete="off" placeholder="e.g. France" />
              <datalist id="country-list">
                {suggestions.countries.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>
            <div className="field">
              <label htmlFor="region">Region</label>
              <input id="region" className="input" list="region-list" value={draft.region} onChange={(e) => set({ region: e.target.value })} autoComplete="off" placeholder="e.g. Rhône" />
              <datalist id="region-list">
                {suggestions.regions.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="field">
            <label htmlFor="grapes">Grapes</label>
            <TagInput id="grapes" value={draft.grapes} onChange={(grapes) => set({ grapes })} suggestions={suggestions.grapes} placeholder="Type a grape and press Enter" />
          </div>

          {draft.about && (
            <div className="field">
              <span className="label">About this wine</span>
              <AboutWine about={draft.about} onRemove={() => set({ about: null })} />
            </div>
          )}

          <div className="two-col">
            <div className="field">
              <label htmlFor="tasted">Tasted on</label>
              <input id="tasted" className="input" type="date" value={draft.tastedOn ?? ''} max={new Date().toISOString().slice(0, 10)} onChange={(e) => set({ tastedOn: e.target.value || null })} />
            </div>
            <div className="field">
              <label htmlFor="store">Bought at</label>
              <input id="store" className="input" list="store-list" value={draft.store} onChange={(e) => set({ store: e.target.value })} autoComplete="off" placeholder="Shop or restaurant" />
              <datalist id="store-list">
                {suggestions.stores.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="field">
            <label htmlFor="barcode">Barcode</label>
            <div className="search-row">
              <input id="barcode" className="input" inputMode="numeric" value={draft.barcode} onChange={(e) => set({ barcode: e.target.value.replace(/\s/g, '') })} placeholder="Optional — lets you scan it in the store" />
              <button type="button" className="icon-btn" style={{ width: 58, height: 58 }} onClick={() => setScanning(true)} aria-label="Scan barcode">
                <Barcode size={20} strokeWidth={1.6} />
              </button>
            </div>
          </div>
        </div>
      </details>

      {scanning && (
        <BarcodeScanner
          onDetected={(barcode) => {
            setScanning(false);
            void onBarcode(barcode);
          }}
          onClose={() => setScanning(false)}
        />
      )}

      <div className="form-actions">
        <button type="button" className="btn btn-tone" onClick={() => navigate(-1)}>
          Cancel
        </button>
        <button type="submit" className="btn btn-wine" disabled={saving}>
          {saving ? 'Saving…' : editing ? 'Save changes' : 'Save wine'}
        </button>
      </div>
    </form>
  );
}
