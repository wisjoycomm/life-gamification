#!/usr/bin/env node
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: {
  url: { type: 'string', default: 'http://localhost:3000' },
  out: { type: 'string', default: '.tmp/garden-birds/visit.png' },
  guest: { type: 'string', default: 'bulbul' },
  story: { type: 'string', default: 'sit' },
  night: { type: 'boolean' },
  shots: { type: 'string', default: '20' },
  every: { type: 'string', default: '1000' },
  minutes: { type: 'string', default: '250' },
  help: { type: 'boolean', short: 'h' },
} });
if (values.help) {
  console.log(`node photograph-a-bird-visit-in-the-garden.mjs [--url http://localhost:3000] [--out .tmp/garden-birds/visit.png]

Calls one bird into the Focus Garden and puts pictures of its whole visit on one sheet, in the order of time.
The app must have the DEV button: npm run dev, or a build with NEXT_PUBLIC_LIFEOS_CHEATS=1.

  --guest bulbul   sparrow, bulbul, magpie, kingfisher, robin, owl or barnOwl
  --story sit      nest, sit, ground, hunt, pair or pass
  --night          under a night sky
  --shots 20       how many pictures
  --every 1000     milliseconds between two pictures. A nest needs about 15 shots, one every 5200
  --minutes 250    how far the oak has grown, of 390

Needs Playwright: set NODE_PATH=$(npm root -g) when it is installed globally.`);
  process.exit(0);
}
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 760 }, locale: 'vi-VN' });
let errors = 0;
page.setDefaultTimeout(20_000);
page.on('pageerror', (error) => { errors += 1; console.error(error.message); });
await page.addInitScript((minutes) => {
  localStorage['lifeos-focus'] ??= JSON.stringify({ version: 0, state: {
    duration: 25, activity: 'deep', target: 'INT', session: null, awaySince: null, history: [{ status: 'withered' }], forest: [], weather: 'clear',
    activeTree: { seed: 4242, species: 'oak', grownMinutes: minutes, targetMinutes: 390, sessions: [{ at: 1, minutes: 50, note: '' }] },
  } });
}, Number(values.minutes));
await page.goto(values.url);
await page.getByRole('button', { name: 'Bỏ qua, vào luôn' }).click();
await page.locator('.focus-art canvas').waitFor();
await page.locator('.dev-fab').click();
await page.getByRole('tab', { name: 'Focus Garden' }).click();
await page.getByRole('button', { name: values.night ? 'Night 00:00' : 'Noon 12:00' }).click();
await page.getByRole('button', { name: 'Close dev panel' }).click();
await page.waitForTimeout(800);
await page.evaluate((detail) => dispatchEvent(new CustomEvent('lifeos:dev-guest', { detail })), { guest: values.guest, story: values.story });
const shots = [];
for (let i = 0; i < Number(values.shots); i++) {
  shots.push((await page.screenshot({ clip: { x: 0, y: 190, width: 390, height: 330 } })).toString('base64'));
  await page.waitForTimeout(Number(values.every));
}
const sheet = await browser.newPage({ viewport: { width: 1958, height: 10 } });
await sheet.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(5,390px);gap:2px">${shots.map((shot) => `<img src="data:image/png;base64,${shot}">`).join('')}`);
await sheet.waitForTimeout(300);
mkdirSync(dirname(values.out), { recursive: true });
await sheet.screenshot({ path: values.out, fullPage: true });
await browser.close();
console.log(values.out);
process.exit(errors ? 1 : 0);
