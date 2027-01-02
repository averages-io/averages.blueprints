/* ---------- save as picture ----------
   What's on the page, set up again on one sheet. A what-if says so on the picture itself. */
/** Words on a picture. face: how wide the letters are. width: they get narrower to fit, then shorter. */
function write(g, text, x, y, { size = 15, weight = 500, face = 'normal', color = INK, align = 'left', width = 0 } = {}) {
  const faces = ['expanded', 'semi-expanded', 'normal', 'semi-condensed', 'condensed'];
  for (const f of faces.slice(faces.indexOf(face))) {
    g.font = `${weight} ${f} ${size}px Archivo, sans-serif`;
    if ('fontStretch' in g) g.fontStretch = f;
    if (!width || g.measureText(text).width <= width) break;
  }
  g.fillStyle = color;
  g.textAlign = align;
  let t = text;
  while (width && t.length > 2 && g.measureText(t).width > width) t = `${t.replace(/…$/, '').slice(0, -1).trimEnd()}…`;
  g.fillText(t, x, y);
  return g.measureText(t).width;
}
/** An empty sheet with the name on top, the grade on the right and the logo at the foot. */
function sheetFor(H, title, line, g, real, note, tried) {
  const W = 1200,
    canvas = document.createElement('canvas'),
    p = canvas.getContext('2d'),
    other = round1(g ?? 0) !== round1(real ?? 0);
  canvas.width = W * 2;
  canvas.height = H * 2;
  p.scale(2, 2);
  p.fillStyle = PAPER;
  p.fillRect(0, 0, W, H);
  // drafting paper behind the title, as on the page
  const paper = p.createLinearGradient(0, 40, 0, 142);
  paper.addColorStop(0, 'rgba(18,18,18,.07)');
  paper.addColorStop(1, 'rgba(18,18,18,0)');
  p.fillStyle = paper;
  for (let x = 23; x < W; x += 24) p.fillRect(x, 0, 1, 146);
  for (let y = 23; y < 146; y += 24) p.fillRect(0, y, W, 1);
  const wide = g == null ? 0 : write(p, nice(letterOf(g)), W - 40, 116, { size: 104, weight: 800, face: 'expanded', align: 'right', color: other ? BLUE : INK });
  const next = write(p, pct(g), W - 62 - wide, 90, { size: 28, weight: 800, face: 'expanded', align: 'right', color: other ? BLUE : INK });
  const under = write(p, other ? T('What if. Really {0}, {1}', aOr(letterOf(real)), pct(real)) : note, W - 62 - wide, 115, { size: 17, color: SOFT, align: 'right' });
  // the name gets what's left next to the grade: smaller when it's long, then narrower
  const room = W - 62 - wide - Math.max(next, under) - 40 - 28;
  p.font = '800 expanded 54px Archivo, sans-serif';
  if ('fontStretch' in p) p.fontStretch = 'expanded';
  write(p, title, 40, 84, { size: clamp(Math.floor((54 * room) / p.measureText(title).width), 32, 54), weight: 800, face: 'expanded', width: room });
  write(p, line, 41, 116, { size: 18, color: SOFT });
  p.fillStyle = INK;
  p.fillRect(0, H - 64, W, 1);
  p.save();
  p.translate(40, H - 49);
  p.scale(0.075, 0.075);
  p.fillStyle = BLUE;
  p.fill(new Path2D(MARK.A + MARK.tri + MARK.app), 'evenodd');
  p.restore();
  write(p, 'blueprints', 86, H - 25, { size: 21, weight: 800, face: 'expanded' });
  write(p, other || tried ? T('A what-if, not a real report card') : 'blueprints.averages.app', W - 40, H - 26, { size: 16, color: SOFT, align: 'right' });
  return { canvas, p, W };
}
/** A graph on a picture. */
function graphOn(p, c, x, y, W, H, mini) {
  const canvas = document.createElement('canvas'),
    graph = new Plot(canvas, { mini });
  graph.size(W * 2, H * 2, W, H, 2);
  graph.show(c);
  p.drawImage(canvas, x, y, W, H);
  return graph;
}
function classPicture(c) {
  const list = itemsOf(c).filter(changed),
    rows = Math.min(4, Math.ceil(list.length / 2)),
    H = 692 + (rows ? 40 + rows * 28 : 0);
  const { canvas, p, W } = sheetFor(H, N(c.n), whereOf(c), gradeOf(c), gradeOf(c, true), upFrom(gradeOf(c)), changesIn(c));
  const graph = graphOn(p, c, 0, 140, W, 396, false);
  for (const b of graph.blocks) {
    const x = Math.max(b.x, graph.x0),
      width = b.right - x;
    if (width < 24) continue;
    write(p, N(b.k.n), x, 560, { size: 19, weight: 800, face: 'semi-expanded', width });
    const tight = width < 100 && average(b.k) != null; // only the numbers, instead of half the words
    write(p, tight ? `${b.k.w}%` : T('{0}% of your grade', b.k.w), x, 582, { color: SOFT, width });
    write(p, tight ? T('{0} avg', pct(average(b.k))) : averageText(b.k), x, 602, { color: SOFT, width });
  }
  if (rows) {
    write(p, T('What if'), 40, 646, { size: 19, weight: 800, face: 'expanded' });
    list.slice(0, 8).forEach((a, n) => {
      const x = n % 2 ? 620 : 40,
        y = 678 + Math.floor(n / 2) * 28,
        more = n === 7 && list.length > 8;
      if (more) return void write(p, T('and {0} more', list.length - 7), x, y, { size: 16, color: SOFT });
      write(p, N(a.t), x, y, { size: 16, weight: 650, width: 330 });
      const v = a.v == null ? (a.s == null ? T('not taken yet') : '?') : inPoints(a);
      write(p, a.out ? T('left out') : a.s == null ? v : `${plain(a.s)} ${ARROW} ${v}`, x + 540, y, { size: 16, weight: 650, color: BLUE, align: 'right' });
    });
  }
  return canvas;
}
function homePicture() {
  const n = changesAll(),
    rows = Math.ceil((CLASSES.length + 1) / 3), // one place more, for the logo
    { canvas, p, W } = sheetFor(210 + rows * 297, termName() || T('Your classes'), `${T('{0} classes, {1} GPA', CLASSES.length, gpaText())}${n ? `, ${whatIfCount(n)}` : ''}`, overall(), overall(true), T('overall'), n),
    w = W / 3;
  p.fillStyle = INK;
  for (let y = 0; y < rows; y++) p.fillRect(0, 146 + y * 297, W, 1);
  for (const x of [w, 2 * w]) p.fillRect(Math.round(x), 146, 1, rows * 297);
  // the logo with its drawing points takes the place that's left
  p.save();
  p.translate(2 * w + w / 2 - 92, 146 + (rows - 1) * 297 + 56);
  p.scale(0.405, 0.405);
  p.lineWidth = 5;
  p.strokeStyle = BLUE;
  p.globalAlpha = 0.12;
  p.fillStyle = BLUE;
  p.fill(new Path2D(MARK.A + MARK.tri + MARK.app), 'evenodd');
  p.globalAlpha = 1;
  p.stroke(new Path2D(MARK.A + MARK.tri));
  p.fill(new Path2D(MARK.app), 'evenodd');
  p.restore();
  CLASSES.forEach((c, i) => {
    const x = (i % 3) * w,
      y = 146 + Math.floor(i / 3) * 297,
      now = gradeOf(c),
      other = round1(now ?? 0) !== round1(gradeOf(c, true) ?? 0),
      color = other ? BLUE : INK;
    graphOn(p, c, x, y + 88, w, 204, true);
    write(p, N(c.n), x + 24, y + 42, { size: 22, weight: 800, face: 'expanded', width: w - 130 });
    write(p, `${pct(now)}${other ? `, ${T('really {0}', pct(gradeOf(c, true)))}` : ''}`, x + 24, y + 66, { size: 16, color: other ? BLUE : SOFT });
    if (now != null) write(p, nice(letterOf(now)), x + w - 24, y + 62, { size: 42, weight: 800, face: 'expanded', align: 'right', color });
  });
  return canvas;
}
async function savePicture() {
  const name = `${ui.c ? slugOf(ui.c) : 'all-classes'}-blueprint.png`,
    button = $('[data-picture]');
  button.disabled = true;
  await lettering;
  try {
    const canvas = ui.c ? classPicture(ui.c) : homePicture(),
      blob = await new Promise(done => canvas.toBlob(done, 'image/png'));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  } catch {
    speak(T('The picture could not be saved.'));
  }
  button.disabled = false;
}
