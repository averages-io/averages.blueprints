/* ---------- the graph ----------
   Every score is a column: as wide as it counts, as tall as it is. A category is a block of columns, as wide as its
   weight, oldest score on the left, what's still coming on the right. The black line is the class grade.
   From 50 to 100 each step of the scale is 10%. Everything under 50 shares one step (the axis shows a break), so the
   part where grades really happen gets the room. What's over 100% (extra credit) is a striped cap on top of the column:
   the more of it the taller, but it never gets taller than the room above the line. Work out of 0 is all extra credit:
   striped from top to bottom, and as big as the points it adds.

   How it moves: columns are never placed one by one. Only their widths change, and each one starts where the one
   before it ends, so a block is one solid shape in every frame and every line on it stays level or upright. Everything
   on a graph moves on one clock and stops on whole pixels. The thin lines step out while widths change and come back
   once it's still. */
const INK = '#121212';
const SOFT = '#55554e';
const PAPER = '#ecece6';
const BLUE = '#0041ba';
const DEEP = '#002d82';
const TINT = '#cfdcf6';
const TINT2 = '#a9c1ef';
const RED = '#b8322a';
/** A score with more points than full marks, now or really. */
const isOver = a => !a.out && a.p > 0 && Math.max(a.v ?? 0, a.s ?? 0) > a.p;

let grown = 1; // how much bigger than normal the page is drawn on a big window (site.js)
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const easeOut = t => 1 - (1 - t) ** 3.4;
const easeInOut = t => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

/* Graphs that are moving right now. Nothing runs while everything is still. */
const awake = new Set();
let clock = 0;
function wake(plot) {
  awake.add(plot);
  if (!clock) clock = requestAnimationFrame(tick);
}
function tick(now) {
  clock = 0;
  for (const plot of [...awake]) if (!plot.frame(now)) awake.delete(plot);
  if (awake.size) clock = requestAnimationFrame(tick);
}

class Plot {
  /** mini: the small one on the start page. after: called with every frame that was drawn. */
  constructor(canvas, { mini = false, after = null } = {}) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.mini = mini;
    this.after = after;
    this.blocks = [];
    this.focus = null; // the category that fills the graph
    this.hot = null; // the score (or block) under the pointer
    this.sel = null; // the score that's picked
    this.peek = null; // a grade to hold a line at, for a moment
    this.line = { y: 0, value: 0, real: 0, changed: 0, under: 0, goal: 0, goalOn: 0 };
    this.shift = { x: 0 };
    this.tween = null;
    this.thin = 1;
  }

  /* ---- where things go ---- */

  /** Real screen pixels, so lines stay sharp at any zoom. */
  size(bw, bh, W = this.canvas.clientWidth, H = this.canvas.clientHeight, dpr = (devicePixelRatio || 1) * grown) {
    if (!W || !H) return false;
    // the exact count the browser gives is used when it makes sense. Otherwise the graph would come out soft
    if (!(Math.abs(bw - W * dpr) < 2)) bw = Math.round(W * dpr);
    if (!(Math.abs(bh - H * dpr) < 2)) bh = Math.round(H * dpr);
    if (this.canvas.width !== bw) this.canvas.width = bw;
    if (this.canvas.height !== bh) this.canvas.height = bh;
    this.W = W;
    this.H = H;
    this.d = bw / W;
    this.small = !this.mini && W < 560;
    const side = innerWidth <= 600 ? 16 : 24; // in line with the words above it
    // the small graphs stand next to each other, so if one of them needs room above 100% they all get it
    const above = this.mini && CLASSES.some(c => itemsOf(c).some(isOver)) ? 17 : 8;
    const [left, right, top, bottom] = this.mini ? [side, side, above, 26] : this.small ? [44, 62, 30, 20] : [62, 112, 32, 26];
    this.x0 = this.snap(left);
    this.x1 = this.snap(W - right);
    this.cell = this.snap((H - top - bottom) / 6);
    this.top = this.snap(top);
    this.base = this.top + this.cell * 6;
    this.cap = top - (this.mini ? 3 : 6); // the most that extra credit can stick out
    this.gap = this.snap(this.mini ? 8 : this.small ? 9 : 20);
    this.stroke = this.px(this.mini ? 1.8 : this.small ? 2.2 : 2.7);
    return true;
  }
  snap(v) {
    return Math.round(v * this.d) / this.d;
  }
  /** A thickness in whole screen pixels. */
  px(v) {
    return Math.max(1, Math.round(v * this.d)) / this.d;
  }
  /** Height on the page for a share of full marks (1 = 100%), and back. */
  y(p) {
    if (p > 1) {
      const more = (p - 1) * 10 * this.cell; // how far it would stick out on the same scale
      return this.top - (this.cap * more) / (more + this.cap);
    }
    return p >= 0.5 ? this.top + (1 - p) * 10 * this.cell : this.base - (p / 0.5) * this.cell;
  }
  share(y) {
    const more = Math.min(this.top - y, this.cap * 0.99);
    if (more > 0) return 1 + (this.cap * more) / (this.cap - more) / this.cell / 10;
    const bend = this.base - this.cell;
    return y <= bend ? 1 - (y - this.top) / this.cell / 10 : ((this.base - y) / this.cell) * 0.5;
  }
  at100(share) {
    return this.snap(this.y(Math.max(share, 0)));
  }

  /** Works out where everything belongs for the class as it is now, and lists what has to move to get there.
      live: something is being dragged, so only the numbers ease and the rest is there at once. */
  aim({ morph = false, live = false } = {}) {
    const { c, x0, x1, gap } = this,
      moves = [];
    const move = (o, target, ms, start = 0, end = 1) => {
      const from = {};
      for (const key in target) from[key] = o[key] ?? target[key];
      moves.push({ o, from, target, ms, start, end });
    };
    const skyline = morph ? this.skyline() : null,
      old = morph ? [] : this.blocks;
    const all = c.cats.reduce((sum, k) => sum + k.w, 0),
      room = x1 - x0 - gap * (c.cats.length - 1);
    const now = gradeOf(c),
      real = gradeOf(c, true),
      lineY = this.at100((now ?? 0) / 100);
    let used = 0,
      shift = 0;

    // how wide everything is
    this.blocks = c.cats.map((k, n) => {
      const b = old[n] || { cols: [] },
        start = this.snap(used);
      used += (room * k.w) / all;
      const w = this.focus === n ? x1 - x0 : this.snap(used) - start;
      if (this.focus != null && n < this.focus) shift += w + gap;
      const live = k.a.filter(a => !a.out),
        wide = a => heft(k, a) || (k.each ? 1 : sizeOf(a)),
        points = live.reduce((sum, a) => sum + wide(a), 0),
        slim = live.length ? Math.min(this.mini ? 5 : 13, w / 6) : w / Math.max(1, k.a.length); // a score that's left out. All of them: they share the room
      const left = w - slim * (k.a.length - live.length),
        known = new Map(b.cols.map(q => [q.a.id, q]));
      let at = 0,
        edge = 0;
      const cols = [...k.a].reverse().map(a => {
        at += a.out ? slim : points ? (left * wide(a)) / points : 0;
        const next = this.snap(at),
          q = known.get(a.id) || { a, w: old[n] ? 0 : next - edge, fresh: true };
        known.delete(a.id);
        Object.assign(q, { a, gone: false, to: next - edge });
        edge = next;
        return q;
      });
      if (!k.a.length) {
        const q = b.cols.find(z => z.a.none) || { a: { id: `none${n}`, none: true, p: 1, v: null, s: null }, w, fresh: true };
        known.delete(q.a.id);
        cols.push(Object.assign(q, { gone: false, to: w }));
      }
      // a score that was taken out keeps its place while it closes
      b.cols.forEach((q, i) => {
        if (!known.has(q.a.id)) return;
        let before = i - 1;
        while (before >= 0 && !cols.includes(b.cols[before])) before--;
        cols.splice(before < 0 ? 0 : cols.indexOf(b.cols[before]) + 1, 0, Object.assign(q, { gone: true, to: 0 }));
      });
      const beside = q => {
        // the nearest column that was there before and stays
        const i = cols.indexOf(q);
        for (let far = 1; far < cols.length; far++) for (const z of [cols[i - far], cols[i + far]]) if (z && !z.fresh && !z.gone && !z.a.out && z.a.v != null) return z;
        return null;
      };
      cols.forEach(q => {
        q.beside = (q.fresh && old[n]) || q.gone ? beside(q) : null;
      });
      const thinnest = Math.min(99, ...cols.filter(q => q.to && !q.a.out).map(q => q.to));
      const roomy = cols.filter(q => q.to >= 15).length >= cols.filter(q => q.to && !q.a.out).length * 0.7;
      Object.assign(b, { k, n, cols, w, roomy, moving: cols.some(q => Math.abs(q.w - q.to) > 0.4) });
      move(b, { line: Math.max(this.px(1), Math.min(this.stroke, this.px(thinnest * 0.12))) }, live ? 0 : undefined);
      return b;
    });

    // how tall, and where each number sits
    let x = x0 - shift;
    for (const b of this.blocks) {
      for (const q of b.cols) {
        const a = q.a,
          mid = x + q.to / 2,
          counts = !a.none && !a.out && !q.gone;
        x += q.to;
        let y = counts && a.v != null ? this.at100(a.v / sizeOf(a)) : this.base,
          realY = counts && realOf(a) != null ? this.at100(a.s / sizeOf(a)) : this.base;
        if (q.gone && q.beside && a.v != null) y = realY = this.at100(q.beside.a.v / sizeOf(q.beside.a));
        if (a.v != null) q.made = realOf(a) == null; // all of it is yours: solid blue. A real one that becomes a ? sinks in its own color
        const empty = counts && a.v == null ? 1 : 0,
          text = this.numberFor(a, b.roomy ? q.to : 0, y, realY, lineY, empty);
        if (q.fresh) {
          const from = skyline ? skyline(mid) : q.w ? null : (q.beside?.y ?? null),
            still = !skyline && q.w > 0;
          q.y = a.v == null ? this.base : (from ?? (still ? y : this.base));
          q.real = realOf(a) == null ? this.base : (from ?? (still ? realY : this.base));
          Object.assign(q, { empty: still ? empty : 0, out: a.out ? 1 : 0, ty: text.ty, tz: text.tz, ta: still ? text.ta : 0, sa: still ? text.sa : 0, face: text.face, fresh: false });
          if (from != null && a.v != null) q.ty = text.ty + (from - y);
        }
        if (q.face !== text.face) q.was = q.face;
        q.face = text.face;
        q.inside = !!text.inside;
        // a column that opens gets wide before it gets its height, and one that closes does it the other way round
        const [start, end] = q.beside ? (q.gone ? [0, 0.6] : [0.45, 1]) : [0, 1];
        move(q, { w: q.to }, live ? 0 : undefined);
        move(q, { y, real: realY, empty, out: a.out && !q.gone ? 1 : 0 }, live ? 0 : undefined, start, end);
        move(q, { ty: text.ty, tz: text.tz, ta: text.ta, sa: text.sa }, live ? 150 : undefined);
      }
      x += gap;
    }

    // the lines across
    const L = this.line,
      goal = this.peek ?? c.goal,
      differs = now != null && real != null && round1(now) !== round1(real);
    if (!this.graded && now != null) Object.assign(L, { y: lineY, value: now }); // nothing to count up from
    if (!L.changed && real != null) L.real = this.at100(real / 100);
    if (goal != null) L.cut = goal;
    if (goal != null && !L.goalOn) L.goal = this.at100(goal / 100);
    move(L, { y: lineY, value: now ?? 0, real: real == null ? L.real : this.at100(real / 100), changed: differs ? 1 : 0, under: lineY < (this.small ? 23 : 31) ? 1 : 0 }, live ? 0 : undefined);
    move(L, { goal: goal == null ? L.goal : this.at100(goal / 100), goalOn: goal == null ? 0 : 1 }, live ? 0 : undefined);
    move(this.shift, { x: shift }, live ? 0 : undefined);
    this.graded = now != null;
    return moves;
  }

  /** The number in a column: how big, how wide its letters are and how high it sits. It steps down past the grade line, and
      past the edge between your part and the real part, so there's never a line through it. */
  numberFor(a, w, y, realY, lineY, empty) {
    const [size, face] = w >= 44 ? [clamp(w * 0.4, 17, this.small ? 16 : 21), 'expanded'] : w >= 30 ? [15, 'normal'] : [13, 'condensed'];
    const none = { tz: size, ty: Math.round(y + size + 8), ta: 0, sa: 0, face };
    if (this.mini || a.none || a.out || w < 15) return none;
    if (empty) {
      const ty = this.y(0.75) + size * 0.36;
      return { tz: size, ty: Math.round(lineY > ty - size - 2 && lineY < ty + 5 ? lineY + size + 6 : ty), ta: 1, sa: 0, face };
    }
    const walls = [lineY];
    if (realOf(a) != null && realY - y > 1) walls.push(realY);
    if (y < this.top - 1) walls.push(this.top);
    for (const sub of w >= 44 ? [1, 0] : [0]) {
      const below = sub ? 20 : 4;
      let ty = y + size + 8;
      for (let n = 0; n < 4; n++) {
        const wall = walls.find(v => v > ty - size - 4 && v < ty + below + 2);
        if (wall == null) break;
        ty = wall + size + 8;
      }
      if (ty + below < this.base - 3) return { tz: size, ty: Math.round(ty), ta: 1, sa: sub, face, inside: true };
    }
    // no room inside: it stands on top
    const on = y - 7,
      hit = lineY > on - size - 3 && lineY < on + 4;
    return { tz: size, ty: Math.round(hit ? lineY - 7 : on), ta: 1, sa: 0, face };
  }

  /** The heights on screen right now, so the next class can start from them. */
  skyline() {
    const list = [];
    let x = this.x0 - this.shift.x;
    for (const b of this.blocks) {
      for (const q of b.cols) {
        if (q.w > 0.5) list.push([x, x + q.w, q.empty > 0.5 ? this.y(0.75) : (q.y ?? this.base)]);
        x += q.w;
      }
      x += this.gap;
    }
    return at => {
      let best = this.y(0.75),
        near = Infinity;
      for (const [a, b, y] of list) {
        const far = at < a ? a - at : at > b ? at - b : 0;
        if (far < near) [near, best] = [far, y];
      }
      return best;
    };
  }

  /* ---- moving ---- */

  /** Goes to how the class is now. ms 0: right away. */
  go(ms = 320, ease = easeOut, how = {}) {
    if (!this.W && !this.size()) return;
    if (calm()) ms = 0;
    const moves = this.aim(how);
    for (const m of moves) if ((m.ms ??= ms) === 0 || calm()) Object.assign(m.o, m.target);
    this.tween = { moves: moves.filter(m => m.ms && !calm()), ease, t0: null, ms: Math.max(0, ...moves.map(m => (calm() ? 0 : m.ms))) };
    if (!this.tween.ms) {
      this.land();
      this.draw();
    } else wake(this);
  }
  /** Shows a class. morph: the heights on screen turn into the new ones. */
  show(c, morph = false) {
    this.c = c;
    this.focus = this.hot = this.sel = this.peek = null;
    if (!morph) {
      this.blocks = [];
      this.line.changed = this.line.goalOn = 0;
    }
    this.go(morph ? 420 : 0, easeOut, { morph });
  }
  /** Lets one category fill the graph. null: all of them. */
  zoom(n) {
    this.focus = n;
    this.hot = null;
    this.go(460, easeInOut);
  }
  resize(bw, bh) {
    if (this.size(bw, bh) && this.c) this.go(0);
  }
  /** Draws it again, for a change that only has to do with color. */
  redraw() {
    if (!this.tween && this.W && this.c) this.draw();
  }
  land() {
    for (const m of this.tween.moves) Object.assign(m.o, m.target);
    for (const b of this.blocks) {
      b.cols = b.cols.filter(q => !q.gone);
      for (const q of b.cols) q.was = null;
    }
    this.tween = null;
    this.thin = 1;
  }
  frame(now) {
    const T = this.tween;
    if (!T) return false;
    T.t0 ??= now;
    const p = (this.p = clamp((now - T.t0) / T.ms, 0, 1));
    if (p === 1) this.land();
    else {
      for (const { o, from, target, ms, start, end } of T.moves) {
        const e = T.ease(clamp(((now - T.t0) / ms - start) / (end - start), 0, 1));
        for (const key in target) o[key] = from[key] + (target[key] - from[key]) * e;
      }
      this.thin = clamp(1 - p * 9, 0, 1) + clamp((p - 0.72) / 0.28, 0, 1);
    }
    this.draw();
    return !!this.tween;
  }

  /* ---- drawing ---- */

  draw() {
    const { g, d, W, H, x0, x1 } = this;
    g.setTransform(d, 0, 0, d, 0, 0);
    g.clearRect(0, 0, W, H);
    this.scale();
    let x = x0 - this.shift.x;
    for (const b of this.blocks) {
      b.x = x;
      for (const q of b.cols) {
        q.x = x;
        x += q.w;
      }
      b.right = x;
      x += this.gap;
    }
    const seen = this.blocks.filter(b => b.right > x0 - 4 && b.x < x1 + 4);
    const inside = f => {
      g.save();
      g.beginPath();
      g.rect(x0 - 2, 0, x1 - x0 + 4, H);
      g.clip();
      seen.forEach(f);
      g.restore();
    };
    inside(b => this.block(b));
    this.dashedLines();
    if (!this.mini) inside(b => b.cols.forEach(q => this.number(q, b.line)));
    this.gradeLine();
    inside(b => this.under(b));
    this.after?.(this);
  }
  level(x, y, x2, color, thick = 1) {
    const h = this.px(thick);
    this.g.fillStyle = color;
    this.g.fillRect(x, this.snap(y - h / 2), x2 - x, h);
  }
  upright(x, y, y2, color, thick = 1) {
    const w = this.px(thick);
    this.g.fillStyle = color;
    this.g.fillRect(this.snap(x - w / 2), y, w, y2 - y);
  }
  stroked(points, color, thick, dash = []) {
    const { g } = this;
    g.beginPath();
    points.forEach(([x, y], n) => (n ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.strokeStyle = color;
    g.lineWidth = thick;
    g.setLineDash(dash);
    g.stroke();
    g.setLineDash([]);
  }
  type(size, weight = 800, face = 'expanded') {
    this.g.font = `${weight} ${face} ${size}px Archivo, sans-serif`;
    if ('fontStretch' in this.g) this.g.fontStretch = face;
  }
  faded(alpha, f) {
    if (alpha < 0.01) return;
    const was = this.g.globalAlpha;
    this.g.globalAlpha = was * Math.min(alpha, 1);
    f();
    this.g.globalAlpha = was;
  }

  /** The scale: 100 down to 50, a letter for every step, and a break for everything under it. */
  scale() {
    const { g, mini, small, x0, x1, base } = this,
      axis = x0 - 12,
      gray = mini ? 'rgba(18,18,18,.1)' : 'rgba(18,18,18,.16)';
    for (const p of [1, 0.9, 0.8, 0.7, 0.6]) this.level(mini ? 0 : axis, this.y(p), mini ? this.W : x1 + (small ? 0 : 6), gray);
    if (mini) return;
    const L = this.line,
      covered = y => L.goalOn > 0.3 && Math.abs(y - L.goal) < (small ? 15 : 18);
    const brk = base - this.cell / 2,
      now = this.graded ? letterOf(this.line.value)[0] : '',
      mid = small ? 15 : 27;
    this.upright(axis, this.top - 8, brk - 4, INK);
    this.upright(axis, brk + 4, base, INK);
    for (const o of [-4, 4])
      this.stroked(
        [
          [axis - 5, brk + o + 3],
          [axis + 5, brk + o - 3],
        ],
        INK,
        this.px(1),
      );
    g.textAlign = 'center';
    for (const [l, p] of [
      ['A', 0.95],
      ['B', 0.85],
      ['C', 0.75],
      ['D', 0.65],
      ['F', 0.55],
    ]) {
      if (covered(this.y(p))) continue;
      this.type(small ? 13 : 16);
      g.fillStyle = l === now ? INK : 'rgba(18,18,18,.5)';
      g.fillText(l, mid, this.y(p) + (small ? 5 : 6));
    }
    if (this.cell < 30) return;
    this.type(small ? 11.5 : 12.5, 500, small ? 'condensed' : 'semi-condensed');
    g.fillStyle = SOFT;
    for (const p of [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0]) if (!covered(this.y(p))) g.fillText(String(Math.round(p * 100)), mid, this.y(p) + 4);
  }

  block(b) {
    const { g, base } = this,
      cols = b.cols.filter(q => q.w > 0.05);
    if (!cols.length) return;
    const lit = q => this.hot === q.a || this.sel === q.a || this.hot === b;

    // What's really there, then what you made of it. Each color is one piece, so there are no seams between columns.
    const paint = (color, list) => {
      if (!list.length) return;
      g.beginPath();
      for (const [x, y, w, h] of list) g.rect(x, y, w, h);
      g.fillStyle = color;
      g.fill();
    };
    const real = [],
      realLit = [],
      mine = [],
      mineLit = [];
    for (const q of cols) {
      const low = Math.max(q.y, q.real),
        known = realOf(q.a) != null,
        from = known ? q.real : base;
      if (!known && !q.made) {
        if (base - q.y > 0.1) real.push([q.x, q.y, q.w, base - q.y]);
        continue;
      }
      if (known && base - low > 0.1) (lit(q) ? realLit : real).push([q.x, low, q.w, base - low]);
      if (from - q.y > 0.1) (lit(q) ? mineLit : mine).push([q.x, q.y, q.w, from - q.y]);
    }
    paint(TINT, real);
    paint(TINT2, realLit);
    paint(BLUE, mine);
    paint(DEEP, mineLit);
    for (const [n, q] of cols.entries()) {
      if (realOf(q.a) != null && q.y - q.real > 0.8) this.lost(q);
      if (this.top - q.y > 0.5) this.extra(q);
      else if (!q.a.p && base - q.y > 0.5) this.extra(q, base);
      if (q.w > 3) this.faded(q.empty, () => this.slot(q, lit(q), cols[n - 1]));
      if (q.w > 2) this.faded(q.out, () => this.leftOut(q, lit(q)));
      if (q.a.none)
        this.stroked(
          [
            [q.x, base - 1],
            [q.x + q.w, base - 1],
          ],
          SOFT,
          1.5,
          [5, 4],
        );
    }
    this.faded(b.moving ? this.thin : 1, () => this.dividers(cols));

    // one heavy line around each run of columns
    let run = [];
    const close = () => {
      if (run.length) this.outline(run, b.line);
      run = [];
    };
    for (const q of cols) {
      if (!q.a.none && base - q.y > 0.6) run.push(q);
      else {
        close();
        if (q.a.v === 0 && !q.a.out) {
          g.fillStyle = BLUE;
          g.fillRect(q.x, base - b.line, q.w, b.line);
        }
      }
    }
    close();

    const picked = cols.find(q => q.a === this.sel || q.a === this.hot);
    if (picked && !picked.a.out && !this.mini) this.handle(picked);
  }
  /** What's over 100%: striped, with the 100% line under it. The other way than the red stripes, so they can't be mixed up.
      top: where the stripes end, the bottom of the graph for work that's all extra. */
  extra(q, top = this.top) {
    const { g } = this,
      x = q.x + q.w,
      gap = this.mini ? 4 : 6;
    // white on what's yours, blue on what's real
    const yours = realOf(q.a) == null || q.y < q.real - 0.3,
      edge = !yours ? q.y : realOf(q.a) == null ? top : Math.min(q.real, top);
    for (const [from, to, color] of [
      [q.y, edge, 'rgba(255,255,255,.6)'],
      [edge, top, 'rgba(0,65,186,.6)'],
    ]) {
      if (to - from < 0.3) continue;
      g.save();
      g.beginPath();
      g.rect(q.x, from, q.w, to - from);
      g.clip();
      g.beginPath();
      for (let s = Math.floor((q.x - top) / gap) * gap; s < x - q.y + gap; s += gap) {
        g.moveTo(s + q.y, q.y);
        g.lineTo(s + top, top);
      }
      g.strokeStyle = color;
      g.lineWidth = 1;
      g.stroke();
      g.restore();
    }
    if (top === this.top) this.level(q.x, top, x, edge === top ? '#fff' : BLUE, this.mini ? 1 : 1.4);
  }
  /** Points you gave up: struck out in red. */
  lost(q) {
    const { g } = this,
      x = q.x + q.w,
      h = q.y - q.real;
    g.save();
    g.beginPath();
    g.rect(q.x, q.real, q.w, h);
    g.clip();
    g.beginPath();
    for (let s = Math.floor((q.x + q.real) / 7) * 7; s < x + q.y + 7; s += 7) {
      g.moveTo(s - q.real, q.real);
      g.lineTo(s - q.y, q.y);
    }
    g.strokeStyle = 'rgba(184,50,42,.5)';
    g.lineWidth = 1;
    g.stroke();
    g.restore();
    this.stroked(
      [
        [q.x + 0.75, q.y],
        [q.x + 0.75, q.real + 0.75],
        [x - 0.75, q.real + 0.75],
        [x - 0.75, q.y],
      ],
      RED,
      1.5,
      [5, 4],
    );
  }
  /** Not graded yet: an empty slot. Where the column before it already draws a line, it doesn't draw a second one. */
  slot(q, on, before) {
    const s = this.mini ? 1.2 : 1.6,
      h = s / 2,
      { g, top, base } = this,
      joined = !!before && before.empty > 0.5,
      left = joined ? q.x - h : q.x + h,
      right = q.x + q.w - h,
      from = joined ? top + h : before ? clamp(before.y, top + h, base - h) : base - h;
    if (on) {
      g.fillStyle = 'rgba(0,65,186,.1)';
      g.fillRect(q.x, top, q.w, base - top);
    }
    this.stroked(
      [
        [left, from],
        [left, top + h],
        [right, top + h],
        [right, base - h],
        [left, base - h],
      ],
      BLUE,
      s,
      [5, 4],
    );
  }
  /** Left out: it doesn't count, so it's only a sliver of what it was. */
  leftOut(q, on) {
    const score = q.a.s ?? q.a.v,
      y = score == null ? this.top : this.at100(score / sizeOf(q.a)),
      x = q.x + q.w,
      c = on ? INK : 'rgba(18,18,18,.55)',
      mid = q.x + q.w / 2;
    this.stroked(
      [
        [q.x + 1.5, this.base],
        [q.x + 1.5, y + 0.5],
        [x - 1.5, y + 0.5],
        [x - 1.5, this.base],
      ],
      c,
      1,
      [3, 3],
    );
    if (this.mini || q.w < 11) return;
    const m = clamp(y + 12, this.base - 12, this.base - 9);
    for (const s of [-1, 1])
      this.stroked(
        [
          [mid - 3, m - 3 * s],
          [mid + 3, m + 3 * s],
        ],
        c,
        1.5,
      );
  }
  dividers(cols) {
    const { g, base } = this,
      w = this.px(1),
      solid = q => realOf(q.a) == null && q.a.v != null;
    for (let n = 1; n < cols.length; n++) {
      const a = cols[n - 1],
        q = cols[n],
        y = Math.max(a.y, q.y),
        both = solid(a) && solid(q);
      if (base - y < 1 || Math.min(a.w, q.w) < 3.2) continue;
      g.fillStyle = both ? 'rgba(255,255,255,.55)' : 'rgba(0,65,186,.4)';
      g.fillRect(this.snap(q.x), y, w, base - y);
    }
  }
  /** Stays inside the shape, so it's sharp on any screen and never spills over the block next to it. */
  outline(run, thick) {
    const { g, base } = this,
      h = thick / 2,
      first = run[0],
      last = run[run.length - 1],
      end = last.x + last.w - h;
    let y = first.y;
    g.beginPath();
    g.moveTo(first.x + h, base - h);
    g.lineTo(first.x + h, y + h);
    for (const q of run) {
      const step = q.y - y;
      if (Math.abs(step) < 0.05) continue;
      const x = q.x + (step < 0 ? h : -h);
      g.lineTo(x, y + h);
      g.lineTo(x, (y = q.y) + h);
    }
    g.lineTo(end, y + h);
    g.lineTo(end, base - h);
    g.closePath();
    g.lineJoin = 'miter';
    g.strokeStyle = BLUE;
    g.lineWidth = thick;
    g.stroke();
  }
  /** The score that's picked, or under the pointer: a black edge and something to grab. */
  handle(q) {
    const { g, base, top } = this,
      y = q.empty > 0.5 ? top : q.y;
    if (q.a === this.sel) {
      const s = this.px(2);
      g.strokeStyle = INK;
      g.lineWidth = s;
      g.strokeRect(q.x + s / 2, y + s / 2, Math.max(q.w - s, 0.1), Math.max(base - y - s, 0.1));
    }
    if (q.w < 8 || (q.empty > 0.5 && q.a !== this.sel)) return;
    const w = clamp(q.w - 8, 6, 26),
      x = q.x + (q.w - w) / 2;
    g.beginPath();
    g.roundRect ? g.roundRect(x, y - 3, w, 7, 3.5) : g.rect(x, y - 3, w, 7);
    g.fillStyle = INK;
    g.fill();
    g.strokeStyle = PAPER;
    g.lineWidth = 1.5;
    g.stroke();
  }
  /** "+2" on what's over 100%, when there's room for it. */
  more(q, line) {
    const { g, top } = this,
      a = q.a,
      tall = top - q.y;
    if (a.v == null || !a.p || !(a.v > a.p) || !(q.ta > 0.01) || tall < 15) return;
    const text = `+${plain(+(a.v - a.p).toFixed(2))}`,
      yours = realOf(a) == null || (q.y < q.real - 0.3 && q.real > top - tall / 2),
      lit = this.hot === a || this.sel === a;
    this.type(12.5, 800, 'normal');
    const w = g.measureText(text).width + 6,
      mid = q.x + q.w / 2,
      y = top - (tall - line) / 2 + 4.5;
    // not when the grade line goes through it
    if (w > q.w - 2 * line - 2 || (this.graded && this.line.y > y - 13 && this.line.y < y + 4)) return;
    this.faded(q.ta, () => {
      g.fillStyle = yours ? (lit ? DEEP : BLUE) : lit ? TINT2 : TINT;
      g.fillRect(mid - w / 2, y - 11, w, 13);
      g.fillStyle = yours ? '#fff' : DEEP;
      g.textAlign = 'center';
      g.fillText(text, mid, y);
    });
  }
  number(q, line) {
    this.more(q, line);
    const room = q.w - 2 * line - 1;
    if (!(q.ta > 0.01) || q.w < 9) return;
    const y = q.inside ? Math.max(q.ty, q.y + q.tz + 8) : q.ty;
    if (y > this.base - 2 && q.inside) return;
    const { g } = this,
      a = q.a,
      empty = a.v == null,
      text = empty ? '?' : `${a.p ? '' : '+'}${plain(a.v)}`,
      mid = q.x + q.w / 2,
      on = y < q.y + 2 && !empty && !(realOf(a) != null && q.real < q.y - 1 && y < q.real);
    // squeezed into another width of type: the old one fades out, the new one fades in
    const swap = q.was && this.tween ? Math.abs(1 - 2 * this.p) : 1,
      face = q.was && this.tween && this.p < 0.5 ? q.was : q.face;
    this.type(q.tz, 800, face);
    let w = g.measureText(text).width;
    if (w > room && face !== 'condensed') {
      this.type(q.tz, 800, 'condensed');
      w = g.measureText(text).width;
    }
    if (w > room && face !== 'extra-condensed') {
      this.type(q.tz, 800, 'extra-condensed');
      w = g.measureText(text).width;
    }
    const lit = this.hot === a || this.sel === a,
      struck = on && realOf(a) != null && q.y - q.real > 1,
      solid = !empty && !on && (realOf(a) == null || y - q.tz * 0.36 < q.real);
    const ground = empty || on ? PAPER : solid ? (lit ? DEEP : BLUE) : lit ? TINT2 : TINT;
    g.textAlign = 'center';
    this.faded(q.ta * swap * clamp((room - w + 2) / 2, 0, 1), () => {
      this.words(text, mid, y, q.tz, ground, empty ? BLUE : solid ? '#fff' : INK, struck || (!a.p && !empty));
      if (empty) return;
      this.faded(q.sa, () => {
        this.type(12.5, 500, 'normal');
        this.words(a.p ? T('of {0}', plain(a.p)) : T('extra'), mid, y + 16, 12.5, ground, solid ? '#fff' : SOFT, !a.p);
      });
    });
  }
  /** Text that whatever is behind it makes way for: a dashed line, or the red lines of points you gave up. */
  words(text, x, y, size, ground, color, always) {
    const { g, line: L } = this,
      top = y - size * 0.76,
      near = v => v > top - 2 && v < y + 3;
    if (always || (L.changed > 0.01 && near(L.real)) || (L.goalOn > 0.01 && near(L.goal))) {
      const w = g.measureText(text).width + 6;
      g.fillStyle = ground;
      g.fillRect(x - w / 2, top - 2, w, size * 0.76 + 5);
    }
    g.fillStyle = color;
    g.fillText(text, x, y);
  }

  /** The grade you're after, and the real one while yours is a what-if. */
  dashedLines() {
    if (!this.graded || this.mini) return;
    const { g, x0, x1, small, W } = this,
      L = this.line,
      x = x0 - 12;
    this.faded(L.changed * clamp((Math.abs(L.real - L.y) - 3) / 3, 0, 1), () => {
      this.stroked(
        [
          [x, L.real],
          [W, L.real],
        ],
        'rgba(18,18,18,.65)',
        1.2,
        [4, 4],
      );
      const h = small ? 22 : 30,
        top = L.y - h * (1 - L.under),
        room = L.real < top - 3 || L.real - 17 > top + 2 * h;
      if (small || !room || L.real < 17) return;
      this.type(13, 500, 'normal');
      g.fillStyle = SOFT;
      g.textAlign = 'right';
      g.fillText(T('Real {0}', pct(gradeOf(this.c, true))), W - 10, L.real - 5);
    });
    this.faded(L.goalOn, () => {
      this.faded(clamp((Math.abs(L.goal - L.y) - 5) / 5, 0, 1), () =>
        this.stroked(
          [
            [x, L.goal],
            [x1 + (small ? 0 : 6), L.goal],
          ],
          BLUE,
          2,
          [8, 5],
        ),
      );
      const text = nice(letterOf(L.cut)),
        h = small ? 20 : 24;
      this.type(small ? 12.5 : 14);
      const w = Math.ceil(g.measureText(text).width) + (small ? 10 : 16),
        y = clamp(L.goal - h / 2, 0, this.base);
      g.fillStyle = BLUE;
      g.fillRect(x - w, y, w, h);
      g.fillStyle = '#fff';
      g.textAlign = 'center';
      g.fillText(text, x - w / 2, y + h / 2 + (small ? 4.5 : 5));
    });
  }
  gradeLine() {
    if (!this.graded) return;
    const { g, W, small } = this,
      L = this.line;
    if (this.mini) return this.level(0, L.y, W, INK, 1.6);
    this.level(this.x0 - 12, L.y, W, INK, small ? 2 : 2.6);
    // its flag stands on the line, or hangs from it when the line is near the top
    const h = small ? 22 : 30,
      size = small ? 13 : 17,
      still = v => (this.tween ? v : this.snap(v));
    const flag = (text, y, color) => {
      this.type(size, 800, small ? 'normal' : 'expanded');
      const w = Math.ceil(g.measureText(text).width) + (small ? 12 : 20);
      g.fillStyle = color;
      g.fillRect(W - w, still(y), w, h);
      g.fillStyle = '#fff';
      g.textAlign = 'center';
      g.fillText(text, W - w / 2, still(y) + h / 2 + size * 0.36);
    };
    flag(pct(L.value), L.y - h * (1 - L.under), INK);
    this.faded(L.changed, () => {
      const by = round1(L.value) - round1(gradeOf(this.c, true));
      flag(signed(by), L.y + h * L.under, by < 0 ? RED : BLUE);
    });
  }
  /** Under a block: how wide it is. On the small graphs, its name. */
  under(b) {
    const { g, base } = this,
      left = Math.max(b.x, this.x0),
      right = Math.min(b.right, this.x1),
      w = right - left;
    if (w < 4) return;
    if (!this.mini) {
      const y = base + 14;
      this.level(left, y, right, INK);
      this.upright(left + this.px(1) / 2, y - 5, y + 5, INK);
      this.upright(right - this.px(1) / 2, y - 5, y + 5, INK);
      return;
    }
    let text = N(b.k.n);
    for (const face of ['normal', 'semi-condensed', 'condensed', 'extra-condensed']) {
      this.type(13, 500, face);
      if (g.measureText(text).width <= w) break;
    }
    while (text.length > 2 && g.measureText(text).width > w + 1) text = `${text.replace(/…$/, '').slice(0, -1).trimEnd()}…`;
    g.fillStyle = SOFT;
    g.textAlign = 'left';
    g.fillText(text, left, base + 18);
  }

  /* ---- pointing at it ---- */

  /** What's under a point: a column, or the whole block when its columns are too thin to aim at. exact: always a column. */
  at(x, y, finger = false, exact = false) {
    if (y < this.top - 26 || y > this.base + 4 || x < this.x0 || x > this.x1) return null;
    for (const b of this.blocks) {
      if (x < b.x || x >= b.right) continue;
      if (!exact && this.focus == null && this.crowded(b, finger)) return { b };
      const q = b.cols.find(z => x >= z.x && x < z.x + z.w && !z.gone);
      return q && !q.a.none ? { b, q } : null;
    }
    return null;
  }
  crowded(b, finger = false) {
    const live = b.cols.filter(q => !q.a.out && !q.gone);
    return live.length > 5 && b.w / live.length < (finger ? 24 : 13);
  }
  col(a) {
    for (const b of this.blocks) for (const q of b.cols) if (q.a === a) return q;
    return null;
  }
}
