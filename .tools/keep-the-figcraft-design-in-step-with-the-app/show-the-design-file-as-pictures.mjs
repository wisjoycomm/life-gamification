#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const { values } = parseArgs({ options: {
  file: { type: 'string', default: join(root, 'design/lifeos-rpg-screens.figcraft') },
  work: { type: 'string' },
  out: { type: 'string', default: join(root, '.tmp/design-file') },
  scale: { type: 'string', default: '0.4' },
  thumbnail: { type: 'boolean' },
  help: { type: 'boolean', short: 'h' },
} });
if (values.help) {
  console.log(`node show-the-design-file-as-pictures.mjs [--file design/lifeos-rpg-screens.figcraft] [--out .tmp/design-file] [--scale 0.4]

Draws every page of the design file as <out>/page-1.png and so on, without FigCraft, to check what is in it.
It knows only what this file uses: frames, texts, rectangles, ellipses and vectors with flat colors.
--work <folder> --thumbnail   for the script that writes the file: reads <folder>/document.json, writes thumbnail.png there.`);
  process.exit(0);
}
const { chromium } = createRequire(join(root, 'web/package.json'))('playwright');
if (!values.work) { mkdirSync(values.out, { recursive: true }); execFileSync('unzip', ['-q', '-o', values.file, '-d', values.out]); }
const folder = values.work ?? values.out, doc = JSON.parse(readFileSync(join(folder, 'document.json'), 'utf8')), nodes = doc.nodes;

const color = (fills) => { const fill = fills?.find(({ visible }) => visible); return fill && `rgba(${[fill.color.r, fill.color.g, fill.color.b].map((v) => Math.round(v * 255)).join()},${fill.color.a * fill.opacity})`; };
const escape = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
const weight = { Regular: 400, Medium: 500, 'Semi Bold': 600, Bold: 700 };
let clips = 0;
function draw(id) {
  const node = nodes[id], [a, b, c, d, x, y] = node.transform ?? [1, 0, 0, 1, 0, 0], { width: w, height: h } = node, fill = color(node.fills) ?? 'none', stroke = color(node.strokes), size = node.stroke?.weight ?? 1;
  const pen = stroke ? ` stroke="${stroke}" stroke-width="${size}"${node.stroke?.dashes?.length ? ` stroke-dasharray="${node.stroke.dashes}"` : ''}` : '';
  const at = `<g transform="matrix(${[a, b, c, d, x, y]})">`, inset = stroke && node.stroke?.align !== 'center' ? size / 2 : 0;
  const box = (more, edge) => { const r = (node.corners?.radii ?? [0, 0, 0, 0]).map((v) => Math.max(0, v - edge)), l = edge, t = edge, R = w - edge, B = h - edge; return `<path d="M${l + r[0]} ${t}H${R - r[1]}A${r[1]} ${r[1]} 0 0 1 ${R} ${t + r[1]}V${B - r[2]}A${r[2]} ${r[2]} 0 0 1 ${R - r[2]} ${B}H${l + r[3]}A${r[3]} ${r[3]} 0 0 1 ${l} ${B - r[3]}V${t + r[0]}A${r[0]} ${r[0]} 0 0 1 ${l + r[0]} ${t}z"${more}/>`; };
  if (node.type === 'text') {
    const { font_family: family, font_style: style, font_size: px, line_height: line, letter_spacing: gap } = node.style, [up, down] = family.startsWith('Playfair') ? [1.082, 0.251] : [0.969, 0.241];
    const [anchor, left] = node.align_h === 'center' ? ['middle', w / 2] : node.align_h === 'right' ? ['end', w] : ['start', 0];
    return `${at}<text font-family="${family}" font-weight="${weight[style] ?? 500}" font-size="${px}" letter-spacing="${gap.value * px / 100}" fill="${fill}" text-anchor="${anchor}">${node.characters.split('\n').map((words, i) => `<tspan x="${left}" y="${line.value * i + (line.value - (up + down) * px) / 2 + up * px}">${escape(words)}</tspan>`).join('')}</text></g>`;
  }
  if (node.type === 'vector') {
    const { vertices: v, segments: s, regions } = node.network ?? doc.vectors[node.vectorRef];
    const filled = regions.flatMap(({ loops }) => loops).map((loop) => `M${loop.map((i) => `${v[s[i].a].x} ${v[s[i].a].y}`).join('L')}z`).join('');
    let path = '', end = -1;
    for (const { a: from, b: to } of s) { path += `${from === end ? '' : `M${v[from].x} ${v[from].y}`}L${v[to].x} ${v[to].y}`; end = to; }
    return `${at}${filled ? `<path d="${filled}" fill="${fill}"/>` : ''}${pen ? `<path d="${path}" fill="none"${pen}/>` : ''}</g>`;
  }
  if (node.type === 'ellipse') return `${at}<ellipse cx="${w / 2}" cy="${h / 2}" rx="${w / 2}" ry="${h / 2}" fill="${fill}"${pen}/></g>`;
  const inside = (node.children ?? []).map(draw).join(''), clip = node.clip && inside ? ++clips : 0;
  return `${at}${fill === 'none' ? '' : box(` fill="${fill}"`, 0)}${clip ? `<clipPath id="c${clip}">${box('', 0)}</clipPath><g clip-path="url(#c${clip})">${inside}</g>` : inside}${pen ? box(` fill="none"${pen}`, inset) : ''}</g>`;
}
const font = (name, family, range) => `@font-face{font-family:"${family}";font-weight:${family === 'Inter' ? '400 700' : 700};src:url(data:font/woff2;base64,${readFileSync(join(root, `web/src/config/themes/${name}.woff2`)).toString('base64')})${range ? ';unicode-range:U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB' : ''}}`;
const css = font('inter-latin', 'Inter') + font('playfair-display-bold-latin', 'Playfair Display') + font('inter-vietnamese', 'Inter', true) + font('playfair-display-bold-vietnamese', 'Playfair Display', true);
const browser = await chromium.launch();
for (const [i, id] of doc.pages.entries()) {
  const page = nodes[id], places = page.children.map((child) => { const { transform: [, , , , x, y] = [1, 0, 0, 1, 0, 0], width, height } = nodes[child]; return [x, y, x + width, y + height]; });
  const left = Math.min(...places.map((p) => p[0])) - 40, top = Math.min(...places.map((p) => p[1])) - 40, w = Math.max(...places.map((p) => p[2])) - left + 40, all = Math.max(...places.map((p) => p[3])) - top + 40, h = values.thumbnail ? Math.min(all, w * 0.75) : all;
  const scale = values.thumbnail ? 400 / w : Number(values.scale), tab = await browser.newPage({ viewport: { width: Math.round(w * scale), height: Math.round(h * scale) } });
  await tab.setContent(`<style>${css}body{margin:0}</style><svg xmlns="http://www.w3.org/2000/svg" style="display:block" width="${w * scale}" height="${h * scale}" viewBox="${left} ${top} ${w} ${h}"><rect x="${left}" y="${top}" width="${w}" height="${h}" fill="${color([{ visible: true, opacity: 1, color: page.background }])}"/>${page.children.map(draw).join('')}</svg>`);
  await tab.evaluate(() => document.fonts.ready);
  await tab.screenshot({ path: join(folder, values.thumbnail ? 'thumbnail.png' : `page-${i + 1}.png`) });
  if (values.thumbnail) break;
  console.log(`page-${i + 1}.png  ${page.name}  ${Math.round(w)}×${Math.round(h)}`);
  await tab.close();
}
await browser.close();
