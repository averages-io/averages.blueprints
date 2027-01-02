// Runs before anything else on the page has loaded (scripts/build.mjs puts it inside index.html). It asks for the grades
// right away, and draws the folded sheet Averages.io ended on, so the move from one site to the other can't be seen.
(() => {
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const API = local ? 'http://localhost:8787' : 'https://api.averages.io',
    APP = local ? 'http://localhost:3000' : 'https://app.averages.io';
  const read = key => {
    try {
      return sessionStorage.getItem(key) || '';
    } catch {
      return '';
    }
  };
  const write = (key, value) => {
    try {
      sessionStorage.setItem(key, value);
    } catch {
      /* storage is off: the key lasts until the page is closed or reloaded */
    }
  };
  // what Averages.io handed over is after the #, which browsers never send to a server. It's taken out of the address at once
  const given = new URLSearchParams(location.hash.slice(1)),
    pass = given.get('pass') || '';
  if (location.hash) history.replaceState(null, '', location.pathname);
  const back = given.get('back') || '';
  if (/^\/[a-z][a-z0-9-]*(\?[\w=&%.~+-]*)?(#[\w=&%.~+-]*)?$/i.test(back)) write('bp_back', back);

  // the language picked in Averages.io, and whether names are translated too (js/words.js)
  const LISTS = '%%WORDS%%'; // language: where its words are (scripts/build.mjs)
  for (const [name, ok] of [['lang', /^(en|es|fr|pt|de|zh)$/], ['names', /^(here|api|off)$/]]) if (ok.test(given.get(name) || '')) write(`bp_${name}`, given.get(name));
  const lang = given.get('lang') || read('bp_lang'),
    names = given.get('names') || read('bp_names');

  const tz = encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone || '');
  /** The API's answer, or { error }. */
  const ask = async (path, init) => {
    try {
      const r = await fetch(`${API}/blueprints/${path}?tz=${tz}`, { cache: 'no-store', credentials: 'omit', ...init }),
        d = await r.json().catch(() => ({}));
      if (d.key) write('bp_key', d.key);
      return r.ok ? d : { error: d.error || 'unexpected_error', status: r.status };
    } catch {
      return { error: 'offline' };
    }
  };
  const open = () => ask('open', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pass }) }),
    grades = () => ask('grades', { headers: { Authorization: `Bearer ${read('bp_key')}` } }),
    translate = (to, texts) => ask('translate', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${read('bp_key')}` }, body: JSON.stringify({ to, texts }) });

  window.BP = { APP, read, write, grades, translate, folded: false, first: null, wanted: given.get('class') || '', lang: LISTS[lang] ? lang : 'en', names: names === 'off' ? '' : names, words: null };
  if (!pass && !read('bp_key')) {
    // opened from a bookmark: Averages.io sends them right back with a pass, or to averages.io/blueprints if they aren't signed in
    location.replace(`${APP}/auth/blueprints`);
    return;
  }
  if (LISTS[lang])
    window.BP.words = fetch(LISTS[lang])
      .then(r => (r.ok ? r.json() : null))
      .catch(() => null);
  window.BP.first = pass ? open() : grades();

  const first = document.getElementById('first');
  if (!pass || matchMedia('(prefers-reduced-motion: reduce)').matches) return void first.classList.add('plain');
  // the packet, as big as the last fold left it (foldsFor and packetOf in js/fold.js)
  window.BP.folded = true;
  const W = first.clientWidth,
    H = first.clientHeight;
  let w = W,
    h = H;
  for (let n = 0; n < 3 && (n < 2 || Math.max(w / h, h / w) > 1.35); n++) w >= h ? (w = Math.round(w / 2)) : (h = Math.round(h / 2));
  const scale = Math.min(190, Math.round(W * 0.42)) / Math.max(w, h),
    p = first.querySelector('.packet');
  p.style.width = `${2 * Math.round((w * scale) / 2) + (W % 2)}px`;
  p.style.height = `${2 * Math.round((h * scale) / 2) + (H % 2)}px`;
  p.hidden = false;
})();
