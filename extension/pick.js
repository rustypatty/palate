/**
 * Runs inside the Total Wine page (chrome.scripting, world MAIN): picks store `id` in Total Wine's
 * own store picker, the way a person would. The picker lists nearby stores as radio buttons
 * (id/value "select-<store number>"); it's opened from the header if it isn't on screen.
 * Returns what it did, in a few words, so a failed switch can be looked into.
 * Self-contained: Chrome sends just this function's source.
 */
// eslint-disable-next-line no-unused-vars
async function pickTotalWineStore(id) {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const log = [];
  const visible = (el) => Boolean(el && (el.offsetWidth || el.offsetHeight || el.getClientRects().length));
  const text = (el) => `${el.getAttribute('aria-label') || ''} ${el.textContent || ''}`.replace(/\s+/g, ' ').trim();
  // The store's choice, only once it's on screen (the picker can sit hidden in the page).
  const findChoice = () => {
    const el = document.querySelector(
      `#select-${id}, input[value="select-${id}"], input[type="radio"][value="${id}"], [data-store-id="${id}"], [data-storeid="${id}"], [data-store-number="${id}"]`,
    );
    const label = el && (el.closest('label') || (el.id && document.querySelector(`label[for="${el.id}"]`)));
    return el && (visible(el) || visible(label)) ? el : null;
  };

  let choice = findChoice();
  if (!choice) {
    const inHeader = (el) => el.closest('header, nav, [class*="header" i], [id*="header" i]');
    const openers = [...document.querySelectorAll('button, a, [role="button"]')].filter(
      (el) => visible(el) && inHeader(el) && /store|pick ?up|change location|my location/i.test(text(el)),
    );
    log.push(`openers:${openers.length}`);
    for (const opener of openers.slice(0, 3)) {
      log.push(`open:"${text(opener).slice(0, 30)}"`);
      opener.click();
      for (let i = 0; i < 24 && !(choice = findChoice()); i++) await sleep(250);
      if (choice) break;
    }
  }
  if (!choice) {
    const radios = [...document.querySelectorAll('input[type="radio"]')].map((r) => r.id || r.value).slice(0, 8);
    log.push(`no choice; radios:${radios.join(',') || 'none'}`);
    return { ok: false, log: log.join(' ') };
  }
  log.push('choice found');
  const label = choice.closest('label') || (choice.id && document.querySelector(`label[for="${choice.id}"]`));
  (label || choice).click();
  if (choice.click && 'checked' in choice && !choice.checked) choice.click();
  log.push(`checked:${'checked' in choice ? choice.checked : '?'}`);
  await sleep(800);

  // The confirm button: nearest the choice first (its store's row, then the picker), then anywhere.
  const near = [];
  for (let el = choice.parentElement, i = 0; el && i < 8; el = el.parentElement, i++) near.push(el);
  near.push(document);
  const WORDS = /make (this )?my store|set (as )?(my )?store|select (this )?store|shop (this )?store|shop here|choose (this )?store|use (this )?store|^\s*(select|choose|confirm|continue|save|update|apply|done|ok)\s*$/i;
  const buttons = (root) => [...root.querySelectorAll('button, a, [role="button"], input[type="submit"], input[type="button"]')].filter(visible);
  let confirm = null;
  for (const root of near) {
    confirm = buttons(root).find((b) => b !== choice && WORDS.test(text(b) || b.value || ''));
    if (confirm) break;
  }
  if (confirm) {
    log.push(`confirm:"${text(confirm).slice(0, 30)}"`);
    confirm.click();
  } else {
    // Say what buttons the picker has, so the right one can be added.
    const scope = near[Math.min(4, near.length - 1)];
    const seen = buttons(scope).map((b) => text(b).slice(0, 24)).filter(Boolean).slice(0, 12);
    log.push(`no confirm; buttons:${seen.join(' / ') || 'none'}`);
  }
  await sleep(2000);
  return { ok: true, log: log.join(' ') };
}
