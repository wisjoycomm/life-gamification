// Two functions that run inside the page, so each can use nothing else from this file.

/** Turns a picture into flat shapes with one color each, the largest first. `step`: how many pixels become one cell. */
export async function tracePicture({ src, width, height, step, colors, smallest }) {
  const image = new Image();
  image.src = src;
  await image.decode();
  const w = Math.max(2, Math.round(width / step)), h = Math.max(2, Math.round(height / step)), size = w * h;
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h }), pen = canvas.getContext('2d');
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(image, 0, 0, w, h);
  const { data } = pen.getImageData(0, 0, w, h);

  // A few colors stand for all of them (k-means, from an even choice of dark to bright).
  const order = Array.from({ length: size }, (_, i) => i).sort((a, b) => data[a * 4] + 2 * data[a * 4 + 1] + data[a * 4 + 2] - data[b * 4] - 2 * data[b * 4 + 1] - data[b * 4 + 2]);
  const means = Array.from({ length: colors }, (_, k) => { const i = order[Math.floor((k + 0.5) / colors * size)] * 4; return [data[i], data[i + 1], data[i + 2]]; });
  let label = new Int32Array(size);
  for (let round = 0; round < 10; round++) {
    const sums = means.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < size; i++) {
      let best = 0, near = Infinity;
      means.forEach(([r, g, b], k) => { const d = (data[i * 4] - r) ** 2 + (data[i * 4 + 1] - g) ** 2 + (data[i * 4 + 2] - b) ** 2; if (d < near) { near = d; best = k; } });
      label[i] = best;
      for (let c = 0; c < 3; c++) sums[best][c] += data[i * 4 + c];
      sums[best][3]++;
    }
    sums.forEach(([r, g, b, n], k) => { if (n) means[k] = [r / n, g / n, b / n]; });
  }
  const around = (i) => [i % w ? i - 1 : -1, i % w < w - 1 ? i + 1 : -1, i - w, i + w < size ? i + w : -1].filter((j) => j >= 0);

  // Areas that hang together. One that is too small joins the neighbor it touches most.
  let area, areas;
  const findAreas = () => {
    area = new Int32Array(size).fill(-1);
    areas = [];
    for (let start = 0; start < size; start++) {
      if (area[start] >= 0) continue;
      const cells = [start];
      area[start] = areas.length;
      for (let n = 0; n < cells.length; n++) for (const j of around(cells[n])) if (area[j] < 0 && label[j] === label[start]) { area[j] = areas.length; cells.push(j); }
      areas.push(cells);
    }
  };
  for (let round = 0; round < 6; round++) {
    findAreas();
    let changed = false;
    for (const cells of [...areas].sort((a, b) => a.length - b.length)) {
      if (cells.length >= smallest) break;
      const touch = new Map(), own = label[cells[0]];
      for (const i of cells) for (const j of around(i)) if (label[j] !== own) touch.set(label[j], (touch.get(label[j]) ?? 0) + 1);
      const next = [...touch].sort((a, b) => b[1] - a[1])[0];
      if (next) { for (const i of cells) label[i] = next[0]; changed = true; }
    }
    if (!changed) break;
  }
  findAreas();

  const simplify = (points, limit) => {
    if (points.length < 3) return points;
    const [ax, ay] = points[0], [bx, by] = points.at(-1), length = Math.hypot(bx - ax, by - ay);
    let far = 0, at = 0;
    for (let i = 1; i < points.length - 1; i++) {
      const [x, y] = points[i], d = length ? Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / length : Math.hypot(x - ax, y - ay);
      if (d > far) { far = d; at = i; }
    }
    return far <= limit ? [points[0], points.at(-1)] : [...simplify(points.slice(0, at + 1), limit).slice(0, -1), ...simplify(points.slice(at), limit)];
  };
  const shapes = areas.map((cells, own) => {
    // The edges around the area, each with the area on its right, linked to loops. The longest loop is the outline.
    const next = new Map(), W = w + 1, sum = [0, 0, 0];
    const edge = (a, b) => next.set(a, [...(next.get(a) ?? []), b]);
    for (const i of cells) {
      const x = i % w, y = (i - x) / w, p = y * W + x;
      if (y === 0 || area[i - w] !== own) edge(p, p + 1);
      if (x === w - 1 || area[i + 1] !== own) edge(p + 1, p + W + 1);
      if (y === h - 1 || area[i + w] !== own) edge(p + W + 1, p + W);
      if (x === 0 || area[i - 1] !== own) edge(p + W, p);
      for (let c = 0; c < 3; c++) sum[c] += data[i * 4 + c];
    }
    let outline = [], most = 0;
    while (next.size) {
      const start = next.keys().next().value, loop = [];
      let at = start;
      do {
        loop.push([at % W, Math.floor(at / W)]);
        const ways = next.get(at), to = ways.pop();
        if (!ways.length) next.delete(at);
        at = to;
      } while (at !== start && next.has(at));
      const covers = Math.abs(loop.reduce((s, [x, y], i) => { const [u, v] = loop[(i + 1) % loop.length]; return s + x * v - u * y; }, 0)) / 2;
      if (covers > most) { most = covers; outline = loop; }
    }
    // The middle of each edge in place of its ends makes stairs into slopes; the corners of the picture stay.
    const soft = outline.flatMap(([x, y], i) => { const [u, v] = outline[(i + 1) % outline.length]; return (x === 0 || x === w) && (y === 0 || y === h) ? [[x, y], [(x + u) / 2, (y + v) / 2]] : [[(x + u) / 2, (y + v) / 2]]; });
    const half = Math.floor(soft.length / 2);
    const points = [...simplify(soft.slice(0, half + 1), 0.55).slice(0, -1), ...simplify([...soft.slice(half), soft[0]], 0.55).slice(0, -1)];
    return { covers: most, color: sum.map((v) => v / cells.length / 255), points: points.map(([x, y]) => [x * width / w, y * height / h]) };
  });
  return shapes.filter(({ points }) => points.length > 2).sort((a, b) => b.covers - a.covers);
}

/** Reads what stands on the page: boxes, texts and line pictures, at the place where the browser has put them. */
export function readScreen({ pictures, height }) {
  const pen = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
  // Behind a dialog one sees only the part of the page that is on the screen.
  const down = document.querySelector('dialog[open]') ? 0 : scrollY;
  const known = new Map();
  const colorOf = (css, opacity = 1) => {
    if (!known.has(css)) {
      pen.clearRect(0, 0, 1, 1);
      pen.fillStyle = '#000';
      pen.fillStyle = css;
      pen.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = pen.getImageData(0, 0, 1, 1).data;
      known.set(css, [r / 255, g / 255, b / 255, a / 255]);
    }
    const [r, g, b, a] = known.get(css);
    return a * opacity > 0.01 ? { r, g, b, a: Math.round(a * opacity * 1000) / 1000 } : undefined;
  };
  const px = (value) => parseFloat(value) || 0;
  const nameOf = (el) => (el.getAttribute('aria-label') ?? (el.classList[0] || el.tagName.toLowerCase())).slice(0, 60);
  const fontOf = (style) => ({ family: style.fontFamily.includes('Playfair') ? 'Playfair Display' : 'Inter', weight: Math.max(400, Math.min(700, Math.round(px(style.fontWeight) / 100) * 100)) });

  const box = (style, rect, opacity) => {
    const sides = ['Top', 'Right', 'Bottom', 'Left'].map((side) => ({ width: style[`border${side}Style`] === 'none' ? 0 : px(style[`border${side}Width`]), color: colorOf(style[`border${side}Color`], opacity), line: style[`border${side}Style`] }));
    const same = sides.every(({ width, color }) => width === sides[0].width && JSON.stringify(color) === JSON.stringify(sides[0].color));
    const most = Math.min(rect.width, rect.height) / 2;
    const radii = ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'].map((corner) => { const value = style[`border${corner}Radius`]; return Math.min(most, value.includes('%') ? rect.width * px(value) / 100 : px(value)); });
    const fill = colorOf(style.backgroundColor, opacity);
    const stroke = same && sides[0].width && sides[0].color ? { color: sides[0].color, width: sides[0].width, dashed: sides[0].line === 'dashed' } : undefined;
    return { fill, stroke, radii, lines: same ? [] : sides.map((side, i) => ({ ...side, i })).filter(({ width, color }) => width && color) };
  };
  const place = (rect) => ({ x: rect.left, y: rect.top + down, w: rect.width, h: rect.height });
  const sideLines = (lines, rect) => lines.map(({ width, color, i }) => {
    const { x, y, w, h } = place(rect);
    return { kind: 'rectangle', name: 'Line', fill: color, ...(i === 0 ? { x, y, w, h: width } : i === 1 ? { x: x + w - width, y, w: width, h } : i === 2 ? { x, y: y + h - width, w, h: width } : { x, y, w: width, h }) };
  });

  const texts = (node, style, opacity, out) => {
    const el = node.parentElement, range = document.createRange(), lines = [];
    for (const word of node.data.matchAll(/\S+/g)) {
      range.setStart(node, word.index);
      range.setEnd(node, word.index + word[0].length);
      // A word that is longer than its line lies on two.
      const rect = [...range.getClientRects()].find((r) => r.width > 0);
      if (!rect) continue;
      const line = lines.at(-1);
      if (line && Math.abs(line.top - rect.top) < rect.height / 2) { line.words.push(word[0]); line.right = rect.right; } else lines.push({ words: [word[0]], left: rect.left, right: rect.right, top: rect.top, height: rect.height });
    }
    if (!lines.length) return;
    const svg = el.ownerSVGElement, scale = svg ? el.getScreenCTM().a : el.offsetWidth ? el.getBoundingClientRect().width / el.offsetWidth : 1;
    const size = px(style.fontSize) * scale, lineHeight = lines.length > 1 ? lines[1].top - lines[0].top : style.lineHeight === 'normal' || svg ? lines[0].height : px(style.lineHeight) * scale;
    const color = colorOf(svg ? style.fill : style.color, opacity);
    if (!color) return;
    const align = /center|right|end/.test(style.textAlign) && !svg ? (style.textAlign.includes('center') ? 'center' : 'right') : undefined;
    const upper = (value) => style.textTransform === 'uppercase' ? value.toUpperCase() : value;
    const write = (some, align) => {
      const left = Math.min(...some.map((line) => line.left)), right = Math.max(...some.map((line) => line.right));
      out.push({ kind: 'text', name: some[0].words.join(' ').slice(0, 40), text: some.map((line) => upper(line.words.join(' '))).join('\n'), x: left, y: some[0].top + down + (some[0].height - lineHeight) / 2, w: right - left, h: lineHeight * some.length, size, lineHeight, spacing: px(style.letterSpacing) / px(style.fontSize) * 100, align, color, ...fontOf(style) });
    };
    // A text that begins behind another one in the same line cannot be one block.
    const at = (line) => align === 'center' ? (line.left + line.right) / 2 : align ? line.right : line.left;
    if (lines.some((line) => Math.abs(at(line) - at(lines[0])) > 1.5)) lines.forEach((line) => write([line])); else write(lines, align);
  };

  const paint = (value, svg, opacity) => {
    if (!value || value === 'none') return undefined;
    const link = value.match(/url\("?#([^")]+)/);
    if (!link) return colorOf(value, opacity);
    const stop = svg.querySelector(`#${CSS.escape(link[1])} stop`);
    return stop ? colorOf(getComputedStyle(stop).stopColor, opacity) : undefined;
  };
  const drawing = (svg, opacity, out) => {
    for (const shape of svg.querySelectorAll('path, circle, ellipse, rect, line, polyline, polygon, text')) {
      if (shape.closest('defs, clipPath, mask, pattern, symbol')) continue;
      const style = getComputedStyle(shape);
      let alpha = opacity;
      for (let el = shape; el !== svg; el = el.parentElement) alpha *= Number(getComputedStyle(el).opacity);
      if (style.visibility === 'hidden' || style.display === 'none' || alpha < 0.02) continue;
      if (shape.tagName === 'text') { for (const node of [...shape.childNodes].flatMap((n) => n.nodeType === 3 ? n : [...n.childNodes])) if (node.nodeType === 3) texts(node, getComputedStyle(node.parentElement), alpha, out); continue; }
      const fill = shape.tagName === 'line' ? undefined : paint(style.fill, svg, alpha * Number(style.fillOpacity)), color = paint(style.stroke, svg, alpha * Number(style.strokeOpacity));
      const matrix = shape.getScreenCTM(), scale = Math.sqrt(Math.abs(matrix.a * matrix.d - matrix.b * matrix.c)), length = shape.getTotalLength();
      if ((!fill && !color) || !(length > 0)) continue;
      const steps = Math.min(400, Math.max(12, Math.ceil(length * scale / 0.7))), step = length / steps, parts = [];
      let before;
      for (let i = 0; i <= steps; i++) {
        const at = shape.getPointAtLength(i * step);
        // The pen was lifted between these two points.
        if (!before || Math.hypot(at.x - before.x, at.y - before.y) > step * 1.6) parts.push([]);
        const { x, y } = new DOMPoint(at.x, at.y).matrixTransform(matrix);
        parts.at(-1).push([x, y + down]);
        before = at;
      }
      const kept = parts.filter((part) => part.length > 1).map((points) => {
        const closed = Math.hypot(points[0][0] - points.at(-1)[0], points[0][1] - points.at(-1)[1]) < 0.4 && points.length > 3;
        // Points on a straight line say nothing.
        const bent = points.filter(([x, y], i) => { if (!i || i === points.length - 1) return true; const [a, b] = points[i - 1], [c, d] = points[i + 1]; return Math.abs((x - a) * (d - b) - (y - b) * (c - a)) > 0.012; });
        return { points: closed ? bent.slice(0, -1) : bent, closed };
      }).filter(({ points }) => points.length > 1);
      if (kept.length) out.push({ kind: 'vector', name: shape.tagName, parts: kept, fill, stroke: color ? { color, width: px(style.strokeWidth) * scale } : undefined });
    }
  };

  const pseudo = (el, which, rect, opacity, out) => {
    const style = getComputedStyle(el, which);
    if (style.content === 'none' || style.content === 'normal' || style.display === 'none') return;
    const w = px(style.width), h = px(style.height), alpha = opacity * Number(style.opacity), looks = box(style, { width: w, height: h }, alpha);
    if (!w || !h || (!looks.fill && !looks.stroke)) return;
    const own = getComputedStyle(el), free = style.position === 'absolute';
    const x = rect.left + px(own.borderLeftWidth) + (free ? px(style.left) : px(own.paddingLeft)), y = rect.top + down + px(own.borderTopWidth) + (free ? px(style.top) : (rect.height - h) / 2);
    out.push({ kind: 'frame', name: 'Mark', x, y, w, h, ...looks, children: [] });
  };

  const walk = (el, opacity, clip, out) => {
    const style = getComputedStyle(el), rect = el.getBoundingClientRect();
    const alpha = opacity * Number(style.opacity);
    // Also what is folded away in a closed <details>.
    if (style.display !== 'contents' && !el.checkVisibility()) return;
    if (style.display === 'none' || alpha < 0.02 || /^(SCRIPT|STYLE|NOSCRIPT|LINK|TEMPLATE)$/.test(el.tagName)) return;
    if (style.display !== 'contents' && (rect.width <= 1 || rect.height <= 1) && style.overflow !== 'visible') return;
    if (rect.width && (rect.right <= clip.left || rect.left >= clip.right || rect.bottom <= clip.top || rect.top >= clip.bottom) && style.position !== 'fixed') return;
    const hidden = style.visibility === 'hidden';
    if (el.dataset.figPicture && !hidden) {
      const shapes = pictures[el.dataset.figPicture];
      const { x, y } = place(rect);
      out.push({ kind: 'frame', name: 'Picture', ...place(rect), ...box(style, rect, alpha), clip: true, children: shapes.map(({ color: [r, g, b], points }) => ({ kind: 'vector', name: 'Shape', parts: [{ points: points.map(([u, v]) => [x + u, y + v]), closed: true }], fill: { r, g, b, a: 1 }, stroke: { color: { r, g, b, a: 1 }, width: 1 } })) });
      return;
    }
    if (el.matches('.tree-card-gems i')) {
      const { x, y, w, h } = place(rect);
      out.push({ kind: 'vector', name: 'Gem', parts: [{ points: [[x + w / 2, y], [x + w, y + h / 2], [x + w / 2, y + h], [x, y + h / 2]], closed: true }], fill: colorOf(style.backgroundColor, alpha) });
      return;
    }
    if (el.tagName.toLowerCase() === 'svg') { if (!hidden) { const inside = []; drawing(el, alpha, inside); if (inside.length) out.push({ kind: 'frame', name: 'Icon', ...place(rect), children: inside }); } return; }

    const looks = hidden ? { radii: [0, 0, 0, 0], lines: [] } : box(style, rect, alpha);
    // The edge of a card runs through several colors. Its second one is the one that tells the rarity.
    if (el.matches('.tree-card-body')) looks.fill = colorOf(style.backgroundImage.match(/rgba?\([^)]+\)/g)?.[1] ?? '#fff', alpha);
    const clips = /hidden|clip|auto|scroll/.test(style.overflow) && el !== document.body && rect.height > 0;
    const seen = looks.fill || looks.stroke || looks.lines.length, inside = seen || clips ? [] : out;
    const inner = clips ? { left: Math.max(clip.left, rect.left), right: Math.min(clip.right, rect.right), top: Math.max(clip.top, rect.top), bottom: Math.min(clip.bottom, rect.bottom) } : clip;
    // The dark ends of a card, in steps, because a fill of the design file has one color.
    if (el.matches('.tree-card-words')) for (const [from, to, colors] of [[0, 0.22, [[8, 20, 36, 0.62], [8, 20, 36, 0]]], [0.71, 1, [[6, 18, 24, 0], [6, 18, 24, 0.66], [6, 18, 24, 0.9]]]]) {
      const { x, y, w, h } = place(rect), steps = 14, tall = (to - from) * h / steps;
      for (let i = 0; i < steps; i++) {
        const at = (i + 0.5) / steps * (colors.length - 1), a = colors[Math.floor(at)], b = colors[Math.floor(at) + 1], [r, g, blue, strong] = a.map((v, c) => v + (b[c] - v) * (at % 1));
        inside.push({ kind: 'rectangle', name: 'Shade', x, y: y + from * h + i * tall, w, h: tall, fill: { r: r / 255, g: g / 255, b: blue / 255, a: Math.round(strong * alpha * 1000) / 1000 } });
      }
    }
    if (!hidden) pseudo(el, '::before', rect, alpha, inside);
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && !hidden) {
      const words = el.tagName === 'SELECT' ? el.selectedOptions[0]?.text : el.type === 'file' ? 'Chọn tệp…' : /checkbox|radio|range/.test(el.type) ? '' : el.value || el.placeholder;
      const size = px(style.fontSize), lineHeight = Math.round(size * 1.4);
      if (words) inside.push({ kind: 'text', name: 'Value', text: words, x: rect.left + px(style.paddingLeft) + 1, y: rect.top + down + (rect.height - lineHeight) / 2, w: Math.max(20, rect.width - px(style.paddingLeft) - px(style.paddingRight)), h: lineHeight, size, lineHeight, spacing: 0, color: colorOf(style.color, alpha * (el.value ? 1 : 0.6)), ...fontOf(style) });
      if (/checkbox|radio/.test(el.type) && !seen) inside.push({ kind: 'frame', name: 'Choice', ...place(rect), fill: colorOf('#fff'), stroke: { color: colorOf('#8C857B'), width: 1.5 }, radii: Array(4).fill(el.type === 'radio' ? rect.width / 2 : 3), lines: [], children: [] });
    }
    if ((el.type === 'range' || el.tagName === 'PROGRESS') && !hidden) {
      const slides = el.type === 'range', low = Number(el.min || 0), part = Math.max(0, (Number(el.value) - low) / (Number(el.max || 100) - low)), { x, y, w, h } = place(rect), accent = colorOf(slides ? (style.accentColor === 'auto' ? '#2D6A4F' : style.accentColor) : style.getPropertyValue('--bar').trim() || (style.accentColor === 'auto' ? '#2D6A4F' : style.accentColor)), bar = { kind: 'frame', name: 'Bar', x, y: y + h / 2 - 3, h: 6, radii: [3, 3, 3, 3], children: [] };
      inside.push({ ...bar, w, fill: colorOf('#E5DFD3') }, { ...bar, w: Math.max(6, w * part), fill: accent });
      if (slides) inside.push({ ...bar, name: 'Knob', x: x + (w - 16) * part, y: y + h / 2 - 8, w: 16, h: 16, radii: [8, 8, 8, 8], fill: accent });
    }
    if (style.display === 'list-item' && /^disc/.test(style.listStyleType) && !hidden) {
      const size = px(style.fontSize), lineHeight = px(style.lineHeight) || size * 1.4;
      inside.push({ kind: 'text', name: 'Dot', text: style.listStyleType === 'disc' ? '\u2022' : style.listStyleType === 'disclosure-open' ? '\u25BE' : '\u25B8', x: style.listStyleType === 'disc' ? rect.left - 14 : rect.left + px(style.paddingLeft), y: rect.top + down, w: 8, h: lineHeight, size, lineHeight, spacing: 0, color: colorOf(style.color, alpha), ...fontOf(style) });
    }
    const level = (node) => { if (node.nodeType !== 1) return 0; const s = getComputedStyle(node); return s.position === 'static' ? 0 : px(s.zIndex) || 0.5; };
    for (const node of [...el.childNodes].map((node) => [level(node), node]).sort((a, b) => a[0] - b[0]).map(([, node]) => node)) {
      if (node.nodeType === 1 && !node.matches('dialog[open]')) walk(node, alpha, inner, inside);
      if (node.nodeType === 3 && !hidden && node.data.trim()) {
        const range = document.createRange();
        range.selectNodeContents(node);
        const at = range.getBoundingClientRect();
        if (at.width > 0 && at.right > inner.left + 2 && at.left < inner.right - 2 && at.bottom > inner.top && at.top < inner.bottom) texts(node, style, alpha, inside);
      }
    }
    if (!hidden) pseudo(el, '::after', rect, alpha, inside);
    if (inside !== out) out.push({ kind: 'frame', name: nameOf(el), ...place(rect), ...looks, clip: clips, children: [...sideLines(looks.lines, rect), ...inside] });
  };

  const out = [], all = { left: 0, top: -1e5, right: innerWidth, bottom: 1e5 };
  walk(document.body, 1, all, out);
  const dialog = document.querySelector('dialog[open]');
  if (dialog) {
    const back = colorOf(getComputedStyle(dialog, '::backdrop').backgroundColor);
    if (back) out.push({ kind: 'rectangle', name: 'Backdrop', x: 0, y: 0, w: innerWidth, h: height, fill: back });
    walk(dialog, 1, all, out);
  }
  return { background: colorOf(getComputedStyle(document.body).backgroundColor) ?? { r: 1, g: 1, b: 1, a: 1 }, children: out };
}
