#!/usr/bin/env node
// Usage: node extract.js <document.json> <outDir>   (unzip the .figcraft first: it is a zip)
// Writes one markdown layout spec per top-level frame (S1, S3a, D1...) plus tokens.md.
const fs = require('fs'), path = require('path');
if (process.argv.includes('-h') || process.argv.length < 4) { console.log('node extract.js <document.json> <outDir>: per-screen layout spec from figcraft'); process.exit(0); }
const d = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), n = d.nodes, out = process.argv[3];
fs.mkdirSync(out, { recursive: true });
const h = c => '#' + [c.r, c.g, c.b].map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('').toUpperCase() + (c.a < 1 ? '@' + c.a.toFixed(2) : '');
const fill = x => (x.fills || []).filter(f => f.visible !== false && f.color).map(f => h(f.color) + (f.opacity < 1 ? '/' + f.opacity : '')).join(',');
const used = {};
const use = (c, w) => { if (c) used[c] = (used[c] || 0) + 1; };
function line(x, ox, oy, depth) {
  const t = x.transform || [1, 0, 0, 1, 0, 0], X = t[4], Y = t[5];
  let s = `${'  '.repeat(depth)}- ${x.type} \`${x.name}\` @(${+X.toFixed(1)},${+Y.toFixed(1)}) ${+(x.width || 0).toFixed(1)}×${+(x.height || 0).toFixed(1)}`;
  const f = fill(x); if (f) { s += ` fill ${f}`; f.split(',').forEach(use); }
  const st = (x.strokes || []).filter(q => q.visible !== false && q.color).map(q => h(q.color));
  if (st.length) { s += ` stroke ${st[0]} ${x.stroke ? x.stroke.weight : 1}px${x.stroke && x.stroke.dashes && x.stroke.dashes.length ? ' dash ' + x.stroke.dashes : ''}`; use(st[0]); }
  if (x.corners && x.corners.radii.some(r => r)) { const r = x.corners.radii; s += ` r${r.every(v => v === r[0]) ? r[0] : r.join('/')}`; }
  if (x.clip) s += ' clip';
  if (x.type === 'text') { const q = x.style; s += ` "${x.characters.replace(/\n/g, '⏎')}" ${q.font_family} ${q.font_style} ${q.font_size}/${q.line_height.value}${q.line_height.unit === 'percent' ? '%' : 'px'}` + (q.letter_spacing && q.letter_spacing.value ? ` ls${q.letter_spacing.value}${q.letter_spacing.unit === 'percent' ? '%' : 'px'}` : '') + (x.align_h && x.align_h !== 'left' ? ' ' + x.align_h : '') + (q.case && q.case !== 'original' ? ' ' + q.case : ''); }
  if (x.type === 'ellipse' && x.sweep < 6.28) s += ` arc${+x.start.toFixed(2)}→${+x.sweep.toFixed(2)}`;
  return s;
}
function walk(id, depth, lines) { const x = n[id]; lines.push(line(x, 0, 0, depth)); if (x.name === 'Picture') { lines.push(`${'  '.repeat(depth + 1)}- (a painted picture: ${(x.children || []).length} flat shapes)`); return; } (x.children || []).forEach(c => walk(c, depth + 1, lines)); }
const pages = d.pages.map(i => n[i]);
for (const p of pages) for (const c of p.children) {
  const x = n[c]; if (x.type !== 'frame') continue;
  const m = x.name.match(/^(S\d+[a-z]?|D\d)\b/); if (!m) continue;
  const lines = []; walk(c, 0, lines);
  fs.writeFileSync(path.join(out, `${m[1]}.generated.md`), `# ${x.name}\nCoordinates are relative to the parent. Root ${x.width}×${x.height}. Frames are absolutely positioned (no auto-layout in source).\n\n${lines.join('\n')}\n`);
}
const fonts = {}; for (const x of Object.values(n)) if (x.type === 'text') { const k = `${x.style.font_family} ${x.style.font_style} ${x.style.font_size}/${x.style.line_height.value}`; fonts[k] = (fonts[k] || 0) + 1; }
fs.writeFileSync(path.join(out, 'tokens.generated.md'), '# Colors by usage count\n' + Object.entries(used).sort((a, b) => b[1] - a[1]).map(([k, v]) => `- ${k}: ${v}`).join('\n') + '\n\n# Type styles by usage count\n' + Object.entries(fonts).sort((a, b) => b[1] - a[1]).map(([k, v]) => `- ${k}: ${v}`).join('\n') + '\n');
