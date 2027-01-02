#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { readScreen, tracePicture } from './read-one-screen.mjs';
import { drawStatesAndCases, screensOfCases } from './draw-states-and-cases.mjs';
import { linksLine, refLine } from './links.mjs';
import { clock, pages, screens } from './screens-and-flow.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const { values } = parseArgs({ options: {
  url: { type: 'string', default: 'http://127.0.0.1:3000' },
  file: { type: 'string', default: join(root, 'design/lifeos-rpg-screens.figcraft') },
  work: { type: 'string', default: join(root, '.tmp/design-file') },
  only: { type: 'string' },
  times: { type: 'boolean' },
  help: { type: 'boolean', short: 'h' },
} });
if (values.help) {
  console.log(`node draw-the-running-app-into-the-design-file.mjs [--url http://127.0.0.1:3000] [--file design/lifeos-rpg-screens.figcraft]

Opens every screen of the running web app in Vietnamese and draws it into the design file as frames, texts and
shapes, with arrows that show how one gets from screen to screen. It replaces the pages with screens; other pages
(System, Octalysis & Flow) stay as they are. The list of screens and arrows is in screens-and-flow.mjs, and the words
of the two pages about the states and cases of a session are in states-and-cases.mjs.
--only S3,S7  reads only these screens and writes nothing but <work>/document.json, to try something out.
--times       prints the seconds each screen took.
--work        a folder for what it needs on the way. Takes about three minutes.
Needs the app at --url, Playwright, and the commands zip and unzip.`);
  process.exit(0);
}
const { chromium } = createRequire(join(root, 'web/package.json'))('playwright');
mkdirSync(values.work, { recursive: true });
execFileSync('unzip', ['-q', '-o', values.file, '-d', values.work]);
const doc = JSON.parse(readFileSync(join(values.work, 'document.json'), 'utf8'));

// ---- Read the screens.
// A browser of its own for each of the three that read, because one browser paints one garden at a time.
const [browser, ...more] = await Promise.all([chromium.launch(), chromium.launch(), chromium.launch()]), errors = [];
const phone = { width: 390, height: 844 }, desktop = { width: 1440, height: 900 }, look = { locale: 'vi-VN', reducedMotion: 'reduce', timezoneId: 'Asia/Ho_Chi_Minh' };
const first = await browser.newContext({ viewport: phone, ...look });
const begin = await first.newPage();
await begin.goto(values.url);
await begin.goto(new URL('/#account', values.url).href);
await begin.getByLabel('Tên nhân vật').fill('Kai');
await begin.locator('form:has(input[name=name]) button[type=submit]').click();
await begin.getByText('Đã lưu tên.').waitFor();
await begin.goto(new URL('/#focus', values.url).href);
await begin.locator('.focus-start').waitFor();
await begin.waitForTimeout(500);
const storageState = await first.storageState({ indexedDB: true });
await first.close();
/** The same device after signing in to an account with Premium, offline. Its row: SyncRow in web/src/store/db.ts. */
const withPremium = structuredClone(storageState);
withPremium.origins[0].indexedDB.find(({ name }) => name === 'lifeos').stores.find(({ name }) => name === 'sync')
  .records.push({ value: { id: 'main', account: { id: 'kai', email: 'kai@example.com' }, signedIn: true, premium: true, rejected: [] } });

/** Signed in without Premium, in a party with one friend. */
const withParty = structuredClone(withPremium);
withParty.origins[0].indexedDB.find(({ name }) => name === 'lifeos').stores.find(({ name }) => name === 'sync').records.at(-1).value.premium = false;
const party = { code: 'KAILAN', me: 'kai', streak: 3, now: new Date(clock).toISOString(), members: [{ id: 'kai', name: 'Kai', online: true, today: true }, { id: 'lan', name: 'Lan', online: true, today: true }] };

/** A young tree in the middle of the garden, on a phone. */
const byYoungTree = ({ points }) => points.every(([x, y]) => x > 110 && x < 280 && y > 380 && y < 580);

async function read(id, browser, tracer) {
  const started = performance.now(), screen = screens[id], view = screen.wide ? desktop : phone;
  const context = await browser.newContext({ viewport: view, ...look, ...(!screen.new && { storageState: screen.premium ? withPremium : screen.party ? withParty : storageState }) }), page = await context.newPage();
  page.setDefaultTimeout(30_000);
  page.on('pageerror', (error) => errors.push(`${id}: ${error.message}`));
  if (screen.party) await page.route('**/api/v1/party', (route) => route.fulfill({ json: party }));
  // A fixed time, so that a picture does not depend on when it was made. Players cannot choose the weather, and at ten in
  // the morning of that day the home number 22 below has clear weather (weatherAt in web/src/ui/focus/climate.ts).
  const time = screen.clock ?? clock;
  await page.addInitScript((time) => { const Real = Date, off = time - Real.now(); window.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + off); } static now() { return Real.now() + off; } }; }, time);
  if (!screen.new) {
    const focus = typeof screen.focus === 'function' ? screen.focus() : screen.focus ?? {};
    const text = JSON.stringify({ introduced: true, home: 22, kept: ['hills'], place: null, history: [{ status: 'grown', target: 'INT', note: '', minutes: 50 }], ...focus }).replaceAll(/"at":(\d{13})/g, (all, at) => at > begun ? `"at":${time}` : all); // A session that ends `now`.
    await page.addInitScript((patch) => { const saved = JSON.parse(localStorage['lifeos-focus'] ?? '{"state":{},"version":0}'); Object.assign(saved.state, JSON.parse(patch)); localStorage['lifeos-focus'] = JSON.stringify(saved); }, text);
  }
  await page.goto(new URL(screen.new ? '/' : `/#${screen.view}`, values.url).href);
  await page.locator('.app-shell').first().waitFor();
  if (screen.view === 'focus') await page.locator('.focus-art canvas').waitFor();
  await page.waitForTimeout(700);
  await screen.after?.(page);
  await page.waitForTimeout(screen.view === 'focus' ? 1500 : 500);
  // A long screen is shown as a whole. The garden is as high as the screen.
  let height = view.height;
  if (screen.view !== 'focus' && !screen.fold && !(await page.locator('dialog[open]').count())) {
    height = Math.max(height, await page.evaluate(() => document.documentElement.scrollHeight));
    await page.setViewportSize({ width: view.width, height });
    await page.waitForTimeout(500);
  }
  // A picture of a tree is a sketch until the app has painted it. Behind a dialog the app paints nothing more.
  await page.waitForFunction(() => ![...document.querySelectorAll('.tree-picture')].some((el) => !el.matches('.tree-card-live') && !document.querySelector('dialog[open]') && el.checkVisibility() && !el.querySelector('img')?.complete), undefined, { timeout: 25_000 });
  // Canvases, images and drawings with very many parts become flat shapes.
  const marked = await page.evaluate(() => [...document.querySelectorAll('canvas, img, svg')].filter((el) => {
    const { width, height: h } = el.getBoundingClientRect(), { position, pointerEvents } = getComputedStyle(el);
    // The layer for sparks and the like lies over the whole page and is empty.
    if (position === 'fixed' && pointerEvents === 'none') return false;
    // What a dialog keeps out of sight below the screen cannot be photographed.
    const { top, bottom } = el.getBoundingClientRect();
    if (top >= innerHeight || bottom <= 0) return false;
    return width > 30 && h > 30 && el.checkVisibility() && (el.tagName !== 'svg' || el.querySelectorAll('*').length > 250);
  }).map((el, i) => { el.dataset.figPicture = i; const { x, y, width, height: h } = el.getBoundingClientRect(); return { x, y, width, height: h, big: width * h > 60_000 }; }));
  const pictures = [];
  for (const [i, { big, ...clip }] of marked.entries()) {
    const only = await page.addStyleTag({ content: `dialog::backdrop { background: none !important } body * { visibility: hidden !important } [data-fig-picture="${i}"], [data-fig-picture="${i}"] * { visibility: visible !important }` });
    const src = `data:image/png;base64,${(await page.screenshot({ clip })).toString('base64')}`;
    await only.evaluate((style) => style.remove());
    // The page allows no images from data: addresses in every place, so an empty page does the work.
    const trace = (how) => tracer.evaluate(tracePicture, { src, width: clip.width, height: clip.height, ...how });
    const shapes = await trace(big && screen.sharp ? { step: 1.3, colors: 32, smallest: 8 } : big ? { step: screen.wide ? 4 : 2.2, colors: 22, smallest: 16 } : clip.width > 200 ? { step: 1, colors: 14, smallest: 5 } : { step: 2, colors: 10, smallest: 8 });
    // The rough picture would lose a young tree, so that part lies on top once more with more detail.
    if (big && screen.fine) shapes.push(...(await trace({ step: 1.2, colors: 26, smallest: 5 })).filter(byYoungTree));
    pictures.push(shapes);
  }
  const drawn = await page.evaluate(readScreen, { pictures, height });
  const spots = [];
  for (const selector of screen.press ?? []) spots.push(await page.locator(selector).first().boundingBox());
  await page.screenshot({ path: join(values.work, `${id}.png`) });
  if (values.times) console.log(id, Math.round((performance.now() - started) / 100) / 10);
  await context.close();
  return { ...drawn, width: view.width, height, spots };
}
const wanted = values.only?.split(',') ?? [...new Set([...pages.flatMap((page) => page.rows.flatMap((row) => row.screens.filter(Boolean))), ...screensOfCases])];
const begun = Date.now() - 60_000, drawn = {}, tried = new Set(), queue = [...wanted];
await Promise.all([browser, ...more].map(async (own) => { const tracer = await own.newPage(); for (let id = queue.shift(); id; id = queue.shift()) try { drawn[id] = await read(id, own, tracer); } catch (error) { if (!tried.has(id)) { tried.add(id); queue.push(id); continue; } errors.push(`${id}: ${error.message.split('\n').slice(0, 3).join(' ')}`); } }));
await Promise.all([browser, ...more].map((own) => own.close()));
if (errors.length) { console.error(errors.join('\n')); if (!values.only) process.exit(1); }

// ---- Write them. Every node has only the fields that the nodes of its kind had in this file before.
const nodes = doc.nodes, oldPages = doc.pages.map((id) => nodes[id]), kept = oldPages.filter(({ name }) => name.startsWith('System') || /System, Octalysis/.test(name));
const remove = (id) => { for (const child of nodes[id].children ?? []) remove(child); delete nodes[id]; };
for (const page of oldPages) if (!kept.includes(page)) remove(page.id);
let last = Math.max(...Object.keys(nodes).map(Number));
const round = (value) => Math.round(value * 100) / 100;
const hex = (code) => { const [r, g, b] = code.match(/\w\w/g).map((v) => parseInt(v, 16) / 255); return { r, g, b, a: 1 }; };
const solid = ({ r, g, b, a }) => [{ type: 'solid', color: { r: +r.toFixed(5), g: +g.toFixed(5), b: +b.toFixed(5), a: 1 }, opacity: a, visible: true, blend: 'normal' }];
const line = (weight, more) => ({ weight: round(weight), align: 'inside', sides: null, cap_start: 'none', cap_end: 'none', join: 'miter', miter_limit: 4, dashes: [], ...more });
const styles = { 400: 'Regular', 500: 'Medium', 600: 'Semi Bold', 700: 'Bold' };
const fonts = new Set();

function add(parent, node) {
  const id = ++last;
  nodes[id] = { id, ...node, parent };
  (nodes[parent].children ??= []).push(id);
  return id;
}
/** `ox`, `oy`: where the parent stands, because every place in the file counts from the parent. */
function write(parent, item, ox, oy) {
  const { kind, name, x, y, w, h, fill, stroke } = item, transform = (left, top) => [1, 0, 0, 1, round(left - ox), round(top - oy)];
  if (kind === 'text') {
    const style = styles[item.weight] ?? 'Medium';
    fonts.add(`${item.family}|${style}`);
    // A little more room than the browser took, so that another program does not break the line.
    const slack = item.align ? 4 : 0, wide = w + (item.align ? 8 : 6);
    return add(parent, {
      name, type: 'text', characters: item.text,
      style: { font_family: item.family, font_style: style, font_size: round(item.size), line_height: { unit: 'pixels', value: round(item.lineHeight) }, letter_spacing: { unit: 'percent', value: round(item.spacing || 0) }, decoration: 'none', case: 'original', fills: null, link: null },
      auto_resize: 'height', ...(item.align && { align_h: item.align }), blend: 'normal', transform: transform(item.align === 'right' ? x - 8 : x - slack, y), width: round(wide), height: round(h), fills: solid(item.color),
      child_layout: { sizing_h: 'fixed', sizing_v: 'hug', absolute: false, min_w: null, max_w: null, min_h: null, max_h: null, grid_column: null, grid_row: null, grid_column_span: 0, grid_row_span: 0 },
    });
  }
  if (kind === 'vector') {
    const all = item.parts.flatMap(({ points }) => points), left = Math.min(...all.map(([u]) => u)), top = Math.min(...all.map(([, v]) => v));
    const vertices = [], segments = [], loops = [];
    for (const { points, closed } of item.parts) {
      const from = vertices.length, edge = segments.length;
      for (const [u, v] of points) vertices.push({ x: round(u - left), y: round(v - top), radius: 0 });
      for (let i = 0; i < points.length - (closed ? 0 : 1); i++) segments.push({ a: from + i, b: from + (i + 1) % points.length, ta: [0, 0], tb: [0, 0] });
      if (closed) loops.push(points.map((_, i) => edge + i));
    }
    return add(parent, {
      name, type: 'vector', network: { vertices, segments, regions: item.fill && loops.length ? [{ loops, winding: 'nonZero' }] : [] }, blend: 'normal', transform: transform(left, top),
      width: round(Math.max(...all.map(([u]) => u)) - left), height: round(Math.max(...all.map(([, v]) => v)) - top), ...(item.fill && loops.length && { fills: solid(item.fill) }),
      // A vector always had a stroke in this file, so one without gets a hair in its own color.
      strokes: solid(stroke?.color ?? item.fill), stroke: line(stroke?.width ?? 0.1, { align: 'center' }),
    });
  }
  const looks = { ...(fill && { fills: solid(fill) }), ...(stroke && { strokes: solid(stroke.color), stroke: line(stroke.width, stroke.dashed && { dashes: [4, 4] }) }), ...(item.radii?.some(Boolean) && { corners: { radii: item.radii.map(round), smoothing: 0 } }) };
  if (kind === 'rectangle') return add(parent, { name, type: 'rectangle', blend: 'normal', transform: transform(x, y), width: round(w), height: round(h), ...looks });
  const id = add(parent, { name, type: 'frame', children: [], transform: transform(x, y), width: round(w), height: round(h), ...looks, clip: Boolean(item.clip) });
  for (const child of item.children) write(id, child, x, y);
  return id;
}
const ink = hex('1C1917'), soft = hex('57534E'), indigo = hex('3730A3'), white = hex('FFFFFF');
const words = (parent, text, x, y, w, size, { family = 'Inter', weight = 600, color = ink, align } = {}) => write(parent, { kind: 'text', name: text.slice(0, 40), text, x, y, w, h: Math.round(size * 1.35), size, lineHeight: Math.round(size * 1.35), spacing: 0, family, weight, color, align }, 0, 0);
const dot = (parent, number, x, y) => {
  write(parent, { kind: 'frame', name: `Chỗ bấm ${number}`, x: x - 11, y: y - 11, w: 22, h: 22, fill: indigo, stroke: { color: white, width: 2 }, radii: [11, 11, 11, 11], children: [{ kind: 'text', name: String(number), text: String(number), x: x - 7, y: y - 8, w: 14, h: 16, size: 12, lineHeight: 16, spacing: 0, family: 'Inter', weight: 700, color: white, align: 'center' }] }, 0, 0);
};
const arrow = (parent, points, text, number, at) => {
  const [x, y] = points.at(-1), [u, v] = points.at(-2), length = Math.hypot(x - u, y - v), dx = (x - u) / length, dy = (y - v) / length;
  write(parent, { kind: 'vector', name: `Mũi tên · ${text}`, parts: [{ points: [...points.slice(0, -1), [x - dx * 8, y - dy * 8]], closed: false }], stroke: { color: indigo, width: 2.5 } }, 0, 0);
  write(parent, { kind: 'vector', name: 'Đầu mũi tên', parts: [{ points: [[x, y], [x - dx * 12 - dy * 7, y - dy * 12 + dx * 7], [x - dx * 12 + dy * 7, y - dy * 12 - dx * 7]], closed: true }], fill: indigo }, 0, 0);
  words(parent, `${number ? `${'①②③④⑤⑥'[number - 1]} ` : ''}${text}`, at[0], at[1], at[2], 13, { color: indigo, align: at[3] });
};

const written = [];
function newPage(name) {
  const id = ++last;
  nodes[id] = { id, name, type: 'page', background: { r: 0.9098039, g: 0.8901961, b: 0.8509804, a: 1 }, flows: [], prototype: { device: 'None', background: { r: 0, g: 0, b: 0, a: 1 }, rotation: 'portrait' }, ...(!written.length && { opening: true }), children: [], width: 0, height: 0 };
  Object.assign(nodes[id].prototype, oldPages.find(({ name }) => name) && structuredClone(kept[0].prototype));
  written.push(id);
  return id;
}
if (!values.only) drawStatesAndCases({ newPage, write, words, hex, drawn, screens });
if (!values.only) for (const page of pages) {
  const id = newPage(page.name), wide = page.rows[0].screens.some((name) => screens[name]?.wide), step = (wide ? desktop.width : phone.width) + (wide ? 100 : 150);
  words(id, page.title, 0, -190, 1600, 40, { family: 'Playfair Display', weight: 700 });
  words(id, page.note, 0, -128, 1900, 18, { weight: 500, color: soft });
  words(id, linksLine, 0, -98, 2300, 14, { weight: 600, color: indigo });
  const places = {};
  let y = 0;
  for (const row of page.rows) {
    if (row.title) { words(id, row.title, 0, y - 40, 1400, 26, { family: 'Playfair Display', weight: 700 }); words(id, row.note, 0, y, 1600, 15, { weight: 500, color: soft }); if (row.ref) words(id, refLine(row.ref), 0, y + 24, 1900, 13, { weight: 600, color: indigo }); y += row.ref ? 112 : 90; } else y += 20;
    row.screens.forEach((name, column) => {
      if (!name) return;
      const { width, height, background, children, spots } = drawn[name], x = column * step;
      places[name] = { x, y, width, height, spots };
      words(id, `${name} · ${screens[name].name}`, x, y - 52, width, 17, { weight: 700 });
      if (page.ways[name]) words(id, page.ways[name], x, y - 26, width + 100, 13, { color: indigo });
      const frame = write(id, { kind: 'frame', name: `${name} · ${screens[name].name}`, x, y, w: width, h: height, fill: background, stroke: { color: hex('D6CFC2'), width: 1.5 }, radii: Array(4).fill(wide ? 20 : 28), clip: true, children: [] }, 0, 0);
      for (const child of children) write(frame, child, 0, 0);
      spots.forEach((spot, i) => dot(id, i + 1, x + spot.x + spot.width - 5, y + spot.y + 3));
    });
    y += Math.max(...row.screens.filter(Boolean).map((name) => drawn[name].height)) + 190;
  }
  for (const [from, number, to, text] of page.arrows) {
    const a = places[from], b = places[to], spot = number ? a.spots[number - 1] : undefined;
    if (a.y === b.y) {
      // To the next screen: from the height of what was pressed.
      const level = a.y + (spot ? Math.min(spot.y + spot.height / 2, 800) : 422);
      arrow(id, [[a.x + a.width + 8, level], [b.x - 8, level]], text, number, [a.x + a.width + 4, level - 26, b.x - a.x - a.width - 8, 'center']);
    } else {
      const out = a.x + (spot ? spot.x + spot.width / 2 : a.width / 2), middle = a.y + a.height + (Math.abs(out - (b.x + b.width / 2)) < b.width / 2 ? 40 : 64), straight = out > b.x + 20 && out < b.x + b.width - 20 && out > b.x + 200, into = straight ? out : b.x + b.width - 60;
      arrow(id, straight ? [[out, a.y + a.height + 8], [out, b.y - 8]] : [[out, a.y + a.height + 8], [out, middle], [into, middle], [into, b.y - 8]], text, number, [Math.min(out, into) + 12, middle - 22, 280]);
    }
  }
}
if (values.only) { writeFileSync(join(values.work, 'screens.json'), JSON.stringify(drawn)); process.exit(errors.length ? 1 : 0); }

doc.pages = [...written, ...kept.map(({ id }) => id)];
doc.current_page = written[0];
for (const page of kept) delete page.opening;
doc.next_id = last + 1;
for (const font of fonts) { const [family, style] = font.split('|'); if (!doc.fonts.some((have) => have.family === family && have.style === style)) doc.fonts.push({ family, style, source: 'Google Fonts' }); }
writeFileSync(join(values.work, 'document.json'), JSON.stringify(doc));
execFileSync('node', [join(root, '.tools/keep-the-figcraft-design-in-step-with-the-app/show-the-design-file-as-pictures.mjs'), '--work', values.work, '--thumbnail'], { stdio: 'inherit' });
rmSync(values.file);
execFileSync('zip', ['-q', '-9', '-X', values.file, 'document.json', 'thumbnail.png'], { cwd: values.work });
console.log(`${wanted.length} screens, ${Object.keys(nodes).length} nodes in ${values.file}`);
