// The whole site in a real browser, with made-up grades and with its safety headers on.
//   node test/browser/site.test.mjs      (needs Playwright: npx playwright install chromium)
import { createRequire } from 'node:module';
import { build } from '../../scripts/build.mjs';
import { serveApi, serveSite } from '../../scripts/dev.mjs';
import { sample } from '../sample.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
let passed = 0,
  failed = 0;
function check(name, actual, expected = true) {
  const a = JSON.stringify(actual),
    e = JSON.stringify(expected);
  if (a === e) return void passed++;
  failed++;
  console.log(`  FAIL  ${name}\n        expected: ${e}\n        actual:   ${a}`);
}

build();
const SITE = 'http://localhost:8790',
  api = { answer: sample(), calls: [], error: null, wait: 0 };
const servers = [serveSite(8790), serveApi(8787, api)];
/** Stands in for Averages.io, so leaving has somewhere to go. */
const { createServer } = await import('node:http');
servers.push(createServer((q, r) => r.writeHead(200, { 'Content-Type': 'text/html' }).end('<title>app</title>')).listen(3000));
const browser = await chromium.launch();

async function open(path = '/#pass=p', options = {}) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, ...options }),
    p = await context.newPage();
  p.on('pageerror', e => check(`no errors: ${e.message}`, false));
  p.on('console', m => /Content Security Policy|CORS/.test(m.text()) && check(`nothing blocked: ${m.text().slice(0, 160)}`, false));
  await p.goto(SITE + path);
  return p;
}
const drawn = p => p.waitForFunction(() => document.querySelector('.bp-head h1') && !document.querySelector('.fold, #first'), null, { timeout: 15000 });
const text = (p, sel) => p.evaluate(s => document.querySelector(s)?.textContent.replace(/\s+/g, ' ').trim() ?? null, sel);
const quick = { reducedMotion: 'reduce' };
const algebra = async (o = quick, path = '/algebra-2#pass=p') => {
  const p = await open(path, o);
  await drawn(p);
  await p.waitForSelector('#bp-graph canvas');
  await p.waitForTimeout(150);
  return p;
};
const box = p => p.locator('#bp-graph canvas').boundingBox();

{
  const p = await open('/#pass=secret-pass&back=/course-hub?id=9%23grades&class=9001', {});
  check('the pass is taken out of the address at once', p.url(), `${SITE}/`);
  await drawn(p);
  check('opens on the class it was sent to', [p.url(), await text(p, '.bp-head h1')], [`${SITE}/biology`, 'Biology']);
  check(
    'the pass went to the API, once, without cookies',
    api.calls.filter(c => c.method === 'POST').map(c => [c.path, c.body, c.cookie]),
    [['/blueprints/open', '{"pass":"secret-pass"}', '']],
  );
  await p.reload();
  await drawn(p);
  check('a reload uses the key', [api.calls.at(-1).auth, p.url()], ['Bearer sample-key', `${SITE}/biology`]);
  await p.click('[data-exit]');
  await p.waitForURL(/3000/);
  check('back to where it came from', p.url(), 'http://localhost:3000/course-hub?id=9#grades#unfold');
  await p.context().close();
}
for (const back of ['//evil.example', 'https://evil.example', '/\\evil.example', 'javascript:alert(1)', '/a?x=<script>']) {
  const p = await open(`/#pass=p&back=${encodeURIComponent(back)}`, quick);
  await drawn(p);
  await p.click('[data-exit]');
  await p.waitForURL(/3000/);
  check(`never back to ${back}`, p.url(), 'http://localhost:3000/grades');
  await p.context().close();
}
{
  // extra credit: the oldest test is 60 of 50
  const usual = api.answer,
    extra = sample();
  Object.assign(
    extra.classes[0].cats[0].a.find(a => a.s === 46),
    { s: 60, p: 50 },
  );
  api.answer = extra;
  const p = await algebra(),
    at = await box(p),
    x = at.x + 100,
    low = at.y + at.height - 60;
  const score = () => p.inputValue('#bp-score');
  const pull = async by => {
    await p.mouse.move(x, low);
    await p.mouse.down();
    await p.mouse.move(x, low + by, { steps: 8 });
    await p.mouse.up();
  };
  check('the colors say what the stripes are', /Extra credit/.test(await text(p, '.bp-key')));
  // the top edge of the column is drawn, not cut off by the edge of the graph
  const blue = await p.evaluate(() => {
    const c = document.querySelector('#bp-graph canvas'),
      d = c.width / c.clientWidth,
      px = c.getContext('2d').getImageData(Math.round(100 * d), 0, 1, Math.round(40 * d)).data;
    for (let y = 0; y < px.length / 4; y++) if (px[y * 4 + 3] > 200 && px[y * 4 + 2] > 150 && px[y * 4] < 60) return y / d;
    return -1;
  });
  check('its top is on the graph', blue > 3 && blue < 20);
  await p.mouse.click(x, low);
  check('picked', await score(), '60');
  await pull(5);
  check('pulled a little: not straight to full marks', +(await score()) > 50);
  await pull(200);
  check('pulled down', +(await score()) < 50);
  await pull(-600);
  check('and back up to the 60 you have, not past it', await score(), '60');
  const ruler = await p.evaluate(() => [...document.querySelectorAll('.bp-ruler.over')].map(r => r.max));
  check('its slider goes to 60', ruler, ['60']);
  await p.context().close();
  api.answer = usual;
}
{
  const p = await open('/', quick);
  await p.waitForURL(/3000/);
  check('without a pass: to Averages.io for one', p.url(), 'http://localhost:3000/auth/blueprints');
  await p.context().close();
}

// ---------- trying things out ----------
{
  const p = await algebra();
  const grade = () => text(p, '.bp-grade b'),
    b = await box(p);
  check('starts at the real grade', [await grade(), await text(p, '.bp-head p')], ['89.2%', 'Period 1, Quarter 2']);
  // the first column: 46 of 50 on the oldest test
  await p.mouse.click(b.x + 130, b.y + 200);
  check('a click picks a score', await text(p, '.bp-what b'), 'Unit 2 Test: Functions');
  await p.fill('#bp-score', '50');
  check('typing changes the grade', await grade(), '90.5%');
  check('  and says what the real one is', await text(p, '.bp-grade span'), 'Really a B+, 89.2%');
  await p.fill('#bp-score', '?');
  await p.waitForTimeout(80);
  check('a ? stops counting', [await grade(), await text(p, '#bp-more li')], ['87.2%', 'TestsUnit 2 Test: Functions1']);
  await p.keyboard.press('Escape');
  await p.keyboard.down('Shift');
  await p.mouse.click(b.x + 130, b.y + 200);
  await p.keyboard.up('Shift');
  check('Shift+click puts it back', await grade(), '89.2%');
  await p.click('[data-undo]');
  check('undo', await grade(), '87.2%');
  await p.mouse.click(b.x + 130, b.y + 200);
  await p.keyboard.press('Escape');
  await p.mouse.click(b.x + 130, b.y + 200);
  check('the same score again, after closing it', await text(p, '.bp-what b'), 'Unit 2 Test: Functions');
  await p.keyboard.press('Escape');
  await p.click('[data-over]');
  check('start over', await grade(), '89.2%');
  await p.mouse.move(b.x + 130, b.y + 120);
  await p.mouse.down();
  await p.mouse.move(b.x + 130, b.y + 200, { steps: 6 });
  await p.mouse.up();
  check('pulling a column down', parseFloat(await grade()) < 89);
  await p.click('[data-plans]');
  await p.click('[data-save]');
  check('a plan', await text(p, '#bp-pop li:nth-child(2) b'), 'Plan 1');
  await p.keyboard.press('Escape');
  const was = await grade();
  await p.waitForTimeout(500);
  await p.reload();
  await drawn(p);
  check('a reload keeps what you tried, and the plan', [await grade(), await text(p, '[data-plans] b')], [was, '1']);
  const [file] = await Promise.all([p.waitForEvent('download'), p.click('[data-picture]')]);
  check('a picture', file.suggestedFilename(), 'algebra-2-blueprint.png');

  // new grades while it's open
  const later = sample();
  later.classes[0].cats[1].a.find(a => a.s == null).s = 20;
  api.answer = later;
  const calls = api.calls.length;
  await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await p.waitForTimeout(150);
  check('coming back after a moment: doesn’t ask again', api.calls.length, calls);
  await p.evaluate(() => {
    const real = Date.now;
    Date.now = () => real() + 6 * 60 * 1000;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await p.waitForTimeout(500);
  check(
    'after five minutes it does: the new grade is in, what you tried is too',
    [api.calls.length > calls, (await text(p, '#bp-list')).includes('HW 6.2: LogsJan'), (await grade()) !== was, await text(p, '.bp-head p b')],
    [true, true, true, '1 what-if'],
  );
  api.answer = sample();
  await p.context().close();
}
{
  const p = await open('/#pass=p', quick);
  await drawn(p);
  await p.click('.bp-class[data-class="9002"]');
  await p.waitForTimeout(600);
  check('each class has an address', [p.url(), await p.title()], [`${SITE}/english-10`, 'English 10 · Blueprints']);
  await p.goBack();
  await p.waitForTimeout(400);
  check('Back', [p.url(), await text(p, '.bp-head h1')], [`${SITE}/`, 'Quarter 2']);
  await p.goForward();
  await p.waitForTimeout(400);
  check('Forward', await text(p, '.bp-head h1'), 'English 10');
  await p.context().close();
}

// ---------- names that try to be code ----------
{
  const bad = `"><img src=x onerror="window.pwned=1">'&\`\${1}`;
  api.answer = sample();
  api.answer.term = bad;
  api.answer.classes[0].n = bad;
  api.answer.classes[0].per = bad;
  for (const k of api.answer.classes[0].cats) {
    k.n = bad;
    for (const a of k.a) a.t = bad;
  }
  const p = await open('/#pass=p&class=9000', quick);
  await drawn(p);
  const b = await box(p);
  await p.mouse.move(b.x + 130, b.y + 200);
  await p.mouse.click(b.x + 130, b.y + 200);
  await p.click('[data-cut="93"]').catch(() => {});
  await p.mouse.move(500, 400);
  await p.click('[data-home]');
  await p.waitForTimeout(500);
  check('names are only ever words', await p.evaluate(() => [window.pwned ?? null, document.querySelectorAll('#site img, #site script').length]), [null, 0]);
  await p.context().close();
  api.answer = sample();
}

// ---------- when something's wrong ----------
for (const [error, title, again] of [
  [[502, 'schoology_error'], 'Schoology isn’t answering', true],
  [[503, 'feature_off'], 'Blueprints is off right now', false],
  [[429, 'rate_limited'], 'One moment', true],
  [[500, 'unexpected_error'], 'That didn’t work', true],
]) {
  api.error = error;
  for (const o of [quick, {}]) {
    const p = await open('/#pass=p', o);
    await drawn(p);
    check(`${error[1]}: says so`, [await text(p, '.bp-head h1'), await p.isVisible('[data-again]'), await p.isVisible('.bp-nav')], [title, again, false]);
    await p.context().close();
  }
}
for (const error of [
  [401, 'expired'],
  [403, 'not_allowed'],
]) {
  api.error = error;
  const p = await open('/#pass=p', quick);
  await p.waitForURL(/3000/);
  check(`${error[1]}: gets a new pass`, p.url(), 'http://localhost:3000/auth/blueprints');
  await p.context().close();
}
{
  api.error = [401, 'expired'];
  const p = await open('/#pass=p', quick);
  for (let n = 0; n < 2; n++) {
    await p.waitForURL(/3000/);
    await p.goto(`${SITE}/#pass=p${n}`);
  }
  await drawn(p);
  check('refused again and again: stops going back and forth', [p.url(), await text(p, '.bp-head h1')], [`${SITE}/`, 'That didn’t work']);
  await p.context().close();
}
api.error = null;
api.answer = { ...sample(), classes: [] };
{
  const p = await open('/#pass=p', quick);
  await drawn(p);
  check('no classes', await text(p, '.bp-head h1'), 'No classes yet');
  await p.context().close();
}

// ---------- classes that aren't tidy ----------
{
  const cats = [{ n: 'All work', w: 100, a: [] }];
  api.answer = {
    ...sample(),
    term: '',
    classes: [
      { id: '1', n: 'Study Hall', per: '', pct: null, cats: [] },
      { id: '2', n: 'A class with a really long name that a school put everything in, Section 0042', per: '12', pct: 91.2, cats },
      { id: '3', n: 'New', per: '', pct: null, cats: [{ n: 'HW', w: 100, a: [{ id: '5', t: 'First one', s: null, p: 10, at: Date.now() + 864e5 }] }] },
    ],
  };
  for (const size of [
    { width: 1366, height: 768 },
    { width: 390, height: 800 },
  ]) {
    const p = await open('/#pass=p', { ...quick, viewport: size });
    await drawn(p);
    check('no term name, nothing graded', [await text(p, '.bp-head h1'), await text(p, '.bp-nav > :last-child')], ['Your classes', 'GPA–']);
    for (const id of ['1', '2', '3']) {
      await p.click(`.bp-nav [data-class="${id}"]`);
      await p.waitForTimeout(150);
      check(`class ${id} opens and fits`, await p.evaluate(() => document.querySelector('#site').scrollWidth <= document.querySelector('#site').clientWidth));
    }
    await p.context().close();
  }
  api.answer = sample();
}

// ---------- every size of window ----------
api.answer = sample({ full: true, many: true });
for (const [width, height] of [
  [320, 640],
  [390, 844],
  [768, 1024],
  [1024, 768],
  [1366, 768],
  [1920, 1000],
  [2560, 1080],
  [3840, 2100],
]) {
  const p = await open('/#pass=p&class=9000', { ...quick, viewport: { width, height } });
  await drawn(p);
  await p.waitForTimeout(200);
  check(
    `${width}x${height}: nothing sticks out, and the graph is sharp`,
    await p.evaluate(() => {
      const s = document.querySelector('#site'),
        c = document.querySelector('#bp-graph canvas');
      return [s.scrollWidth <= s.clientWidth, Math.abs(c.width - c.getBoundingClientRect().width * devicePixelRatio) < 2.1];
    }),
    [true, true],
  );
  await p.context().close();
}

{
  const p = await open('/#pass=p', quick);
  await drawn(p);
  const foot = () => p.evaluate(() => [[...document.querySelectorAll('.bp-foot a')].map(a => `${a.textContent} ${a.href} ${a.target}`), document.querySelector('.bp-foot p')?.textContent.slice(0, 34) ?? '']);
  check('all classes: the legal pages are linked at the foot, in a new tab', await foot(), [
    ['Privacy https://averages.io/privacy-policy _blank', 'Terms https://averages.io/terms _blank', 'Your data https://averages.io/your-data _blank'],
    '',
  ]);
  await p.click('.bp-class');
  await p.waitForSelector('#bp-graph');
  check('a class: what this is instead', await foot(), [[], 'Nothing here changes a real grade ']);
  await p.context().close();
}

{
  // what a chat app reads when someone shares the link: only the page and the picture, no scripts
  const page = await (await fetch(`${SITE}/`)).text(),
    tag = name => page.match(new RegExp(`<meta (?:property|name)="${name}" content="([^"]+)"`))?.[1];
  const picture = await fetch(SITE + new URL(tag('og:image')).pathname),
    bytes = new DataView(await picture.arrayBuffer());
  check('a shared link has a title and a picture', [tag('og:title'), tag('twitter:card'), picture.headers.get('content-type')], ['Averages.io Blueprints', 'summary_large_image', 'image/png']);
  check('the picture is as big as the page says', [bytes.getUint32(16), bytes.getUint32(20)], [+tag('og:image:width'), +tag('og:image:height')]);
  check('robots.txt lets them load it', /^Allow: \/og\.png$/m.test(await (await fetch(`${SITE}/robots.txt`)).text()));
}

console.log(`${passed} passed, ${failed} failed`);
await browser.close();
for (const s of servers) s.close();
process.exit(failed ? 1 : 0);
