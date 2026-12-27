#!/usr/bin/env node
/**
 * Presses buttons on a server-made page while the browser takes it over, in a real browser. The page
 * (apps/early-press) holds every state of that handover: a reason that stays, goes away or comes;
 * on the page and in a block of every kind; alone there or not; every kind of button.
 *
 *   - Pressed before the page's scripts are ready, or as what wakes its block: one with a reason
 *     never does its work, and the page goes nowhere.
 *   - Pressed again: it gives its reason, or does its work if the reason is gone.
 *   - A button that is ready is pressed early too, and does its work, so the presses do arrive.
 *
 *   npx ng build early-press && node scripts/check-early-press.mjs [chromium|firefox|webkit …]
 *
 * Chromium is the Chrome on this machine, or CHROMIUM_PATH; the others are Playwright's own.
 */
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as engines from 'playwright-core';

const site = fileURLToPath(new URL('../dist/early-press/browser', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer((req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  try {
    const file = join(site, path === '/' ? 'index.html' : path);
    const body = readFileSync(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const address = `http://127.0.0.1:${server.address().port}/`;
const problems = [];
let checked = 0;

/** Writes down which button the browser gave the last click to, before anything on the page can stop it. */
const landing = () => addEventListener('click', (e) => (globalThis.landed = e.target.closest?.('[data-cell]')?.dataset.cell), true);
const click = async (page, button) => {
  // The pointer sometimes comes down where the button was before a scroll. That press was on nothing, so it is made again.
  for (let tries = 0; tries < 4; tries++) {
    await button.evaluate((el) => {
      globalThis.landed = undefined;
      el.scrollIntoView({ block: 'center' });
    });
    await button.click({ force: true, timeout: 5000 });
    // A disabled button gets no click at all.
    if (await button.evaluate((el) => el.disabled || globalThis.landed === el.dataset.cell)) return;
  }
  throw new Error(`could not press ${await button.getAttribute('data-cell')}`);
};
const key = (name) => async (page, button) => {
  // Only if the button takes the focus: otherwise there is nothing for the key to press.
  if (await button.evaluate((el) => (el.focus(), el === document.activeElement))) await page.keyboard.press(name);
};
const enterInField = async (page, button) => {
  const field = button.locator('xpath=ancestor::form//input').first();
  if (await field.count()) await field.press('Enter');
};

/** One page, every one of its buttons pressed one after the other. `early`: before its scripts are ready. */
async function check(engine, browser, how, press, early) {
  const context = await browser.newContext({ viewport: { width: 1000, height: 700 } });
  const page = await context.newPage();
  const say = (id, what) => problems.push(`${engine}, ${early ? 'before the scripts are ready' : 'once the page is ready'}, ${how}: ${id}: ${what}`);
  page.on('pageerror', (e) => say('the page', e.message.split('\n')[0]));
  page.on('console', (m) => m.type() === 'error' && say('the page', m.text().split('\n')[0]));
  let release;
  const held = new Promise((r) => (release = r));
  await page.route('**/*.js', async (route) => {
    await held;
    await route.continue();
  });
  await page.addInitScript(landing);
  await page.goto(address, { waitUntil: 'commit' });
  await page.locator('[data-cell="ready"]').waitFor();
  const cells = (await page.$$eval('[data-cell]', (els) => els.map((el) => el.dataset.cell))).filter((id) => press !== enterInField || id.includes('submit'));
  const at = (id) => page.locator(`[data-cell="${id}"]`);
  const works = async (id) => (await page.evaluate(() => globalThis.did ?? [])).filter((d) => d === id).length;
  const ready = async () => {
    release();
    await page.waitForFunction(() => globalThis.did && !document.querySelector('[data-cell^="page/"][data-early]'));
    await page.waitForTimeout(500);
  };
  if (!early) await ready();

  const pressed = cells.filter((id) => {
    const [, , reason, kind] = id.split('/');
    // The server's page says nothing against these, so the browser itself sends the form or follows the link.
    return !(reason === 'comes' && /submit|link/.test(kind)) && !(kind === 'run' && id === 'ready');
  });
  // Asked in the page: the browser tells us of a move a moment late.
  const url = () => page.evaluate(() => location.href);
  const back = () => page.evaluate(() => history.replaceState(null, '', '/'));
  for (const id of pressed) {
    await press(page, at(id));
    if ((await url()) === address) continue;
    if (early || !id.includes('/goes/')) say(id, `the first press went to ${await url()}`);
    await back();
  }
  if (early) await ready();
  await page.evaluate(() => globalThis.openBlocks());
  await page.waitForTimeout(500);
  // Closes what the first presses opened.
  await page.mouse.click(998, 2);

  if (early && how !== 'Enter in the field' && (await works('ready')) !== 1) say('ready', `did its work ${await works('ready')} times, not once`);
  for (const id of cells.filter((c) => c !== 'ready')) {
    checked++;
    const [block, around, reason, kind] = id.split('/');
    // The one that can't be woken: only disabled holds a form of one field back, and then nothing in the
    // block takes the press. The Button contract says to put something around it.
    if (around === 'alone' && kind === 'submit' && /interaction|hover/.test(block)) continue;
    // Angular's own: a link with no (click), alone in a block that waits for a press, never opens again.
    // A bare <a href> there does the same.
    if (around === 'alone' && kind === 'plain link' && block === 'interaction' && reason === 'goes') continue;
    const button = at(id);
    // A block that waits for the pointer gets it, as a person's press would.
    if (block === 'hover' || block === 'viewport') await button.hover({ force: true, timeout: 3000 });
    // Not woken by the first press, such as Enter in a field outside it: this one does.
    if (await button.evaluate((el) => !!el.closest('[ngb]'))) {
      if (reason === 'comes' && /submit|link/.test(kind)) continue;
      await click(page, button);
      await page.waitForTimeout(100);
      await page.mouse.click(998, 2);
    }
    const before = await works(id);
    if (reason !== 'goes' && before && !(reason === 'comes' && !early)) say(id, 'the first press did its work');
    const rows = await page.evaluate((id) => globalThis.rows.filter((r) => r === id).length, id);
    if (reason === 'stays' && block === 'page' && !/submit|run|plain/.test(kind) && early && rows && how === 'clicked') say(id, 'the first press did the work of what is around it');
    await page.waitForFunction((id) => !document.querySelector(`[data-cell="${id}"]`).hasAttribute('data-early'), id, { timeout: 2000 }).catch(() => say(id, 'never woke'));
    if (await button.evaluate((el) => el.matches(':disabled, [data-early]'))) continue;
    await click(page, button);
    const why = await button.evaluate(async (el, wait) => {
      const says = () => (el.nextElementSibling?.matches('.pr-why:popover-open') ? el.nextElementSibling.textContent : '');
      for (const until = performance.now() + wait; !says() && performance.now() < until; ) await new Promise(requestAnimationFrame);
      return says();
    }, reason === 'goes' ? 0 : 500);
    if (reason === 'goes') {
      if (why) say(id, `its reason is gone, and a press says "${why}"`);
      if (kind === 'plain link') {
        await page.waitForFunction(() => location.hash === '#gone', null, { timeout: 1000 }).catch(() => say(id, 'its reason is gone, and a press goes nowhere'));
        await back();
      } else if ((await works(id)) <= before) say(id, 'its reason is gone, and a press does nothing');
    } else {
      if (why !== 'Add a photo first.') say(id, `a press afterwards says "${why}"`);
      if ((await works(id)) > before) say(id, 'a press afterwards did its work');
      if ((await url()) !== address) say(id, `a press afterwards went to ${await url()}`), await back();
    }
  }
  if ((await url()) !== address) say('the page', `went to ${await url()}`);
  await context.close();
}

/** One early press, and nothing after it: the reason comes on its own. */
async function answered(engine, browser, id) {
  const page = await browser.newPage();
  await page.addInitScript(landing);
  let release;
  const held = new Promise((r) => (release = r));
  await page.route('**/*.js', async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(address, { waitUntil: 'commit' });
  // All of the page is there, so nothing moves under the press.
  await page.locator('[data-cell="ready"]').waitFor();
  await click(page, page.locator(`[data-cell="${id}"]`));
  release();
  checked++;
  await page.waitForFunction((id) => document.querySelector(`[data-cell="${id}"] + .pr-why:popover-open`)?.textContent === 'Add a photo first.', id, { timeout: 5000 }).catch(() => problems.push(`${engine}: ${id}: one press before the scripts are ready is never answered`));
  await page.close();
}

try {
  for (const engine of process.argv.length > 2 ? process.argv.slice(2) : ['chromium']) {
    const options = engine !== 'chromium' ? {} : process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: 'chrome' };
    const browser = await engines[engine].launch(options);
    console.log(`${engine} ${browser.version()}`);
    const run = (how, press, early) => check(engine, browser, how, press, early);
    await Promise.all([
      run('clicked', click, true),
      run('Enter pressed', key('Enter'), true),
      run('Space pressed', key('Space'), true),
      run('Enter in the field', enterInField, true),
      run('clicked', click, false),
      run('Enter pressed', key('Enter'), false),
    ]);
    // [run] has no (click) for Angular to save, unless its block waits for a press.
    const kinds = ['button', 'icon button', 'menu item', 'link'].flatMap((kind) => [`page/alone/stays/${kind}`, `interaction/alone/stays/${kind}`]);
    await Promise.all([...kinds, 'interaction/alone/stays/run'].map((id) => answered(engine, browser, id)));
    await browser.close();
    console.log(`${engine}: ${problems.length} problem(s) so far`);
  }
} catch (e) {
  problems.push(e.stack);
} finally {
  server.close();
}
if (problems.length) {
  console.error(`✖ ${problems.length} problem(s) with early presses:`);
  for (const p of problems.slice(0, 60)) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(`✔ ${checked} buttons pressed while the browser takes the page over: none does what it says it can't, and each says why or works afterwards`);
process.exit(0);
