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
  if (label && choice.click && !choice.checked) choice.click();
  await sleep(600);

  const scope = choice.closest('[role="dialog"], [aria-modal="true"], [class*="modal" i], [class*="flyout" i], [class*="drawer" i], [class*="popover" i]') || document;
  const confirm = [...scope.querySelectorAll('button, a, [role="button"]')]
    .filter(visible)
    .find((b) => /make (this )?my store|set (as )?(my )?store|select (this )?store|shop (this )?store|choose (this )?store|use (this )?store|confirm|continue|save|update|apply|done/i.test(text(b)));
  log.push(confirm ? `confirm:"${text(confirm).slice(0, 30)}"` : 'no confirm button');
  if (confirm) confirm.click();
  await sleep(1500);
  return { ok: true, log: log.join(' ') };
}
