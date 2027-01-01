#!/usr/bin/env node
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: {
  url: { type: 'string', default: 'http://127.0.0.1:3000' },
  shots: { type: 'string' },
  'at-once': { type: 'string', default: '4' },
  help: { type: 'boolean', short: 'h' },
} });
if (values.help) {
  console.log(`node look-for-broken-layout-on-every-screen.mjs [--url http://127.0.0.1:3000] [--shots <folder>]

Opens every screen of the running web app in English and in Vietnamese, on four screen sizes. Prints text that
leaves its box or the screen, is cut off, lies on other text or is split inside a word, a canvas on which a finger
cannot scroll the page, and errors in the browser console. Exits with 1 when it prints any. Takes about a minute.

It sees each screen only as it first opens, as a new player without an account: no filled forms, results or messages.
Of the dialogs it opens one: a tree of the collection.
--shots saves a picture of each screen in that folder.
--at-once 4 is how many screen sizes it opens together. When it stops with timeouts, the computer is too slow for that: try 2.
Needs the app running at --url, and Playwright, which is not a dependency of this project.`);
  process.exit(0);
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
if (values.shots) mkdirSync(values.shots, { recursive: true });

const languages = { en: 'en-US', vi: 'vi-VN' };
const sizes = { 'small phone': [360, 740], phone: [390, 844], tablet: [820, 1180], desktop: [1440, 900] };
const views = ['status', 'plan', 'focus', 'soul', 'hub', 'friends', 'prof', 'reports', 'vault', 'rankup', 'premium', 'settings', 'account', 'language', 'reminder', 'ai', 'privacy', 'backup'];
const viewsWithTabs = ['trees'];
const problems = [];
let looks = 0;

/** Runs in the page, so it can use nothing else from this file. */
function findProblems() {
  const found = new Set();
  const screenWidth = document.documentElement.clientWidth;
  const pageWidth = document.documentElement.scrollWidth;
  if (pageWidth > screenWidth + 1) found.add(`the page is ${pageWidth}px wide on a ${screenWidth}px screen`);
  for (const canvas of document.querySelectorAll('canvas')) {
    const { pointerEvents, touchAction } = getComputedStyle(canvas);
    if (pointerEvents !== 'none' && touchAction === 'none') found.add('a finger on the canvas cannot scroll the page: PixiJS sets touch-action to none');
  }

  const lines = [];
  // An open dialog lies on everything else.
  const walker = document.createTreeWalker(document.querySelector('dialog[open]') ?? document.body, NodeFilter.SHOW_TEXT);
  for (let node; (node = walker.nextNode());) {
    const el = node.parentElement;
    const text = node.data.replace(/\s+/g, ' ').trim();
    if (!text || el.closest('script, style, noscript')) continue;
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const name = `"${text.slice(0, 60)}" (${[el.tagName.toLowerCase(), ...el.classList].join('.')})`;

    const range = document.createRange();
    range.selectNodeContents(node);
    const at = range.getBoundingClientRect();
    const outside = (box, gap = 1) => at.right > box.right + gap || at.left < box.left - gap || at.bottom > box.bottom + 4 || at.top < box.top - 4;
    const parents = [];
    for (let parent = el; parent && parent !== document.body; parent = parent.parentElement) {
      const { display, overflow, position } = getComputedStyle(parent);
      parents.push({ box: parent.getBoundingClientRect(), inline: /^(inline|contents)$/.test(display), scrolls: /auto|scroll/.test(overflow), clips: /hidden|clip/.test(overflow), floats: /fixed|sticky/.test(position) });
    }
    // Only for screen readers, or scrolled out of a list: nobody sees it now.
    if (parents.some((parent) => parent.box.width <= 1 || (parent.scrolls && outside(parent.box)))) continue;

    if (!el.closest('svg')) {
      if (outside(parents.find((parent) => !parent.inline)?.box ?? at)) found.add(`text leaves its box: ${name}`);
      if (parents.some((parent) => parent.clips && outside(parent.box))) found.add(`text is cut off: ${name}`);
    }
    if ((at.right > screenWidth + 1 || at.left < -1) && !parents.some((parent) => parent.scrolls)) found.add(`text is off the screen: ${name}`);
    for (const word of node.data.matchAll(/[\p{L}\p{N}]+/gu)) {
      range.setStart(node, word.index);
      range.setEnd(node, word.index + word[0].length);
      const tops = [...range.getClientRects()].filter((line) => line.width > 0.5).map((line) => line.top);
      if (Math.max(...tops) - Math.min(...tops) > 4) found.add(`"${word[0]}" is split over two lines: ${name}`);
    }
    range.selectNodeContents(node);
    // The bar at the bottom lies on the page on purpose.
    if (!parents.some((parent) => parent.floats)) for (const line of range.getClientRects()) if (line.width > 0.5) lines.push({ line, name, el });
  }
  lines.forEach((a, i) => lines.slice(i + 1).forEach((b) => {
    if (a.el === b.el) return;
    const width = Math.min(a.line.right, b.line.right) - Math.max(a.line.left, b.line.left);
    const height = Math.min(a.line.bottom, b.line.bottom) - Math.max(a.line.top, b.line.top);
    const smaller = Math.min(a.line.width * a.line.height, b.line.width * b.line.height);
    if (width > 3 && height > 4 && width * height > 0.12 * smaller) found.add(`${a.name} lies on ${b.name}`);
  }));
  return [...found];
}

async function walk(browser, lang, size) {
  const [width, height] = sizes[size];
  const context = await browser.newContext({ locale: languages[lang], viewport: { width, height }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  let screen = 'start';
  let number = 0;
  const report = (problem) => problems.push(`${lang}, ${size}, ${screen}: ${problem}`);
  page.on('console', (message) => { if (message.type() === 'error') report(`console: ${message.text()}`); });
  page.on('pageerror', (error) => report(`error: ${error.message}`));
  const look = async (name) => {
    screen = name;
    await page.waitForTimeout(700); // For fonts, and the canvas in Status and Focus.
    (await page.evaluate(findProblems)).forEach(report);
    looks += 1;
    const file = `${lang}-${size}-${String(++number).padStart(2, '0')}-${name}.png`.replaceAll(/[ ,]+/g, '-');
    if (values.shots) await page.screenshot({ path: join(values.shots, file), fullPage: true });
  };
  try {
    await page.goto(values.url);
    await page.locator('.focus-start:enabled').waitFor();
    await look('first garden');
    // A first session is over: the film, and then the question of SOUL.
    await page.evaluate(() => {
      const saved = JSON.parse(localStorage['lifeos-focus'] ?? '{"state":{},"version":0}');
      Object.assign(saved.state, { duration: 30, activity: 'deep', target: 'INT', session: { status: 'ready' }, history: [], introduced: false });
      localStorage['lifeos-focus'] = JSON.stringify(saved);
    });
    await page.reload();
    const complete = page.locator('.focus-controls button[type=submit]');
    await complete.waitFor();
    await complete.evaluate((button) => button.click()); // Four gardens at once are too slow for a click that waits for a still picture.
    await page.locator('.film-skip').waitFor();
    await look('film');
    await page.locator('.film-why').waitFor({ timeout: 30_000 });
    await look('question of SOUL');
    await page.locator('.film-close').evaluate((button) => button.click());
    for (const view of views) {
      await page.goto(new URL(`/#${view}`, values.url).href);
      await look(view);
    }
    // The password is off until someone asks for it.
    await page.goto(new URL('/#privacy', values.url).href);
    await page.locator('.settings-page .paper-actions .ui-button').first().click();
    await page.locator('input[type=password]').waitFor();
    await look('vault, new password');
    // Cards of every rarity, one with the longest words, and one tree from before there were cards.
    await page.evaluate(() => {
      const saved = JSON.parse(localStorage['lifeos-focus']);
      const grown = (seed, species, biome, weather, at) => ({ seed, species, grownMinutes: 180, targetMinutes: 180, completedAt: at, sessions: biome && [{ at, minutes: 90, note: 'x', sight: { place: { biome, land: 5 }, weather, at, wild: true } }] });
      saved.state.forest = [grown(3, 'oak', 'hills', 'rain', 1798790000000), grown(4, 'pine', 'lake', 'aurora', 1798750000000), grown(5, 'blossom', 'bay', 'storm', 1798790000000), grown(6, 'fruit', 'cliff', 'hail', 1798790000000), grown(7, 'willow')];
      localStorage['lifeos-focus'] = JSON.stringify(saved);
    });
    await page.reload();
    for (const view of viewsWithTabs) {
      await page.goto(new URL(`/#${view}`, values.url).href);
      await page.getByRole('tab').first().waitFor();
      for (const [i, tab] of (await page.getByRole('tab').all()).entries()) {
        await tab.click();
        await look(`${view}, tab ${i + 1}`);
      }
    }
    await page.locator('button.tree-tile').first().click();
    await look('trees, one tree');
    await page.locator('.tree-close').click();
    await page.getByRole('tab').first().click();
    await page.locator('button.tree-card-button').first().click();
    await look('trees, one card');
  } catch (error) {
    report(`stopped here: ${error.message.split('\n')[0]}`);
  }
  await context.close();
}

const browser = await chromium.launch();
// Not both languages at once: without a graphics card that many gardens are too much for the computer.
for (const lang of Object.keys(languages)) {
  const left = Object.keys(sizes).reverse(); // The largest first: it takes longest.
  await Promise.all(Array.from({ length: Math.max(1, Number(values['at-once'])) }, async () => { while (left.length) await walk(browser, lang, left.shift()); }));
}
await browser.close();
for (const problem of problems) console.log(problem);
console.log(`${problems.length || 'No'} problems. Looked at ${looks} screens: each one in ${Object.keys(languages).length} languages and ${Object.keys(sizes).length} sizes.`);
process.exit(problems.length ? 1 : 0);
