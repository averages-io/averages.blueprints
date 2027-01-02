/* ---------- small helpers ---------- */
const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const icon = name => `<svg class="i" aria-hidden="true"><use href="#b-${name}"/></svg>`;
/** Fills an element again, only if there's something new, and keeps the keyboard where it was. */
function fill(el, html) {
  if (el.filled === html) return;
  el.filled = html;
  const on = document.activeElement,
    key = el.contains(on) && on.dataset.key;
  el.innerHTML = html;
  if (key) el.querySelector(`[data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
}

/** The same for a list, one line at a time: only the lines that changed are drawn again. */
function fillRows(el, lines) {
  const on = document.activeElement,
    key = el.contains(on) && on.dataset.key;
  while (el.children.length > lines.length) el.lastElementChild.remove();
  lines.forEach((html, n) => fill(el.children[n] || el.appendChild(document.createElement('li')), html));
  if (key && !el.contains(document.activeElement)) el.querySelector(`[data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
}

/** How long a name is to look at: a Chinese character is about two letters wide. */
const longOf = s => s.length + (s.match(/[\u3400-\u9fff]/g) || []).length;
/** The words in site.html, which are in the page before the list is. */
function dress(el) {
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const n = walk.currentNode,
      en = n.data.trim();
    if (WORDS[en] != null) n.data = n.data.replace(en, () => T(en)); // the space in front stays
  }
  for (const q of $$('[aria-label], [title]', el)) for (const a of ['aria-label', 'title']) if (q.hasAttribute(a)) q.setAttribute(a, T(q.getAttribute(a)));
}

/* ---------- what you're looking at ---------- */
const site = $('#site'),
  view = $('#view');
const ui = {
  c: null, // the class that's open. null: all of them
  sel: null, // the score that's picked
  why: null, // a lined-out grade you asked about
  low: false, // every grade on the ladder, not just the top eight
  find: '', // what you're searching for
  open: new Set(), // categories with every score showing
  plans: [],
  plan: 0, // for naming the next one
};
let plot = null; // the big graph
let minis = []; // the small ones: { c, plot }
let past = [],
  future = [],
  lastKey = null,
  lastTime = 0;

/* A graph is a picture: words drawn before their font is there would stay wrong. So the font comes first, and anything that
   was drawn too early is drawn again. */
const lettering = Promise.race([document.fonts.load('800 20px Archivo'), new Promise(done => setTimeout(done, 3000))])
  .catch(() => {})
  .then(() => [plot, ...minis.map(m => m.plot)].forEach(p => p?.redraw()));

/* On a window bigger than a laptop's the whole page grows with it, a little slower than the window does. It's limited by
   the height too, so a wide, low window doesn't push the graph off the screen. Up to a laptop's size nothing changes. */
function fitWindow() {
  const room = Math.min(innerWidth / 1440, innerHeight / 700);
  grown = Math.round((1 + Math.max(0, Math.min(room, 4) - 1) * 0.75) * 100) / 100;
  site.style.setProperty('--z', grown);
}
fitWindow();
addEventListener('resize', fitWindow);
/** Where a pointer is on an element, in the page's own measure. */
const spotOn = (el, e) => {
  const box = el.getBoundingClientRect();
  return [(e.clientX - box.left) / grown, (e.clientY - box.top) / grown];
};

const sizes = new ResizeObserver(list => {
  for (const { target, devicePixelContentBoxSize: box } of list) {
    const p = target === plot?.canvas ? plot : minis.find(m => m.plot.canvas === target)?.plot;
    if (!p || !target.clientWidth) continue;
    const bw = box?.[0].inlineSize,
      bh = box?.[0].blockSize;
    if (p.W === target.clientWidth && p.H === target.clientHeight && (!bw || (bw === target.width && bh === target.height))) continue;
    p.resize(bw, bh);
  }
  if (ui.c) {
    settleSide();
    drawFar();
  } else drawHow();
});
function watch(canvas) {
  try {
    sizes.observe(canvas, { box: 'device-pixel-content-box' });
  } catch {
    sizes.observe(canvas);
  }
}

/* ---------- changing things ----------
   Every change goes through here: it can be taken back, and the page follows. The target you picked under Reach a grade
   lets go when you change, add or take out a score yourself (offTarget).
   key: changes with the same key right after each other are one step back, not ten. live: more of it is on the way. */
function change(f, { key = null, ms, live } = {}) {
  const before = snapshot(),
    now = performance.now();
  f();
  if (ui.c) {
    // a lined-out grade you asked about that can be reached now: show what it takes
    if (ui.why != null && reachOf(ui.c).rows.find(r => r.cut === ui.why).state !== 'no') [ui.c.goal, ui.why] = [ui.why, null];
    applyGoal(ui.c);
  }
  if (snapshot() !== before) {
    if (!key || key !== lastKey || now - lastTime > 1200) past.push(before);
    future.length = 0;
    lastKey = key;
    lastTime = now;
  }
  refresh({ ms, live });
}
function step(from, to) {
  if (!from.length) return;
  to.push(snapshot());
  restore(from.pop());
  lastKey = ui.why = null;
  refresh();
}
/** Before a score is changed by hand: the target lets go, and what it filled in goes back to a "?". Undo brings it back. */
function offTarget() {
  ui.c.goal = ui.why = null;
}
const undo = () => step(past, future),
  redo = () => step(future, past);
function startOver() {
  const before = snapshot();
  ui.why = null;
  if (ui.c) {
    ui.c.goal = null;
    for (const k of ui.c.cats) {
      k.a = k.a.filter(a => !a.mine);
      for (const a of k.a) Object.assign(a, { v: a.s, out: false, goal: false, open: false });
    }
  } else restore(EMPTY);
  past.push(before);
  future.length = 0;
  lastKey = null;
  refresh();
  speak(T('Back to your real grades. Undo brings your what-ifs back.'));
}

/** Brings the page up to date. live: a column is being pulled, so what's further down waits until it's let go. */
function refresh({ live = false, ms } = {}) {
  if (!live) keep();
  drawTools();
  drawNav();
  if (!ui.c) return updateHome();
  if (ui.sel) ui.sel = itemsOf(ui.c).find(a => a.id === ui.sel.id) || null;
  plot.sel = ui.sel;
  // the score under the pointer can be gone: one you added, and took back
  if (plot.hot && !plot.hot.cols && !itemsOf(ui.c).includes(plot.hot)) plot.hot = null;
  if (live) plot.go(0, easeOut, { live });
  else plot.go(ms);
  drawHead();
  drawDock();
  drawReach();
  if (live) return catAverages();
  drawCats();
  drawLost();
  drawFar();
  drawList();
}

/* ---------- the top ---------- */
function drawTools() {
  $('[data-undo]').disabled = !past.length;
  $('[data-redo]').disabled = !future.length;
  $('[data-plans] b').textContent = ui.plans.length || '';
  $('[data-plans] b').hidden = !ui.plans.length;
}
function drawNav() {
  const nav = $('#bp-nav'),
    was = (real, now) => (real !== now ? `<s>${real}</s>` : '') + now,
    at = nav.scrollLeft;
  const letter = (c, real) => {
    const g = gradeOf(c, real);
    return g == null ? '–' : nice(letterOf(g));
  };
  fill(
    nav,
    `<button data-home data-key="n-all" ${ui.c ? '' : 'aria-current="page"'}>${T('All classes')}</button>` +
      CLASSES.map(c => `<button data-class="${c.id}" data-key="n-${c.id}" ${ui.c === c ? 'aria-current="page"' : ''}><span>${esc(N(c.n))}</span><b>${was(letter(c, true), letter(c))}</b></button>`).join(
        '',
      ) +
      `<div><span>GPA</span><b>${was(gpaText(true), gpaText())}</b></div>`,
  );
  nav.classList.toggle('many', CLASSES.length > 6);
  nav.scrollLeft = at;
}
/** On a narrow screen the strip slides so the class you're in is in sight. */
function showInNav() {
  const nav = $('#bp-nav'),
    on = $('[aria-current]', nav);
  nav.scrollLeft = on.offsetLeft - (nav.clientWidth - on.offsetWidth) / 2;
}

/** The big letter on the right, and what stands next to it. */
function gradeHTML(g, real, extra) {
  const other = g != null && real != null && round1(g) !== round1(real);
  return `<div class="bp-grade${other ? ' if' : ''}"><div><b>${pct(g)}</b><span>${other ? T('Really {0}, {1}', aOr(letterOf(real)), pct(real)) : extra}</span></div>${g == null ? '' : `<strong>${nice(letterOf(g))}</strong>`}</div>`;
}
const whatIfs = n => (n ? `<b>${whatIfCount(n)}</b> <button class="bp-link" data-over data-key="over">${T('Start over')}</button>` : '');
const upFrom = g => {
  const next = g == null ? null : nextUp(g);
  return g == null ? T('Nothing counts right now') : next ? T('{0} from {1}', next.by.toFixed(1), aOr(next.letter)) : T('As high as it goes');
};

/* ---------- all classes ---------- */
function showHome() {
  ui.c = ui.sel = ui.why = null;
  plot = null;
  sizes.disconnect();
  view.innerHTML = `<div class="bp-head" id="bp-head"></div>
    <div class="bp-classes">${CLASSES.map(c => `<button class="bp-class" data-class="${c.id}"><span class="a"></span><canvas></canvas></button>`).join('')}<section class="bp-class how"><h2>${T('How to read these')}</h2><div id="bp-how"></div></section></div>${foot()}`;
  minis = CLASSES.map(c => {
    const box = $(`.bp-class[data-class="${c.id}"]`, view),
      p = new Plot($('canvas', box), { mini: true });
    p.size();
    p.show(c);
    watch(p.canvas);
    const light = on => () => {
      p.lit = on;
      p.redraw();
    };
    box.addEventListener('pointerenter', light(true));
    box.addEventListener('pointerleave', light(false));
    return { c, box, plot: p };
  });
  updateHome(true);
  drawHow();
  drawTools();
  drawNav();
}
function updateHome(first) {
  const n = changesAll(),
    g = overall(),
    real = overall(true);
  fill(
    $('#bp-head'),
    `<div><h1>${esc(termName() || T('Your classes'))}</h1><p>${whatIfs(n) || T('Open a class and try things out. Nothing here changes a real grade.')}</p></div>${gradeHTML(g, real, T('overall'))}`,
  );
  for (const { c, box, plot: p } of minis) {
    const now = gradeOf(c),
      was = gradeOf(c, true),
      n = changesIn(c),
      other = round1(now ?? 0) !== round1(was ?? 0);
    box.classList.toggle('if', other);
    $('.a', box).innerHTML =
      `<h2 style="--n:${longOf(N(c.n))}">${esc(N(c.n))}</h2><strong>${now == null ? '' : nice(letterOf(now))}</strong><span><b>${pct(now)}</b>, ${n ? whatIfCount(n) + (other ? `, ${T('really {0}', pct(was))}` : '') : upFrom(now).replace(/^As /, 'as ')}</span>`;
    if (!first) p.go();
  }
}
/** The last cell of the start page: what's what. Drawn to fit, so the words stay the same size. */
function drawHow() {
  const box = $('#bp-how'),
    full = box?.clientWidth;
  if (!full) return;
  // in a big cell the drawing gets bigger too, as far as there's height for it
  const k = clamp(Math.min(full / 430, (minis[0]?.plot.H || 176) / 176), 1, 1.8),
    W = Math.round(full / k);
  const tight = W < 390,
    H = 176,
    top = 26,
    base = 146,
    line = 60,
    a = 30,
    wide = Math.min(240, W * 0.34),
    b = a + wide,
    c = tight ? b : b + Math.min(64, W * 0.13),
    d = c + 48,
    e = d + 50;
  const rect = (x, y, w, css) => `<path d="M${x} ${y}h${w}V${base}h${-w}z" ${css}/>`,
    word = (x, y, text, css = '') => `<text x="${x}" y="${y}" ${css}>${text}</text>`;
  const rules = [top, line - 4, line + 26, line + 56].map(y => `<path d="M0 ${y + 0.5}H${W}" stroke="#12121220"/>`).join('');
  box.innerHTML = `<svg width="${full}" height="${Math.round(H * k)}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMinYMin" role="img" aria-label="${T('Every column is a score. The wider it is the more it counts, the taller it is the better it went. The black line is your grade. Solid blue is a what-if, dashed is not graded yet.')}">${rules}
    ${rect(a, 42, wide, 'fill="#cfdcf6"')}${tight ? '' : rect(b, 72, c - b, 'fill="#cfdcf6"')}<path d="M${a} ${base}V42H${b}${tight ? '' : `V72H${c}`}V${base}z" fill="none" stroke="#0041ba" stroke-width="2.5"/>${tight ? '' : `<path d="M${b} 72V${base}" stroke="#0041ba" stroke-opacity=".4"/>`}
    ${rect(c, 34, 48, 'fill="#0041ba"')}${rect(d + 1.5, 27, 47, 'fill="none" stroke="#0041ba" stroke-width="1.5" stroke-dasharray="5 4"')}
    <path d="M0 ${line}H${W}" stroke="#121212" stroke-width="2"/>
    <path d="M${a + 0.5} 159.5H${b - 0.5}M${a + 0.5} 154v11M${b - 0.5} 154v11M12.500 43V${base}M7 43.500h11M7 ${base - 0.5}h11" stroke="#121212"/>
    ${word(a + 9, 86, T('Taller:'))}${word(a + 9, 104, T('better'))}${word(a + 9, 122, T('score'))}${word(b + 9, 165, T('Wider: counts more'))}
    ${word(W, line - 9, T('Your grade'), `text-anchor="end"${W < 330 ? ' style="font-size:14px;font-stretch:75%"' : ''}`)}
    <g text-anchor="middle"><g fill="#fff">${word(c + 24, 86, T('What'))}${word(c + 24, 104, T('if'))}</g><g fill="#0041ba">${word(d + 25, 86, T('Not'))}${word(d + 25, 104, T('yet'))}</g></g></svg>`;
}

/* ---------- one class ---------- */
function showClass(c) {
  const stay = !!ui.c && !!plot;
  Object.assign(ui, { c, sel: null, why: null, low: false, find: '' });
  ui.open.clear();
  if (stay) plot.hot = null; // the pointer can still be on a score of the class before (the browser's Back)
  if (!stay) {
    minis = [];
    sizes.disconnect();
    view.innerHTML = `<div class="bp-sheet">
      <section class="bp-main" aria-label="${T('Your scores')}">
        <div class="bp-head" id="bp-head"></div>
        <div class="bp-graph" id="bp-graph"><canvas tabindex="0" role="application" aria-roledescription="graph"></canvas><div class="bp-grip" hidden></div><div class="bp-tip" hidden></div></div>
        <div class="bp-cats" id="bp-cats"></div>
        <div class="bp-dock" id="bp-dock"></div>
      </section>
      <aside class="bp-side" aria-label="${T('Reach a grade')}"><div class="bp-stick" id="bp-reach"><h2>${T('Reach a grade')}</h2><h3>${T('Still coming up')}</h3><ul class="bp-more" id="bp-more"></ul><p class="bp-ask" id="bp-ask"></p><ol class="bp-ladder" id="bp-ladder"></ol><button class="bp-link" id="bp-low" data-low>${T('Show lower grades')}</button><p class="bp-tail" id="bp-tail">${T('Lined-out grades can’t be reached with what’s coming up. Press one to see what would help.')}</p></div></aside>
      <div class="bp-rest-of-it">
        <div class="bp-two">
          <section><h2>${T('Where your points went')}</h2><div id="bp-lost"></div></section>
          <section><h2>${esc(T('{0} so far', termName() || T('Your grade')))}</h2><p id="bp-far-say"></p><div class="bp-far" id="bp-far"></div></section>
        </div>
        <section id="bp-list" aria-label="${T('Every score')}"></section>
      </div>
    </div>${foot(true)}`;
    plot = new Plot($('#bp-graph canvas'), { after: followGraph });
    wireGraph();
    plot.size();
    watch(plot.canvas);
    sizes.observe($('.bp-side'));
  }
  plot.canvas.setAttribute('aria-label', T('{0}, one column for every score. Left and right pick a score, up and down change it.', N(c.n)));
  drawCats();
  plot.show(c, stay);
  drawTools();
  drawNav();
  drawHead();
  drawDock();
  drawReach();
  drawLost();
  drawFar();
  drawList();
}
function drawHead() {
  const c = ui.c,
    g = gradeOf(c);
  fill($('#bp-head'), `<div><h1 style="--n:${longOf(N(c.n))};--word:${Math.max(...N(c.n).split(/[\s-]+/).map(longOf))}">${esc(N(c.n))}</h1><p>${whatIfs(changesIn(c)) || esc(whereOf(c))}</p></div>${gradeHTML(g, gradeOf(c, true), upFrom(g))}`);
}

/** The names under the blocks. Click one and it fills the graph. When they don't fit, they're a list. */
function drawCats() {
  const c = ui.c,
    box = $('#bp-cats'),
    focus = plot.focus,
    list = !plot.W || plot.small || c.cats.some(k => ((plot.x1 - plot.x0 - 60) * k.w) / c.cats.reduce((s, q) => s + q.w, 0) < 108);
  box.classList.toggle('list', list);
  fill(
    box,
    c.cats
      .map((k, n) => {
        return `<button class="bp-cat" data-zoom="${n}" data-key="z${n}" aria-pressed="${focus === n}" ${list && focus != null && focus !== n ? 'hidden' : ''}><b><i>${esc(N(k.n))}</i>${focus === n ? '' : icon('wide')}</b><span>${T('{0}% of your grade', k.w)}</span><span class="av">${averageText(k)}</span></button>`;
      })
      .join('') + (focus == null ? '' : `<button class="bp-all" data-zoom="" data-key="zall">${icon('narrow')}${T('Show everything')}</button>`),
  );
  followGraph(plot);
}
const averageText = k => (average(k) != null ? T('{0} average', pct(average(k))) : T(k.a.some(a => a.out) ? 'Nothing counted' : 'Nothing graded yet'));
const catAverages = () => $$('#bp-cats .av').forEach((el, n) => (el.textContent = averageText(ui.c.cats[n])));
/** Runs with every frame of the graph: the names stay under their blocks. */
function followGraph(p) {
  const box = $('#bp-cats');
  if (!box || p !== plot || !p.W) return;
  if (!box.classList.contains('list'))
    $$('.bp-cat', box).forEach((el, n) => {
      const b = p.blocks[n];
      if (!b || b.right == null) return;
      const left = Math.max(b.x, p.x0),
        width = Math.min(b.right, p.x1) - left;
      el.style.visibility = width < 24 ? 'hidden' : '';
      el.style.transform = `translateX(${left}px)`;
      el.style.width = `${Math.max(width, 0)}px`;
    });
  placeTip();
}
function zoomTo(n) {
  if (ui.sel && n != null && !ui.c.cats[n].a.includes(ui.sel)) pick(null);
  hover(null);
  plot.zoom(n);
  drawCats();
  drawDock();
}

/* ---------- pulling columns ---------- */
let drag = null; // { a, from, top, moved, before }
let touch = matchMedia('(pointer: coarse)').matches;
const stepOf = a => (sizeOf(a) <= 20 ? 0.5 : 1);

let shift = false; // held down: a click turns a score into a ?, or back
/** What the pointer is over: { b, q } from the graph, or null. */
function hover(hit) {
  const on = hit ? (hit.q ? hit.q.a : hit.b) : null,
    box = $('#bp-graph');
  if (!box) return;
  box.dataset.on = !hit ? '' : !hit.q ? 'open' : shift ? 'ask' : hit.q.a.out ? 'pick' : 'pull';
  if (plot.hot === on) return;
  plot.hot = on;
  plot.redraw();
  placeTip();
}
function pick(a, { quiet = false } = {}) {
  if (ui.sel === a) return;
  ui.sel = plot.sel = a;
  plot.redraw();
  drawDock();
  placeTip();
  $$('.bp-row').forEach(el => el.classList.toggle('on', !!a && +el.dataset.id === a.id));
  if (a && !quiet) speak(`${N(a.t)}, ${about(a)}`);
}
/** Picks a score from further down the page and brings the graph back into view. */
function pickFrom(id) {
  const a = itemsOf(ui.c).find(q => q.id === id);
  if (!a) return;
  const n = ui.c.cats.indexOf(catOf(ui.c, a));
  if (plot.focus != null && plot.focus !== n) zoomTo(null);
  pick(a);
  const top = $('.bp-main').offsetTop - $('#bp-nav').offsetHeight;
  if (site.scrollTop > top + 40) site.scrollTo({ top: Math.max(0, top), behavior: calm() ? 'auto' : 'smooth' });
}
function grab(e, a) {
  if (a.out) return;
  drag = { a, from: e.clientY / grown, top: a.v == null ? null : plot.y(a.v / sizeOf(a)), most: Math.max(sizeOf(a), a.v ?? 0, a.s ?? 0), moved: false, before: snapshot() };
  e.currentTarget.setPointerCapture(e.pointerId);
}
function pull(e) {
  const { a } = drag;
  if (!drag.moved) {
    if (Math.abs(e.clientY / grown - drag.from) < 4) return;
    drag.moved = true;
    drag.from = e.clientY / grown; // starts from here, so the column doesn't jump
    past.push(drag.before);
    future.length = 0;
    lastKey = null;
    ui.sel = a;
    offTarget();
  }
  const y = drag.top == null ? spotOn(plot.canvas, e)[1] : drag.top + e.clientY / grown - drag.from,
    by = stepOf(a);
  // extra credit you already have can be pulled back up to, but not past
  const v = clamp(Math.round((Math.max(plot.share(y), 0) * sizeOf(a)) / by) * by, 0, drag.most);
  if (v === a.v) return;
  a.v = v;
  a.goal = a.open = false;
  applyGoal(ui.c);
  refresh({ live: true });
}
function letGo() {
  if (!drag) return false;
  const { a, moved, before } = drag;
  drag = null;
  if (!moved) return false;
  if (snapshot() === before) past.pop();
  refresh();
  speak(T('{0}. Your grade: {1}', `${N(a.t)}, ${about(a)}`, pct(gradeOf(ui.c))));
  return true;
}
let shiftKeys = null;
function wireGraph() {
  const { canvas } = plot,
    grip = $('.bp-grip');
  let pulled = false,
    over = null; // where the mouse is, so holding Shift works without moving it
  const spot = e => spotOn(canvas, e);
  canvas.addEventListener('pointerdown', e => {
    touch = e.pointerType === 'touch';
    pulled = false;
    if (touch || e.button || e.shiftKey) return;
    const hit = plot.at(...spot(e));
    if (hit?.q) grab(e, hit.q.a);
  });
  canvas.addEventListener('pointermove', e => {
    if (drag) pull(e);
    else if (e.pointerType !== 'touch') {
      over = spot(e);
      look(e.shiftKey);
    }
  });
  const look = held => {
    const was = shift;
    shift = held;
    if (over) hover(plot.at(...over, false, held));
    if (was !== held) placeTip();
  };
  if (shiftKeys) for (const type of ['keydown', 'keyup']) removeEventListener(type, shiftKeys);
  shiftKeys = e => e.key === 'Shift' && !drag && plot?.canvas === canvas && look(e.type === 'keydown');
  for (const type of ['keydown', 'keyup']) addEventListener(type, shiftKeys);
  canvas.addEventListener('mousedown', e => e.shiftKey && e.preventDefault()); // Shift+click would select words on the page
  canvas.addEventListener('pointerleave', () => {
    over = null;
    if (!drag) hover(null);
  });
  for (const type of ['pointerup', 'pointercancel']) {
    canvas.addEventListener(type, () => (pulled = letGo()));
    grip.addEventListener(type, letGo);
  }
  canvas.addEventListener('click', e => {
    if (pulled) return;
    const hit = plot.at(...spot(e), touch, e.shiftKey);
    if (e.shiftKey) {
      const a = hit?.q?.a;
      if (a && (a.open || a.v != null || a.out)) makeOpen(a);
      return placeTip();
    }
    if (hit && !hit.q) return zoomTo(hit.b.n);
    pick(hit ? hit.q.a : null);
    if (hit && !touch) focusScore();
  });
  // with a finger you pick a column first. Then it can be pulled, and everywhere else still scrolls the page
  grip.addEventListener('pointerdown', e => ui.sel && grab(e, ui.sel));
  grip.addEventListener('pointermove', e => drag && pull(e));
  canvas.addEventListener('keydown', e => {
    const list = inView(),
      at = list.indexOf(ui.sel),
      k = e.key;
    if (k === 'ArrowRight' || k === 'ArrowLeft') pick(list[clamp(at < 0 ? (k === 'ArrowRight' ? 0 : list.length - 1) : at + (k === 'ArrowRight' ? 1 : -1), 0, list.length - 1)]);
    else if (k === 'Home' || k === 'End') pick(list[k === 'Home' ? 0 : list.length - 1]);
    else if ((k === 'ArrowUp' || k === 'ArrowDown') && ui.sel) stepBy((k === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 5 : 1));
    else if (k === '?' && ui.sel) ui.sel.open || ui.sel.v != null ? makeOpen(ui.sel) : 0;
    else if (k === 'Enter' && ui.sel) focusScore();
    else if (k === 'Escape' && (ui.sel || plot.focus != null)) ui.sel ? pick(null) : zoomTo(null);
    else return;
    e.preventDefault();
  });
}
/** The scores on the graph, from left to right. */
const inView = () =>
  plot.blocks
    .filter(b => plot.focus == null || plot.focus === b.n)
    .flatMap(b => b.cols.filter(q => !q.gone).map(q => q.a)) // not one that was just taken out and is still closing
    .filter(a => !a.none);
function focusScore() {
  const box = $('#bp-score');
  box?.focus({ preventScroll: true });
  box?.select();
}
/** Name and score, above the column under the pointer. */
function placeTip() {
  const tip = $('.bp-tip'),
    grip = $('.bp-grip');
  if (!tip || !plot?.W) return;
  const a = drag?.moved ? drag.a : plot.hot,
    q = a && !a.cols ? plot.col(a) : null,
    b = a?.cols ? a : null;
  const picked = ui.sel && !ui.sel.out && plot.col(ui.sel),
    still = !plot.tween;
  grip.hidden = !(picked && touch && still);
  if (!grip.hidden) {
    const w = Math.max(picked.w, 44);
    Object.assign(grip.style, {
      left: `${picked.x + picked.w / 2 - w / 2}px`,
      width: `${w}px`,
      top: `${Math.max(0, (picked.a.v == null ? plot.top : picked.y) - 26)}px`,
      bottom: `${plot.H - plot.base}px`,
    });
  }
  if (!q && !b) return void (tip.hidden = true);
  tip.hidden = false;
  tip.innerHTML = q
    ? `<b>${esc(N(a.t))}</b><span>${shift && !drag ? (a.open && !a.goal ? T('Click to put {0} back', plain(a.s)) : T(a.v == null && !a.out ? 'Already a ?' : 'Click to make it a ?')) : about(a)}</span>`
    : `<b>${esc(N(b.k.n))}</b><span>${count(b.k.a.length, '{0} score. Click to look closer.', '{0} scores. Click to look closer.')}</span>`;
  const x = q ? q.x + q.w / 2 : (b.x + b.right) / 2,
    top = q ? (q.empty > 0.5 || a.v == null ? plot.top : Math.min(q.y, q.real)) : Math.min(...b.cols.map(z => z.y));
  const w = tip.offsetWidth,
    h = tip.offsetHeight;
  tip.style.transform = `translate(${Math.round(clamp(x - w / 2, 8, plot.W - w - 8))}px, ${Math.round(top - h - 10)}px)`;
}
/** A score in words. */
function about(a) {
  if (a.out) return a.s == null ? T('Left out') : T('Left out. It was {0}', inPoints(a, a.s));
  if (a.open) return T('{0}. Real score: {1}', a.goal ? T('{0}. What you’d need', inPoints(a)) : T('You made this a ?'), plain(a.s));
  if (!a.p && a.v == null) return T('Extra credit. Type the points you’d get');
  if (a.v == null) return a.mine ? T('Not taken yet, out of {0}', plain(a.p)) : a.d ? T('Not graded yet, due {0}', a.d) : T('Not graded yet');
  const score = a.p ? `${inPoints(a)}, ${Math.round((a.v / a.p) * 100)}%` : inPoints(a);
  if (a.goal) return T('{0}. What you’d need', score);
  return a.s != null && a.v !== a.s
    ? T('{0}. Real score: {1}', score, plain(a.s))
    : droppedOf(catOf(ui.c, a)).has(a)
      ? T('{0}. Dropped, so it doesn’t count', score)
      : a.s != null && a.d
        ? `${score}, ${a.d}`
        : score;
}

/* ---------- the score you picked ---------- */
function setScore(a, v, live = false) {
  change(
    () => {
      offTarget();
      a.v = v;
      a.goal = a.out = a.open = false;
    },
    { key: `s${a.id}`, ms: 200, live },
  );
  speak(T('{0}. Your grade: {1}', v == null ? T('Empty') : inPoints(a, v), pct(gradeOf(ui.c))));
}
function stepBy(n) {
  const a = ui.sel;
  if (a.out) return;
  setScore(a, clamp((a.v ?? Math.round(a.p * 0.8)) + n, 0, Math.max(mostOf(a.p), a.v ?? 0, a.s ?? 0)));
}
/** The most a score can be, typed or with + : half as much again as full marks, so extra credit fits. */
const mostOf = p => (p ? p * 1.5 : 1000);
/** What an emptied box means: 0 for work that has a grade, nothing yet for work that hasn't. */
const emptied = a => (a.s == null ? null : 0);
/** "45", "45/50" or "90%". For extra credit (p is 0) only points. undefined: not a score. null: empty. */
function readScore(text, p) {
  const t = text.trim().replace(',', '.');
  if (!t) return null;
  if (/^\?+$/.test(t)) return '?';
  const m = /^(\d*\.?\d+)\s*(%|\/\s*\d+)?$/.exec(t);
  if (!m || (!p && m[2] === '%')) return undefined;
  return Math.min(+(m[2] === '%' ? (m[1] * p) / 100 : +m[1]).toFixed(2), mostOf(p));
}
function drawDock() {
  const dock = $('#bp-dock'),
    a = ui.sel;
  dock.classList.toggle('on', !!a);
  if (!a) {
    const over = itemsOf(ui.c).some(a => isOver(a) || (!a.p && a.v > 0 && !a.out)),
      kind = `-${touch}${over}`;
    if (dock.dataset.for === kind) return;
    dock.dataset.for = kind;
    dock.filled = null; // so picking the same score again fills it in again
    dock.innerHTML = `<p class="bp-hint">${icon('pull')}${T(touch ? 'Tap a column to change its score.' : 'Pull a column, click it to type, or Shift+click to make it a ?.')}</p><ul class="bp-key${over ? ' four' : ''}" aria-label="${T('Colors')}"><li>${T('Real')}</li><li class="m">${T('What if')}</li>${over ? `<li class="e">${T('Extra credit')}</li>` : ''}<li class="x">${T('Points you gave up')}</li><li class="q">${T('Not graded yet')}</li></ul>`;
    return;
  }
  const k = catOf(ui.c, a),
    form = `${a.id}${a.out}`;
  if (dock.dataset.for !== form) {
    dock.dataset.for = form;
    fill(
      dock,
      `<div class="bp-ed" role="group" aria-label="${esc(N(a.t))}">
        <div class="bp-two-b"><button data-near="-1" data-key="prev" aria-label="${T('The score before this one')}">${icon('left')}</button><button data-near="1" data-key="next" aria-label="${T('The next score')}">${icon('right')}</button></div>
        <div class="bp-what"><b>${esc(N(a.t))}</b><span>${esc(N(k.n))}, ${a.mine ? T('you added this') : a.s == null && a.d ? T('due {0}', a.d) : whenOf(a)}</span></div>
        <div class="bp-num">${
          a.out
            ? `<span>${a.s == null ? '' : `${inPoints(a, a.s)}, `}${T('not counted')}</span>`
            : `<button data-by="-1" data-key="less" aria-label="${T('One point less')}">${icon('minus')}</button><input id="bp-score" data-key="score" inputmode="decimal" autocomplete="off" aria-label="${T('Score')}" placeholder="?"><button data-by="1" data-key="more" aria-label="${T('One point more')}">${icon('plus')}</button>${a.mine ? `<label>${T('of')}<input id="bp-of" data-key="of" inputmode="numeric" autocomplete="off" aria-label="${T('Out of how many points')}" value="${plain(a.p)}"></label>` : `<span>${T('of {0}', plain(a.p))}</span>`}`
        }</div>
        <div class="bp-fx"></div>
        <div class="bp-do"><button class="bp-btn" data-ask data-key="ask">${T('Make it ?')}</button>${a.mine ? '' : `<button class="bp-btn" data-back data-key="back"></button>`}<button class="bp-btn" data-out data-key="out">${T(a.mine ? 'Take it out' : a.out ? 'Count it again' : 'Leave it out')}</button></div>
        <button class="bp-x" data-close data-key="close" aria-label="${T('Close')}">${icon('x')}</button>
      </div>`,
    );
  }
  const list = inView(),
    at = list.indexOf(a),
    by = effectOf(ui.c, a),
    box = $('#bp-score'),
    of = $('#bp-of'),
    back = $('[data-back]', dock);
  $('[data-near="-1"]', dock).disabled = at <= 0;
  $('[data-near="1"]', dock).disabled = at < 0 || at === list.length - 1;
  // while you type, the box stays the way you left it: empty too, on the way to another score
  if (box && (document.activeElement !== box || (readScore(box.value, a.p) ?? emptied(a)) !== a.v)) box.value = a.v == null ? '' : plain(a.v);
  if (of && (!of.value.trim() || Math.round(+of.value) !== a.p)) of.value = plain(a.p);
  // the percent when it's what it is (or what you'd need), and what it does to your grade when you changed it
  const share = a.v == null ? '–' : a.p ? `${Math.round((a.v / a.p) * 100)}%` : `+${plain(a.v)}`,
    plainOne = by == null || a.goal;
  const label = T(a.goal ? 'what you’d need' : by != null ? 'on your grade' : !a.p ? 'extra credit' : a.v != null ? 'your real score' : a.mine ? 'not taken yet' : 'not graded yet');
  $('.bp-fx', dock).innerHTML = `<b class="${plainOne || !by ? 'same' : by < 0 ? 'down' : ''}">${plainOne ? share : signed(by)}</b><span>${label}</span>`;
  if (back) {
    back.hidden = a.s == null;
    turnOff(back, a.out || (a.v === a.s && !a.open));
    back.textContent = T('Back to {0}', plain(a.s ?? 0));
  }
  turnOff($('[data-ask]', dock), a.out || a.v == null);
}
/** Grays a button out instead of hiding it, so the ones next to it stay put. The keyboard's place moves to the last one. */
function turnOff(button, off) {
  if (off && document.activeElement === button) $('[data-out]', button.parentNode).focus({ preventScroll: true });
  button.disabled = off;
}

/* ---------- reach a grade ---------- */
function drawReach() {
  const c = ui.c,
    R = reachOf(c),
    g = gradeOf(c),
    real = letterOf(gradeOf(c, true) ?? 0),
    n = R.open.length,
    set = itemsOf(c).filter(a => a.p && a.s == null && !a.out && a.v != null && !a.goal);
  const more = c.cats.map((k, i) => {
    const left = k.a.filter(a => a.p && realOf(a) == null && !a.out),
      names = left.filter(a => !a.mine).map(a => N(a.t));
    return `<span>${esc(N(k.n))}${names.length ? `<small>${esc(names.join(', '))}</small>` : ''}</span><div class="bp-count"><button data-less="${i}" data-key="l${i}" aria-label="${esc(T('One less in {0}', N(k.n)))}" ${left.some(a => a.mine || a.open) ? '' : 'disabled'}>${icon('minus')}</button><b>${left.length}</b><button data-more="${i}" data-key="m${i}" aria-label="${esc(T('One more in {0}', N(k.n)))}">${icon('plus')}</button></div>`;
  });
  const ask =
    n === 1
      ? T('What you’d need on {0}:', `<b>${esc(N(R.open[0].t))}</b>`)
      : n
        ? R.open.some(a => a.open)
          ? T('What you’d need on {0}:', `<b>${n === 2 ? T('both') : T('each of these {0}', n)}</b>`)
          : T('What you’d need on <b>each of the {0}</b> still coming up:', n)
        : set.length
          ? T('You filled in everything that’s coming up yourself. <span>Empty one to see what you’d need on it.</span>')
          : g == null
            ? T('You left everything out, so there’s no grade. <span>Count a score again and this fills back in.</span>')
            : T('Nothing left to grade, so {0} it is. <span>Is more coming up? Add it above.</span>', aOr(letterOf(g)));
  // everything under the first safe one is safe too
  const firstSafe = R.rows.findIndex(r => r.state === 'safe'),
    rows = g == null && !n ? [] : firstSafe < 0 ? R.rows : R.rows.slice(0, firstSafe + 1);
  const cut = ui.low || rows.length <= 9 || rows.findIndex(r => r.cut === c.goal) >= 8 ? rows.length : 8;
  const rung = r => {
    const name = `<strong>${r.letter[0]}${r.letter[1] ? `<sup>${nice(r.letter[1])}</sup>` : ''}${r.letter === real ? `<em>${T('now')}</em>` : ''}</strong>`;
    if (r.state === 'safe') return `<div class="bp-rung safe">${name}<b>${T(n ? (r.letter === 'D-' ? 'Safe, even with zeros' : 'or better, even with zeros') : 'Yours')}</b></div>`;
    const on = c.goal === r.cut || ui.why === r.cut,
      no = r.state === 'no';
    const score = no ? T('can’t reach') : n === 1 ? `${needed(R.open[0], r.x)}/${plain(R.open[0].p)}` : `${Math.ceil(r.x * 100 - 1e-9)}%`;
    return `<button class="bp-rung${no ? ' no' : ''}${on ? ' on' : ''}" data-cut="${r.cut}" data-key="c${r.cut}" aria-pressed="${on}" aria-label="${aOr(r.letter)}, ${no ? T('can’t be reached') : T('you’d need {0}', score)}">${name}${no ? '' : `<span class="bar"><i style="width:${(n === 1 ? needed(R.open[0], r.x) / R.open[0].p : r.x) * 100}%"></i></span>`}<b>${score}</b></button>${on ? why(c, R, r) : ''}`;
  };
  fillRows($('#bp-more'), more);
  fill($('#bp-ask'), ask);
  fillRows($('#bp-ladder'), rows.slice(0, cut).map(rung));
  $('#bp-low').hidden = cut >= rows.length;
  $('#bp-tail').hidden = !rows.some(r => r.state === 'no') || !!$('.bp-rung.on');
  settleSide();
}
/** Under the grade you picked: every score it takes, or why it's out of reach. */
function why(c, R, r) {
  if (r.state === 'need') {
    // a lot of the same that you added is one line
    const same = a => (a.mine ? R.open.filter(q => q.mine && q.p === a.p && catOf(c, q) === catOf(c, a)) : [a]),
      lines = R.open.map(a => {
        const all = same(a),
          many = all.length > 3;
        if (many && all[0] !== a) return '';
        return `<li><span>${esc(many ? T('{0} you added in {1}', all.length, N(catOf(c, a).n)) : N(a.t))}</span><b>${T(many ? '{0} of {1} each' : '{0} of {1}', plain(needed(a, r.x)), plain(a.p))}</b></li>`;
      });
    return `<div class="bp-why"><ul>${lines.join('')}</ul></div>`;
  }
  const way = wayBack(c, r.cut),
    best = `${pct(R.best)}, ${aOr(letterOf(R.best))}`;
  const first = R.open.length ? T(R.open.length === 1 ? 'With full marks on it you’d get {0}.' : 'With full marks on all of them you’d get {0}.', best) : T('Your grade is {0}.', best);
  if (!way) return `<div class="bp-why"><p>${first}</p><p>${T('Not even five more perfect scores would get you there.')}</p></div>`;
  return `<div class="bp-why"><p>${first}</p><p>${T(way.n === 1 ? 'One more in {1} could bring {2} back.' : '{0} more in {1} could bring {2} back.', way.n, esc(N(way.k.n)), aOr(r.letter))}</p><button class="bp-btn blue" data-bring="${c.cats.indexOf(way.k)}" data-n="${way.n}" data-for="${r.cut}">${T(way.n === 1 ? 'Add one to {1}' : 'Add {0} to {1}', way.n, esc(N(way.k.n)))}</button></div>`;
}
/** Keeps the panel in sight while the page scrolls, as long as it fits. */
function settleSide() {
  const el = $('#bp-reach');
  if (el && !drag) el.style.top = `${Math.min($('#bp-nav').offsetHeight, site.clientHeight - el.offsetHeight)}px`;
}
function aimFor(cut) {
  const c = ui.c,
    row = reachOf(c).rows.find(r => r.cut === cut);
  if (row.state === 'no' && c.goal !== cut) {
    ui.why = ui.why === cut ? null : cut;
    change(() => (c.goal = null));
    return speak(ui.why ? T('{0} can’t be reached', aOr(row.letter)) : '');
  }
  ui.why = null;
  change(() => (c.goal = c.goal === cut ? null : cut));
  speak(c.goal ? T('Showing what you’d need for {0}', aOr(row.letter)) : T('Cleared'));
}

/* ---------- where your points went, and the quarter so far ---------- */
function drawLost() {
  const every = lostIn(ui.c),
    list = every.filter(q => q.by > 0.0001),
    extra = -every.filter(q => q.by < -0.0001).reduce((sum, q) => sum + q.by, 0), // what extra credit gave back
    top = list.slice(0, 5),
    rest = list.slice(5),
    all = 100 - (gradeOf(ui.c) ?? 100);
  if (!list.length) return fill($('#bp-lost'), `<p>${T(gradeOf(ui.c) == null ? 'Nothing counts right now.' : 'Nowhere. You have every point there is.')}</p>`);
  const shown = top.map(q => round1(q.by)),
    left = extra ? round1(rest.reduce((sum, q) => sum + q.by, 0)) : round1(round1(all) - shown.reduce((a, b) => a + b, 0)),
    most = Math.max(top[0].by, left),
    bar = by => `<i style="width:${Math.max(2, (by / most) * 100)}%"></i>`;
  fill(
    $('#bp-lost'),
    `<p>${round1(all) > 0 ? T('The {0} between you and 100%.', round1(all).toFixed(1)) + (round1(extra) > 0 ? ` ${T('Extra credit gave {0} back.', round1(extra).toFixed(1))}` : '') : T('You’re at 100% or more, even with these.')}</p><div class="bp-lost">${top.map((q, n) => `<button data-pick="${q.a.id}" data-key="p${q.a.id}"><span>${esc(N(q.a.t))}</span>${bar(q.by)}<b>${shown[n].toFixed(1)}</b></button>`).join('')}${left > 0 && (rest.length || ui.c.off) ? `<div class="rest"><span>${rest.length ? count(rest.length, 'One other', '{0} others') : T('Rules your teacher set')}</span>${bar(left)}<b>${left.toFixed(1)}</b></div>` : ''}</div>`,
  );
}
function drawFar() {
  const box = $('#bp-far'),
    W = box?.clientWidth,
    c = ui.c;
  if (!W) return;
  const list = gradeDays(c),
    H = box.clientHeight,
    say = $('#bp-far-say');
  if (!list.length) {
    say.textContent = T('Nothing graded yet.');
    return void (box.innerHTML = '');
  }
  const all = list.map(q => q.g),
    lo = Math.max(0, Math.min(80, Math.floor((Math.min(...all) - 1) / 10) * 10)),
    hi = Math.max(100, Math.ceil(Math.max(...all) / 10) * 10), // extra credit
    l = 30,
    r = 74,
    t = 8,
    b = 24;
  const first = dayOf(list[0].d),
    last = dayOf(list[list.length - 1].d),
    x = d => Math.round(l + ((dayOf(d) - first) / Math.max(1, last - first)) * (W - l - r)),
    y = g => Math.round(t + ((hi - g) / (hi - lo)) * (H - t - b));
  const grade = all[all.length - 1],
    best = Math.max(...all),
    worst = Math.min(...all);
  say.textContent = best - worst < 0.05 ? T('Your real grade hasn’t moved.') : T('Your real grade went between {0} and {1}.', pct(worst), pct(best));
  // the grade stays where it is until something is graded, so this goes in steps too
  const line = list.map((q, n) => (n ? `H${x(q.d)}V${y(q.g)}` : `M${x(q.d)} ${y(q.g)}`)).join('');
  const lines = [],
    letters = [];
  for (let g = lo; g <= hi; g += 10) lines.push(`<path d="M${l} ${y(g) + 0.5}H${W - r + 14}" stroke="#12121226"/>`);
  for (let g = lo; g < hi; g += 10) letters.push(`<text x="4" y="${(y(g) + y(g + 10)) / 2 + 5}" style="font-weight:800;font-stretch:125%;font-size:14px">${letterOf(g)[0]}</text>`);
  const months = monthsBetween(first, last)
    .filter(d => dayOf(d) > first && dayOf(d) < last && x(d) > l + 60 && x(d) < W - r - 84)
    .map(d => `<path d="M${x(d) + 0.5} ${H - b}v6" stroke="#121212"/><text x="${x(d) + 5}" y="${H - 6}">${monthOf(d)}</text>`)
    .join('');
  box.innerHTML = `<svg role="img" aria-label="${T('Your real grade from {0} to {1}: from {2} to {3}', list[0].d, list[list.length - 1].d, pct(all[0]), pct(grade))}">${lines.join('')}${letters.join('')}
    <path d="M${l} ${H - b + 0.5}H${W - r + 14}" stroke="#121212"/>${months}<text x="${l}" y="${H - 6}">${list[0].d}</text><text x="${W - r}" y="${H - 6}" text-anchor="end">${list[list.length - 1].d}</text>
    <path d="${line}H${W - r + 14}V${H - b}H${x(list[0].d)}Z" fill="#cfdcf6"/><path d="${line}H${W - r + 14}" fill="none" stroke="#0041ba" stroke-width="2.5"/>
    <circle cx="${W - r + 14}" cy="${y(grade)}" r="5" fill="#0041ba" stroke="#ecece6" stroke-width="2"/><text x="${W - r + 26}" y="${y(grade) + 5}" style="fill:#121212;font-weight:800">${pct(grade)}</text>
    <g class="at" visibility="hidden"><path stroke="#121212"/><circle r="5.5" fill="#121212" stroke="#ecece6" stroke-width="2"/></g></svg><div class="bp-tip" hidden></div>`;
  const at = $('.at', box),
    tip = $('.bp-tip', box);
  box.onpointermove = e => {
    const px = spotOn(box, e)[0];
    let q = list[0];
    for (const z of list) if (Math.abs(x(z.d) - px) < Math.abs(x(q.d) - px)) q = z;
    at.setAttribute('visibility', 'visible');
    $('path', at).setAttribute('d', `M${x(q.d) + 0.5} ${t}V${H - b}`);
    $('circle', at).setAttribute('cx', x(q.d));
    $('circle', at).setAttribute('cy', y(q.g));
    tip.hidden = false;
    tip.innerHTML = `<b>${q.d}: ${pct(q.g)}, ${aOr(letterOf(q.g))}</b><span>${esc(N(q.t))}</span>`;
    tip.style.transform = `translate(${Math.round(clamp(x(q.d) - tip.offsetWidth / 2, 0, W - tip.offsetWidth))}px, ${y(q.g) > tip.offsetHeight + 20 ? y(q.g) - tip.offsetHeight - 14 : y(q.g) + 14}px)`;
  };
  box.onpointerleave = () => {
    at.setAttribute('visibility', 'hidden');
    tip.hidden = true;
  };
}

/* ---------- every score ---------- */
const SHOWN = 6;
function drawList() {
  const c = ui.c,
    all = itemsOf(c),
    find = ui.find.trim().toLowerCase(),
    box = $('#bp-list');
  if (!$('#bp-find', box) !== all.length <= 15 || box.dataset.for !== c.id) {
    box.dataset.for = c.id;
    box.innerHTML = `<div class="bp-find"><h2>${T('Every score')}</h2>${all.length > 15 ? `<label>${icon('search')}<input id="bp-find" type="search" placeholder="${T('Find a score')}" aria-label="${T('Find a score')}" autocomplete="off"></label>` : ''}</div><div id="bp-groups"></div>`;
  }
  const groups = c.cats
    .map((k, i) => {
      const hits = k.a.filter(a => !find || `${a.t}\n${N(a.t)}`.toLowerCase().includes(find)),
        whole = !!find || ui.open.has(i) || hits.length <= SHOWN + 1;
      const list = whole ? hits : hits.filter((a, n) => n < SHOWN || changed(a) || a === ui.sel),
        v = average(k);
      if (find && !hits.length) return '';
      return `<section class="bp-group"><header><h2>${esc(N(k.n))}</h2><span>${T('{0}% of your grade', k.w)}${v == null ? '' : `, ${T('{0} average', pct(v))}`}${k.drop ? `, ${count(k.drop, 'lowest score dropped', 'lowest {0} dropped')}` : ''}</span><button class="bp-link" data-more="${i}" data-key="a${i}">${T('Add a score')}</button></header>${list.map(row).join('') || `<p class="bp-none">${T('Nothing here yet.')}</p>`}${whole ? '' : `<button class="bp-rest" data-rest="${i}">${T('Show all {0}', hits.length)}</button>`}</section>`;
    })
    .join('');
  fill($('#bp-groups'), groups || `<p class="bp-none" style="padding:18px 24px 28px">${T('Nothing called “{0}” in {1}.', esc(ui.find.trim()), esc(N(c.n)))}</p>`);
}
function row(a) {
  const by = effectOf(ui.c, a),
    r = by ?? 0,
    full = sizeOf(a),
    top = Math.max(full, a.v ?? 0, a.s ?? 0),
    over = a.v > full,
    at = a.v == null ? 0 : (a.v / top) * 100;
  const css = `${top > full ? `--k:${full / top};--full:calc(5px + (100% - 12px) * ${full / top});--of:${over ? (full / a.v) * 100 : 100}%;` : ''}--at:calc(6px + (100% - 12px) * ${at / 100});${a.s != null && a.v !== a.s ? `--was:calc(5px + (100% - 12px) * ${a.s / top});` : ''}${a.out ? '' : realOf(a) == null || a.v > a.s ? '--fill:#0041ba' : a.v < a.s ? '--fill:#e3b5b0' : ''}`;
  const act = a.mine
    ? `<button data-out="${a.id}" data-key="o${a.id}" title="${T('Take it out')}" aria-label="${esc(T('Take out {0}', N(a.t)))}">${icon('x')}</button>`
    : `${changed(a) ? `<button data-back="${a.id}" data-key="b${a.id}" title="${T('Back to the real score')}" aria-label="${T('Back to the real score')}, ${esc(N(a.t))}">${icon('undo')}</button>` : ''}<button data-out="${a.id}" data-key="o${a.id}" aria-pressed="${a.out}" title="${T(a.out ? 'Count it again' : 'Leave it out')}" aria-label="${T(a.out ? 'Count it again' : 'Leave it out')}, ${esc(N(a.t))}">${icon(a.out ? 'eyeoff' : 'eye')}</button>`;
  return `<div class="bp-row${a.out ? ' out' : ''}${r > 0 ? ' up' : r < 0 ? ' down' : ''}${a === ui.sel ? ' on' : ''}" data-id="${a.id}">
    <div class="nm"><b>${esc(N(a.t))}</b><span>${a.out ? T('Left out') : `${whenOf(a)}${a.p ? '' : `, ${T('extra credit')}`}`}</span></div>
    <input class="bp-ruler${a.v == null ? ' empty' : ''}${top > full ? ' over' : ''}" type="range" min="0" max="${top}" step="${stepOf(a)}" value="${a.v ?? 0}" style="${css}" data-slide="${a.id}" data-key="r${a.id}" aria-label="${esc(N(a.t))}" aria-valuetext="${a.v == null ? T('empty') : inPoints(a)}" ${a.out ? 'disabled' : ''}>
    <div class="sc"><input data-type="${a.id}" data-key="t${a.id}" value="${a.v == null ? '' : plain(a.v)}" placeholder="?" inputmode="decimal" autocomplete="off" aria-label="${esc(T('Score for {0}', N(a.t)))}" ${a.out ? 'disabled' : ''}>${T('of {0}', plain(a.p))}</div>
    <div class="fx">${by == null ? '' : signed(r)}</div>
    <div class="ac">${act}</div>
  </div>`;
}

/* ---------- plans ---------- */
function savePlan() {
  const now = snapshot();
  if (now === EMPTY || ui.plans.some(p => p.s === now)) return;
  ui.plans.push({ id: ++ui.plan, name: T('Plan {0}', ui.plan), s: now, n: changesAll(), gpa: gpaText() });
  keep();
  drawTools();
  drawPlans();
}
function drawPlans() {
  const now = snapshot(),
    all = [{ id: 0, name: T('Your real grades'), s: EMPTY, gpa: gpaText(true) }, ...ui.plans];
  fill(
    $('#bp-pop'),
    `<h2>${T('Plans')}</h2><p>${T('Save your what-ifs, try something else, then flip between them.')}</p><ul>${all
      .map(
        p =>
          `<li><div><b>${esc(p.name)}</b><span>${p.id ? `${whatIfCount(p.n)}, ` : ''}${p.gpa} GPA</span></div>${p.s === now ? `<span class="now">${T('Showing')}</span>` : `<button class="bp-btn" data-plan="${p.id}" data-key="pl${p.id}">${T('Show')}</button>`}${p.id ? `<button class="bp-x" data-drop="${p.id}" aria-label="${esc(T('Delete {0}', p.name))}">${icon('trash')}</button>` : '<i></i>'}</li>`,
      )
      .join('')}</ul><button class="bp-btn blue" data-save data-key="save" ${now === EMPTY || ui.plans.some(p => p.s === now) ? 'disabled' : ''}>${T('Save what I have now')}</button>`,
  );
  // the button you pressed may be gone now
  if (!$('#bp-pop').hidden && !site.contains(document.activeElement)) $('#bp-pop').focus();
}
function openPlans(on) {
  const pop = $('#bp-pop');
  pop.hidden = !on;
  $('[data-plans]').setAttribute('aria-expanded', on);
  if (on) {
    drawPlans();
    $('button:not(:disabled)', pop)?.focus();
  }
}

/** Read out loud for people who use a screen reader. */
const speak = text => ($('#bp-say').textContent = text);

/* ---------- moving between pages ---------- */
let swapping = null; // the page that's about to change: the browser takes its picture of this one first
function goTo(c) {
  swapping?.(); // another click before that: the first one is done now, so the last one always wins
  if (c === ui.c) return void site.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' });
  const swap = () => {
    if (c) showClass(c);
    else showHome();
    showInNav();
    onPage?.();
  };
  openPlans(false);
  // from one class to the next the graph itself changes shape. To and from the start, one sheet slides over the other
  if (calm() || stage.busy || !document.startViewTransition || (c && ui.c)) {
    const top = site.scrollTop;
    swap();
    if (top > $('#view').offsetTop) site.scrollTop = Math.min(top, $('#view').offsetTop);
    return;
  }
  document.documentElement.dataset.move = c ? 'in' : 'out';
  const now = () => {
    if (swapping !== now) return;
    swapping = null;
    swap();
    site.scrollTop = 0;
  };
  swapping = now;
  document.startViewTransition(now).ready.catch(() => {}); // skipped: the page just changes without moving
}
let onPage = null; // the draft's address bar listens here

/* ---------- clicks, typing and keys ---------- */
const byId = id => itemsOf(ui.c).find(a => a.id === +id);
const leaveOut = a =>
  change(() => {
    offTarget();
    if (a.mine) {
      const k = catOf(ui.c, a);
      k.a.splice(k.a.indexOf(a), 1);
    } else a.out = !a.out;
    if (a.s == null || a.open) a.v = a.s;
    a.goal = a.open = false;
  });
/** Turns a score into a "?": it doesn't count for now, and Reach a grade says what you'd need on it. Again puts it back. */
function makeOpen(a) {
  if (a.open && !a.goal) putBack(a);
  else
    change(() => {
      offTarget();
      Object.assign(a, { v: null, out: false, goal: false, open: a.s != null });
    });
  speak(T('{0}. Your grade: {1}', `${N(a.t)}, ${about(a)}`, pct(gradeOf(ui.c))));
}
const putBack = a =>
  change(() => {
    offTarget();
    Object.assign(a, { v: a.s, out: false, goal: false, open: false });
  });
/** "?" typed in a box. If it is one already, nothing changes. */
function askOn(a, box) {
  if ((a.open && !a.goal) || a.v == null) box.value = a.v == null ? '' : plain(a.v);
  else makeOpen(a);
}
const actions = {
  home: () => goTo(null),
  class: id => goTo(CLASSES.find(c => c.id === id)),
  undo,
  redo,
  over: startOver,
  plans: () => openPlans($('#bp-pop').hidden),
  picture: () => savePicture(),
  exit: () => leave(),
  zoom: n => zoomTo(n === '' || +n === plot.focus ? null : +n),
  near: n => {
    const list = inView();
    pick(list[list.indexOf(ui.sel) + +n] || ui.sel);
  },
  by: n => stepBy(+n),
  close: () => pick(null),
  out: id => leaveOut(id ? byId(id) : ui.sel),
  back: id => putBack(id ? byId(id) : ui.sel),
  ask: () => makeOpen(ui.sel),
  pick: id => pickFrom(+id),
  cut: cut => aimFor(+cut),
  more: (n, el) => {
    const fromList = !!el.closest('#bp-list');
    let a;
    change(() => {
      offTarget();
      a = addTo(ui.c.cats[+n]);
    });
    if (fromList) pickFrom(a.id);
    speak(T('Added {0}', N(a.t)));
  },
  less: n =>
    change(() => {
      offTarget();
      const k = ui.c.cats[+n],
        mine = k.a.filter(a => a.mine && a.p),
        open = k.a.find(a => a.open && a.p);
      if (!mine.length) return void Object.assign(open, { v: open.s, goal: false, open: false });
      k.a.splice(k.a.indexOf(mine.find(a => a.v == null || a.goal) || mine[0]), 1);
    }),
  bring: (n, el) => {
    ui.why = null;
    change(() => {
      for (let i = 0; i < +el.dataset.n; i++) addTo(ui.c.cats[+n]);
      ui.c.goal = +el.dataset.for;
    });
  },
  rest: n => {
    ui.open.add(+n);
    drawList();
  },
  low: () => {
    ui.low = true;
    drawReach();
  },
  save: savePlan,
  plan: id => change(() => (ui.why = null) || restore(+id ? ui.plans.find(p => p.id === +id).s : EMPTY)) || drawPlans(),
  drop: id => {
    ui.plans = ui.plans.filter(p => p.id !== +id);
    keep();
    drawTools();
    drawPlans();
  },
};
site.addEventListener('click', e => {
  const el = e.target.closest('button');
  if (!e.target.closest('#bp-pop, [data-plans]')) openPlans(false);
  if (!el) return;
  for (const key in el.dataset) if (actions[key]) return void actions[key](el.dataset[key], el);
});
site.addEventListener('input', e => {
  const el = e.target;
  if (el.id === 'bp-find') {
    ui.find = el.value;
    drawList();
  } else if (el.id === 'bp-score') {
    const v = readScore(el.value, ui.sel.p);
    if (v === '?') {
      askOn(ui.sel, el);
    } else if (v !== undefined && (v ?? emptied(ui.sel)) !== ui.sel.v) setScore(ui.sel, v ?? emptied(ui.sel));
  } else if (el.id === 'bp-of') {
    const a = ui.sel,
      p = Math.round(+el.value);
    if (!el.value.trim() || !(p >= 0 && p <= 1000) || p === a.p) return;
    change(
      () => {
        // out of 0 is extra credit. It keeps its size on the graph, and nobody needs it for a target
        if (!p) {
          a.x = catOf(ui.c, a).each ? 100 : a.p;
          if (a.goal) Object.assign(a, { v: null, goal: false });
        }
        a.p = p;
      },
      { key: `p${a.id}` },
    );
  } else if (el.dataset.slide) {
    // the row stays as it is while its handle is being dragged, only what's on it changes
    const a = byId(el.dataset.slide),
      box = el.closest('.bp-row'),
      next = document.createElement('div');
    setScore(a, +el.value, true);
    next.innerHTML = row(a);
    const now = next.firstElementChild;
    box.className = now.className;
    el.style.cssText = $('.bp-ruler', now).style.cssText;
    el.classList.remove('empty');
    $('.sc input', box).value = plain(a.v);
    $('.fx', box).textContent = $('.fx', now).textContent;
    $('#bp-groups').filled = null; // the list isn't what was filled in anymore, so the next time it's drawn for real
    slid = true;
  } else if (el.dataset.type && readScore(el.value, 1) === '?') {
    askOn(byId(el.dataset.type), el);
  }
});
/* A slider that ends up where it started doesn't say it's done, so letting go counts too. */
let slid = false;
for (const type of ['pointerup', 'pointercancel'])
  addEventListener(type, () =>
    setTimeout(() => {
      if (slid && ui.c) refresh();
      slid = false;
    }),
  );
site.addEventListener('change', e => {
  if (!ui.c) return; // a box you were still typing in when you left the class
  // out of fewer points now than the score you gave it: the score comes down with it
  if (e.target.id === 'bp-of' && ui.sel?.v > mostOf(ui.sel.p)) {
    ui.sel.v = mostOf(ui.sel.p);
    return refresh();
  }
  if (e.target.dataset.slide) {
    slid = false;
    return refresh();
  }
  const id = e.target.dataset.type,
    a = id && byId(id);
  if (!a) return;
  const v = readScore(e.target.value, a.p);
  if (v === '?') askOn(a, e.target);
  else if (v !== undefined) setScore(a, v ?? emptied(a));
  e.target.value = a.v == null ? '' : plain(a.v); // not a score, or written another way
});
site.addEventListener('focusout', e => {
  if (e.target.id === 'bp-score' && ui.sel) e.target.value = ui.sel.v == null ? '' : plain(ui.sel.v);
  if (e.target.id === 'bp-of' && ui.sel) e.target.value = plain(ui.sel.p); // left empty, or not a number
});
site.addEventListener('focusin', e => {
  if (e.target.matches('.bp-num input, .sc input')) e.target.select();
});
site.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.matches('.sc input, #bp-score, #bp-of')) e.target.blur();
  if (e.key === 'Escape') {
    if (!$('#bp-pop').hidden) {
      openPlans(false);
      $('[data-plans]').focus();
    } else if (ui.sel && e.target.closest('#bp-dock, #bp-list')) {
      pick(null);
      plot.canvas.focus({ preventScroll: true });
    }
  }
  if (e.target.id === 'bp-score' && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
    e.preventDefault();
    stepBy(e.key === 'ArrowUp' ? 1 : -1);
  }
});
addEventListener('keydown', e => {
  if (site.hidden || !(e.metaKey || e.ctrlKey) || e.altKey || e.key.toLowerCase() !== 'z' || e.target.matches('#bp-find')) return;
  e.preventDefault();
  e.shiftKey ? redo() : undo();
});
// pointing at a grade shows where it is, pointing at a score lights it up
site.addEventListener('pointerover', e => {
  if (!ui.c || e.pointerType === 'touch') return;
  const rung = e.target.closest('[data-cut]'),
    lost = e.target.closest('[data-pick]'),
    cut = rung ? +rung.dataset.cut : null;
  if (plot.peek !== cut) {
    plot.peek = cut;
    plot.go(140);
  }
  if (!e.target.closest('#bp-graph')) hover(lost ? plot.at(...middleOf(byId(lost.dataset.pick))) : null);
});
const middleOf = a => {
  const q = plot.col(a);
  return q ? [q.x + q.w / 2, plot.base - 2] : [-1, -1];
};

/* ---------- the foot of every page: the legal pages (or, in a class, what this is), the logo with the points it's drawn from, and the name on the same lines ---------- */
function foot(inClass) {
  const line = d => `<path d="${d}" stroke="#121212" stroke-opacity=".32" vector-effect="non-scaling-stroke"/>`;
  // in a new tab, so nobody loses their place
  const link = (page, name) => `<a href="https://averages.io/${page}" target="_blank" rel="noopener">${name}</a>`;
  return `<footer class="bp-foot">${
    inClass
      ? `<p>${T('Nothing here changes a real grade or goes to Schoology. It’s all worked out from your scores on Averages.io.')}</p>`
      : `<nav aria-label="${T('Legal')}">${link('privacy-policy', T('Privacy'))}${link('terms', T('Terms'))}${link('your-data', T('Your data'))}</nav>`
  }
    <svg viewBox="0 0 1440 326" preserveAspectRatio="xMinYMid slice" aria-hidden="true">${line('M-900 20.5H4000M-900 277H4000M24 -100V500M280.5 -100V500')}<g transform="translate(24 20.500) scale(.565)">${LOGO_DRAWN}</g><text x="322" y="276">blueprints</text></svg></footer>`;
}
