#!/usr/bin/env node
/**
 * Presses buttons on a server-made page before its scripts are ready, in a real browser, and fails
 * if one that says why it can't be pressed did its work. Then presses again: now it gives the
 * reason. The same in a block that hydrates when it is pressed. A button that is ready is pressed
 * early too, and must do its work, so the check knows that early presses do arrive.
 *
 *   npx ng build early-press && node scripts/check-early-press.mjs
 *
 * It uses the Chrome on this machine; set CHROMIUM_PATH for another Chromium.
 */
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const site = fileURLToPath(new URL('../dist/early-press/browser', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer((req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  try {
    const file = join(site, path === '/' ? 'index.html' : path);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const address = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: 'chrome' });
const problems = [];
let presses = 0;

const click = async (page, button) => {
  const box = await button.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
};
const key = (name) => async (page, button) => {
  await button.focus();
  // Only if the button took the focus: otherwise there is nothing for the key to press.
  if (await button.evaluate((el) => el === document.activeElement)) await page.keyboard.press(name);
};
const enterInField = async (page, button) => {
  await button.locator('xpath=ancestor::form').locator('input').focus();
  await page.keyboard.press('Enter');
};

async function check(where, what, how, press) {
  presses++;
  const name = `${what}, ${how}, ${where === '#page' ? 'before the scripts are ready' : 'in a block that wakes when pressed'}`;
  const context = await browser.newContext();
  const page = await context.newPage();
  page.on('pageerror', (e) => problems.push(`${name}: ${e.message}`));
  let release;
  const held = new Promise((r) => (release = r));
  await page.route('**/*.js', async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(address, { waitUntil: 'commit' });
  const button = page.locator(`${where} [data-press="${what}"]`);
  await button.waitFor();
  const ready = () => page.waitForFunction(() => document.querySelector('#page [data-press="button"]:not([data-early])'));
  if (where === '#page') await press(page, button);
  release();
  await ready();
  if (where !== '#page') await press(page, button);
  await page.waitForTimeout(250);

  const did = await page.evaluate(() => globalThis.did ?? []);
  if (what === 'ready') {
    if (did.join() !== 'ready') problems.push(`${name}: it should do its work once, and did: ${did.join(', ') || 'nothing'}`);
  } else {
    if (did.length) problems.push(`${name}: it did its work (${did.join(', ')})`);
    if (page.url() !== address) problems.push(`${name}: the page went to ${page.url()}`);
    // Awake now, and pressed again: it says why.
    await page.waitForFunction((s) => !document.querySelector(s).matches('[data-early], :disabled, [inert]'), `${where} [data-press="${what}"]`, { timeout: 3000 }).catch(() => {});
    await click(page, button);
    const why = await page.evaluate(() => [...document.querySelectorAll('.pr-why:popover-open')].map((el) => el.textContent).join());
    if (why !== 'Add a photo first.') problems.push(`${name}: a press afterwards says "${why}"`);
    if ((await page.evaluate(() => globalThis.did ?? [])).length) problems.push(`${name}: a press afterwards did its work`);
  }
  await context.close();
}

try {
  const jobs = [];
  for (const where of ['#page', '#block'])
    for (const what of ['button', 'run', 'icon button', 'menu item', 'link', 'submit', 'ready']) jobs.push([where, what, 'clicked', click]);
  // Not in a sleeping block: the button can't hold the focus yet, so a key has nothing to press.
  for (const what of ['button', 'icon button', 'menu item', 'link', 'submit'])
    for (const name of ['Enter', 'Space']) jobs.push(['#page', what, `${name} pressed`, key(name)]);
  jobs.push(['#page', 'submit', 'Enter in the field', enterInField]);
  // Four pages at a time, each on its own.
  await Promise.all(Array.from({ length: 4 }, async () => { for (let job; (job = jobs.shift()); ) await check(...job); }));
} finally {
  await browser.close();
  server.close();
}
if (problems.length) {
  console.error(`✖ ${problems.length} problem(s) with early presses:`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(`✔ ${presses} early presses: nothing that says why did its work, and each one says why afterwards`);
