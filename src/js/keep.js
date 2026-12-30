/* ---------- what you tried, kept on this computer ----------
   Your what-ifs and plans are saved in this browser and never sent anywhere. They're saved by Schoology's own ids, so
   they're still on the right scores after new grades come in. What makes them go away: turning Blueprints off in
   Averages.io, someone else opening it on this computer, or four months without opening it. */
const SAVED = 'blueprints';
const KEEP_FOR = 120 * 864e5;
let whose = null; // { student, since }: whose what-ifs these are, and since when Blueprints is allowed
let saving = 0;

/** A snapshot with Schoology's ids instead of this visit's. */
function pack(text) {
  return JSON.parse(text).map((s, x) => {
    const c = CLASSES[x];
    return {
      id: c.id,
      g: s.g,
      a: s.k.flatMap((list, y) =>
        list.map(([id, v, out, bits, mine]) => {
          const a = c.cats[y].a.find(q => q.id === id);
          return { k: c.cats[y].n, id: mine ? `mine${id}` : keyOf.get(id), s: mine ? null : (a?.s ?? null), v, out, bits, mine };
        }),
      ),
    };
  });
}
const keyOf = { get: id => CLASSES.flatMap(itemsOf).find(a => a.id === id)?.key };
const minted = new Map(); // a score you added keeps one id for the whole visit, in every plan it's in
/** The other way. What was tried on a score that has changed since, or is gone, is left out. */
function unpack(saved) {
  const text = JSON.stringify(
    CLASSES.map(c => {
      const was = saved.find(q => q.id === c.id);
      return {
        g: was?.g ?? null,
        k: c.cats.map(k =>
          (was?.a || [])
            .filter(q => q.k === k.n)
            .map(q => {
              if (q.mine) {
                if (!minted.has(q.id)) minted.set(q.id, ++nextId);
                return [minted.get(q.id), q.v, q.out, q.bits, q.mine];
              }
              const a = k.a.find(z => z.key === q.id);
              return a && (a.s ?? null) === q.s ? [a.id, q.v, q.out, q.bits, 0] : null;
            })
            .filter(Boolean),
        ),
      };
    }),
  );
  // read in and written out again, so the same what-ifs always come out as the same text
  const now = snapshot();
  restore(text);
  CLASSES.forEach(applyGoal);
  const clean = snapshot();
  restore(now);
  return clean;
}

/** Saves it a moment after the last change. now: right away, the page is about to go. */
function keep(now) {
  clearTimeout(saving);
  if (!whose) return;
  if (!now) return void (saving = setTimeout(() => keep(true), 400));
  try {
    const nothing = snapshot() === EMPTY && !ui.plans.length;
    if (nothing) localStorage.removeItem(SAVED);
    else localStorage.setItem(SAVED, JSON.stringify({ ...whose, day: Date.now(), now: pack(snapshot()), plan: ui.plan, plans: ui.plans.map(p => ({ ...p, s: pack(p.s) })) }));
  } catch {
    /* storage is off or full: it lasts until the page is closed */
  }
}
addEventListener('pagehide', () => keep(true));

/** Puts back what this student had, once the classes are in. */
function bringBack(answer) {
  whose = { student: answer.student, since: answer.since };
  try {
    const had = JSON.parse(localStorage.getItem(SAVED) || 'null');
    if (!had) return;
    if (had.student !== whose.student || had.since !== whose.since || !(Date.now() - had.day < KEEP_FOR)) return void localStorage.removeItem(SAVED);
    ui.plans = had.plans.map(p => ({ id: +p.id, name: String(p.name), s: unpack(p.s), n: +p.n, gpa: String(p.gpa) }));
    ui.plan = +had.plan || ui.plans.length;
    restore(unpack(had.now));
  } catch {
    ui.plans = [];
    restore(EMPTY);
    try {
      localStorage.removeItem(SAVED); // it can't be read
    } catch {
      /* the browser keeps nothing for this site: start without it */
    }
  }
}
