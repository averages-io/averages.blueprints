/* ---------- in and out: the page folds up like a map ----------
   A blueprint is a folded sheet. Averages.io folds the page it's on into a small packet, turns it over and opens this
   site. This site starts with the same packet in the same place (first.js), so the move from one address to the other
   can't be seen, and unfolds it. Going back is the other way round. Averages.io has the other half
   (public/js/averages-blueprints.js there): foldsFor, packetOf and turnOver have to stay the same in both.
   Everything on the way is laid out before it starts and plays on one timeline, so nothing pops in halfway. Opening is
   the same timeline backwards. The page that unfolds is already drawn, graphs and all. */
const stage = { box: null, moving: [], hurry: false, busy: false };

const make = (parent, cls, css = {}, html = '') => {
  const el = document.createElement('div');
  el.className = cls;
  el.innerHTML = html;
  for (const key in css) el.style[key] = typeof css[key] === 'number' ? `${css[key]}px` : css[key];
  parent.append(el);
  return el;
};
/** Plays a list of moves: { el, frames, at, ms, ease }. backwards: the last one first.
    hold: shows the first picture until all of it is painted, then lets everything go at once. */
async function play(moves, total, { speed = 1, backwards = false, hold = false, started } = {}) {
  if (stage.hurry) speed = 1e4;
  const list = moves.map(({ el, frames, at = 0, ms = total, ease = 'linear' }) =>
    el.animate(frames, { duration: ms / speed, delay: (backwards ? total - at - ms : at) / speed, easing: ease, direction: backwards ? 'reverse' : 'normal', fill: 'both' }),
  );
  stage.moving = list;
  if (hold) {
    for (const a of list) a.pause();
    // the sides that aren't up yet are painted now, too faint to see. Hidden, they'd be painted in the middle of a fold
    const faint = moves
      .filter(({ frames }) => frames[backwards ? frames.length - 1 : 0].opacity === 0)
      .map(({ el }) => el.animate([{ opacity: FAINT }, { opacity: FAINT }], { duration: 1e6, fill: 'both' }));
    await frame();
    await quiet(2, 300);
    for (const a of faint) a.cancel();
    started?.();
    for (const a of list) stage.hurry ? a.finish() : a.play();
  }
  await Promise.all(list.map(a => a.finished.catch(() => {})));
}
const frame = () => new Promise(done => requestAnimationFrame(done));
/** Too faint to see, but the browser paints it. */
const FAINT = 0.0015;
/** Waits until the browser keeps up again (so many quick frames in a row), but never longer than `most` ms. */
async function quiet(frames, most) {
  const until = performance.now() + most;
  for (let last = performance.now(), n = 0; n < frames && last < until; ) {
    await frame();
    const now = performance.now();
    n = now - last < 26 ? n + 1 : 0;
    last = now;
  }
}

/** When a move with this easing is halfway, as a share of its time. */
function halfway([x1, y1, x2, y2]) {
  const at = (t, a, b) => 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t ** 2 * b + t ** 3;
  let lo = 0,
    hi = 1;
  for (let n = 0; n < 30; n++) at((lo + hi) / 2, y1, y2) < 0.5 ? (lo = (lo + hi) / 2) : (hi = (lo + hi) / 2);
  return at(lo, x1, x2);
}

/** The folds it takes to get a sheet down to something nearly square. Always the longer side. */
function foldsFor(w, h) {
  const folds = [];
  while (folds.length < 3 && (folds.length < 2 || Math.max(w / h, h / w) > 1.35)) {
    const x = w >= h,
      cut = Math.round((x ? w : h) / 2);
    folds.push({ x, cut, w, h });
    if (x) w = cut;
    else h = cut;
  }
  return { folds, w, h };
}
const logoOn = side =>
  `<svg class="fold-logo" viewBox="-8 -8 468 470" aria-hidden="true"><path class="all" fill="#fff" fill-rule="evenodd" d="${MARK.A}${MARK.tri}${MARK[side]}"/>${side === 'app' ? [MARK.A, MARK.tri, MARK.app].map(d => `<path class="line" pathLength="1" d="${d}"/>`).join('') : ''}</svg>`;

/** A copy of a page exactly as it looks now: what's drawn on its graphs and how far it's scrolled too. */
function copyOf(page, left, top, W, H) {
  const copy = page.cloneNode(true),
    from = [page, ...page.querySelectorAll('*')],
    to = [copy, ...copy.querySelectorAll('*')];
  copy.hidden = false;
  copy.inert = true;
  const z = page === site ? grown : 1; // a page that's drawn bigger measures itself in its own, bigger pixels
  Object.assign(copy.style, { position: 'absolute', inset: 'auto', left: `${-left / z}px`, top: `${-top / z}px`, width: `${W / z}px`, height: `${H / z}px`, zIndex: 0 });
  from.forEach((el, n) => {
    if (el.tagName !== 'CANVAS' || !el.width) return;
    to[n].width = el.width;
    to[n].height = el.height;
    to[n].getContext('2d').drawImage(el, 0, 0);
  });
  const scrolled = from.map((el, n) => (el.scrollTop || el.scrollLeft ? [to[n], el.scrollLeft, el.scrollTop] : null)).filter(Boolean);
  return { copy, settle: () => scrolled.forEach(([el, x, y]) => el.scrollTo(x, y)) };
}

/** How long each fold takes. The first one swings half the window over, so it gets the most frames. */
const EACH = [400, 330, 300];
/** Lays out every fold of a page, with the moves that fold it up. side: what's printed on the back of it. */
function layOut(page, side) {
  const { box } = stage,
    W = box.clientWidth,
    H = box.clientHeight,
    { folds, w, h } = foldsFor(W, H),
    size = packetOf(W, H, w, h);
  const moves = [],
    total = EACH.slice(0, folds.length).reduce((sum, ms) => sum + ms, 170),
    layer = make(box, `fold-all on-${side}`),
    sheet = make(layer, 'fold-sheet');
  let settle = () => {};
  /** Only there from one moment to another. Two values for the very first moment would show the wrong one for a frame. */
  const between = (el, from, to) => {
    const a = from / total,
      b = to / total,
      before = a > 0 ? [{ opacity: 0 }, { opacity: 0, offset: a }] : [],
      after = b < 1 ? [{ opacity: 0, offset: b }, { opacity: 0 }] : [];
    moves.push({ el, frames: [...before, { opacity: 1, offset: a }, { opacity: 1, offset: b }, ...after] });
  };
  folds.forEach(({ x, cut, w: fw, h: fh }, n) => {
    const each = EACH[n],
      at = EACH.slice(0, n).reduce((sum, ms) => sum + ms, 0),
      end = at + each,
      last = n === folds.length - 1,
      until = last ? total : end;
    // it starts and stops gently, but keeps swinging from one fold into the next
    const curve = [...(n ? [0.35, 0.12] : [0.55, 0]), ...(last ? [0.4, 1] : [0.65, 0.88])],
      ease = `cubic-bezier(${curve})`,
      upright = at + each * halfway(curve); // the moment it stands on its edge: from then on you see the other side
    const stays = { left: 0, top: 0, width: x ? cut : fw, height: x ? fh : cut },
      goes = { left: x ? cut : 0, top: x ? 0 : cut, width: x ? fw - cut : fw, height: x ? fh : fh - cut };
    let under;
    if (n) {
      under = make(sheet, 'fold-paper', stays);
      between(under, at, until);
    } else {
      // the page itself is still there underneath. The half that folds over leaves the desk behind
      const desk = make(layer, 'fold-desk');
      layer.prepend(desk);
      between(desk, end, total);
      make(layer, 'fold-desk', { ...goes, backgroundPosition: `${-goes.left - 1}px ${-goes.top - 1}px` });
      layer.append(sheet);
      under = make(layer, 'fold-under', stays);
      layer.insertBefore(under, sheet);
      between(under, 0, end);
    }
    // the half that turns: its front and its back, each a sheet of its own that swings on the crease. (Both in one 3D box
    // would be simpler, but Firefox can't tell how big such a box is while it stands on its edge, and draws all of it again
    // for every frame.) What comes later is on top, so nothing needs sorting by depth
    const hinge = { ...goes, transformOrigin: x ? '0 50%' : '50% 0' },
      front = make(sheet, n ? 'fold-face fold-paper' : 'fold-face fold-page', hinge),
      back = make(sheet, `fold-face fold-paper${last ? '' : folds[n + 1].x ? ' next-x' : ' next-y'}`, hinge, last ? logoOn(side) : '');
    if (!n) {
      const c = copyOf(page, goes.left, goes.top, W, H);
      front.append(c.copy);
      settle = c.settle;
    }
    between(front, at, upright);
    between(back, upright, until);
    const turn = deg => (x ? `rotateY(${-deg}deg)` : `rotateX(${deg}deg)`),
      over = x ? ` translateX(${goes.width}px) rotateY(180deg)` : ` translateY(${goes.height}px) rotateX(180deg)`;
    moves.push({ el: front, at, ms: each, ease, frames: [{ transform: turn(0) }, { transform: turn(180) }] });
    moves.push({ el: back, at, ms: each, ease, frames: [{ transform: turn(0) + over }, { transform: turn(180) + over }] });
    // light: the flap gets darker as it stands up and lighter as it lies down, and it throws a shadow on what it lands on
    const dim = (el, frames) => moves.push({ el: make(el, 'fold-dim'), at, ms: each, ease, frames });
    dim(front, [{ opacity: 0 }, { opacity: 0.5, offset: 0.5 }, { opacity: 0.5 }]);
    dim(back, [{ opacity: 0.42 }, { opacity: 0.42, offset: 0.5 }, { opacity: 0 }]);
    dim(under, [{ opacity: 0 }, { opacity: 0, offset: 0.4 }, { opacity: 0.3, offset: 0.86 }, { opacity: 0 }]);
  });
  // on its way to the middle while the last fold is still closing
  const x = (W - size.w) / 2,
    y = (H - size.h) / 2,
    from = total - 170 - EACH[folds.length - 1] * 0.75;
  moves.push({
    el: sheet,
    at: from,
    ms: total - from,
    ease: 'cubic-bezier(.45, 0, .2, 1)',
    frames: [{ transform: 'none' }, { transform: `translate(${x}px, ${y}px) scale(${size.w / w}, ${size.h / h})` }],
  });
  return { layer, moves, total, settle, ...size };
}
/** The packet's size: small, the shape of a folded page, and on whole pixels, so it sits in exactly the same place on both sites. */
function packetOf(W, H, w, h) {
  const scale = Math.min(190, Math.round(W * 0.42)) / Math.max(w, h),
    whole = (n, room) => 2 * Math.round((n * scale) / 2) + (room % 2);
  return { w: whole(w, W), h: whole(h, H) };
}

/** The packet, with both sides on it. Only the one that's up is drawn. */
function packet(w, h, side) {
  const face = (which, turned) => `<div class="fold-face fold-paper on-${which}" style="opacity:${+(which === side)}${turned}">${logoOn(which)}</div>`;
  const el = make(stage.box, 'fold-packet', { width: w, height: h }, `<div class="fold-shadow"></div><div class="fold-two">${face('io', '')}${face('app', ';transform:rotateY(180deg)')}</div>`);
  $('.fold-two', el).style.transform = `rotateY(${side === 'io' ? 0 : 180}deg)`;
  return el;
}
function openStage() {
  stage.box = make(document.body, 'fold');
  stage.box.addEventListener('click', hurry);
  stage.busy = true;
  stage.hurry = false;
}
function closeStage() {
  stage.box?.remove();
  stage.box = null;
  stage.busy = stage.hurry = false;
  stage.moving = [];
}
/** Any click while it plays goes straight to the end of it. */
function hurry() {
  stage.hurry = true;
  for (const a of stage.moving) a.finish();
}

/** Folds a page up. What's left is the packet, with that page's side up. */
async function foldUp(page, side, speed) {
  const f = layOut(page, side),
    p = packet(f.w, f.h, side); // painted along with the rest, so it can turn over the moment the last fold is down
  p.style.opacity = FAINT;
  const folding = play(f.moves, f.total, { speed, hold: true });
  f.settle();
  await folding;
  p.style.opacity = '';
  f.layer.remove();
  return p;
}
/** Turns the packet over, so the other site's side is up. */
async function turnOver(p, to, speed) {
  const a = to === 'app' ? 0 : 180,
    two = $('.fold-two', p),
    up = $(`.on-${to}`, p),
    down = $(`.on-${to === 'app' ? 'io' : 'app'}`, p),
    turn = { ms: 400, ease: 'cubic-bezier(.5, 0, .3, 1)' };
  await play(
    [
      { el: two, ...turn, frames: [{ transform: `rotateY(${a}deg) scale(1)` }, { transform: `rotateY(${a + 90}deg) scale(1.08)`, offset: 0.5 }, { transform: `rotateY(${a + 180}deg) scale(1)` }] },
      { el: $('.fold-shadow', p), ...turn, frames: [{ transform: 'none' }, { transform: 'scaleX(.12)', offset: 0.5 }, { transform: 'none' }] },
      { el: down, ...turn, frames: [{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0, offset: 0.5 }, { opacity: 0 }] },
      { el: up, ...turn, frames: [{ opacity: 0 }, { opacity: 0, offset: 0.5 }, { opacity: 1, offset: 0.5 }, { opacity: 1 }] },
    ],
    400,
    { speed },
  );
  two.style.transform = `rotateY(${a + 180}deg)`;
  up.style.opacity = 1;
  down.style.opacity = 0;
  for (const m of stage.moving) m.cancel();
}
/** Opens the packet out into a page. */
async function unfold(p, page, side, speed) {
  page.hidden = false;
  const f = layOut(page, side),
    opening = play(f.moves, f.total, { speed, backwards: true, hold: true, started: () => p.remove() });
  f.settle();
  await opening;
}

/** Opens the packet first.js drew into the page, which is already drawn underneath. */
async function arriveFolded() {
  openStage();
  stage.box.classList.add('desk');
  const W = stage.box.clientWidth,
    H = stage.box.clientHeight,
    { w, h } = foldsFor(W, H),
    size = packetOf(W, H, w, h),
    p = packet(size.w, size.h, 'app');
  await frame();
  $('#first')?.remove();
  stage.box.classList.remove('desk');
  await unfold(p, site, 'app', window.BP.read('bp_seen') ? 1.4 : 1.1); // faster once you've seen it
  window.BP.write('bp_seen', '1');
  closeStage();
}
/** Back to Averages.io: the page folds up and turns over, and that site unfolds it. */
async function leave() {
  if (stage.busy) return;
  openPlans(false);
  keep(true);
  if (!calm()) {
    openStage();
    const p = await foldUp(site, 'app', 1.4);
    stage.box.classList.add('desk');
    site.hidden = true;
    await turnOver(p, 'io', 1.4);
  }
  location.assign(`${APP}${backTo()}${calm() ? '' : '#unfold'}`);
}
// the browser's own Back shows this page again exactly as it was left: folded up
addEventListener('pageshow', e => {
  if (!e.persisted) return;
  closeStage();
  site.hidden = false;
  comeBack();
});
