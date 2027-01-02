/* ---------- your classes, and the math ----------
   A class: { id, n name, per period, cats, goal the grade you're after, off }. A category: { n, w weight, a scores,
   each: every score counts the same, drop: how many of the lowest don't count }.
   A score: { id for this visit, key Schoology's id, t name, s what the teacher gave (null: not graded yet), p out of,
   d the day it was graded (or is due), at the same as a time }.
   What you change sits next to it: v your score (null: nothing yet), out left out, mine you added it, goal set by
   Reach a grade, open you turned a real score into a "?". Newest first.
   Work out of 0 is extra credit: it only adds. x is the size it's drawn at, since 0 has none (sizeOf).
   Nothing in here touches the page, so test/grades.test.mjs can run it by itself. */
const CLASSES = [];
let TERM = ''; // "Quarter 2", or '' when Schoology doesn't name one
let nextId = 0;
const ready = a => Object.assign(a, { id: ++nextId, v: a.s, out: false, open: false });
/** The real score, as far as this what-if knows it. null: not graded, or you turned it into a "?" (open) to see what you'd need. */
const realOf = a => (a.open ? null : a.s);

/* Days are shown and compared as words ("Dec 16"), so the graph and the list always agree on them. */
const DAYS = new Map(); // the words, and the start of that day
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** A time as its day where the student is. A year only when it isn't this school year. '' for no time. */
function dayName(ms, now = Date.now()) {
  if (!ms) return '';
  const t = new Date(ms),
    old = Math.abs(now - ms) > 320 * 864e5,
    d = LOCALE ? t.toLocaleDateString(LOCALE, { month: 'short', day: 'numeric', ...(old && { year: 'numeric' }) }) : `${MONTHS[t.getMonth()]} ${t.getDate()}${old ? `, ${t.getFullYear()}` : ''}`;
  DAYS.set(d, new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime());
  return d;
}
const dayOf = d => DAYS.get(d) ?? 0;
const monthOf = d => (LOCALE ? new Date(dayOf(d)).toLocaleDateString(LOCALE, { month: 'short' }) : d.slice(0, 3));

/* ---------- the grade ---------- */
const CUTS = [
  [97, 'A+'],
  [93, 'A'],
  [90, 'A-'],
  [87, 'B+'],
  [83, 'B'],
  [80, 'B-'],
  [77, 'C+'],
  [73, 'C'],
  [70, 'C-'],
  [67, 'D+'],
  [63, 'D'],
  [60, 'D-'],
  [-1, 'F'],
];
/** What each letter is worth for the GPA. The student's own, when they changed them in Averages.io (load.js). */
let POINTS = { 'A+': 4, A: 4, 'A-': 3.7, 'B+': 3.3, B: 3, 'B-': 2.7, 'C+': 2.3, C: 2, 'C-': 1.7, 'D+': 1.3, D: 1, 'D-': 0.7, F: 0 };
const round1 = n => Math.round((n + 1e-9) * 10) / 10;
const letterOf = p => CUTS.find(([cut]) => round1(p) >= cut)[1];

/** How much a score counts inside its category: its points, or the same for each when the teacher averages percents.
    Extra credit (out of 0): nothing, so it's never a score you could lose points on. */
const heft = (k, a) => (a.p && k.each ? 1 : a.p);
/** What a score puts into its category, next to heft. Extra credit the way Schoology counts it: its points go on top, or
    as that many percent when the teacher averages percents. */
const adds = (k, a, s) => (a.p ? (s / a.p) * heft(k, a) : k.each ? s / 100 : s);
/** Full marks. Extra credit has none, so it's drawn out of 10, or of more once it's worth more. */
const sizeOf = a => a.p || (a.x = Math.max(a.x || 10, a.s || 0, a.v || 0));
/** The lowest scores of a category, when the teacher drops some. They stay on the page but don't count. */
function droppedOf(k, scoreOf = a => (a.out ? null : a.v)) {
  if (!k.drop) return NONE;
  const list = k.a.filter(a => a.p && scoreOf(a) != null);
  if (list.length <= k.drop) return NONE;
  return new Set(list.sort((a, b) => scoreOf(a) / a.p - scoreOf(b) / b.p).slice(0, k.drop));
}
const NONE = new Set();
/** A category's average from the scores `scoreOf` gives. null: there are none. */
function averageOf(k, scoreOf) {
  const skip = droppedOf(k, scoreOf);
  let got = 0,
    of = 0;
  for (const a of k.a) {
    const s = scoreOf(a);
    if (s == null || skip.has(a)) continue;
    got += adds(k, a, s);
    of += heft(k, a);
  }
  return of ? (got / of) * 100 : null;
}
/** A category's average. real: what's in Schoology. Otherwise with everything you changed. null: nothing graded. */
const average = (k, real) => averageOf(k, real ? a => (a.mine ? null : a.s) : a => (a.out ? null : a.v));
/** A class grade. A category with nothing in it doesn't count, so the others count for more. null: nothing graded. */
function gradeOf(c, real) {
  return gradeFrom(c, k => average(k, real));
}
function gradeFrom(c, averageFor) {
  let sum = 0,
    weight = 0;
  for (const k of c.cats) {
    const v = averageFor(k);
    if (v != null) {
      sum += v * k.w;
      weight += k.w;
    }
  }
  // off: what Schoology shows for the class, less what its scores add up to. Some rules can't be seen from here
  return weight ? Math.max(0, sum / weight + (c.off || 0)) : null;
}
const itemsOf = c => c.cats.flatMap(k => k.a);
const catOf = (c, a) => c.cats.find(k => k.a.includes(a));
const changed = a => !!a.mine || a.out || !!a.open || a.v !== a.s;
const changesIn = c => itemsOf(c).filter(changed).length;
const changesAll = () => CLASSES.reduce((n, c) => n + changesIn(c), 0);
/** The class grade if one score were something else. */
function gradeIf(c, a, v, out = false) {
  const was = [a.v, a.out];
  a.v = v;
  a.out = out;
  const g = gradeOf(c);
  [a.v, a.out] = was;
  return g;
}
/** How far one change moves your grade, counted in the grades you see. null: it isn't changed. */
function effectOf(c, a) {
  if (!changed(a) || (a.mine && a.v == null)) return null;
  const now = gradeOf(c),
    before = a.s == null ? gradeIf(c, a, null) : gradeIf(c, a, a.s);
  return now == null || before == null ? null : round1(round1(now) - round1(before));
}
/** How many points of your grade each score cost you, the most first. All of them together are 100 minus your grade. */
function lostIn(c) {
  const live = c.cats.filter(k => average(k) != null),
    weight = live.reduce((sum, k) => sum + k.w, 0);
  return live
    .flatMap(k => {
      const skip = droppedOf(k),
        counted = k.a.filter(a => a.v != null && !a.out && !skip.has(a)),
        of = counted.reduce((sum, a) => sum + heft(k, a), 0);
      return counted.map(a => ({ a, k, by: ((heft(k, a) - adds(k, a, a.v)) / of) * (k.w / weight) * 100 }));
    })
    .sort((a, b) => b.by - a.by);
}
/** The next letter up and how far it is. null: there isn't one. */
function nextUp(g) {
  const at = CUTS.findIndex(([cut]) => round1(g) >= cut);
  return at > 0 ? { letter: CUTS[at - 1][1], by: round1(CUTS[at - 1][0] - round1(g)) } : null;
}
const gradedClasses = real => CLASSES.map(c => gradeOf(c, real)).filter(g => g != null);
const mean = list => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);
const overall = real => mean(gradedClasses(real));
const gpaPoints = g => POINTS[letterOf(g)];
const gpa = real => mean(gradedClasses(real).map(gpaPoints));
/** The real grade after each day something was graded. */
function gradeDays(c) {
  const list = itemsOf(c)
      .filter(a => a.s != null && a.d)
      .sort((a, b) => dayOf(a.d) - dayOf(b.d)),
    undated = new Set(itemsOf(c).filter(a => a.s != null && !a.d)),
    out = [];
  for (const [n, a] of list.entries()) {
    if (list[n + 1] && list[n + 1].d === a.d) continue;
    const seen = new Set(list.slice(0, n + 1));
    out.push({ d: a.d, t: a.t, g: gradeFrom(c, k => averageOf(k, b => (seen.has(b) || undated.has(b) ? b.s : null))) });
  }
  return out.filter(q => q.g != null); // only extra credit so far: no grade yet
}

/* ---------- reaching a grade ----------
   "Still coming" is everything not graded yet that you haven't filled in yourself (nobody needs extra credit). For each letter: the least you'd need,
   as the same percent on all of it. */
const coming = c => itemsOf(c).filter(a => a.p && realOf(a) == null && !a.out && (a.v == null || a.goal));
const needed = (a, x) => Math.min(a.p, Math.ceil(a.p * x - 1e-9));
function reachOf(c) {
  const open = coming(c),
    was = open.map(a => a.v);
  const at = x => {
    open.forEach(a => {
      a.v = needed(a, x);
    });
    return gradeOf(c) ?? 0;
  };
  const worst = at(0),
    best = at(1);
  const rows = CUTS.slice(0, -1).map(([cut, letter]) => {
    if (round1(worst) >= cut) return { cut, letter, state: 'safe', x: 0 };
    if (round1(best) < cut) return { cut, letter, state: 'no', x: 1 };
    let lo = 0,
      hi = 1000;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      round1(at(m / 1000)) >= cut ? (hi = m) : (lo = m + 1);
    }
    return { cut, letter, state: 'need', x: lo / 1000 };
  });
  open.forEach((a, n) => {
    a.v = was[n];
  });
  return { open, worst, best, rows };
}
/** Puts the scores the target needs on the drawing, or takes them off again. */
function applyGoal(c) {
  const open = coming(c);
  if (c.goal == null || !open.length) {
    c.goal = null;
    open.forEach(a => {
      a.v = null;
      a.goal = false;
    });
    return;
  }
  const row = reachOf(c).rows.find(r => r.cut === c.goal);
  open.forEach(a => {
    a.v = needed(a, row.x);
    a.goal = true;
  });
}
/** The fewest extra scores (with full marks) that would bring a grade back within reach. null: even five more wouldn't. */
function wayBack(c, cut) {
  const open = coming(c),
    was = open.map(a => a.v);
  let best = null;
  open.forEach(a => {
    a.v = a.p;
  });
  for (const k of c.cats)
    for (let n = 1; n <= 5 && n <= (best?.n ?? 5); n++) {
      const more = Array.from({ length: n }, () => ({ s: null, v: usualPoints(k), p: usualPoints(k), mine: true }));
      k.a.push(...more);
      const g = gradeOf(c);
      k.a.splice(-n);
      if (round1(g) >= cut && (!best || n < best.n || g > best.g)) best = { k, n, g };
    }
  open.forEach((a, n) => {
    a.v = was[n];
  });
  return best;
}
/** What a new score in a category is usually out of. */
function usualPoints(k) {
  const seen = new Map();
  k.a.filter(a => !a.mine && a.p).forEach(a => seen.set(a.p, (seen.get(a.p) || 0) + 1));
  return [...seen].sort((a, b) => b[1] - a[1])[0]?.[0] || 10;
}
function addTo(k) {
  // the first name that's free: one in the middle can have been taken out
  const used = new Set(k.a.map(a => a.t)),
    name = n => T('Next in {0}', N(k.n)) + (n > 1 ? ` (${n})` : '');
  let n = 1;
  while (used.has(name(n))) n++;
  const a = ready({ t: name(n), s: null, p: usualPoints(k), d: '', mine: true });
  k.a.unshift(a);
  return a;
}

/* ---------- everything you changed, as text: undo, plans and keeping it through an update all use this ---------- */
const snapshot = () =>
  JSON.stringify(CLASSES.map(c => ({ g: c.goal, k: c.cats.map(k => k.a.filter(changed).map(a => [a.id, a.v, a.out, (a.goal ? 1 : 0) + (a.open ? 2 : 0), a.mine ? [a.t, a.p] : 0])) })));
let EMPTY = ''; // the snapshot with nothing changed (load.js)
function restore(text) {
  JSON.parse(text).forEach((s, x) => {
    const c = CLASSES[x];
    c.goal = s.g;
    s.k.forEach((list, y) => {
      const k = c.cats[y],
        by = new Map(list.map(q => [q[0], q])),
        had = new Map(k.a.map(a => [a.id, a]));
      k.a = k.a.filter(a => !a.mine);
      k.a.forEach(a => {
        const q = by.get(a.id);
        a.v = q ? q[1] : a.s;
        a.out = q ? q[2] : false;
        a.goal = !!(q && q[3] & 1);
        a.open = !!(q && q[3] & 2);
      });
      const mine = list.filter(q => q[4]).map(([id, v, out, goal, [t, p]]) => Object.assign(had.get(id) || { id, s: null, d: '', mine: true }, { t, p, v, out, goal: !!goal }));
      if (k.each) for (const a of mine) a.x = 100; // a point is a percent there
      k.a = [...mine, ...k.a];
      mine.forEach(a => {
        nextId = Math.max(nextId, a.id);
      });
    });
  });
}
/* ---------- words ---------- */
const gpaText = real => (gpa(real) == null ? '–' : gpa(real).toFixed(2));
/** "Period 1, Quarter 2", as much of it as Schoology says. */
const whereOf = c => [c.per && T('Period {0}', c.per), termName()].filter(Boolean).join(', ') || T('Your real grade');
/** "Quarter 2" is one of our own words, so it's always in your language. */
const termName = () => (LOCALE && schoolName(TERM)) || N(TERM);
/** The first of every month between two days, for the scale under a chart. */
function monthsBetween(from, to) {
  const out = [],
    t = new Date(from);
  for (let n = 1; n < 14; n++) {
    const at = new Date(t.getFullYear(), t.getMonth() + n, 1).getTime();
    if (at >= to) break;
    out.push(dayName(at));
  }
  return out;
}
const MINUS = '\u2212',
  ARROW = '\u2192';
const nice = l => l.replace('-', MINUS);
const pct = n => (n == null ? T('No grade') : `${round1(n).toFixed(1)}%`);
const plain = n => String(+(+n).toFixed(2));
const signed = d => {
  const r = round1(Math.abs(d));
  return (r === 0 ? '' : d > 0 ? '+' : MINUS) + r.toFixed(1);
};
/** "an A", "a B". Only English has that little word here. */
const aOr = l => (LOCALE ? '' : /^[AF]/.test(l) ? 'an ' : 'a ') + nice(l);
const whatIfCount = n => count(n, '{0} what-if', '{0} what-ifs');
const esc = s => String(s).replace(/[&<>"']/g, ch => `&#${ch.charCodeAt(0)};`);
/** "12 of 20", or "5 extra points". */
const inPoints = (a, v = a.v) => (a.p ? T('{0} of {1}', plain(v), plain(a.p)) : T(v === 1 ? '{0} extra point' : '{0} extra points', plain(v)));
const whenOf = a => (a.mine ? T('You added this') : !a.d ? T(a.s == null ? 'No due date' : 'Graded') : a.s == null ? T('Due {0}', a.d) : a.d);
