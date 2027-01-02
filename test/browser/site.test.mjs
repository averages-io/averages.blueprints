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

// ---------- a target under Reach a grade lets go when you change a score ----------
{
  api.answer = sample();
  const p = await algebra();
  // the middle of the oldest test, wherever the page is scrolled to
  const col = async () => {
    const b = await box(p);
    return [b.x + 130, b.y + 200];
  };
  // what the page saved a moment after the last change: the target, and each changed score (bits: 1 filled in for the target, 2 a ?)
  const saved = async () => {
    await p.waitForTimeout(520);
    return p.evaluate(() => JSON.parse(localStorage.getItem('blueprints') || 'null')?.now[0] ?? { g: null, a: [] });
  };
  // the target that's lit, the grade, how many scores were filled in for it, and the target
  const now = async () => {
    const { g, a } = await saved();
    return [...(await p.evaluate(() => [document.querySelector('.bp-rung.on')?.dataset.cut ?? null, document.querySelector('.bp-grade b').textContent])), a.filter(q => q.bits & 1).length, g];
  };
  const aim = async () => {
    await p.evaluate(() => [...document.querySelectorAll('.bp-rung:not(.no):not(.on)')].find(e => e.dataset.cut)?.click());
    await p.waitForTimeout(80);
  };
  const reset = async () => {
    await p.keyboard.press('Escape');
    if (await p.locator('[data-over]').count()) await p.click('[data-over]');
    await p.waitForTimeout(80);
  };
  const shiftClick = async () => {
    await p.mouse.move(5, 5);
    await p.keyboard.down('Shift');
    await p.mouse.click(...(await col()));
    await p.keyboard.up('Shift');
    await p.waitForTimeout(80);
  };
  /** The oldest test, really 46: [score, is it a ?, was it filled in for the target]. */
  const first = async () => {
    const q = (await saved()).a.find(q => q.s === 46);
    return q ? [q.v, !!(q.bits & 2), !!(q.bits & 1)] : [46, false, false];
  };
  await aim();
  const on = await now();
  check('a target fills in what it takes', [on[0] != null, on[2] > 0, on[0] === String(on[3])], [true, true, true]);
  await p.mouse.click(...(await col()));
  check('picking a score to look at it keeps the target', await now(), on);
  await p.fill('#bp-score', '40');
  await p.waitForTimeout(80);
  const typed = await now();
  check('typing a score lets go of the target, and of what it filled in', [typed[0], typed[2], typed[3]], [null, 0, null]);
  await p.keyboard.press('Escape');
  await p.click('[data-undo]');
  await p.waitForTimeout(80);
  check('undo brings the target back', await now(), on);
  await reset();
  await aim();
  await shiftClick();
  check('Shift+click with a target on: a ?, not a number', await first(), [null, true, false]);
  check('  and the target lets go', (await now())[3], null);
  await aim();
  check('a ? takes part in the next target', (await first()).slice(1), [true, true]);
  await shiftClick();
  check('Shift+click on what a target filled in: a ? again, not the real score', await first(), [null, true, false]);
  await shiftClick();
  check('  and once more puts the real score back', await first(), [46, false, false]);
  await reset();
  await aim();
  const [x, y] = await col();
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x, y + 30, { steps: 5 });
  await p.mouse.up();
  await p.waitForTimeout(120);
  check('pulling a column lets go of the target', [(await now())[3], (await first())[0] < 46], [null, true]);
  await reset();
  const typedless = (await now())[1];
  await aim();
  await p.evaluate(() => document.querySelector('#bp-more [data-more]').click());
  await p.waitForTimeout(80);
  const added = async () => (await saved()).a.filter(q => q.mine).map(q => [q.v, q.bits]);
  check('adding one lets go of the target, and the new one is a ?', [await now(), await added()], [[null, typedless, 0, null], [[null, 0]]]);
  await aim();
  await p.evaluate(() => document.querySelector('#bp-list [data-more]').click());
  await p.waitForTimeout(80);
  check('  from the list too', [(await now())[3], await added()], [null, [[null, 0], [null, 0]]]);
  await aim();
  await p.evaluate(() => document.querySelector('#bp-more [data-less]:not(:disabled)').click());
  await p.waitForTimeout(80);
  check('  and so does taking one out', [(await now())[3], await added()], [null, [[null, 0]]]);
  await p.click('[data-undo]');
  await p.waitForTimeout(80);
  check('  undo brings the target back', (await now())[3] != null);
  await reset();
  for (let i = 0; i < 6; i++) await p.evaluate(() => document.querySelector('#bp-more [data-more]').click());
  await aim();
  check('six of the same that you added are one line under the target', await p.evaluate(() => [...document.querySelectorAll('.bp-why li span')].map(e => e.textContent).filter(t => /added|Next/.test(t))), ['6 you added in Tests']);
  await p.context().close();
}

// ---------- what a random clicker found ----------
{
  const p = await algebra(),
    names = () => p.evaluate(() => [...document.querySelectorAll('.bp-row .nm b')].map(e => e.textContent).filter(t => /^Next in Tests/.test(t)));
  const more = () => p.evaluate(() => document.querySelector('#bp-list [data-more="0"]').click());
  await more();
  await more();
  await p.evaluate(() => [...document.querySelectorAll('.bp-row')].find(e => e.querySelector('.nm b').textContent === 'Next in Tests').querySelector('[data-out]').click());
  await more();
  check('two scores you added never have the same name', (await names()).sort(), ['Next in Tests', 'Next in Tests (2)']);
  await p.fill('#bp-score', '50');
  const of = p.locator('#bp-of');
  await of.fill('20');
  await of.press('Enter');
  check('out of fewer points: the score comes down with it', [await p.inputValue('#bp-score'), await of.inputValue()], ['30', '20']);
  for (const junk of ['', '-3', 'abc']) {
    await of.fill(junk);
    await of.press('Enter');
    check(`"${junk}" in the "of" box: it says 20 again`, await of.inputValue(), '20');
  }
  await p.click('[data-undo]');
  check('undo changes the "of" box too', await of.inputValue(), '50');
  await p.context().close();
}
{
  api.answer = sample();
  api.answer.classes[0].cats = [{ n: 'Projects', w: 100, a: [{ id: '1', t: 'Bowl', s: 30, p: 25, at: Date.now() - 864e5 }, { id: '2', t: 'Mask', s: 23, p: 25, at: Date.now() - 9 * 864e5 }] }];
  api.answer.classes[0].pct = null;
  const p = await algebra(),
    say = () => text(p, '#bp-lost p');
  check('over 100%: no minus points between you and 100%', await say(), 'You’re at 100% or more, even with these.');
  const mask = p.locator('.bp-row', { hasText: 'Mask' }).locator('.sc input');
  await mask.fill('5');
  await mask.press('Enter');
  check('under 100% with extra credit: it says what that gave back', [await say(), await text(p, '.bp-lost b')], ['The 30.0 between you and 100%. Extra credit gave 10.0 back.', '40.0']);
  await p.context().close();
  api.answer = sample();
}

// ---------- the pointer still on a score that's gone ----------
{
  api.answer = sample();
  const p = await algebra();
  const b = await box(p),
    at = [b.x + 130, b.y + 200];
  await p.mouse.move(...at);
  await p.goBack().catch(() => {});
  await p.goto(`${SITE}/algebra-2#pass=p`);
  await drawn(p);
  await p.evaluate(() => document.querySelector('#bp-nav [data-class="9001"]').click());
  await p.waitForTimeout(150);
  await p.mouse.move(...at);
  await p.goBack();
  await p.waitForTimeout(250);
  check('Back with the pointer on the graph: the class and its grade change together', [await text(p, '.bp-head h1'), await text(p, '.bp-grade b')], ['Algebra 2', '89.2%']);
  // one that was added, pointed at, and taken back with Ctrl+Z (open() fails on any error)
  await p.locator('#bp-list [data-more="0"]').click();
  await p.fill('#bp-score', '50');
  await p.keyboard.press('Escape');
  await p.evaluate(() => document.querySelector('#site').scrollTo(0, 0));
  await p.waitForTimeout(80);
  const c = await box(p);
  await p.mouse.move(c.x + 380, c.y + 300);
  await p.evaluate(() => document.querySelector('[data-undo]').click());
  await p.evaluate(() => document.querySelector('[data-undo]').click());
  await p.waitForTimeout(80);
  check('  and undo with the pointer on a score you added', await text(p, '.bp-grade b'), '89.2%');
  await p.context().close();
}

// ---------- classes that are a little unusual ----------
{
  const day = 864e5,
    w = (id, s, p, ago) => ({ id, t: `Work ${id}`, s, p, at: Date.now() - ago * day }),
    c = (id, n, a, pct = null) => ({ id, n, per: '1', pct, cats: [{ n: 'All work', w: 100, a }] });
  api.answer = sample();
  api.answer.classes = [
    c('1', 'Normal', [w('a', 8, 10, 20), w('b', 9, 10, 3)]),
    c('2', 'Starts with a zero', [w('c', 0, 10, 20), w('d', 9, 10, 3)]),
    c('3', 'Only zeros', [w('e', 0, 10, 20), w('f', 0, 10, 3)]),
    c('4', 'Over 100', [w('g', 12, 10, 20), w('h', 11, 10, 3)]),
    c('5', 'Nothing yet', []),
    c('6', 'Only extra credit', [w('i', 5, 0, 3)]),
  ];
  const p = await open('/#pass=p&class=1', quick);
  await drawn(p);
  const seen = [];
  for (const id of ['2', '3', '4', '5', '6', '1']) {
    await p.evaluate(x => document.querySelector(`#bp-nav [data-class="${x}"]`).click(), id);
    await p.waitForTimeout(80);
    seen.push(
      await p.evaluate(() => {
        const box = document.querySelector('#bp-far').getBoundingClientRect(),
          line = document.querySelector('#bp-far path[stroke-width]')?.getBoundingClientRect();
        return [document.querySelector('.bp-grade b')?.textContent ?? '', document.querySelector('#bp-far-say').textContent, !line || line.top >= box.top - 1, document.querySelectorAll('.bp-row').length];
      }),
    );
  }
  check('a first score of 0, only zeros, over 100%, nothing yet, only extra credit', seen, [
    ['45.0%', 'Your real grade went between 0.0% and 45.0%.', true, 2],
    ['0.0%', 'Your real grade hasn’t moved.', true, 2],
    ['115.0%', 'Your real grade went between 115.0% and 120.0%.', true, 2],
    ['No grade', 'Nothing graded yet.', true, 0],
    ['No grade', 'Nothing graded yet.', true, 1],
    ['85.0%', 'Your real grade went between 80.0% and 85.0%.', true, 2],
  ]);
  await p.context().close();
  api.answer = sample();
}

// ---------- typing over a score, and + past full marks ----------
{
  const p = await algebra(),
    grade = async () => parseFloat(await text(p, '.bp-grade b')),
    score = () => p.inputValue('#bp-score'),
    keys = async list => {
      const seen = [];
      for (const k of list) {
        await p.keyboard.press(k);
        await p.waitForTimeout(40);
        seen.push(await score());
      }
      return seen;
    };
  await p.locator('#bp-graph canvas').focus();
  await p.keyboard.press('Home');
  for (let i = 0; i < 60 && (await text(p, '.bp-what b')) !== 'HW 5.3: Factoring'; i++) await p.keyboard.press('ArrowRight');
  const before = await grade();
  check('20 of 20 is picked', await score(), '20');
  await p.click('[data-by="1"]');
  await p.click('[data-by="1"]');
  check('+ goes past full marks', [await score(), (await grade()) > before], ['22', true]);
  for (let i = 0; i < 12; i++) await p.click('[data-by="1"]');
  check('  up to what you can type', await score(), '30');
  await p.click('[data-by="-1"]');
  check('  and - comes back down', await score(), '29');
  await p.click('#bp-dock [data-back]');
  await p.click('#bp-score');
  await p.keyboard.press('End');
  check('removing 20 leaves the box empty, not back at 20', await keys(['Backspace', 'Backspace']), ['2', '']);
  check('  and it counts as 0', (await grade()) < before);
  check('  so another score can be typed', await keys(['1', '5']), ['1', '15']);
  await keys(['Backspace', 'Backspace']);
  await p.keyboard.press('Enter');
  check('left empty, it says 0', await score(), '0');
  await p.click('#bp-dock [data-back]');
  check('the real score is one click away', [await score(), await grade()], ['20', before]);
  const spots = () => p.evaluate(() => [...document.querySelectorAll('.bp-ed > *, .bp-do > *')].map(e => [e.className, Math.round(e.getBoundingClientRect().x), Math.round(e.getBoundingClientRect().width)])),
    off = () => p.evaluate(() => ['ask', 'back'].map(k => document.querySelector(`#bp-dock [data-${k}]`).disabled)),
    still = await spots();
  check('at the real score, Back to 20 is grayed out', await off(), [false, true]);
  await p.click('[data-by="-1"]');
  check('  changing the score turns it on, and nothing moves', [await off(), await spots()], [[false, false], still]);
  await p.click('#bp-dock [data-ask]');
  check('  Make it ? grays itself out, and nothing moves', [await off(), await spots()], [[true, false], still]);
  await p.focus('#bp-dock [data-back]');
  await p.keyboard.press('Enter');
  check('  back again with the keyboard, which keeps its place in the bar', [await off(), await spots(), await p.evaluate(() => document.activeElement.dataset.key)], [[false, true], still, 'out']);
  await p.click('#bp-dock [data-out]');
  check('  left out: both are gray', await off(), [true, true]);
  await p.click('#bp-dock [data-out]');
  const cell = p.locator('.bp-row', { hasText: 'HW 5.3: Factoring' }).locator('.sc input');
  await cell.fill('');
  await cell.press('Enter');
  check('the same in the list', [await cell.inputValue(), (await grade()) < before], ['0', true]);
  const due = p.locator('.bp-row', { hasText: 'HW 6.2: Logs' }).locator('.sc input');
  await due.fill('18');
  await due.press('Enter');
  await due.fill('');
  await due.press('Enter');
  check('not graded yet: emptied, it is a ? again', await due.inputValue(), '');
  await p.context().close();
}

// ---------- quicker than the animations ----------
{
  const p = await algebra({}),
    last = await p.evaluate(async () => {
      const wait = ms => new Promise(done => setTimeout(done, ms)),
        canvas = document.querySelector('#bp-graph canvas'),
        name = () => document.querySelector('.bp-what b')?.textContent;
      document.querySelector('#bp-list [data-more="2"]').click();
      await wait(700);
      const added = name();
      document.querySelector('#bp-dock [data-out]').click();
      await wait(30); // its column is still closing
      canvas.focus();
      canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
      return [added, name()];
    });
  check('a score that was just taken out can’t be picked while its column closes', last, ['Next in Participation', 'Week 14']);
  await p.evaluate(() => {
    document.querySelector('[data-home]').click();
    document.querySelectorAll('#bp-nav [data-class]')[1].click();
  });
  await p.waitForTimeout(700);
  check('two clicks right after each other: the last one wins', [await text(p, '.bp-head h1'), new URL(p.url()).pathname], ['Biology', '/biology']);
  await p.context().close();
}

// ---------- the two bars on top are one grid ----------
for (const width of [2560, 1720, 1366, 1240, 900, 601]) {
  const p = await algebra({ ...quick, viewport: { width, height: Math.max(768, Math.round(width * 0.55)) } }),
    apart = () => p.evaluate(() => Math.abs(document.querySelector('.bp-back').getBoundingClientRect().left - document.querySelector('#bp-nav').lastElementChild.getBoundingClientRect().left) < 0.5); // scrolling is rounded, by less than half a pixel
  check(`${width} wide: the GPA starts right under the way back`, await apart());
  await p.evaluate(() => (document.querySelector('#bp-nav').scrollLeft = 9999));
  check('  also when the classes are scrolled', await apart());
  await p.context().close();
}

// ---------- a browser that keeps nothing for sites ----------
{
  const context = await browser.newContext(quick);
  await context.addInitScript(() => {
    for (const k of ['localStorage', 'sessionStorage'])
      Object.defineProperty(window, k, {
        get() {
          throw new Error('denied');
        },
      });
  });
  const p = await context.newPage();
  p.on('pageerror', e => check(`no errors: ${e.message}`, false));
  await p.goto(`${SITE}/algebra-2#pass=p`);
  await drawn(p);
  check('it opens all the same', await text(p, '.bp-head h1'), 'Algebra 2');
  await context.close();
}

// ---------- extra credit: out of 0 ----------
{
  api.answer = sample();
  api.answer.classes[0].cats[2].a.push({ id: '7999', t: 'Bonus: Math Night', s: 3, p: 0, at: Date.now() - 864e5 });
  const p = await algebra();
  const grade = async () => parseFloat(await text(p, '.bp-grade b')),
    before = await grade();
  check('the teacher’s extra credit is in the list', await p.evaluate(() => [...document.querySelectorAll('.bp-row')].filter(e => /Bonus/.test(e.textContent)).map(e => /extra credit/.test(e.textContent) && /of 0/.test(e.textContent))), [true]);
  await p.locator('#bp-list [data-more="1"]').click();
  await p.waitForSelector('#bp-of');
  await p.fill('#bp-of', '0');
  check('out of 0 is taken, and an empty one does nothing', [await p.inputValue('#bp-of'), await grade()], ['0', before]);
  await p.fill('#bp-score', '5');
  await p.waitForTimeout(80);
  check('5 extra points raise the grade', (await grade()) > before);
  check('  and it says so', [await text(p, '.bp-what span'), await text(p, '.bp-fx span')], ['Homework, you added this', 'on your grade']);
  await p.fill('#bp-of', '');
  await p.waitForTimeout(50);
  check('emptying the box on the way to another number changes nothing', (await grade()) > before);
  await p.fill('#bp-of', '20');
  await p.waitForTimeout(80);
  check('5 of 20 instead: a low score again', (await grade()) < before);
  await p.context().close();
  api.answer = sample();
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
  // the language picked in Averages.io
  const sent = () => api.calls.filter(c => c.path === '/blueprints/translate').length;
  const before = sent(),
    p = await open('/#pass=p&lang=es&names=off', quick);
  await drawn(p);
  check('Spanish: the page, and the top bar', [await p.evaluate(() => document.documentElement.lang), await text(p, '.bp-nav button'), await text(p, '[data-exit]')], ['es', 'Todas las clases', 'Volver a Averages.io']);
  check('names stay as the teacher wrote them', [await text(p, '.bp-class h2'), sent() - before], ['Algebra 2', 0]);
  await p.reload();
  await drawn(p);
  check('still Spanish after a reload', await text(p, '.bp-nav button'), 'Todas las clases');
  await p.context().close();

  const here = await open('/#pass=p&lang=zh&names=here', quick);
  await drawn(here);
  check('common names come from the list, nothing is sent', [await text(here, '.bp-class h2'), sent() - before], ['代数 2', 0]);
  await here.context().close();

  const q = await algebra(quick, '/#pass=p&lang=zh&names=api&class=' + api.answer.classes[0].id);
  await q.waitForFunction(() => /«/.test(document.querySelector('#bp-groups').textContent));
  const auth = api.calls.find(c => c.path === '/blueprints/translate');
  check('the others from our server, with the key and no cookies', [auth.auth, auth.cookie, JSON.parse(auth.body).to], ['Bearer sample-key', '', 'zh']);
  check('the address keeps the real name', q.url(), `${SITE}/algebra-2`);
  const asked = sent();
  await q.reload();
  await drawn(q);
  await q.waitForFunction(() => /«/.test(document.querySelector('#bp-groups').textContent));
  check('not asked again after a reload', sent(), asked);
  await q.context().close();

  const en = await open('/#pass=p&lang=xx&names=api', quick);
  await drawn(en);
  check('a language we don’t have: English', await text(en, '.bp-nav button'), 'All classes');
  await en.context().close();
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
