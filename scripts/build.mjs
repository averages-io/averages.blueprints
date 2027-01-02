// Puts the site together: src/ -> dist/. No packages needed.   node scripts/build.mjs
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url)),
  read = p => readFileSync(`${ROOT}src/${p}`, 'utf8');
/** One after another: each file uses what the ones before it made. They share one scope, like one long file. */
export const SCRIPTS = ['words', 'grades', 'logo', 'plot', 'site', 'picture', 'load', 'keep', 'fold', 'start'];
const STYLES = ['base', 'site', 'small', 'fold'];

/** src/words/words.txt: "English|es|fr|pt|de|zh", one sentence a line. school.txt: the same for common names, with other spellings after a "/". */
const LANGS = ['es', 'fr', 'pt', 'de', 'zh'];
function wordLists(js) {
  const rows = file =>
    read(`words/${file}.txt`)
      .split(/\r?\n/)
      .filter(Boolean)
      .map(line => {
        const row = line.split('|');
        if (row.length !== LANGS.length + 1 || row.some(t => !t.trim())) throw new Error(`${file}.txt needs six parts: ${line}`);
        return row;
      });
  const words = rows('words'),
    school = rows('school'),
    had = new Set(words.map(([en]) => en)),
    spots = t => (t.match(/\{\d\}/g) || []).sort().join();
  for (const [en, ...rest] of words) for (const t of rest) if (spots(t) !== spots(en) && !/^(One|Add one)/.test(en)) throw new Error(`words.txt: {0} and {1} don't match: ${t}`);
  for (const [, en] of js.matchAll(/\bT\('([^']+)'/g)) if (!had.has(en)) throw new Error(`words.txt doesn't have: ${en}`);
  return Object.fromEntries(
    LANGS.map((lang, n) => [
      lang,
      JSON.stringify({
        words: Object.fromEntries(words.map(row => [row[0], row[n + 1]])),
        school: Object.fromEntries(school.flatMap(row => row[0].split('/').map(en => [en.toLowerCase(), row[n + 1]]))),
      }),
    ]),
  );
}

export function build(out = `${ROOT}dist/`) {
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const hash = text => createHash('sha256').update(text).digest('hex').slice(0, 10);

  const js = `(() => {\n'use strict';\n${SCRIPTS.map(f => read(`js/${f}.js`)).join('\n')}\n})();\n`,
    css = STYLES.map(f => read(`css/${f}.css`)).join('\n');
  new Function(js); // a typing mistake stops the build here, not in someone's browser
  const jsName = `app.${hash(js)}.js`,
    cssName = `app.${hash(css)}.css`;
  writeFileSync(out + jsName, js);
  writeFileSync(out + cssName, css);

  const mark = new Function(`${read('js/logo.js')}; return MARK;`)(),
    whole = mark.A + mark.tri + mark.app,
    lists = Object.fromEntries(
      Object.entries(wordLists(js)).map(([lang, text]) => {
        const name = `words.${lang}.${hash(text)}.json`;
        writeFileSync(out + name, text);
        return [lang, `/${name}`];
      }),
    ),
    first = read('first.js')
      .trim()
      .replace("'%%WORDS%%'", () => JSON.stringify(lists));
  const parts = {
    '%%CSS%%': `/${cssName}`,
    '%%JS%%': `/${jsName}`,
    '%%ICONS%%': `${read('icons.svg').trim()}\n<symbol id="lgA" viewBox="-8 -8 468 470"><path fill="currentColor" fill-rule="evenodd" d="${whole}"/></symbol>`,
    '%%MARK%%': whole,
    '%%FIRST%%': first,
    '%%SITE%%': read('site.html').trim(),
  };
  let page = read('index.html');
  for (const [key, value] of Object.entries(parts)) {
    if (page.split(key).length !== 2) throw new Error(`${key} should be in index.html once`);
    page = page.replace(key, () => value);
  }
  if (/%%\w+%%/.test(page)) throw new Error('something in index.html was not filled in');
  writeFileSync(`${out}index.html`, page);
  writeFileSync(`${out}favicon.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-8 -8 468 470"><path fill="#0041ba" fill-rule="evenodd" d="${whole}"/></svg>\n`);
  writeFileSync(`${out}robots.txt`, 'User-agent: *\nAllow: /$\nAllow: /og.png\nDisallow: /\n');
  cpSync(`${ROOT}src/fonts/archivo.woff2`, `${out}archivo.woff2`);
  cpSync(`${ROOT}src/og.png`, `${out}og.png`);
  // the one script that's inside the page may run because its fingerprint is in the policy. No other inline script can
  const allow = createHash('sha256').update(first).digest('base64');
  writeFileSync(`${out}_headers`, read('_headers').replace('%%FIRST_HASH%%', allow));
  return { page: page.length, js: js.length, css: css.length };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const size = build();
  console.log(`dist/ is ready: page ${kb(size.page)}, script ${kb(size.js)}, styles ${kb(size.css)}`);
}
function kb(n) {
  return `${Math.round(n / 102.4) / 10} KB`;
}
