import { isLoved } from './constants';
import type { Rating, Wine } from '../types';
import { canonicalGrape, findAppellation, findGrapes } from './appellations';
import { currentWindow } from './drinkWindow';
import type { ShopRow, StoreStock } from './askStores';
import type { StoreId } from './stores';
import { fold } from './text';

/**
 * "Ask your wines": a chat that answers from your own wines (and general wine knowledge), opened
 * from My wines. Claude gets a compact list of your wines with their ids and answers in a fixed
 * shape; the wine rows under an answer are drawn from your data here, not from Claude's text.
 * Read-only: the chat never changes a wine. The conversation lasts for the session.
 */

export interface AskAnswer {
  /** The answer draws on your list (shows "From your N wines"). */
  fromList: boolean;
  headline: string;
  /** The headline's closing clause, set in italics. */
  italic: string;
  body: string;
  /** Your wines the answer names, in order; unknown ids are dropped. */
  wineIds: string[];
  /** Stores to offer "Find at …" for (recommendations only). */
  stores: StoreId[];
  /** The colour the answer is about, for the store list's filter. */
  colour: 'red' | 'white' | 'any';
  /** Ids of store bottles the answer names, as Claude wrote them. */
  storeIds?: string[];
  /** Those bottles, from the lists saved on this phone (missing in chats saved before this existed). */
  shop?: ShopRow[];
}

export interface AskTurn {
  q: string;
  a: AskAnswer | null;
  error?: string;
}

const RATING_WORD: Record<Rating, string> = { wow: 'Wow (a standout, loved it)', loved: 'Loved', liked: 'Liked', wouldnt: "Wouldn't buy again" };

/** Wines the chat knows about: your collection and Want to try (not the ones you passed on). */
export const askable = (wines: Wine[]) => wines.filter((w) => w.list !== 'passed' && (w.producer || w.name));

/** One line per wine, ids first, so answers can point at rows. Same order every time (keeps the prompt cacheable). */
export function wineLines(wines: Wine[]): string {
  return askable(wines)
    .slice()
    .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))
    .map((w) => {
      const dw = currentWindow(w);
      const parts = [
        `[${w.id}] ${[w.producer, w.name, w.vintage ?? ''].filter(Boolean).join(' ')}`,
        w.style ?? '',
        [w.region, w.country].filter(Boolean).join(', '),
        w.grapes.join('/'),
        w.price !== null ? `$${w.price}` : '',
        w.list === 'want' ? 'on my Want to try list' : w.rating ? RATING_WORD[w.rating] : 'not rated',
        w.owned > 0 ? `${w.owned} at home` : '',
        w.tastedOn ? `tasted ${w.tastedOn}` : '',
        dw ? `best ${dw.from}–${dw.to}` : '',
        w.notes.trim() ? `notes: "${w.notes.trim().replace(/\s+/g, ' ').slice(0, 160)}"` : '',
      ];
      return parts.filter(Boolean).join(' | ');
    })
    .join('\n');
}

/** Keep only ids that are really your wines, in the answer's order, without repeats. */
export function knownIds(ids: string[], wines: Wine[]): string[] {
  const have = new Set(askable(wines).map((w) => w.id));
  return [...new Set(ids)].filter((id) => have.has(id));
}

const count = <T,>(xs: T[]) => {
  const m = new Map<T, number>();
  for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
};

/** Example questions from your own wines: your favourite country, a region you keep loving, what's at home. */
export function suggestions(wines: Wine[]): string[] {
  const mine = askable(wines).filter((w) => !w.list);
  const loved = mine.filter((w) => isLoved(w.rating));
  const out: string[] = [];
  const country = count(loved.map((w) => w.country).filter(Boolean))[0];
  out.push(country ? `What did I love from ${country[0]}?` : 'What have I loved most?');
  if (mine.some((w) => w.owned > 0)) out.push('What should I open tonight with steak?');
  const region = count(loved.map((w) => findAppellation(`${w.region} ${w.name}`)?.name ?? w.region).filter(Boolean)).find(([, n]) => n >= 2);
  if (region) out.push(`Why do I keep loving ${region[0]}?`);
  out.push('What should I try next?');
  const big = mine.find((w) => w.owned > 0 && /barolo|barbaresco|brunello|cabernet|hermitage|nebbiolo/.test(fold(`${w.name} ${w.region} ${w.grapes.join(' ')}`)));
  out.push(`How long should I decant ${big ? big.name || big.producer : 'Barolo'}?`);
  return out.slice(0, 5);
}

// --- The conversation, for this session ---

const KEY = 'palate.ask';

export function loadTurns(): AskTurn[] {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as AskTurn[]) : [];
  } catch {
    return [];
  }
}

export function saveTurns(turns: AskTurn[]) {
  try {
    if (turns.length) sessionStorage.setItem(KEY, JSON.stringify(turns));
    else sessionStorage.removeItem(KEY);
  } catch {
    /* storage unavailable: the chat just isn't kept across a reload */
  }
}

/** Ask a question. Needs the API key saved in My palate (or on the server). */
export async function askWines(
  question: string,
  turns: AskTurn[],
  wines: Wine[],
  signal?: AbortSignal,
  onPartial?: (a: Partial<AskAnswer>) => void,
): Promise<{ ok: true; answer: AskAnswer } | { ok: false; reason: string }> {
  const { getApiKey } = await import('./labelReader');
  const apiKey = getApiKey();
  if (!apiKey) return { ok: false, reason: 'add your Anthropic API key in My palate first' };
  const [{ askWinesWithClaude }, { profileContext, loadProfile }, { buildTaste }] = await Promise.all([import('./askClient'), import('./profile'), import('./taste')]);
  const list = askable(wines);
  const taste = buildTaste(list.filter((w) => !w.list));
  const about = [profileContext(loadProfile()), taste.summary.length ? `My taste, worked out from my ratings: ${taste.summary.join(' ')}` : ''].filter(Boolean).join('\n\n');
  // Questions about what to buy or what a store has: the matching bottles from the lists saved on this phone go along.
  const previous = turns.map((t) => t.q);
  const shopping = wantsStore(question) || wantsStore(previous.at(-1) ?? '');
  const { searchStock, shopRows, stockBlock } = await import('./askStores');
  const stocks = shopping ? await savedStocks() : [];
  const found = shopping ? searchStock(question, previous, stocks) : { hits: [], total: 0 };
  const hits = found.hits;
  const stock = shopping ? stockBlock(stocks, hits, found.total) : undefined;
  const out = await askWinesWithClaude(apiKey, { lines: wineLines(wines), count: list.length, about, year: new Date().getFullYear(), stock }, turns, question, signal, onPartial);
  if (!out.ok) return out;
  const wineIds = onTopic(question, knownIds(out.answer.wineIds, wines), wines);
  return { ok: true, answer: { ...out.answer, wineIds, shop: shopRows(out.answer.storeIds ?? [], hits) } };
}

/**
 * When the question names a grape ("Pinot recommendations"), only my wines of that grape are shown
 * with the answer: a loved Barolo isn't an answer to a Pinot question.
 */
export function onTopic(question: string, ids: string[], wines: Wine[]): string[] {
  const asked = findGrapes(question.replace(/\bpinots?\b(?! (gris|grigio|blanc|bianco))/gi, 'Pinot Noir'));
  if (!asked.length) return ids;
  const byId = new Map(wines.map((w) => [w.id, w]));
  return ids.filter((id) => byId.get(id)?.grapes.some((g) => asked.includes(canonicalGrape(g))));
}

/** Does a question look like it's about buying, or what a store has? (Otherwise no store bottles are sent.) */
export function wantsStore(question: string): boolean {
  return /pogo|total ?wine|\bstores?\b|\bshops?\b|\bbuy|\bget\b|stock|carry|sell|available|\bhave\b|\bhas\b|\bthere\b|price|cheap|\$|under \d|find|where|recommend|suggest|try next|should i (try|get|pick)|options?/i.test(question);
}

/** Pogo's downloaded wine list and the Total Wine store you use, as saved on this phone (empty if none). */
async function savedStocks(): Promise<StoreStock[]> {
  const out: StoreStock[] = [];
  const [{ db }, { twStockFor }] = await Promise.all([import('../db'), import('./usePicks')]);
  const pogos = await db.stores.get('pogos').catch(() => undefined);
  if (pogos?.items?.length) out.push({ store: 'pogos', name: 'Pogo’s', at: pogos.fetchedAt, bottles: pogos.items });
  // Total Wine comes from the cloud: don't hold up the answer for it.
  const pick = (key: string) => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? 'null') as string | null;
    } catch {
      return null;
    }
  };
  const chosen = pick('palate.twStore');
  const storeId = chosen && chosen !== 'nearest' ? chosen : pick('palate.twNearest');
  const tw = await Promise.race([twStockFor(storeId).catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 4000))]);
  if (tw?.bottles.length) out.push({ store: 'totalwine', name: `Total Wine (${tw.storeName})`, at: tw.importedAt, bottles: tw.bottles });
  return out;
}
