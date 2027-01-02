/* ---------- the address ----------
   blueprints.averages.app is all classes, /algebra-2 is one of them. The browser's Back and Forward go through them. */
const atAddress = () => CLASSES.find(c => c.slug === location.pathname.slice(1)) || null;
function address(replace) {
  const path = ui.c ? `/${ui.c.slug}` : '/';
  document.title = `${ui.c ? `${N(ui.c.n)} · ` : ''}Blueprints`;
  if (path !== location.pathname) history[replace ? 'replaceState' : 'pushState'](null, '', path);
}
onPage = () => address();
addEventListener('popstate', () => {
  const c = atAddress();
  if (!site.hidden && CLASSES.length && c !== ui.c) goTo(c);
});

/* ---------- when there's nothing to draw ---------- */
const SORRY = {
  offline: ['You’re offline', 'Blueprints needs the internet to get your grades.', true],
  schoology_error: ['Schoology isn’t answering', 'Your grades come straight from Schoology, and it can’t give them right now.', true],
  rate_limited: ['One moment', 'That was a lot of tries. Wait a minute and try again.', true],
  feature_off: ['Blueprints is off right now', 'It isn’t turned on for your school.', false],
  incognito_mode: ['Not in Incognito', 'Blueprints needs Classic mode. You can switch in Averages.io, in Settings.', false],
  none: ['No classes yet', 'Once Schoology lists your classes, they show up here.', true],
  other: ['That didn’t work', 'Something went wrong while getting your grades.', true],
};
function sorry(error) {
  const [title, text, again] = SORRY[error] || SORRY.other;
  site.classList.add('sorry');
  view.innerHTML = `<div class="bp-head"><div><h1>${T(title)}</h1><p>${T(text)}</p><p class="bp-sorry">${again ? '<button class="bp-btn blue" data-again>' + T('Try again') + '</button>' : ''}<button class="bp-btn" data-exit>${T('Back to Averages.io')}</button></p></div></div>${foot()}`;
  $('[data-again]')?.addEventListener('click', () => location.reload());
}

const nameAll = () => translateNames([TERM, ...CLASSES.flatMap(c => [c.n, ...c.cats.flatMap(k => [k.n, ...k.a.filter(a => !a.mine).map(a => a.t)])])], newNames);
/** Names came in: everything that shows one is drawn again, and nothing else changes. */
function newNames() {
  if (drag || site.hidden) return;
  document.title = `${ui.c ? `${N(ui.c.n)} · ` : ''}Blueprints`;
  $('#bp-dock')?.removeAttribute('data-for');
  if (ui.c) plot.canvas.setAttribute('aria-label', T('{0}, one column for every score. Left and right pick a score, up and down change it.', N(ui.c.n)));
  refresh({ ms: 0 });
  for (const m of minis) m.plot.redraw();
}

/* ---------- start ---------- */
if (/Mac/.test(navigator.platform)) {
  $('[data-undo]').title = 'Undo (⌘Z)';
  $('[data-redo]').title = 'Redo (⇧⌘Z)';
}
(async () => {
  if (!window.BP.first) return; // on its way to Averages.io for a pass
  wordsIn.then(() => {
    for (const el of $$('#first p')) el.textContent = T(el.textContent);
    dress(site);
  });
  const slow = setTimeout(() => $('#first')?.classList.add('slow'), 900);
  const [answer] = await Promise.all([window.BP.first, lettering, wordsIn]);
  clearTimeout(slow);
  if (needsPass(answer.error) && renew()) return;
  site.hidden = false;
  fitWindow();
  if (answer.error || !answer.classes.length) sorry(answer.error || 'none');
  else {
    takeIn(answer);
    bringBack(answer);
    const c = CLASSES.find(q => q.id === window.BP.wanted) || atAddress();
    c ? showClass(c) : showHome();
    showInNav();
    address(true);
    nameAll();
  }
  if (window.BP.folded) await arriveFolded();
  else $('#first')?.remove();
})();
