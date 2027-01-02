/* ---------- words ----------
   The page speaks the language picked in Averages.io, which hands it over with the pass (first.js). T('{0} of {1}', 3, 20)
   is that sentence in it, from src/words/words.txt. English needs no list. */
const LANG = globalThis.BP?.lang || 'en';
const LOCALE = { es: 'es', fr: 'fr', pt: 'pt-BR', de: 'de', zh: 'zh-CN' }[LANG];
let WORDS = {},
  SCHOOL = {}; // common class and assignment names
const T = (en, ...v) => (WORDS[en] ?? en).replace(/\{(\d)\}/g, (_, n) => v[n]);
/** "1 what-if", "3 what-ifs". */
const count = (n, one, many) => T(n === 1 ? one : many, n);
/** Waits for the list, but never long: without it the page is in English. */
const wordsIn = Promise.race([globalThis.BP?.words || null, new Promise(done => setTimeout(done, 4000))]).then(w => {
  if (!w) return;
  WORDS = w.words;
  SCHOOL = w.school;
  document.documentElement.lang = LANG;
});

/* ---------- names ----------
   Class, category and assignment names, when Advanced translation is on in Averages.io. Common ones are on a list. The
   rest are translated by the browser, or by our API if the student turned that on. N(name) is what's shown. */
const NAMES = new Map();
const NAMING = globalThis.BP?.names || ''; // '' off, 'here' only in this browser, 'api' also on our server
const LEVEL = /^(?:[IVX]{1,4}|\d{1,3}[A-Za-z]?|[A-Z]|HL|SL)$/;
const HONORS = /^(?:\(?(?:honors|hon\.?)\)?|\(h\))$/i;
/** "AP Human Geog A", "Unit 3 Test". null: not on the list. (As in averages-i18n.js in the app.) */
function schoolName(name) {
  const numbers = name.match(/\d+(?:[.,:]\d+)*/g) || [],
    low = name.toLowerCase().replace(/#(?=\d)/g, '');
  const whole = SCHOOL[low] || SCHOOL[low.replace(/\d+(?:[.,:]\d+)*/g, '#')];
  if (whole) return whole.replace(/#/g, () => numbers.shift() || '');
  let w = name.split(/\s+/);
  const pre = /^(?:AP|IB|DE)$/.test(w[0]) ? `${w.shift()} ` : '',
    all = w.length;
  w = w.filter(x => !HONORS.test(x));
  const honors = w.length < all;
  for (let i = w.length; i > 0; i--) {
    const hit = SCHOOL[w.slice(0, i).join(' ').toLowerCase()];
    if (hit && !hit.includes('#')) return `${pre}${honors && LANG === 'zh' ? '荣誉' : ''}${[hit, ...w.slice(i)].join(' ')}${honors && LANG !== 'zh' ? (LANG === 'es' ? ' (Honores)' : ' (Honors)') : ''}`;
    if (!LEVEL.test(w[i - 1])) return null;
  }
  return null;
}
function N(name) {
  if (!NAMING || LANG === 'en') return name;
  if (!NAMES.has(name)) {
    const known = schoolName(name);
    if (!known) return name;
    NAMES.set(name, known);
  }
  return NAMES.get(name);
}
/** Gets the names that aren't on the list, then `done` draws them. What doesn't work stays as the teacher wrote it. */
async function translateNames(all, done) {
  if (!NAMING || LANG === 'en') return;
  try {
    for (const [a, b] of JSON.parse(window.BP.read(`bp_names_${LANG}`) || '[]')) NAMES.set(a, b);
  } catch {
    /* asked again */
  }
  let left = [...new Set(all)].filter(n => n.length < 300 && /[A-Za-z]{2}/.test(n) && N(n) === n && !NAMES.has(n));
  if (left.length || NAMES.size) done();
  const here = await onDevice();
  if (here) {
    for (const n of left) {
      const t = await soon(here.translate(n)).catch(() => '');
      if (t === undefined) break;
      if (sound(n, t)) NAMES.set(n, t);
    }
    left = left.filter(n => !NAMES.has(n));
  }
  if (NAMING === 'api')
    for (let i = 0; i < left.length; i += 30) {
      const list = left.slice(i, i + 30),
        { texts } = await window.BP.translate(LANG, list);
      if (!texts) break;
      list.forEach((n, k) => sound(n, texts[k]) && NAMES.set(n, texts[k]));
      done();
    }
  window.BP.write(`bp_names_${LANG}`, JSON.stringify([...NAMES]));
  done();
}
/** Some browsers never answer, so nothing waits longer than this. */
const soon = what => Promise.race([what, new Promise(done => setTimeout(done, 4000))]);
/** Chrome's own translator, if it's already there: a download would need a click. */
async function onDevice() {
  try {
    const pair = { sourceLanguage: 'en', targetLanguage: LANG };
    return 'Translator' in self && (await soon(Translator.availability(pair))) === 'available' ? await soon(Translator.create(pair)) : null;
  } catch {
    return null;
  }
}
/** A translation that lost the numbers, ran on or repeats itself is worse than the name itself. */
const sound = (name, t) => !!t && t.length <= name.length * 3 + 40 && !/(.{4,})[,，]\s*\1/.test(t) && (name.match(/\d+/g) || []).every(n => t.includes(n));
