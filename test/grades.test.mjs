// The grade math and what's kept between visits, without a browser.   node test/grades.test.mjs
import { readFileSync } from 'node:fs';
import { sample } from './sample.mjs';

let passed = 0,
  failed = 0;
function check(name, actual, expected = true) {
  const a = JSON.stringify(actual),
    e = JSON.stringify(expected);
  if (a === e) return void passed++;
  failed++;
  console.log(`  FAIL  ${name}\n        expected: ${e}\n        actual:   ${a}`);
}
const near = (a, b) => Math.abs(a - b) < 1e-6;

/** The site's own files, with stand-ins for the few things of the page they mention. */
function open(kept = {}) {
  const code = ['words', 'grades', 'load', 'keep'].map(f => readFileSync(new URL(`../src/js/${f}.js`, import.meta.url), 'utf8')).join('\n');
  const storage = { getItem: k => kept[k] ?? null, setItem: (k, v) => void (kept[k] = v), removeItem: k => void delete kept[k] };
  const nothing = () => {};
  return new Function(
    'window',
    'document',
    'addEventListener',
    'localStorage',
    'ui',
    'drag',
    'stage',
    'site',
    `let past = [], future = [];${code}
    return { CLASSES, takeIn, bringBack, keep, snapshot, restore, pack, unpack, gradeOf, average, droppedOf, lostIn, gradeDays, reachOf, needed, wayBack, addTo, effectOf, applyGoal, coming, gpa, gpaText, overall, letterOf, itemsOf, dayName, dayOf, monthsBetween, whereOf, plain, term: () => TERM, empty: () => EMPTY, round1 };`,
  )({ BP: { APP: '' } }, { addEventListener: nothing, visibilityState: 'visible' }, nothing, storage, { plans: [], plan: 0 }, null, { busy: false }, { hidden: false });
}
const NOW = Date.now(),
  DAY = 864e5;
const answer = (cats, over = {}) => ({ student: 'a', since: 1, term: 'Quarter 2', classes: [{ id: '1', n: 'Math', per: '2', pct: null, cats, ...over }] });
let made = 0;
const w = (s, p, days = -5, id = String(++made)) => ({ id, t: `Work ${id}`, s, p, at: days == null ? 0 : NOW + days * DAY });
/** One class, the way it's drawn. */
function one(cats, over) {
  const B = open();
  B.takeIn(answer(cats, over));
  return { ...B, c: B.CLASSES[0] };
}

// ---------- how teachers average ----------
{
  const B = one([
    { n: 'Tests', w: 60, a: [w(40, 50), w(9, 10)] },
    { n: 'HW', w: 40, a: [w(10, 10)] },
  ]);
  check('by points, then by weight', near(B.gradeOf(B.c), (49 / 60) * 60 + 40));
}
{
  const B = one([{ n: 'Tests', w: 100, each: true, a: [w(40, 50), w(9, 10)] }]);
  check('by percent: every score counts the same', near(B.gradeOf(B.c), 85));
  const lost = B.lostIn(B.c);
  check(
    '  and so do the points it cost',
    near(
      lost.reduce((n, q) => n + q.by, 0),
      15,
    ) && near(lost[0].by, 10),
  );
}
{
  const B = one([{ n: 'Quizzes', w: 100, drop: 1, a: [w(5, 10), w(9, 10), w(8, 10)] }]);
  check('the lowest is dropped', near(B.gradeOf(B.c), 85));
  const low = B.c.cats[0].a.find(a => a.s === 5);
  low.v = 10;
  check('  raise it and the next lowest is', near(B.gradeOf(B.c), 95) && [...B.droppedOf(B.c.cats[0])][0].s === 8);
  check(
    '  a dropped score costs nothing',
    B.lostIn(B.c).every(q => q.a.s !== 8),
  );
}
{
  const B = one([{ n: 'Quizzes', w: 100, drop: 3, a: [w(5, 10), w(9, 10)] }]);
  check('fewer scores than it drops: all of them count', near(B.gradeOf(B.c), 70));
}
{
  const B = one([
    { n: 'Tests', w: 50, a: [w(8, 10)] },
    { n: 'Final', w: 50, a: [] },
  ]);
  check('an empty category doesn’t count yet', near(B.gradeOf(B.c), 80));
  check(
    'weights that don’t add up to 100',
    near(
      one([
        { n: 'A', w: 30, a: [w(10, 10)] },
        { n: 'B', w: 10, a: [w(0, 10)] },
      ]).gradeOf(
        one([
          { n: 'A', w: 30, a: [w(10, 10)] },
          { n: 'B', w: 10, a: [w(0, 10)] },
        ]).c,
      ),
      75,
    ),
  );
}
{
  const B = one([{ n: 'Tests', w: 100, a: [w(8, 10), w(null, 10, 3)] }], { pct: 83.5 });
  check('Schoology’s own number wins', near(B.gradeOf(B.c, true), 83.5) && near(B.gradeOf(B.c), 83.5));
  const next = B.c.cats[0].a.find(a => a.s == null);
  next.v = 10;
  check('  and stays the starting point for a what-if', near(B.gradeOf(B.c), 93.5));
  check('a grade a hair off isn’t a rule of its own', one([{ n: 'T', w: 100, a: [w(2, 3)] }], { pct: 66.67 }).c.off, 0);
}
{
  const B = one([{ n: 'Tests', w: 100, a: [w(12, 10), w(8, 10)] }]);
  check('extra credit', near(B.gradeOf(B.c), 100));
}

// ---------- what counts as still coming ----------
{
  const B = one([{ n: 'HW', w: 100, a: [w(9, 10), w(null, 10, 4), w(null, 10, -10), w(null, 10, -40), w(null, 10, null)] }]);
  check('due soon or lately, not long ago or never', B.coming(B.c).length, 2);
}
{
  const B = one([]);
  check('a class with nothing in it', [B.gradeOf(B.c), B.gpa(true), B.gpaText(), B.overall(), B.reachOf(B.c).open.length], [null, null, '–', null, 0]);
  B.takeIn(answer([{ n: 'HW', w: 100, a: [w(null, 10, 4)] }]));
  check('nothing graded yet', [B.gradeOf(B.CLASSES[0]), B.gradeDays(B.CLASSES[0])], [null, []]);
}

// ---------- reaching a grade, against trying everything ----------
let tried = 0;
for (let n = 0; n < 60; n++) {
  const r = k => Math.floor(Math.random() * k);
  const cats = Array.from({ length: 1 + r(3) }, (_, i) => ({
    n: `C${i}`,
    w: 10 + r(60),
    each: r(2) === 1,
    drop: r(3) === 0 ? 1 : 0,
    a: Array.from({ length: 1 + r(5) }, () => w(r(11) + (r(2) ? 10 : 0), 20)),
  }));
  const next = w(null, 20, 3);
  cats[0].a.push(next);
  const B = one(cats, r(2) ? { pct: 60 + r(39) } : {}),
    a = B.itemsOf(B.c).find(q => q.key === next.id);
  for (const row of B.reachOf(B.c).rows) {
    let least = null;
    for (let v = 0; v <= 20 && least == null; v++) {
      a.v = v;
      if (B.round1(B.gradeOf(B.c)) >= row.cut) least = v;
    }
    a.v = null;
    const said = row.state === 'no' ? null : row.state === 'safe' ? 0 : B.needed(a, row.x);
    tried++;
    if (least !== said) check(`reach ${row.letter} (${n})`, said, least);
  }
}
check('the least you’d need, every time', tried > 500);

// ---------- days ----------
{
  const B = open();
  const d = new Date(2026, 11, 16, 9).getTime();
  check('a day as words', [B.dayName(d, d), B.dayName(0), B.dayName(new Date(2024, 0, 5).getTime(), d)], ['Dec 16', '', 'Jan 5, 2024']);
  check('  and back', B.dayOf('Dec 16'), new Date(2026, 11, 16).getTime());
  check(
    'the months between',
    B.monthsBetween(new Date(2026, 9, 19).getTime(), new Date(2027, 0, 8).getTime()).map(x => x.slice(0, 5)),
    ['Nov 1', 'Dec 1', 'Jan 1'],
  );
  B.takeIn(sample());
  check(
    'the last day of the chart is the real grade',
    B.CLASSES.every(c => near(B.gradeDays(c).at(-1).g, B.gradeOf(c, true))),
  );
}
{
  const B = open();
  B.takeIn({
    ...sample(),
    classes: [
      { id: '1', n: 'Español 2', per: '', pct: null, cats: [] },
      { id: '2', n: 'Español 2', per: '4', pct: null, cats: [] },
      { id: '3', n: '数学', per: '', pct: null, cats: [] },
    ],
  });
  check(
    'addresses',
    B.CLASSES.map(c => c.slug),
    ['espanol-2', 'espanol-2-2', 'class'],
  );
  check('where a class is', B.CLASSES.map(B.whereOf), ['Quarter 2', 'Period 4, Quarter 2', 'Quarter 2']);
  B.takeIn({ ...sample(), points: { 'A+': 5, A: 5, 'A-': 5, 'B+': 5, B: 5, 'B-': 5, 'C+': 5, C: 5, 'C-': 5, 'D+': 5, D: 5, 'D-': 5, F: 5 } });
  check('your own GPA points', B.gpaText(), '5.00');
}

// ---------- kept between visits ----------
{
  const kept = {},
    first = open(kept),
    data = sample();
  first.takeIn(data);
  first.bringBack(data);
  const [tests, hw] = first.CLASSES[0].cats;
  tests.a[0].v = 50;
  tests.a[1].open = true;
  tests.a[1].v = null;
  hw.a.find(a => a.s != null).out = true;
  const added = first.addTo(tests);
  added.v = 44;
  first.CLASSES[1].goal = 90;
  first.CLASSES.forEach(first.applyGoal);
  const was = first.gradeOf(first.CLASSES[0]);
  first.keep(true);
  check('it’s saved by Schoology’s ids, with no grade of a class', [typeof kept.blueprints, kept.blueprints.includes('pct')], ['string', false]);

  const again = open(kept);
  again.takeIn(data);
  again.bringBack(data);
  check('the next visit: everything is back', [near(again.gradeOf(again.CLASSES[0]), was), again.CLASSES[0].cats[0].a[0].mine, again.CLASSES[1].goal], [true, true, 90]);
  check(
    '  and saving it again changes nothing',
    again.pack(again.snapshot()).map(c => c.a.length),
    first.pack(first.snapshot()).map(c => c.a.length),
  );

  // a new grade came in for the first test, and one what-if was on work that's gone
  const later = structuredClone(data);
  later.classes[0].cats[0].a.at(-1).s = 48;
  const third = open(kept);
  third.takeIn(later);
  third.bringBack(later);
  const t = third.CLASSES[0].cats[0].a.find(a => a.key === tests.a.find(q => q.v === 50).key);
  check('a score that changed since: the real one, without the what-if', [t.s, t.v], [48, 48]);

  for (const [name, change] of [
    ['someone else opens it', { student: 'other' }],
    ['it was turned off and allowed again', { since: 99 }],
  ]) {
    const copy = { ...kept },
      other = open(copy),
      d = { ...data, ...change };
    other.takeIn(d);
    other.bringBack(d);
    check(`${name}: gone from this computer`, [other.snapshot() === other.empty(), 'blueprints' in copy], [true, false]);
  }
  const broken = { blueprints: '{"student":"sample-student-sample-1","since":1,"day":9e15,"now":[{"x":' },
    fifth = open(broken);
  fifth.takeIn(data);
  fifth.bringBack(data);
  check('something unreadable: starts fresh', fifth.snapshot() === fifth.empty());
}

// ---------- extra credit: work out of 0 ----------
{
  // Los Angeles Unified's own examples of how Schoology counts it (Informational Sheet: Extra Credit)
  const B = one([{ n: 'All', w: 100, a: [w(30, 45), w(60, 70), w(22, 25), w(75, 80), w(30, 0)] }]);
  check('by points: on top, and nothing more to earn', near(B.gradeOf(B.c), (217 / 220) * 100));
  const P = one([{ n: 'All', w: 100, each: true, a: [w(30, 45), w(60, 70), w(22, 25), w(75, 80), w(30, 0)] }]);
  check('by percent: 30 points are 30 percent more, for the same four scores', near(P.gradeOf(P.c), ((30 / 45 + 60 / 70 + 22 / 25 + 75 / 80 + 0.3) / 4) * 100));
  for (const X of [B, P]) check('what you lost still adds up to 100 minus the grade', near(X.lostIn(X.c).reduce((sum, q) => sum + q.by, 0), 100 - X.gradeOf(X.c)));
}
{
  const B = one([
    { n: 'Tests', w: 50, drop: 1, a: [w(40, 50), w(30, 50), w(5, 0), w(0, 0), w(null, 0, 3)] },
    { n: 'Extra', w: 50, a: [w(10, 0)] },
  ]);
  check('only what you got is listed', B.c.cats.map(k => k.a.map(a => a.s)), [[5], [10]].map((x, n) => (n ? x : [40, 30, 5])));
  check('never the one that gets dropped', [...B.droppedOf(B.c.cats[0])].map(a => a.s), [30]);
  check('a category with nothing else in it doesn’t count', near(B.gradeOf(B.c), 90));
}
{
  const B = one([{ n: 'Tests', w: 100, a: [w(40, 50), w(null, 50, 3)] }]),
    a = B.addTo(B.c.cats[0]);
  check('a new one is worth what they usually are', a.p, 50);
  a.p = 0;
  check('out of 0: nothing you need for a target', B.coming(B.c).length, 1);
  a.v = 4;
  check('  and your points are on top', [near(B.gradeOf(B.c), 88), B.effectOf(B.c, a)], [true, 8]);
  B.c.goal = 90;
  B.applyGoal(B.c);
  check('  a target counts them in', [a.v, B.itemsOf(B.c).find(q => q.goal).v], [4, 46]);
  const kept = B.snapshot();
  B.restore(B.empty());
  B.restore(kept);
  check('  and it survives undo and a new visit', [B.itemsOf(B.c)[0].p, B.itemsOf(B.c)[0].v], [0, 4]);
}

{
  // the scale of the graph, over 100% too (js/plot.js)
  const Plot = new Function('CLASSES', 'itemsOf', 'innerWidth', `${readFileSync(new URL('../src/js/plot.js', import.meta.url), 'utf8')}; return Plot;`)([], () => [], 1366);
  for (const [W, H, mini] of [
    [960, 440, false],
    [2200, 700, false],
    [390, 300, false],
    [420, 170, true],
  ]) {
    const plot = new Plot({ getContext: () => ({}) }, { mini }),
      shares = [0, 0.3, 0.5, 0.75, 1, 1.02, 1.05, 1.2, 1.5, 3];
    plot.size(W, H, W, H, 1);
    const heights = shares.map(p => plot.y(p));
    check(`${W} wide: a better score is always higher`, heights.every((y, n) => !n || y < heights[n - 1]));
    check(`${W} wide: nothing leaves the graph`, plot.y(50) > 2);
    check(`${W} wide: where you pull to is the score you get`, shares.slice(0, -1).every(p => near(plot.share(plot.y(p)), p)));
  }
}

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
