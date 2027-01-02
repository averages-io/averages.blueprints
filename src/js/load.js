/* ---------- your real grades ----------
   first.js already asked for them. Here the answer becomes CLASSES, with your what-ifs from last time put back. */
const { APP } = window.BP;
let loadedAt = 0; // when the grades on the page were asked for
const STALE = 5 * 60 * 1000;
/** Work that was due this long ago and still has no score isn't "still coming up" anymore. */
const GIVEN_UP = 21 * 864e5;

/** The API's answer as CLASSES (averages.api src/blueprints.ts says what's in it). */
function takeIn(answer, now = Date.now()) {
  DAYS.clear();
  TERM = answer.term || '';
  if (answer.points) POINTS = answer.points;
  const slugs = new Set();
  const list = answer.classes.map(c => {
    const cats = c.cats
      .filter(k => k.w > 0)
      .map(k => ({
        n: k.n,
        w: k.w,
        each: !!k.each,
        drop: k.drop || 0,
        a: k.a
          // out of 0 is extra credit: there once you got some
          .filter(a => (a.p > 0 ? a.s != null || (a.at && a.at > now - GIVEN_UP) : a.p === 0 && a.s > 0))
          .sort((a, b) => (b.s == null) - (a.s == null) || b.at - a.at)
          .map(a => ready({ key: a.id, t: a.t, s: a.s, p: a.p, d: dayName(a.at, now), ...(k.each && !a.p ? { x: 100 } : {}) })),
      }));
    const slug = slugFor(c.n, slugs),
      out = { id: c.id, n: c.n, per: c.per, slug, goal: null, off: 0, cats },
      worked = gradeOf(out, true);
    // Schoology's own number wins. Whatever makes it differ from the scores is kept as one step up or down
    if (c.pct != null && worked != null && Math.abs(c.pct - worked) >= 0.05) out.off = c.pct - worked;
    return out;
  });
  CLASSES.splice(0, CLASSES.length, ...list);
  EMPTY = snapshot();
  loadedAt = now;
}
/** "Algebra 2" is /algebra-2. Two classes with the same name: the second is /algebra-2-2. */
function slugFor(name, used) {
  const plainName =
    name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'class';
  let slug = plainName;
  for (let n = 2; used.has(slug); n++) slug = `${plainName}-${n}`;
  used.add(slug);
  return slug;
}
const slugOf = c => c.slug;

/** Looks for new grades without touching what you're doing. Your what-ifs stay on the scores they're on. */
async function lookAgain() {
  if (loadedAt === 0 || Date.now() - loadedAt < STALE || drag || stage.busy) return;
  loadedAt = Date.now(); // one at a time
  const answer = await window.BP.grades();
  if (answer.error) return void (needsPass(answer.error) && renew());
  if (drag || stage.busy || site.hidden) return;
  const mine = pack(snapshot()),
    plans = ui.plans.map(p => ({ ...p, s: pack(p.s) })),
    open = ui.c?.id,
    sel = ui.sel?.key;
  takeIn(answer);
  ui.plans = plans.map(p => ({ ...p, s: unpack(p.s) }));
  restore(unpack(mine));
  past = [];
  future = [];
  nameAll();
  const c = CLASSES.find(q => q.id === open);
  if (open && !c) return goTo(null);
  if (!c) return showHome();
  ui.c = c;
  ui.sel = itemsOf(c).find(a => sel && a.key === sel) || null;
  plot.c = c;
  plot.blocks = [];
  refresh({ ms: 0 });
}
const comeBack = () => lookAgain();
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && lookAgain());

/** The key ran out or was turned off: Averages.io gives a new pass, or asks again. */
const needsPass = error => error === 'expired' || error === 'not_allowed';
function renew() {
  keep(true);
  window.BP.write('bp_key', '');
  // sent for a pass twice within a minute and it still doesn't work: say so, instead of going back and forth forever
  const [first, tries] = window.BP.read('bp_tries').split(' ').map(Number),
    lately = Date.now() - first < 60000;
  if (lately && tries >= 2) return false;
  window.BP.write('bp_tries', lately ? `${first} ${tries + 1}` : `${Date.now()} 1`);
  location.replace(`${APP}/auth/blueprints${ui.c ? `?class=${encodeURIComponent(ui.c.id)}` : ''}`);
  return true;
}
/** Where in Averages.io you came from. */
const backTo = () => window.BP.read('bp_back') || '/grades';
