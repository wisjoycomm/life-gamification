// Draws the pages of states-and-cases.mjs with small copies of the screens. draw-the-running-app-into-the-design-file.mjs calls it.
import { linksLine, refLine } from './links.mjs';
import { cases, growth, states } from './states-and-cases.mjs';

export const screensOfCases = [...states.cards, ...growth.steps, ...cases.rows.flatMap(({ steps }) => steps)].map(({ screen }) => screen).filter(Boolean);

const K = 0.5, W = 390 * K, H = 844 * K;

/** A small picture needs no points that lie closer together than this, and no shapes that are smaller. */
const thin = ({ points, closed }, k) => {
  const kept = [];
  for (const [x, y] of points) if (!kept.length || Math.hypot(x * k - kept.at(-1)[0], y * k - kept.at(-1)[1]) > 1.3) kept.push([x * k, y * k]);
  return { points: kept, closed };
};
/** Only paint may be left out. An icon keeps all its parts. */
const tiny = ({ points }) => { const xs = points.map(([x]) => x), ys = points.map(([, y]) => y); return (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys)) < 5; };
/** Everything of a drawn screen at another size. */
const small = (item, k) => ({
  ...item, ...Object.fromEntries(['x', 'y', 'w', 'h', 'size', 'lineHeight'].filter((key) => item[key] !== undefined).map((key) => [key, item[key] * k])),
  ...(item.stroke && { stroke: { ...item.stroke, width: item.stroke.width * k } }), ...(item.radii && { radii: item.radii.map((r) => r * k) }),
  ...(item.parts && { parts: item.parts.map((part) => part.points.length > 12 ? thin(part, k) : { ...part, points: part.points.map(([x, y]) => [x * k, y * k]) }).filter(({ points }) => points.length > 1) }),
  ...(item.children && { children: item.children.map((child) => small(child, k)).filter((child) => !child.parts || (child.parts.length && !(child.name === 'Shape' && child.parts.every(tiny)))) }),
});

/** Lines are broken here, so that they look the same in every program. */
function fold(text, width, size) {
  const most = width / (size * 0.56);
  return text.split('\n').flatMap((part) => part.split(' ').reduce((lines, word) => {
    if (lines.length && `${lines.at(-1)} ${word}`.length <= most) lines[lines.length - 1] += ` ${word}`; else lines.push(word);
    return lines;
  }, []));
}

export function drawStatesAndCases({ newPage, write, words, hex, drawn, screens }) {
  const ink = hex('1C1917'), soft = hex('57534E'), white = hex('FFFFFF'), edge = hex('D6CFC2'), round = (r) => [r, r, r, r];
  /** Returns how high the text is. `up`: the text ends at `y`. */
  const block = (page, text, x, y, width, size, { weight = 500, color = ink, align, up } = {}) => {
    const lines = fold(text, width, size), line = Math.round(size * 1.4), h = lines.length * line;
    write(page, { kind: 'text', name: text.slice(0, 40), text: lines.join('\n'), x, y: up ? y - h : y, w: width, h, size, lineHeight: line, spacing: 0, family: 'Inter', weight, color, align }, 0, 0);
    return h;
  };
  const arrow = (page, points, code) => {
    const color = hex(code), [x, y] = points.at(-1), [u, v] = points.at(-2), length = Math.hypot(x - u, y - v), dx = (x - u) / length, dy = (y - v) / length;
    write(page, { kind: 'vector', name: 'Mũi tên', parts: [{ points: [...points.slice(0, -1), [x - dx * 8, y - dy * 8]], closed: false }], stroke: { color, width: 2.5 } }, 0, 0);
    write(page, { kind: 'vector', name: 'Đầu mũi tên', parts: [{ points: [[x, y], [x - dx * 12 - dy * 6, y - dy * 12 + dx * 6], [x - dx * 12 + dy * 6, y - dy * 12 - dx * 6]], closed: true }], fill: color }, 0, 0);
  };
  const picture = (page, { screen, card, sub, tap }, x, y, color) => {
    if (card) {
      const night = hex('292524'), frame = write(page, { kind: 'frame', name: 'Ngoài app', x, y, w: W, h: H, fill: night, stroke: { color: edge, width: 1 }, radii: round(16), clip: true, children: [] }, 0, 0);
      write(frame, { kind: 'text', name: 'Ngoài app', text: card, x: 10, y: H / 2 - 50, w: W - 20, h: 56, size: 20, lineHeight: 28, spacing: 0, family: 'Inter', weight: 700, color: white, align: 'center' }, 0, 0);
      write(frame, { kind: 'text', name: sub, text: sub, x: 10, y: H / 2 + 14, w: W - 20, h: 18, size: 13, lineHeight: 18, spacing: 0, family: 'Inter', weight: 500, color: edge, align: 'center' }, 0, 0);
      return;
    }
    const { background, children, spots } = drawn[screen];
    const frame = write(page, { kind: 'frame', name: `Ảnh nhỏ · ${screen} · ${screens[screen].name}`, x, y, w: W, h: H, fill: background, stroke: { color: edge, width: 1 }, radii: round(16), clip: true, children: [] }, 0, 0);
    for (const child of children) write(frame, small(child, K), 0, 0);
    const spot = tap && spots[tap - 1];
    // A button further down than the small picture shows gets no outline.
    if (spot && (spot.y + spot.height / 2) * K < H) write(page, { kind: 'rectangle', name: 'Nút được bấm', x: x + spot.x * K - 4, y: y + spot.y * K - 4, w: spot.width * K + 8, h: spot.height * K + 8, stroke: { color: hex(color), width: 3 }, radii: round(14) }, 0, 0);
  };
  const heading = (page, { title, note }, x, y) => {
    words(page, title, x, y, 1700, 26, { family: 'Playfair Display', weight: 700 });
    if (note) words(page, note, x, y + 40, 1900, 15, { weight: 500, color: soft });
  };
  const top = (page, { title, note }) => {
    words(page, title, 0, -260, 1700, 40, { family: 'Playfair Display', weight: 700 });
    words(page, note, 0, -198, 2100, 18, { weight: 500, color: soft });
    words(page, linksLine, 0, -168, 2300, 14, { weight: 600, color: hex('3730A3') });
  };

  // ---- The states.
  const page = newPage(states.name), stepX = W + 230, stepY = H + 330, place = {};
  top(page, states);
  for (const card of states.cards) {
    const x = card.column * stepX, y = card.row * stepY;
    place[card.id] = { x, y, middle: x + W / 2, below: y + H + 92 };
    picture(page, card, x, y);
    words(page, card.title, x, y + H + 10, W + 60, 17, { weight: 700 });
    block(page, card.text, x, y + H + 36, W + 24, 12.5, { color: soft });
  }
  const gap = 230;
  for (const { from, to, down, up, undo, corner, over, under, back, and, text, shift, color } of states.arrows) {
    const say = (x, y, width, more) => block(page, text, x, y, width, 13, { weight: 600, color: hex(color), ...more });
    if (from) {
      const a = place[from], b = place[to], level = a.y + H / 2;
      arrow(page, [[a.x + W + 10, level], [b.x - 10, level]], color);
      say(a.x + W + 22, level - 8, gap - 44, { align: 'center', up: true });
    } else if (undo) {
      // Back to the card on the left, below the arrow that leads here.
      const a = place[undo[0]], b = place[undo[1]], level = a.y + H * 0.72;
      arrow(page, [[a.x - 10, level], [b.x + W + 10, level]], color);
      say(b.x + W + 22, level + 10, gap - 44, { align: 'center' });
    } else if (down) {
      const a = place[down[0]], b = place[down[1]], x = a.middle + shift;
      arrow(page, [[x, a.below + 4], [x, b.y - 10]], color);
      if (shift > 0) say(x + 12, b.y - 46, 150); else say(x - 78, b.y - 56, 68, { align: 'right' });
    } else if (up) {
      const a = place[up[0]], b = place[up[1]], x = a.middle + shift;
      arrow(page, [[x, a.y - 10], [x, b.below + 4]], color);
      say(x + 12, a.y - 46, 140);
    } else if (corner) {
      const a = place[corner[0]], b = place[corner[1]], x = a.x + W + 60, y = b.y - 90;
      arrow(page, [[a.x + W + 10, a.y + H - 40], [x, a.y + H - 40], [x, y], [b.middle - 50, y], [b.middle - 50, b.y - 10]], color);
      say(x + 12, y - 8, 160, { up: true });
    } else if (over) {
      const a = place[over[0]], b = place[over[1]], c = place[and], y = -54;
      arrow(page, [[c.middle, -10], [c.middle, y], [b.middle, y], [b.middle, -10]], color);
      arrow(page, [[a.middle, -10], [a.middle, y + 4]], color);
      say(b.middle + 20, y - 8, 500, { up: true });
    } else if (under) {
      const a = place[under[0]], b = place[under[1]], c = place[and], y = a.below + 60, x = b.x - 64;
      arrow(page, [[c.middle, c.below + 20], [c.middle, y], [x, y], [x, b.y + H - 40], [b.x - 10, b.y + H - 40]], color);
      arrow(page, [[a.middle, a.below + 4], [a.middle, y - 4]], color);
      say(x + 16, y + 10, 900);
    } else {
      const a = place[back[0]], b = place[back[1]], x = a.x - 34, y = b.y + H - 80;
      arrow(page, [[a.x - 10, a.y + H - 60], [x, a.y + H - 60], [x, y], [b.x - 10, y]], color);
      say(x - 250, a.y + H / 2 - 30, 200, { align: 'right' });
    }
  }
  /** The middle of a garden, larger than in the other pictures. */
  const plot = { x: 25, y: 300, w: 340, h: 330 }, L = 0.72;
  const garden = (page, screen, x, y) => {
    const { children } = drawn[screen], frame = write(page, { kind: 'frame', name: `Cây · ${screens[screen].name}`, x, y, w: plot.w * L, h: plot.h * L, fill: white, stroke: { color: edge, width: 1 }, radii: round(16), clip: true, children: [] }, 0, 0);
    // Only the painted garden. The words and buttons of the screen are not part of it.
    const painted = (items) => items.flatMap((item) => item.name === 'Picture' && item.h > 500 ? [item] : painted(item.children ?? []));
    for (const item of painted(children)) write(frame, small(item, L), plot.x * L, plot.y * L);
  };
  let y = 2 * stepY + 20;
  heading(page, growth, 0, y);
  y += 90;
  growth.steps.forEach((step, i) => {
    const w = plot.w * L, h = plot.h * L, x = i * (w + 90);
    garden(page, step.screen, x, y);
    block(page, step.text, x, y + h + 12, w + 40, 14, { weight: 600 });
    if (i) arrow(page, [[x - 80, y + h / 2], [x - 10, y + h / 2]], '15803D');
  });
  y += plot.h * L + 170;
  for (const { title, head, rows, widths } of states.tables) {
    heading(page, { title }, 0, y);
    y += 56;
    const full = widths.reduce((sum, width) => sum + width);
    for (const [i, row] of [head, ...rows].entries()) {
      const size = i ? 14 : 13, lines = Math.max(...row.map((cell, c) => fold(cell, widths[c] - 28, size).length)), h = lines * Math.round(size * 1.4) + 24;
      write(page, { kind: 'rectangle', name: `Hàng ${i}`, x: 0, y, w: full, h, fill: i ? white : hex('EDE6D8'), stroke: { color: edge, width: 1 } }, 0, 0);
      let x = 0;
      row.forEach((cell, c) => { if (cell) block(page, cell, x + 14, y + 12, widths[c] - 28, size, { weight: i && c ? 500 : 700, color: i ? ink : soft }); x += widths[c]; });
      y += h;
    }
    y += 90;
  }

  // ---- The cases.
  const second = newPage(cases.name), step = W + 190;
  top(second, cases);
  y = -110;
  for (const row of cases.rows) {
    heading(second, row, 0, y);
    // Beside the title: how it ends for the tree.
    const wide = row.result.length * 9 + 28, from = Math.round(row.title.length * 13.6) + 30;
    write(second, { kind: 'frame', name: 'Kết quả', x: from, y: y + 4, w: wide, h: 28, fill: hex(row.color), radii: round(14), children: [{ kind: 'text', name: row.result, text: row.result, x: from + 6, y: y + 9, w: wide - 12, h: 18, size: 13, lineHeight: 18, spacing: 0, family: 'Inter', weight: 700, color: white, align: 'center' }] }, 0, 0);
    words(second, refLine(row.ref, row.ref[0] === 'hunt' ? 'Săn cảnh hiếm' : 'Luật'), 0, y + 64, 1900, 13, { weight: 600, color: hex('3730A3') });
    y += 106;
    row.steps.forEach((item, i) => {
      const x = i * step;
      picture(second, item, x, y, row.color);
      block(second, item.text, x, y + H + 12, W + 90, 14, { weight: 600 });
      if (!item.then) return;
      arrow(second, [[x + W + 10, y + H / 2], [x + step - 10, y + H / 2]], row.color);
      block(second, item.then, x + W + 16, y + H / 2 - 10, step - W - 32, 13, { weight: 600, color: hex(row.color), align: 'center', up: true });
    });
    y += H + 130;
  }
}
