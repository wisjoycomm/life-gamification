#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

const sizes = { phone: [390, 844, 2], tablet: [820, 1180, 1], desktop: [1440, 900, 1], story: [540, 960, 2], wide: [1280, 720, 1.5] };
const { values } = parseArgs({ options: {
  url: { type: 'string', default: 'http://localhost:3000' },
  out: { type: 'string', default: '.tmp/introduction-video' },
  lang: { type: 'string', default: 'vi,en' },
  size: { type: 'string', default: 'phone' },
  species: { type: 'string', default: 'willow' },
  seed: { type: 'string', default: '4242' },
  biome: { type: 'string', default: 'hills' },
  goal: { type: 'string' },
  fps: { type: 'string', default: '30' },
  help: { type: 'boolean', short: 'h' },
} });
if (values.help) {
  console.log(`node record-the-introduction-as-a-video.mjs [--url http://localhost:3000] [--out .tmp/introduction-video]

Plays the introduction of the running app (the tree grows up, SOUL asks, a star plants the flag) and records it as
<out>/introduction-<language>-<size>.mp4, one file for each language and each size. The words come from the app.

  --lang vi,en      languages of the browser, separated by commas. Any language that the app has
  --size phone      ${Object.entries(sizes).map(([name, [w, h, scale]]) => `${name} (${w * scale}×${h * scale})`).join(', ')}, separated by commas
  --species willow  oak, sakura, pine, willow or maple
  --seed 4242       another number is another tree
  --biome hills     hills, lake, zen, cliff or beach
  --goal <text>     what is typed as the goal. Without it, the example that the app shows in the empty field
  --fps 30          pictures per second, 15 at least. A video takes about 4 minutes

The app runs on a clock of its own and waits for every picture, so the video is smooth on a slow computer too.
Two videos at a time. Needs Playwright (NODE_PATH=$(npm root -g) when it is installed globally) and ffmpeg.`);
  process.exit(0);
}
const stop = (message) => { console.error(message); process.exit(2); };
if (!(Number(values.fps) >= 15)) stop('With fewer than 15 pictures per second the garden does not keep up.');
const wanted = values.size.split(',');
for (const size of wanted) if (!sizes[size]) stop(`No size "${size}". There are: ${Object.keys(sizes).join(', ')}`);
await fetch(values.url).catch(() => stop(`Nothing answers at ${values.url}. Start the web app first.`));
const { chromium } = createRequire(import.meta.url)('playwright');
mkdirSync(values.out, { recursive: true });

const step = 1000 / Number(values.fps);
/** A morning with a clear sky over land 1 (weatherAt in web/src/ui/focus/weather.ts). */
const DAY = '2027-04-08';
/** Runs in the page: CSS does not follow the clock of the page, so its animations are moved by hand. */
function moveAnimations(ms) {
  for (const animation of document.getAnimations()) {
    if (animation.playState === 'finished') continue;
    const moved = window.movedAnimations ??= new WeakMap();
    const at = (moved.get(animation) ?? 0) + ms;
    moved.set(animation, at);
    if (at >= animation.effect.getComputedTiming().endTime) animation.finish();
    else { animation.pause(); animation.currentTime = at; }
  }
}

async function record(browser, lang, size) {
  const [width, height, deviceScaleFactor] = sizes[size], file = join(values.out, `introduction-${lang}-${size}.mp4`);
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor, locale: lang, timezoneId: 'UTC' });
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);
  page.on('pageerror', (error) => { process.exitCode = 1; console.error(`${file}: ${error.message}`); });
  await page.clock.install({ time: new Date(`${DAY}T09:00:00Z`) });
  await page.addInitScript(({ species, seed, biome }) => {
    localStorage['lifeos-focus'] ??= JSON.stringify({ version: 0, state: {
      duration: 30, activity: 'deep', target: 'INT', session: { status: 'ready' }, awaySince: null, history: [], forest: [], introduced: false,
      home: 1, bought: [{ biome, land: 1 }], kept: [biome], spent: 0, place: { biome, land: 1 },
      activeTree: { seed, species, grownMinutes: 0, targetMinutes: 390, sessions: [] },
    } });
  }, { species: values.species, seed: Number(values.seed), biome: values.biome });
  await page.goto(values.url);
  await page.locator('.focus-art canvas').waitFor();
  const complete = page.locator('.focus-controls button[type=submit]');
  await complete.waitFor();
  await page.waitForTimeout(1500);
  await page.clock.pauseAt(new Date(`${DAY}T09:01:00Z`));

  const ffmpeg = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', values.fps, '-c:v', 'mjpeg', '-i', '-',
    '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-crf', '23', '-maxrate', '5M', '-bufsize', '10M', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', file], { stdio: ['pipe', 'inherit', 'inherit'] });
  const closed = once(ffmpeg, 'close');
  let frames = 0;
  const film = async (seconds) => {
    for (let i = 0; i < seconds * 1000 / step; i++) {
      await page.clock.fastForward(step);
      await page.evaluate(moveAnimations, step);
      if (!ffmpeg.stdin.write(await page.screenshot({ type: 'jpeg', quality: 92 }))) await once(ffmpeg.stdin, 'drain');
      frames += 1;
    }
  };
  const until = async (selector, there, most = 30) => {
    for (let i = 0; i < most * 5; i++) {
      if (await page.locator(selector).count() > 0 === there) return;
      await film(0.2);
    }
    throw new Error(`${file}: waited ${most} seconds for ${selector}`);
  };
  const press = (selector) => page.locator(selector).evaluate((button) => button.click());

  await film(0.6);
  await press('.focus-controls button[type=submit]');
  await until('.film-why', true);
  await film(1.2);
  const input = page.locator('.film-why input');
  const goal = values.goal ?? await input.getAttribute('placeholder');
  for (let i = 1; i <= goal.length; i++) { await input.fill(goal.slice(0, i)); await film(0.07); }
  await film(0.5);
  await press('.film-field button');
  await until('.film-why', false);
  await until('.focus-start', true);
  await film(1.5);
  ffmpeg.stdin.end();
  if ((await closed)[0] !== 0) process.exitCode = 1;
  await context.close();
  console.log(`${file}  ${(frames / Number(values.fps)).toFixed(1)} s`);
}

const jobs = values.lang.split(',').flatMap((lang) => wanted.map((size) => [lang, size]));
// A browser for each: in the same one they would wait for each other.
await Promise.all([0, 1].slice(0, jobs.length).map(async () => {
  const browser = await chromium.launch();
  for (let job; (job = jobs.shift());) await record(browser, ...job).catch((error) => { process.exitCode = 1; console.error(error.message); });
  await browser.close();
}));
