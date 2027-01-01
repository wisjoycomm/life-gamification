#!/usr/bin/env node
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, openSync, readFileSync, rmSync } from 'node:fs';
import { createServer as createHttpServer } from 'node:http';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs, stripVTControlCharacters } from 'node:util';

const { values } = parseArgs({ options: {
  only: { type: 'string', default: 'devices,party,reminder,raid,steam,ai,premium' },
  shots: { type: 'string' },
  help: { type: 'boolean', short: 'h' },
} });
if (values.help) {
  console.log(`node play-through-the-app-with-the-account-server.mjs [--only devices,party,reminder,raid,steam,ai,premium] [--shots <folder>]

Plays with real browsers, the web server and the account server together, which the unit tests cannot do:
  devices   one account on a computer and a phone: a Mystery Card item, a Hub Ticket, a session that is given up,
            and both offline at once. Both must end with the same character as the server.
  party     an invitation to a new player, who is focusing, a cheer, a server that stops and comes back, the streak,
            and a card that goes from one collection to the other.
  reminder  the calendar file, switching the reminder on, what it says, and sign-out switching it off.
  raid      a fight that is left and goes on, an answer that gets lost, two friends against one wyrm, and the chest.
  steam     signing in on a page that stands in for Steam, a weekly limit, the reward for a week, hidden playtime.
  ai        a Rank-Up Test that a stand-in for the Claude API writes and marks, what is never sent, and no reply.
  premium   the command that gives an account Premium and takes it back, and what the garden then offers.
Prints one line for each part that fails, and then exits with 1. Takes less than a minute.

It starts its own servers with an empty database in .tmp/play-through/, and removes that folder when all is well.
--shots saves a picture of the pages after each step, and of the moment when one fails.
Needs Go, a current build of the app (cd web && npm run build), and Playwright, which is not a dependency of this
project. The browser's own push service, Steam and the Claude API are replaced, so whether the real ones work is not
tested.`);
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
const root = fileURLToPath(new URL('../../', import.meta.url));
const web = join(root, 'web');
const work = join(root, '.tmp', 'play-through');
const binary = join(work, process.platform === 'win32' ? 'server.exe' : 'server');
const DAY = 86_400_000;

/** Tries again until `check` does not throw, for what arrives from the server a moment later. */
async function until(check) {
  for (const last = Date.now() + 10_000; ;) {
    try { return await check(); } catch (error) { if (Date.now() > last) throw error; }
    await sleep(100);
  }
}

const freePort = () => new Promise((resolve) => {
  const probe = createServer().listen(0, '127.0.0.1', () => { const { port } = probe.address(); probe.close(() => resolve(port)); });
});

const end = (child) => new Promise((resolve) => { child.once('exit', resolve); child.kill(); });

/** Stands in for Steam: the page where players sign in, and the methods of the Web API that the account server asks. */
async function startSteam() {
  const players = {
    Rabscuttle: { id: '76561197960287930', minutes: 600, hidden: false }, Robin: { id: '76561197960287931', minutes: 90, hidden: true },
  };
  const port = await freePort();
  const url = `http://127.0.0.1:${port}`;
  const used = new Set();
  const signIn = (q, name, sig) => {
    const back = new URL(q.get('openid.return_to'));
    const id = `https://steamcommunity.com/openid/id/${players[name].id}`;
    for (const [key, value] of Object.entries({
      ns: 'http://specs.openid.net/auth/2.0', mode: 'id_res', op_endpoint: `${url}/openid/login`, claimed_id: id, identity: id, return_to: back.href,
      response_nonce: crypto.randomUUID(), assoc_handle: '1', signed: 'signed,op_endpoint,claimed_id,identity,return_to,response_nonce,assoc_handle', sig,
    })) back.searchParams.set(`openid.${key}`, value);
    return back.href.replaceAll('&', '&amp;');
  };
  const server = createHttpServer(async (request, response) => {
    const { pathname, searchParams: q } = new URL(request.url, url);
    const json = (data) => response.setHeader('content-type', 'application/json').end(JSON.stringify(data));
    if (pathname === '/openid/login' && request.method === 'POST') {
      let body = '';
      for await (const part of request) body += part;
      const [nonce, sig] = ['openid.response_nonce', 'openid.sig'].map((name) => new URLSearchParams(body).get(name));
      response.end(`ns:http://specs.openid.net/auth/2.0\nis_valid:${sig === 'good' && !used.has(nonce)}\n`);
      used.add(nonce); // Like Steam, it says yes only once.
    } else if (pathname === '/openid/login') {
      const back = new URL(q.get('openid.return_to'));
      back.searchParams.set('openid.mode', 'cancel');
      response.setHeader('content-type', 'text/html').end(`<h1>Not Steam</h1><a href="${back.href.replaceAll('&', '&amp;')}">Cancel</a> <a href="${signIn(q, 'Robin', 'bad')}">Forged</a>
        ${Object.keys(players).map((name) => `<a href="${signIn(q, name, 'good')}">${name}</a>`).join(' ')}`);
    } else {
      const [name, player] = Object.entries(players).find(([, { id }]) => id === (q.get('steamid') ?? q.get('steamids'))) ?? [];
      if (!player || q.get('key') !== 'stand-in') response.writeHead(401).end();
      else if (pathname.startsWith('/ISteamUser/GetPlayerSummaries/')) json({ response: { players: [{ personaname: name }] } });
      else if (pathname.startsWith('/IPlayerService/GetRecentlyPlayedGames/')) {
        json({ response: player.hidden ? {} : { total_count: 1, games: [{ appid: 440, name: 'Team Fortress 2', playtime_2weeks: 500, playtime_forever: player.minutes }] } });
      } else if (pathname.startsWith('/ISteamUserStats/GetPlayerAchievements/')) {
        json({ playerstats: { success: true, achievements: [{ achieved: 1, unlocktime: 1_798_160_000, name: 'Head of the Class' }, { achieved: 0, unlocktime: 0, name: 'World Traveler' }] } });
      } else response.writeHead(404).end();
    }
  });
  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
  return { url, players, close: () => { server.closeAllConnections(); server.close(); } };
}

/** Stands in for the Claude API: it writes the same test each time, and marks an answer when the message holds one. */
async function startAI() {
  const port = await freePort();
  const ai = { url: `http://127.0.0.1:${port}`, asked: [], down: false, ready: Promise.resolve(), close: () => { server.closeAllConnections(); server.close(); } };
  const choice = (question) => ({ question, best: 'the best thing', fair: 'a fair thing', poor: 'a poor thing' });
  const server = createHttpServer(async (request, response) => {
    let body = '';
    for await (const part of request) body += part;
    ai.asked.push(body);
    await ai.ready;
    const { messages: [{ content: [{ text }] }] } = JSON.parse(body);
    const reply = 'answer' in JSON.parse(text) ? { feedback: 'You say what you did.', specificity: 40, insight: 10, next_step: 30 }
      : { choice_1: choice('What do you do first?'), choice_2: choice('What do you do then?'), written: { question: 'What did you really do?', hint: 'What, when, and what comes next.' } };
    response.writeHead(ai.down ? 400 : 200, { 'content-type': 'application/json' }).end(JSON.stringify(ai.down ? { type: 'error', error: { type: 'invalid_request_error', message: 'down' } } : {
      id: 'msg_1', type: 'message', role: 'assistant', model: 'stand-in', content: [{ type: 'text', text: JSON.stringify(reply) }],
      stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 },
    }));
  });
  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
  return ai;
}

/** An account server with an empty database, and a web server in front of it. */
async function startServers(name) {
  const [apiPort, webPort] = [await freePort(), await freePort()];
  const log = join(work, `${name}.log`);
  const output = openSync(log, 'a');
  const running = new Set();
  async function start(command, args, cwd, env, url) {
    const child = spawn(command, args, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', output, output] });
    running.add(child);
    child.once('exit', () => running.delete(child));
    await until(async () => {
      assert.ok(running.has(child), `it does not start, see ${log}`);
      await fetch(url);
    });
    return () => end(child);
  }
  const startApi = () => start(binary, [], work, {
    LIFEOS_ADDR: `127.0.0.1:${apiPort}`, LIFEOS_DB_PATH: join(work, `${name}.db`), LIFEOS_TRUSTED_PROXIES: '127.0.0.1/32', STEAM_WEB_API_KEY: 'stand-in',
    ANTHROPIC_API_KEY: 'stand-in', LIFEOS_AI_MODEL: 'stand-in', ANTHROPIC_BASE_URL: model.url,
  }, `http://127.0.0.1:${apiPort}/healthz`);
  const stopApi = await startApi();
  await start(process.execPath, [join(web, 'node_modules/next/dist/bin/next'), 'start', '-p', String(webPort), '-H', '127.0.0.1'], web,
    { LIFEOS_API_URL: `http://127.0.0.1:${apiPort}` }, `http://127.0.0.1:${webPort}/`);
  // Sign-in needs https or this name.
  return { url: `http://localhost:${webPort}`, database: join(work, `${name}.db`), startApi, stopApi, close: () => Promise.all([...running].map(end)) };
}

/** One browser with its own storage, like one device. */
async function device(browser, url, phone = false) {
  const context = await browser.newContext({ locale: 'en-US', viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 }, permissions: ['clipboard-read', 'clipboard-write', 'notifications'] });
  context.setDefaultTimeout(10_000);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const click = (name) => page.getByRole('button', { name }).first().click();
  const see = (text) => page.getByText(text).first().waitFor();
  const go = (hash) => page.evaluate((to) => { location.hash = to; }, hash);
  async function sendAccount(email) {
    await page.getByLabel('Email').fill(email);
    await page.locator('input[type=password]').fill('a long passphrase');
    await page.locator('form:has(input[type=password]) button[type=submit]').click();
  }
  return {
    context, page, errors, click, see, go, sendAccount,
    async open(address = url) {
      await page.goto('about:blank'); // Otherwise a new part after # does not load the page again.
      await page.goto(address);
    },
    async begin(name) {
      await page.locator('.app-shell').waitFor();
      const before = await page.evaluate(() => location.hash);
      await go('account');
      await page.getByLabel('Player name').fill(name);
      await page.locator('form:has(input[name=name]) button[type=submit]').click();
      await see('Name saved.');
      await go(before);
    },
    async register(email) {
      await go('account');
      await click('New account');
      await sendAccount(email);
      await page.getByRole('button', { name: 'Sign out' }).waitFor();
    },
    post: (path, body) => page.evaluate(async ([to, data]) => {
      const response = await fetch(`/api/v1/${to}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
      if (!response.ok) throw new Error(`${to}: ${response.status} ${await response.text()}`);
    }, [path, body]),
    /** The character as this device has it, and how many actions still wait. */
    saved: () => page.evaluate(async () => {
      const db = await new Promise((ok) => { const request = indexedDB.open('lifeos'); request.onsuccess = () => ok(request.result); });
      const tables = db.transaction(['snapshot', 'syncOutbox']);
      const result = (request) => new Promise((ok) => { request.onsuccess = () => ok(request.result); });
      const [{ profile, days }, waiting] = await Promise.all([result(tables.objectStore('snapshot').get('main')), result(tables.objectStore('syncOutbox').count())]);
      db.close();
      const { mana, hubTickets, tempoMode, level, stats } = profile;
      return { waiting, mana, hubTickets, tempoMode, level, restDays: days.filter(([, day]) => day.rest).length, stats: Object.fromEntries(Object.entries(stats).map(([key, { value, xp }]) => [key, [value, xp]])) };
    }),
  };
}

async function devices({ url, add, step }) {
  const computer = await add();
  await step('a new player makes an account');
  await computer.open();
  await computer.begin('An');
  await computer.register('an@example.com');

  await step('a Mystery Card gives the item it shows');
  const card = computer.page.locator('.plan-mystery-open');
  for (let back = 0; ; back += 1) { // Only some days have a card with a ticket.
    assert.ok(back < 60, 'no card with a Hub Ticket in 60 days');
    await computer.context.clock.setFixedTime(Date.now() - back * DAY);
    await computer.open(`${url}/#plan`);
    await computer.click('Open card');
    await card.locator('h3').waitFor();
    if (await card.getByText('+1 Hub Ticket').count()) break;
  }
  await card.locator('.plan-marker').click();
  await card.locator('select').selectOption('self_check');
  await card.getByRole('button', { name: /^Complete \(/ }).click();
  await until(async () => { const { hubTickets, waiting } = await computer.saved(); assert.deepEqual({ hubTickets, waiting }, { hubTickets: 1, waiting: 0 }); });
  await computer.context.clock.setFixedTime(Date.now());

  await step('a phone signs in and has the ticket too');
  const phone = await add(true);
  await phone.open();
  await phone.go('account');
  await phone.sendAccount('an@example.com');
  await phone.go('status');
  await phone.see('Hub Ticket ×1');

  await step('a run in the Hub takes the ticket, not Mana');
  const { mana } = await phone.saved();
  await phone.go('hub');
  await phone.see('A Hub Ticket pays for your next Ink Dungeon run. You have 1.');
  await phone.page.locator('button.hub-game').click();
  await phone.click('Abandon run');
  await computer.open();
  for (const { saved } of [phone, computer]) await until(async () => { const now = await saved(); assert.deepEqual([now.hubTickets, now.mana], [0, mana]); });

  await step('a session that is given up costs no WIS on either');
  const past = Array.from({ length: 8 }, (_, i) => new Date(Date.now() - (i + 1) * DAY).toISOString());
  await computer.post('actions', past.flatMap((occurredAt) => ['wis-vow', 'wis-decide'].map((code) => (
    { clientEventId: crypto.randomUUID(), occurredAt, kind: 'quest_complete', questId: `${occurredAt.slice(0, 10)}:WIS:${code}:0`, proofType: 'artifact', score: 95 }))));
  await computer.open(`${url}/#focus`);
  const wis = await until(async () => { const [value] = (await computer.saved()).stats.WIS; assert.ok(value > 1.1, `WIS is ${value}`); return value; });
  await computer.click('Start Focus Session');
  // In the first ten seconds the button only cancels the session. The clock of this browser stands still, so it is moved.
  await computer.context.clock.setFixedTime(Date.now() + 15_000);
  await computer.click(/^Give up/);
  await computer.click(/^Give up/);
  await computer.see('Tree withered.');
  await phone.open();
  for (const { saved } of [computer, phone]) await until(async () => assert.equal((await saved()).stats.WIS[0], wis));

  await step('both play offline and then agree with the server');
  for (const [who, tempo] of [[computer, 'Sprint'], [phone, 'Recovery']]) {
    await who.context.setOffline(true);
    await who.go('plan');
    await who.page.getByRole('button', { name: 'Rest Day', exact: true }).click();
    await who.click(tempo);
    await until(async () => assert.equal((await who.saved()).waiting, 2));
  }
  for (const who of [computer, phone]) {
    await who.context.setOffline(false);
    await until(async () => assert.equal((await who.saved()).waiting, 0));
  }
  await computer.open();
  const same = await until(async () => {
    const [here, there] = await Promise.all([computer.saved(), phone.saved()]);
    assert.deepEqual(here, there);
    return here;
  });
  assert.deepEqual([same.tempoMode, same.restDays], ['recovery', 1]);
  const { profile } = await computer.page.evaluate(async () => (await fetch('/api/v1/state')).json());
  assert.deepEqual([profile.tempoMode, profile.hubTickets, profile.mana, profile.stats.WIS.value], [same.tempoMode, same.hubTickets, same.mana, same.stats.WIS[0]]);
  await phone.go('account');
  await phone.see('Last synced');
  assert.equal(await phone.page.getByText('Not accepted by the server').count(), 0, 'nothing was refused');
}

async function party({ url, add, step, stopApi, startApi }) {
  const an = await add();
  await step('a party has an invite link');
  await an.open();
  await an.begin('An');
  await an.register('an@example.com');
  await an.go('friends');
  await an.click('Create a party');
  await an.click('Copy invite link');
  await an.see('Link copied');
  const link = await an.page.evaluate(() => navigator.clipboard.readText());

  await step('a new player keeps the invitation through the first screens');
  const lan = await add(true);
  await lan.open(link);
  await lan.begin('Lan');
  await lan.see('You are invited to a party. Sign in');
  await lan.register('lan@example.com');
  await lan.go('friends');
  await lan.click('Join the party');
  await lan.see('Lan (you)');

  await step('friends see who is focusing, and a cheer arrives');
  await lan.go('focus');
  await lan.click('Start Focus Session');
  await an.see('Focusing 0m · INT');
  await an.click('Cheer Lan');
  await lan.see('An cheers for you!');

  await step('the party comes back after the server was down');
  await stopApi();
  await an.see('Connecting');
  assert.equal(await an.page.getByText('Offline', { exact: true }).count(), 2);
  await startApi();
  await an.page.getByText('Focusing 0m · INT').waitFor({ timeout: 30_000 });

  await step('a day with two finished sessions starts the streak');
  const session = () => ({ clientEventId: crypto.randomUUID(), occurredAt: new Date().toISOString(), kind: 'focus_complete', statKey: 'INT', durationMinutes: 25 });
  for (const { post } of [an, lan]) await post('actions', session());
  await an.see('Co-op Streak: 1d');

  await step('a card goes to a friend: the number stays, the signature is the new one');
  await an.page.evaluate(() => {
    const saved = JSON.parse(localStorage['lifeos-focus']), at = Date.now();
    saved.state.forest = [{ id: '3f9a21c7-0000-4000-8000-000000000000', owner: 'An', seed: 4, species: 'pine', grownMinutes: 180, targetMinutes: 180, completedAt: at,
      sessions: [{ at, minutes: 90, note: '', sight: { place: { biome: 'lake', land: 5 }, weather: 'snow', at, wild: true } }] }];
    localStorage['lifeos-focus'] = JSON.stringify(saved);
  });
  await an.page.reload();
  await an.go('trees');
  await an.page.locator('button.tree-card-button').click();
  const face = async ({ page }) => `${await page.locator('.tree-dialog .tree-card-signed').innerText()} ${await page.locator('.tree-dialog .tree-card-last > :nth-child(2)').innerText()}`;
  assert.equal(await face(an), 'An \u2116 3F9A-21C7');
  await an.click('Give away');
  await an.page.locator('.tree-give .tree-chip', { hasText: /^Lan$/ }).click(); // Finland has the name in it too.
  await an.click('Give it to Lan');
  await until(async () => assert.equal(await an.page.locator('button.tree-card-button').count(), 0));
  await lan.go('trees');
  await lan.page.locator('button.tree-card-button').click();
  assert.equal(await face(lan), 'Lan \u2116 3F9A-21C7');
  await lan.page.keyboard.press('Escape');
  await an.go('friends');

  await step('leaving and signing out reach the others');
  await lan.go('account');
  await lan.click('Sign out');
  await an.see(/^Offline/);
  await an.click('Leave the party');
  await an.click('Leave the party');
  await an.page.getByRole('button', { name: 'Create a party' }).waitFor();
}

/** Runs in the page: a script gets no subscription from the browser's own push service. */
function replacePushService() {
  const read = () => JSON.parse(localStorage.getItem('test-push') ?? 'null');
  const subscription = () => read() && { ...read(), unsubscribe: async () => { localStorage.removeItem('test-push'); return true; } };
  PushManager.prototype.getSubscription = async () => subscription();
  PushManager.prototype.subscribe = async () => {
    if (!read()) localStorage.setItem('test-push', JSON.stringify({ endpoint: `https://fcm.googleapis.com/fcm/send/${crypto.randomUUID()}` }));
    return subscription();
  };
}

async function reminder({ url, add, step }) {
  const an = await add();
  await an.context.addInitScript(replacePushService);
  await step('a calendar file works without an account');
  await an.open();
  await an.begin('An');
  await an.go('reminder');
  await an.see('This needs an account');
  const [file] = await Promise.all([an.page.waitForEvent('download'), an.click('Download calendar file')]);
  assert.match(readFileSync(await file.path(), 'utf8'), /T200000\r\n[^]*RRULE:FREQ=DAILY/);

  await step('the reminder can be switched on');
  await an.register('an@example.com');
  await an.go('reminder');
  await an.page.getByLabel('Time').fill('07:15');
  await an.page.getByRole('switch').click();
  await an.see('On: every day at 07:15 on this device.');

  await step('it says what is about to rust, in the language of the app');
  const worker = await an.context.newCDPSession(an.page);
  let registrationId;
  worker.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => { registrationId = registrations.find((one) => !one.isDeleted)?.registrationId ?? registrationId; });
  await worker.send('ServiceWorker.enable');
  await until(async () => assert.ok(registrationId, 'no service worker'));
  const push = () => worker.send('ServiceWorker.deliverPushMessage', { origin: new URL(url).origin, registrationId, data: '' });
  const shown = () => an.page.evaluate(async () => (await (await navigator.serviceWorker.getRegistration()).getNotifications()).map(({ body }) => body));
  await push();
  await until(async () => assert.deepEqual(await shown(), ['It is your time. How about one small quest?']));
  await an.page.evaluate(async () => {
    const db = await new Promise((ok) => { const request = indexedDB.open('lifeos'); request.onsuccess = () => ok(request.result); });
    const table = db.transaction('snapshot', 'readwrite').objectStore('snapshot');
    const row = await new Promise((ok) => { const request = table.get('main'); request.onsuccess = () => ok(request.result); });
    Object.assign(row.profile, { level: 4 });
    for (const stat of Object.values(row.profile.stats)) Object.assign(stat, { value: 4.2, rankCeiling: 5 });
    row.profile.stats.DEX.rustState = 'warning';
    await new Promise((ok) => { table.put(row).onsuccess = ok; });
    db.close();
  });
  await an.go('language');
  await an.page.getByText('Tiếng Việt').last().click();
  await until(async () => {
    await push();
    await sleep(300);
    const [text, ...more] = await shown();
    assert.match(text, /^Sắp gỉ: DEX\./);
    assert.deepEqual(more, [], 'a new notification replaces the old one');
  });
  await an.page.getByText('English').last().click();

  await step('signing out switches it off');
  await an.go('account');
  await an.click('Sign out');
  await an.go('reminder');
  await until(async () => assert.equal(await an.page.getByRole('switch').getAttribute('aria-checked'), 'false'));
  await until(async () => assert.equal(await an.page.evaluate(() => localStorage.getItem('test-push')), null));
}

async function raid({ url, database, add, step }) {
  const [an, lan] = [await add(), await add(true)];
  // The first two rounds are animated. A picture that moves all the time makes a browser without a graphics card slow.
  const rest = ({ page }) => page.emulateMedia({ reducedMotion: 'reduce' });
  await rest(lan);
  const focus = () => ({ clientEventId: crypto.randomUUID(), occurredAt: new Date().toISOString(), kind: 'focus_complete', statKey: 'INT', durationMinutes: 25 });
  const now = ({ page }) => page.evaluate(async () => (await fetch('/api/v1/hub/raid')).json());
  /** Always strikes, until the fight is over. */
  const playOn = async ({ page, click }) => {
    const over = page.locator('.raid-moves');
    for (let round = 0; round < 8 && await over.count(); round += 1) {
      const before = await page.locator('.raid-fight .hub-kicker').textContent();
      await click(/^Strike/);
      await until(async () => assert.notEqual(await page.locator('.raid-fight .hub-kicker').textContent(), before));
    }
  };

  await step('a party and a day with XP give a fight');
  await an.open();
  await an.begin('An');
  await an.register('an@example.com');
  await an.go('hub');
  await an.page.getByRole('link', { name: 'Create a party' }).click();
  await an.click('Create a party');
  await an.see('An (you)');
  await an.go('hub');
  await an.see('Each day on which you earn XP gives you a fight.');
  await an.post('actions', focus());
  await an.open(`${url}/#hub`);
  await an.see('You have 1 fight.');

  await step('a fight can be left and goes on');
  await an.click('Fight');
  await an.see('Round 1 of 8');
  await an.click(/^Guard/);
  await an.see('Round 2 of 8');
  await an.see('You guarded.');
  await an.click('Back to the Hub');
  await an.see('Your fight waits in round 2.');
  await rest(an);
  await an.click('Go on');

  await step('a round whose answer gets lost is not played twice');
  await an.page.evaluate(() => {
    const send = window.fetch;
    window.fetch = async (...request) => { window.fetch = send; await send(...request); throw new TypeError('lost'); };
  });
  await an.click(/^Strike/);
  await an.see('The server did not answer.');
  const { fight: lost } = await now(an);
  assert.deepEqual([lost.round, lost.last.move], [3, 'strike']);
  await an.click(/^Spell/);
  await an.see('Round 3 of 8');
  assert.deepEqual((await now(an)).fight, lost);

  await step('a friend sees every hit at once');
  const { code } = await an.page.evaluate(async () => (await fetch('/api/v1/party')).json());
  await lan.open(`${url}/#party-${code}`);
  await lan.begin('Lan');
  await lan.register('lan@example.com');
  await lan.post('actions', focus());
  await lan.go('friends');
  await lan.click('Join the party');
  await lan.see('Lan (you)');
  await lan.go('hub');
  await lan.click('Fight');
  await playOn(an);
  await an.see('It counts for your party all week.');
  const { boss, fight } = await now(an);
  assert.equal(boss.maxHp - boss.hp, fight.damage);
  const health = (hp) => new RegExp(`^${hp.toLocaleString('en')} / ${boss.maxHp.toLocaleString('en')} HP`);
  await lan.see(`${boss.hp.toLocaleString('en')} / ${boss.maxHp.toLocaleString('en')}`);
  await an.click('Back to the Hub');
  await an.see(health(boss.hp));
  await playOn(lan);
  const { boss: { hp } } = await now(lan);
  assert.ok(hp < boss.hp, 'the friend hit it too');
  await an.see(health(hp));
  await an.go('friends');
  await an.see(`Boss Raid: ${(boss.hp - hp).toLocaleString('en')}`);

  await step('the last hit opens a chest for both');
  const db = new DatabaseSync(database);
  db.exec('PRAGMA busy_timeout = 5000; UPDATE raids SET hp = 1; UPDATE raid_fighters SET fights = 0'); // As if they had fought for days.
  db.close();
  await lan.open(`${url}/#hub`);
  await lan.click('Fight');
  await lan.click(/^Strike/);
  await lan.see('The wyrm is down!');
  await lan.click('Back to the Hub');
  await an.go('hub');
  for (const { click, see, saved } of [lan, an]) {
    await see('You brought the wyrm down! Its chest is yours.');
    await click('Open the chest');
    await see('In your bag: a Mystery Seed and a Hub Ticket.');
    await see('The wyrm is beaten. The next one comes');
    await until(async () => assert.equal((await saved()).hubTickets, 1));
  }
}

async function steam({ url, database, add, step }) {
  const [an, lan] = [await add(), await add(true)];
  const change = (statement, ...with_) => {
    const db = new DatabaseSync(database);
    db.exec('PRAGMA busy_timeout = 5000');
    db.prepare(statement).run(...with_);
    db.close();
  };
  const signIn = async ({ page, click }, as) => {
    await click(/^Link Steam/);
    await page.getByRole('link', { name: as }).click();
  };

  await step('only a sign-in that Steam confirms links an account');
  await an.open();
  await an.begin('An');
  await an.register('an@example.com');
  await an.go('hub');
  await signIn(an, 'Cancel');
  await signIn(an, 'Forged');
  await an.see('Steam did not confirm the sign-in.');
  assert.equal(an.page.url(), `${url}/#hub`);
  await until(async () => assert.ok(await an.page.evaluate(() => navigator.serviceWorker.controller)));
  await signIn(an, 'Rabscuttle');
  await an.see('This week: 0m');
  await an.see('Rabscuttle');

  await step('what is played this week counts against the limit');
  standIn.players.Rabscuttle.minutes += 75;
  change("UPDATE steam_links SET data = json_remove(data, '$.looked')"); // As if ten minutes had passed.
  await an.open(`${url}/#hub`);
  await an.see('This week: 1h 15m');
  await an.see(/Head of the Class/);
  await an.page.getByLabel('Weekly limit').selectOption('5h');
  await an.see(new Date().getUTCDay() === 1 ? 'This week: 1h 15m of 5h' : /^From .+: 5h\./);

  await step('a week within the limit gives WIS once');
  const monday = new Date();
  monday.setUTCHours(0, 0, 0, 0);
  monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7 - 7);
  const week = monday.toISOString().slice(0, 10);
  change('UPDATE steam_links SET week = ?, data = ?', week, JSON.stringify({ week, since: monday, base: { 440: standIn.players.Rabscuttle.minutes - 180 }, limit: 5, next: 5 }));
  const { stats: { WIS: before } } = await an.saved();
  await an.open(`${url}/#hub`);
  await an.see('This week: 0m of 5h');
  await an.see('Last week you played 3h of 5h. Well kept!');
  await an.click('Collect +200 WIS XP');
  await an.see('Last week was within your limit: +200 WIS XP.');
  assert.equal(await an.page.getByRole('button', { name: 'Collect' }).count(), 0);
  await until(async () => assert.notDeepEqual((await an.saved()).stats.WIS, before));
  const { profile } = await an.page.evaluate(async () => (await fetch('/api/v1/state')).json());
  const { stats: { WIS: after } } = await an.saved();
  assert.deepEqual(after, [profile.stats.WIS.value, profile.stats.WIS.xp]);

  await step('hidden playtime counts from when the player shows it');
  await lan.open();
  await lan.begin('Lan');
  await lan.register('lan@example.com');
  await lan.go('hub');
  await signIn(lan, 'Robin');
  await lan.see('Steam hides your playtime.');
  standIn.players.Robin.hidden = false;
  await lan.click('Check again');
  await lan.see('This week: 0m');
  await lan.click('Unlink Steam');
  await lan.page.getByRole('button', { name: /^Link Steam/ }).waitFor();
}

async function ai({ add, step }) {
  const { page, open, begin, register, click, see, go } = await add();
  const own = 'I read 20 pages because the talk is on Friday, and tomorrow I will write down three questions.';
  const write = () => page.locator('.rankup-textarea').fill(own);
  const score = () => click('Score the test');

  await step('AI helps only when the player has turned it on');
  await open();
  await begin('Quynh Nhu');
  await register('quynh@example.com');
  await go('rankup');
  await click(/^INT/);
  await page.getByRole('link', { name: /^AI can write new questions/ }).click();
  await see('Off for this device.');
  assert.equal(model.asked.length, 0);
  await page.getByRole('switch').click();
  await see('On for this device. Left today: 20 of 20 times.');

  await step('it writes a test and marks the answer');
  await go('rankup');
  await click(/^INT/);
  await see('Built-in questions');
  await click('New questions from AI');
  await see('Questions by AI');
  for (const label of await page.getByLabel('the best thing').all()) await label.check();
  await write();
  await score();
  await see('80/100 (marked by AI) \u00b7 You say what you did.');
  await see('Result: 93% (PASSED)');
  await page.getByLabel('a poor thing').first().check();
  await score(); // The same answer has its marks already.
  await see('Result: 60% (NOT PASSED)');
  assert.equal(model.asked.length, 2);
  assert.ok(model.asked[1].includes(own));
  assert.doesNotMatch(model.asked.join(), /quynh/i);

  await step('a reply for a test that the player has left is dropped');
  let reply;
  model.ready = new Promise((resolve) => { reply = resolve; });
  await click('New questions from AI');
  await see('AI is writing\u2026');
  await click(/^WIS/);
  reply();
  await until(async () => assert.match(await page.evaluate(async () => (await fetch('/api/v1/ai')).text()), /"left":17/));
  await see('Built-in questions');
  assert.equal(await page.getByLabel('the best thing').count(), 0);

  await step('an answer about people stays on the device');
  await click(/^CHA/);
  await see('AI does not get this answer. It stays on this device.');
  await write();
  await score();
  await see(/^Result: /);
  assert.equal(model.asked.length, 3);

  await step('without a reply the app goes on by itself');
  model.down = true;
  await click(/^INT/);
  await click('New questions from AI');
  await see('AI did not reply, so the questions stay as they are.');
  await write();
  await score();
  await see('AI did not reply, so the app marked your answer by its own rules.');
  assert.equal(await page.getByText('marked by AI').count(), 0);
}

async function premium({ database, add, step }) {
  const an = await add(true), { page, go, see } = an;
  const command = (...args) => execFileSync(binary, ['premium', ...args], { env: { ...process.env, LIFEOS_DB_PATH: database }, encoding: 'utf8', stdio: 'pipe' });
  const tools = async (edition, seeds) => {
    await go('premium');
    await see(`You have: ${edition}`);
    await go('focus');
    await page.locator('[data-opens="places"]').waitFor();
    // A page that just opened knows no account yet, and then only what the server said last.
    await until(async () => assert.equal(await page.locator('[data-opens="seeds"]').count(), seeds));
    await page.locator('[data-opens="places"]').click();
    assert.equal(await page.locator('.focus-places .focus-targets button', { hasText: 'Terraces' }).count(), seeds);
  };
  await step('a new account is Free: no choice of seeds, and the places of Premium are closed');
  await an.open();
  await an.begin('An');
  await an.register('an@example.com');
  // The row of tools comes after the first session.
  await an.page.evaluate(() => {
    const saved = JSON.parse(localStorage['lifeos-focus'] ?? '{"state":{},"version":0}');
    Object.assign(saved.state, { duration: 30, target: 'INT', session: null, history: [{ status: 'withered' }], introduced: true });
    localStorage['lifeos-focus'] = JSON.stringify(saved);
  });
  await an.open();
  await tools('Free', 0);

  await step('the command gives Premium while the server runs');
  assert.throws(() => command('nobody@example.com', 'on'), /no account has the email/);
  assert.match(command('An@Example.com', 'on'), /premium is on/);
  await an.open();
  await tools('Premium', 1);

  await step('Premium stays while the device is offline');
  await an.context.route('**/api/v1/**', (route) => route.abort());
  await an.open();
  await tools('Premium', 1);
  await an.context.unroute('**/api/v1/**');

  await step('the command takes it back, and signing out ends it too');
  command('an@example.com', 'off');
  await an.open();
  await tools('Free', 0);
  command('an@example.com', 'on');
  await an.open();
  await tools('Premium', 1);
  await go('account');
  await an.click('Sign out');
  await tools('Free', 0);
}

const parts = { devices, party, reminder, raid, steam, ai, premium };
const chosen = values.only.split(',');
for (const name of chosen) if (!Object.hasOwn(parts, name)) stop(`There is no part "${name}". Choose from ${Object.keys(parts).join(', ')}.`);
if (values.shots) mkdirSync(values.shots, { recursive: true });
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });
const standIn = await startSteam();
const model = await startAI();
try {
  const ask = ['community', 'webAPI'].map((name) => `-X life-gamification/server/internal/steam.${name}=${standIn.url}`).join(' ');
  execFileSync('go', ['build', '-ldflags', ask, '-o', binary, './cmd/server'], { cwd: join(root, 'server'), stdio: 'pipe' });
} catch (error) {
  stop(`The account server does not build. ${error.stderr || error.message}`);
}

const problems = [];
let steps = 0;
async function play(name) {
  const open = [];
  let now = 'starting the servers';
  let number = 0;
  let servers;
  // Each part has its own browser: one browser draws all its pages in one process, so a game would hold up the others.
  // Only the full browser shows notifications.
  const browser = await chromium.launch({ channel: 'chromium' });
  const look = async (how) => {
    if (!values.shots || !number) return;
    for (const [i, { page }] of open.entries()) await page.screenshot({ path: join(values.shots, `${name}-step-${number}-page-${i + 1}-${how}.png`) }).catch(() => {});
  };
  try {
    servers = await startServers(name);
    await parts[name]({
      ...servers,
      add: async (phone) => { open.push(await device(browser, servers.url, phone)); return open.at(-1); },
      step: async (next) => { await look('done'); now = next; number += 1; steps += 1; },
    });
    await look('done');
  } catch (error) {
    problems.push(`${name}, ${now}: ${stripVTControlCharacters(error.message).replace(/\s+/g, ' ')}`);
    await look('failed');
  }
  for (const { errors } of open) for (const error of errors) problems.push(`${name}, error in the page: ${error}`);
  await browser.close();
  await servers?.close();
}

await Promise.all(chosen.map(play));
standIn.close();
model.close();
for (const problem of problems) console.log(problem);
if (!problems.length) rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
console.log(`${problems.length || 'No'} problems. Played ${steps} steps in ${chosen.length} parts.`);
process.exit(problems.length ? 1 : 0);
