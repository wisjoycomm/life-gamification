#!/usr/bin/env node
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: {
  url: { type: 'string', default: 'http://localhost:3000' },
  out: { type: 'string', default: '.tmp/garden-tree/growth.png' },
  species: { type: 'string', default: 'oak,blossom,fruit,willow,pine' },
  seed: { type: 'string', default: '7' },
  variant: { type: 'string', default: '0' },
  at: { type: 'string', default: '0,0.04,0.1,0.16,0.25,0.36,0.5,0.64,0.8,1' },
  hour: { type: 'string', default: '10' },
  biome: { type: 'string', default: 'hills' },
  land: { type: 'string', default: '1' },
  view: { type: 'string' },
  size: { type: 'string', default: '300x380' },
  scale: { type: 'string', default: '1' },
  weather: { type: 'string', default: 'clear' },
  withered: { type: 'boolean' },
  wilt: { type: 'string' },
  dies: { type: 'string' },
  dead: { type: 'boolean' },
  forest: { type: 'string', default: '0' },
  crop: { type: 'string' },
  help: { type: 'boolean', short: 'h' },
} });
if (values.help) {
  console.log(`node photograph-the-garden-tree-as-it-grows.mjs [--url http://localhost:3000] [--out .tmp/garden-tree/growth.png]

Takes pictures of the Focus Garden in the running web app and puts them on one sheet: a row for each species, a column
for each age. Look at it after a change to how trees, the light or the ground are drawn.

--species, --seed, --variant, --at, --hour, --biome, --land and --weather take one value or several with commas.
  --at     ages from 0 to 1              --hour   the clock, such as 6.5 or 22
  --land   the number of the land, which decides its mountains, shores and landmarks
  --view   0 to 3, one or several: lands that show the region from this side (the order of VIEWS in garden-place.ts).
           --land 2 is then the second land with that view
  --size   of one picture, 300x380       --scale  pixels for each point, 2 is sharper
  --crop   x,y,w,h of each picture       --forest how many grown trees stand behind
  --weather clear, cloud, wind, mist, drizzle, rain, rainbow, storm, hail, snow, blizzard, petals, aurora, meteors,
           dust, heat, sandstorm
           (the last two turn the garden to night)
  --withered shows the tree after a session that was given up
  --dead   shows the tree after its death, all dried up
  --wilt   how withered, from 1 to 0, such as 1,0.75,0.5,0.25,0: the columns are then these, for the first --at
  --dies   seconds after a session of its last life is given up, such as 0,3,6,9,14: the columns are then these, for the
           first --at, and the pictures are taken while the tree dies
Needs the app running at --url with the DEV tools (next dev, or a build with NEXT_PUBLIC_LIFEOS_CHEATS=1), because
players cannot choose the weather, and Playwright, which is not a dependency of this project.`);
  process.exit(0);
}

/** The same dice as in web/src/ui/focus/garden-place.ts: lands from 2^31 on are seen from any of four sides. */
function viewOf(land) {
  const a = ((((Math.imul(land, 0x9e3779b1) ^ 0x3c6ef372) >>> 0) || 1) + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * 4);
}
function landsOf() {
  const lands = values.land.split(',').map(Number);
  if (values.view === undefined) return lands;
  return values.view.split(',').map(Number).flatMap((view) => lands.map((nth) => {
    let land = 2 ** 31, left = nth;
    while (left > 0) if (viewOf(++land) === view) left--;
    return land;
  }));
}

const stop = (message) => { console.error(message); process.exit(2); };
let chromium;
try {
  // From web/node_modules or NODE_PATH.
  ({ chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('playwright'));
} catch {
  stop('Playwright is missing. In web/: npm install --no-save playwright && npx playwright install chromium');
}
await fetch(values.url).catch(() => stop(`Nothing answers at ${values.url}. Start the web app first.`));

// TREE_SPECIES in web/src/ui/focus/garden-pcg.ts.
const MINUTES = { oak: 390, blossom: 210, fruit: 270, willow: 300, pine: 330, palm: 360, coconut: 315, banyan: 420, acacia: 345, olive: 375, maple: 285, juniper: 405 };
const list = (text) => text.split(',');
const [width, height] = values.size.split('x').map(Number);
const crop = values.crop && (([x, y, w, h]) => ({ x, y, width: w, height: h }))(values.crop.split(',').map(Number));
const rows = list(values.species).flatMap((species) => list(values.seed).flatMap((seed) => list(values.variant).flatMap((variant) =>
  list(values.hour).flatMap((hour) => list(values.biome).flatMap((biome) => landsOf().flatMap((land) => list(values.weather).map((weather) => ({ weather, species, seed: Number(seed), variant: Number(variant), hour: Number(hour), biome, land: Number(land) }))))))));
for (const { species } of rows) if (!(species in MINUTES)) stop(`No species "${species}".`);

const browser = await chromium.launch();
const look = { viewport: { width, height }, deviceScaleFactor: Number(values.scale), locale: 'en-US' };
// The app makes a character when it opens for the first time.
const first = await browser.newContext(look), start = await first.newPage();
await start.goto(values.url);
await start.waitForSelector('.focus-start:enabled', { timeout: 30_000 });
if (!(await start.locator('.dev-fab').count())) stop('This build has no DEV tools, so the weather would come by chance. Build with NEXT_PUBLIC_LIFEOS_CHEATS=1, or use next dev.');
const storageState = await first.storageState({ indexedDB: true });
await first.close();

// A busy browser sometimes gives a black picture, which is a very small file. Then take it again.
async function picture(page) {
  for (let turn = 0; ; turn++) {
    const data = await page.screenshot(crop ? { clip: crop } : {});
    if (data.length > 8000 || turn === 3) return data;
    await page.waitForTimeout(500);
  }
}

const shots = [];
let errors = 0;
const columnsOf = values.wilt ? list(values.wilt).map((wilt) => ({ at: Number(list(values.at)[0]), wilt: Number(wilt) })) : list(values.at).map((at) => ({ at: Number(at), wilt: values.withered ? 1 : 0 }));
if (values.dies) columnsOf.splice(0, Infinity, ...list(values.dies).map((dies) => ({ at: Number(list(values.at)[0]), wilt: 0, dies: Number(dies) })));
const jobs = rows.flatMap((row) => columnsOf.map((column, i) => ({ row, ...column, place: rows.indexOf(row) * columnsOf.length + i })));
await Promise.all(Array.from({ length: values.scale > 1 ? 2 : 4 }, async () => {
  for (let job = jobs.shift(); job; job = jobs.shift()) {
    const { row, at, wilt, dies, place } = job;
    // A context of its own: pages in one context share the saved tree.
    const context = await browser.newContext({ ...look, storageState }), page = await context.newPage();
    page.on('pageerror', (error) => { errors++; console.log(`${row.species} at ${at}: ${error.message.slice(0, 200)}`); });
    const noon = new Date();
    noon.setHours(Math.floor(row.hour), Math.round((row.hour % 1) * 60), 0, 0);
    await page.clock.setFixedTime(noon);
    await page.addInitScript(({ row, at, wilt, dies, dead, forest, target, weather }) => {
      const kinds = ['oak', 'blossom', 'fruit', 'willow', 'pine'];
      localStorage.setItem('lifeos-focus', JSON.stringify({ version: 0, state: {
        duration: 50, activity: 'deep', target: 'INT', awaySince: null, history: [], preferredSpecies: 'auto', justMatured: null,
        home: 1, bought: [{ biome: row.biome, land: row.land }], kept: [row.biome], spent: 0, place: { biome: row.biome, land: row.land }, weather,
        // A tree comes back in the first five minutes of a session (wiltAt in web/src/store/focus.ts).
        session: dies !== undefined ? { status: 'running', endsAt: Date.now() + 25 * 60_000 } : wilt === 1 || dead ? null : { status: 'running', endsAt: Date.now() + 50 * 60_000 - (wilt ? 5 * 60_000 * (1 - wilt) ** (1 / 0.7) : 0) },
        activeTree: { seed: row.seed, species: row.species, variantIndex: row.variant, grownMinutes: at * target, targetMinutes: target, sessions: [{ at: 1, minutes: 1, note: '' }], ...(wilt && { withered: true }), ...(dies !== undefined && { withers: 2, grownMinutes: Math.max(0, at * target - 25) }) },
        ...(dead && { justDied: { seed: row.seed, species: row.species, variantIndex: row.variant, grownMinutes: at * target, targetMinutes: target, sessions: [{ at: 1, minutes: 1, note: '' }], completedAt: 1, wis: false } }),
        forest: Array.from({ length: forest }, (_, i) => ({ seed: 100 + i * 37, species: { desert: 'palm', beach: 'coconut', bay: 'banyan', savanna: 'acacia', island: 'olive', maples: 'maple', canyon: 'juniper' }[row.biome] ?? kinds[i % 5], grownMinutes: 300, targetMinutes: 300, completedAt: i })),
      } }));
    }, { row, at, wilt, dies, dead: values.dead, forest: Number(values.forest), target: MINUTES[row.species], weather: row.weather });
    await page.goto(`${values.url}/#focus`);
    await page.waitForSelector('.focus-art canvas', { timeout: 30_000 });
    await page.addStyleTag({ content: '.dev-fab { display: none } .focus-stage { position: fixed !important; inset: 0; z-index: 9999; width: auto; height: auto; margin: 0; border-radius: 0 }' });
    await page.waitForTimeout(900);
    if (dies !== undefined) {
      // Twice: the first press only stops the session.
      for (let i = 0; i < 2; i++) { await page.locator('.focus-abandon').evaluate((button) => button.click()); await page.waitForTimeout(100); }
      await page.waitForTimeout(dies * 1000);
    }
    shots[place] = { label: `${row.species} ${row.seed}/${row.variant} ${row.hour}h ${row.biome} ${row.land} ${row.weather} ${at}${values.wilt ? ` wilt ${wilt}` : ''}${values.dies ? ` dies ${dies}s` : ''}`, data: (await picture(page)).toString('base64') };
    await context.close();
  }
}));
const ages = columnsOf.length, columns = ages > 1 ? ages : Math.min(5, rows.length), wide = crop?.width ?? width;
const sheet = await browser.newPage({ viewport: { width: columns * wide, height: 200 }, deviceScaleFactor: Number(values.scale) });
await sheet.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(${columns},${wide}px)">${shots.map(({ label, data }) =>
  `<figure style="margin:0;position:relative"><img width="${wide}" style="display:block" src="data:image/png;base64,${data}"><figcaption style="position:absolute;left:4px;top:2px;font:10px sans-serif">${label}</figcaption></figure>`).join('')}`);
mkdirSync(dirname(values.out), { recursive: true });
await sheet.screenshot({ path: values.out, fullPage: true });
await browser.close();
console.log(`${shots.length} pictures in ${values.out}`);
process.exit(errors ? 1 : 0);
