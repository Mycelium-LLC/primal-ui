#!/usr/bin/env node
/**
 * Presses every kind of button on a server-made page while the browser takes it over, in a real
 * browser (the page is written by apps/early-press/cells.mjs). A button with a reason must never do
 * anything: not its (click) or [run], and nothing the browser does by itself either, so not send or
 * clear its form, open a popover or follow its link.
 *
 *   - Pressed before the page's scripts are ready, and after, in every kind of block.
 *   - Pressed before the scripts are ready on a page that was ready once and is reloaded: Firefox
 *     remembers what the scripts did to a button's `disabled`.
 *   - Pressed again once it is awake: it gives its reason, or works if the reason is gone.
 *   - In a block that hydrates on interaction or hover, a press on it does nothing, like on a
 *     disabled button, and may not wake the block. The docs say not to use it there.
 *   - A button that is ready is pressed early too, and does its work, so the presses do arrive.
 *
 * The page `extras` holds what else [unavailable] does: tabs, a tooltip, a middle click, and the
 * app's own aria-disabled beside it.
 *
 * The page `term` holds an open term in a paragraph the server wrote: pressed before the scripts are
 * ready, then settled from both sides, by keyboard and by pointer, at phone width and in Hebrew.
 *
 * The page `second` holds what opens a layer: a term, a menu and a popover. Each is pressed twice in the
 * same place, at every height of phones and short windows, and the second press must run nothing.
 *
 * The page `sign` holds an agreement two people sign: touched before the scripts are ready, then signed
 * by hand and from the keyboard at phone width, with a signature lost, words that change, and every
 * button pressed twice.
 *
 *   node apps/early-press/cells.mjs && npx ng build early-press && node scripts/check-early-press.mjs [chromium|firefox|webkit …]
 *
 * PART=1/2 and PART=2/2 share the work between two machines; PART=0 presses only the four pages above.
 * Chromium is the Chrome on this machine, or CHROMIUM_PATH; the others are Playwright's own.
 */
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as engines from 'playwright-core';
import { PAGES } from '../apps/early-press/src/pages.mjs';

const site = fileURLToPath(new URL('../dist/early-press/browser', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer((req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  try {
    const file = join(site, extname(path) ? path : `${path}/index.html`);
    const body = readFileSync(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const address = `http://127.0.0.1:${server.address().port}/`;
const REASON = 'Add a photo first.';
const problems = [];
let checked = 0;

/** Runs in the page before anything else: writes down what the browser does by itself, and stops it there. */
function watch() {
  const native = (globalThis.native = []);
  const of = (el, name) => el.id?.startsWith(`${name}:`) && el.id.slice(name.length + 1);
  const note = (what, id, e) => {
    if (!id) return;
    native.push(`${what} ${id}`);
    e.preventDefault();
  };
  addEventListener('submit', (e) => note('sent', of(e.target, 'form'), e), true);
  addEventListener('reset', (e) => note('cleared', of(e.target, 'form'), e), true);
  addEventListener('beforetoggle', (e) => e.newState === 'open' && note('opened', of(e.target, 'target'), e), true);
  addEventListener('click', (e) => (globalThis.landed = e.target.closest?.('[data-cell]')?.dataset.cell ?? null), true);
  addEventListener('click', (e) => {
    const link = e.target.closest?.('a[href]');
    if (link && !e.defaultPrevented) note('went', link.dataset.cell, e);
  });
  /** Everything done for one button, by the app or by the browser. */
  globalThis.done = (id) => [
    ...(globalThis.did ?? []).filter((d) => d === id || d === `form:${id}`),
    ...native.filter((n) => n.endsWith(` ${id}`)),
  ];
}

const held = (el) => el.matches(':disabled, [inert]');
/** Where the middle of the button is, once it is in view, and whether it is held back. */
const find = (button) =>
  button.evaluate((el) => {
    globalThis.landed = undefined;
    el.scrollIntoView({ block: 'center' });
    const { x, y, width, height } = el.getBoundingClientRect();
    return { x: x + width / 2, y: y + height / 2, held: el.matches(':disabled, [inert]') };
  });
const click = async (page, button) => {
  // The pointer sometimes comes down where the button was before a scroll. That press was on nothing, so it is made again.
  for (let tries = 0; tries < 4; tries++) {
    const { x, y, held } = await find(button);
    await page.mouse.click(x, y);
    // What the browser holds back gets no click at all.
    if (held || (await button.evaluate((el) => globalThis.landed === (el.dataset.cell ?? null)))) return;
  }
  throw new Error(`could not press ${await button.getAttribute('data-cell')}`);
};
const hover = async (page, button) => {
  const { x, y } = await find(button);
  await page.mouse.move(0, 0);
  await page.mouse.move(x, y);
};
const key = (name) => async (page, button) => {
  // Only if the button takes the focus: otherwise there is nothing for the key to press.
  if (await button.evaluate((el) => (el.focus(), el === document.activeElement))) await page.keyboard.press(name);
};
/** Enter in the first field of the button's form, wherever the form is. */
const enterInField = async (page, button) => {
  const focused = await button.evaluate((el) => {
    const field = document.getElementById(`form:${el.dataset.cell}`)?.querySelector('input');
    field?.focus();
    return !!field;
  });
  if (focused) await page.keyboard.press('Enter');
};

const parts = (id) => {
  const [block, around, place, kind, reason] = id.split('/');
  return { block, around, place, kind, reason };
};

/** One page (see pages.mjs), every one of its buttons pressed one after the other.
 * `when`: 'early' is before its scripts are ready, 'reloaded' the same on a page that was ready once, and 'late' after. */
async function check(engine, browser, path, how, press, when) {
  const early = when !== 'late';
  const url = address + path;
  const context = await browser.newContext({ viewport: { width: 1000, height: 700 } });
  const page = await context.newPage();
  const say = (id, what) => problems.push(`${engine}, ${{ early: 'before the scripts are ready', reloaded: 'reloaded, before the scripts are ready', late: 'once the page is ready' }[when]}, ${how}: ${id}: ${what}`);
  page.on('pageerror', (e) => say('the page', e.message.split('\n')[0]));
  page.on('console', (m) => m.type() === 'error' && say('the page', m.text().split('\n')[0]));
  await page.addInitScript(watch);
  let release, waiting;
  const wait = () => (waiting = new Promise((r) => (release = r)));
  wait();
  await page.route('**/*.js', async (route) => {
    await waiting;
    await route.continue();
  });
  await page.goto(url, { waitUntil: 'commit' });
  await page.locator('footer').waitFor({ state: 'attached' });
  const ids = (await page.$$eval('[data-cell]', (els) => els.map((el) => el.dataset.cell))).filter((id) => id !== 'ready' && (press !== enterInField || /submit|typeless/.test(id)));
  const again = press === click ? click : key('Enter');
  const at = (id) => page.locator(`[data-cell="${id}"]`);
  const done = (id) => page.evaluate((id) => globalThis.done(id), id);
  const ready = async () => {
    release();
    await page.waitForFunction(() => globalThis.openBlocks && !document.querySelector('[data-cell^="page/"][data-early]'));
    await page.evaluate(() => globalThis.openBlocks());
    await page.waitForTimeout(600);
  };
  if (!early) await ready();
  if (when === 'reloaded') {
    await ready();
    // Everything that can wake does, so that the scripts have let go of its button.
    for (const id of ids) {
      const { block, around, place } = parts(id);
      if (block === 'hover' || block === 'viewport') await hover(page, at(id));
      if (block === 'interaction' && around === 'around') await click(page, page.locator(`[data-at="${id}"] [data-wake]`));
      else if (block === 'interaction' && place === 'whole') await click(page, page.locator(`[id="form:${id}"] input`).first());
    }
    await page.locator('#memory').evaluate((el) => (el.disabled = false));
    await page.waitForTimeout(300);
    wait();
    await page.reload({ waitUntil: 'commit' });
    await page.locator('footer').waitFor({ state: 'attached' });
    // If Firefox stops remembering, or the reload is no real one, this run proves nothing.
    if (engine === 'firefox' && (await page.locator('#memory').isDisabled())) say('the page', 'Firefox did not remember `disabled`, so the reload tested nothing');
  }

  // The server's page says nothing against a button whose reason only comes in the browser, so before that it works.
  const asleep = (id) => early || ['interaction', 'hover', 'viewport'].includes(parts(id).block);
  for (const id of ids) if (!(parts(id).reason === 'comes' && asleep(id))) await press(page, at(id));
  if (early) {
    await press(page, at('ready'));
    await ready();
    const did = await done('ready');
    if (did.length !== (press === enterInField ? 0 : 1)) say('ready', `did its work ${did.length} times`);
  }

  for (const id of ids) {
    checked++;
    const { block, around, place, kind, reason } = parts(id);
    const button = at(id);
    const first = await done(id);
    if (first.length && (early || reason !== 'goes')) say(id, `the first press did something: ${first}`);

    // Wakes what waits for the pointer or for being seen, as a person coming to it does.
    if (block === 'hover' || block === 'viewport') await hover(page, button);
    if (block === 'interaction' && (await button.evaluate((el) => !!el.closest('[ngb]')))) {
      if (reason === 'comes' && around === 'alone' && place !== 'whole') continue;
      if (reason !== 'comes') {
        // What the docs say: a press on it does nothing, and the block sleeps on.
        await again(page, button);
        const next = await done(id);
        if (next.length > first.length) say(id, `a press in a sleeping block did something: ${next}`);
      }
      if (around === 'around') await page.locator(`[data-at="${id}"] [data-wake]`).click({ timeout: 5000 });
      else if (place === 'whole') await page.locator(`[id="form:${id}"] input`).first().click({ timeout: 5000 });
      else continue;
    }
    const awake = await page.waitForFunction((id) => !document.querySelector(`[data-cell="${id}"]`).closest('[ngb], [data-early]'), id, { timeout: 1500 }).then(() => true, () => false);
    // The pointer goes straight through a link that is held back, so one alone in a hover block sleeps on, as the docs say.
    if (!awake && block === 'hover' && around === 'alone' && /link|address/.test(kind)) continue;
    if (!awake) {
      say(id, 'never woke');
      continue;
    }
    const before = await done(id);
    if (before.length > first.length) say(id, `waking it did something: ${before}`);
    if (await button.evaluate(held)) say(id, 'is awake and still held back');
    await again(page, button);
    const why = await button.evaluate(async (el, wait) => {
      const says = () => (el.nextElementSibling?.matches('.pr-why:popover-open') ? el.nextElementSibling.textContent : '');
      for (const until = performance.now() + wait; !says() && performance.now() < until; ) await new Promise(requestAnimationFrame);
      return says();
    }, reason === 'goes' ? 0 : 500);
    const after = await done(id);
    if (reason === 'goes') {
      if (why) say(id, `its reason is gone, and a press says "${why}"`);
      if (after.length <= before.length) say(id, 'its reason is gone, and a press does nothing');
    } else {
      if (why !== REASON) say(id, `a press once it is awake says "${why}"`);
      if (after.length > before.length) say(id, `a press once it is awake did something: ${after}`);
    }
  }
  const now = await page.evaluate(() => location.href);
  if (now !== url) say('the page', `went to ${now}`);
  await context.close();
}

/** The page `extras`: before the reason goes, after, and once it is back. */
async function extras(engine, browser) {
  const context = await browser.newContext({ viewport: { width: 1000, height: 700 } });
  const page = await context.newPage();
  let opened = 0;
  context.on('page', () => opened++);
  const must = (what, is) => is || problems.push(`${engine}, extras: ${what}`);
  page.on('pageerror', (e) => must(e.message.split('\n')[0], false));
  await page.goto(`${address}extras`);
  await page.waitForFunction(() => globalThis.openBlocks && !document.querySelector('[data-early]'));
  await page.waitForTimeout(300);
  const at = (name) => page.locator(`[data-extra="${name}"]`);
  const tab = (name) => page.getByRole('tab', { name });
  /** Given a moment: the page is drawn again after a press. */
  const shown = (name) => page.locator('[role=tab][aria-selected=true]', { hasText: name }).waitFor({ timeout: 1000 }).then(() => true, () => false);
  const did = (name) => page.evaluate((name) => (globalThis.did ?? []).filter((d) => d === name).length, name);
  const says = async () => (await page.locator('.pr-why:popover-open').allTextContents()).join();
  const tooltips = () => page.locator('.pr-tooltip:popover-open').count();
  const settle = () => page.waitForTimeout(700);

  /** The page is drawn again a moment after, faster than a person presses but not than this does. */
  const toggle = async () => {
    await at('photo').click();
    await page.waitForTimeout(100);
  };

  for (const round of [1, 2]) {
    const when = `round ${round}, with a reason: `;
    for (const name of ['own', 'ownafter']) {
      await at(name).click({ force: true });
      must(`${when}${name} did its work`, (await did(name)) === round - 1);
      must(`${when}${name} doesn't say why`, (await says()) === REASON);
    }

    await page.mouse.move(0, 0);
    await at('tooltip').hover({ force: true });
    await settle();
    must(`${when}the tooltip doesn't show on hover`, (await tooltips()) === 1);
    await at('tooltip').click({ force: true });
    await settle();
    must(`${when}a press shows a tooltip and a reason together, or no reason`, (await tooltips()) === 0 && (await says()) === REASON);
    // Reached by keyboard, where the tooltip shows at once.
    await at('ownafter').focus();
    await page.keyboard.press('Tab');
    if (await at('tooltip').evaluate((el) => el === document.activeElement)) {
      await page.keyboard.press('Enter');
      must(`${when}Enter shows a tooltip and a reason together, or no reason`, (await tooltips()) === 0 && (await says()) === REASON);
    } else must(`${when}Tab doesn't reach the button`, false);

    const before = opened;
    await at('link').click({ button: 'middle', force: true });
    await settle();
    must(`${when}a middle click opened the link`, opened === before);
    must(`${when}a middle click doesn't say why`, (await says()) === REASON);

    await tab('Text').click();
    await tab('Photo').click({ force: true });
    await page.waitForTimeout(100);
    must(`${when}a press opened the tab`, (await tab('Photo').getAttribute('aria-selected')) === 'false');
    must(`${when}the tab doesn't say why`, (await says()) === REASON);
    await tab('Text').focus();
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(100);
    must(`${when}the arrow key doesn't reach the tab, or opened it`, await tab('Photo').evaluate((el) => el === document.activeElement && el.ariaSelected === 'false'));
    await page.keyboard.press('ArrowRight');
    must(`${when}the arrow key doesn't go on to the next tab`, await shown('History'));

    await toggle();
    const gone = `round ${round}, once the reason is gone: `;
    for (const name of ['own', 'ownafter', 'tooltip']) {
      await at(name).click({ force: true });
      must(`${gone}${name} is dead`, (await did(name)) === round);
    }
    must(`${gone}a reason still shows`, !(await says()));
    await tab('Photo').click();
    must(`${gone}the tab doesn't open`, await shown('Photo'));
    await at('link').click({ button: 'middle' });
    await settle();
    // WebKit here opens no tab for a middle click, on any link.
    if (engine !== 'webkit') must(`${gone}a middle click doesn't open the link`, opened === before + 1);
    await toggle();
  }
  await context.close();
  console.log(`${engine}: the extras are pressed too`);
}

/** The page `term`. */
async function term(engine, browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const must = (what, is) => is || problems.push(`${engine}, term: ${what}`);
  page.on('pageerror', (e) => must(e.message.split('\n')[0], false));
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && must(m.text().split('\n')[0], false));
  let release;
  const waiting = new Promise((r) => (release = r));
  await page.route('**/*.js', async (route) => {
    await waiting;
    await route.continue();
  });
  await page.goto(`${address}term`, { waitUntil: 'commit' });
  const side = (name) => {
    const at = page.locator(`#${name} primal-open-term`);
    const turn = at.locator('.pr-open-term-turn');
    return {
      at,
      turn,
      state: (state) => page.locator(`#${name} primal-open-term[data-state="${state}"]`).waitFor().then(() => true, () => false),
      open: (open) => page.locator(`#${name} .pr-open-term-turn[aria-expanded="${open}"]`).waitFor().then(() => true, () => false),
      button: (label) => at.locator('.pr-open-term-actions button', { hasText: label }),
      focused: (selector) => page.waitForFunction(([name, selector]) => document.activeElement?.matches(`#${name} ${selector}`), [name, selector]).then(() => true, () => false),
    };
  };
  const ada = side('studio');
  const dana = side('client');
  await ada.turn.waitFor();
  must('the server broke the sentence out of its paragraph', (await page.locator('#studio').innerText()).replace(/\s+/g, ' ').includes('of receiving it.'));
  // Before the scripts are ready: kept, and answered once they are.
  // Pressed by place: WebKit draws no frames while the scripts are held, and Playwright's own click waits for one.
  const { x, y } = await find(ada.turn);
  await page.mouse.click(x, y);
  release();
  must('a press before the scripts are ready is lost', await ada.open(true));
  must('focus is not on what is suggested', await ada.focused('.pr-open-term-stand'));
  await page.keyboard.press('Enter');
  must('a second Enter answered', await ada.state('yours'));
  await page.keyboard.press('Escape');
  must('Escape does not close it, or loses the focus', (await ada.open(false)) && (await ada.focused('.pr-open-term-turn')));

  // By keyboard: suggest, refused by the check, back, again, sent.
  await page.keyboard.press('Enter');
  must('Enter does not open it again at once', await ada.focused('.pr-open-term-stand'));
  await ada.button('Suggest Something Else').focus();
  await page.keyboard.press('Enter');
  must('the field does not get the focus', await ada.focused('textarea'));
  await page.keyboard.type('soon');
  await page.keyboard.press('Enter');
  must('what is wrong is not said', await ada.at.getByText('Write a number of days.').waitFor().then(() => true, () => false));
  await page.keyboard.press('Escape');
  must('Escape in the field closes everything', (await ada.focused('.pr-open-term-other')) && (await ada.turn.getAttribute('aria-expanded')) === 'true');
  await page.keyboard.press('Enter');
  await ada.focused('textarea');
  must('what was typed is gone', (await ada.at.locator('textarea').inputValue()) === 'soon');
  await ada.at.locator('textarea').fill('60');
  await ada.button('Suggest “60 days”').waitFor().catch(() => must('the button does not say the exact words', false));
  await page.keyboard.press('Enter');
  must('the suggestion does not reach both sides', (await ada.state('waiting')) && (await dana.state('yours')));
  must('focus is lost after sending', await ada.focused('.pr-open-term-stand'));

  // By pointer: the words open it, its button closes it and opens it again, a press outside closes it.
  await page.mouse.click(380, 800);
  await ada.open(false);
  await dana.at.locator('.pr-open-term-value > bdi').click();
  must('a press on the words does not open it', await dana.open(true));
  const box = await dana.at.locator('.pr-open-term-layer').boundingBox();
  must('it runs off a phone', box.x >= 0 && box.x + box.width <= 390 && (await page.evaluate(() => document.documentElement.scrollWidth)) <= 390);
  await dana.turn.click({ force: true });
  must('its button does not close it', await dana.open(false));
  await page.waitForTimeout(150);
  must('its button closes it and opens it again', (await dana.turn.getAttribute('aria-expanded')) === 'false');
  await dana.turn.click();
  must('its button does not open it again', await dana.open(true));

  // Opened by its words, it goes back to its button too.
  await page.keyboard.press('Escape');
  await dana.open(false);
  await dana.at.locator('.pr-open-term-value > bdi').click();
  await dana.open(true);
  await dana.focused('.pr-open-term-stand');
  await page.keyboard.press('Escape');
  must('opened by its words, closing loses the focus', (await dana.open(false)) && (await dana.focused('.pr-open-term-turn')));
  await dana.turn.click();
  await dana.open(true);

  // Lost, then sent again, in Hebrew.
  await page.locator('#lose').evaluate((el) => el.click());
  await page.locator('#hebrew').evaluate((el) => el.click());
  await dana.button('הסכמה').click();
  must('a lost answer is not said', await dana.at.locator('[role=alert]').waitFor().then(() => true, () => false));
  must('a lost answer counts', await dana.state('yours'));
  await page.locator('#lose').evaluate((el) => el.click());
  // A button is busy for half a second at least, however fast the answer is.
  await dana.at.locator('.pr-open-term-actions [aria-busy]').waitFor({ state: 'detached' });
  await dana.button('הסכמה').click();
  must('accepting does not settle it for both', (await dana.state('agreed')) && (await ada.state('agreed')));
  must('the earlier value stays beside an agreed one', (await page.locator('del').count()) === 0);
  await context.close();
  console.log(`${engine}: a term is settled from both sides`);
}

/** The page `second`: [what is shown, what is pressed in it]. */
const OPENERS = [
  ['short', '.pr-open-term-turn'],
  ['short', '.pr-open-term-value > bdi'],
  ['hundred', '.pr-open-term-turn'],
  ['hundred', '.pr-open-term-value > bdi'],
  ['long', '.pr-open-term-turn'],
  ['long', '.pr-open-term-value > bdi'],
  ['menu', '[primalMenuTrigger]'],
  ['popover', '[primalPopoverTrigger]'],
];
/** Phones upright and on their side, a laptop at 200%, and windows with hardly any height. */
const WINDOWS = [[390, 664], [412, 780], [360, 640], [740, 340], [640, 360], [1000, 420], [1000, 320], [1000, 220], [600, 120]];

async function sign(engine, browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const must = (what, is) => is || problems.push(`${engine}, sign: ${what}`);
  page.on('pageerror', (e) => must(e.message.split('\n')[0], false));
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && must(m.text().split('\n')[0], false));
  let release;
  const waiting = new Promise((r) => (release = r));
  await page.route('**/*.js', async (route) => {
    await waiting;
    await route.continue();
  });
  await page.goto(`${address}sign`, { waitUntil: 'commit' });
  const signs = (who) => {
    const at = page.locator(`#${who} primal-signature`);
    const pad = at.locator('.pr-signature-pad');
    const box = () => at.locator('.pr-signature-line').evaluate((el) => {
      el.scrollIntoView({ block: 'center' });
      const { x, y, width, height } = el.getBoundingClientRect();
      return { x, y, width, height };
    });
    return {
      at,
      box,
      button: at.locator('.pr-signature-sign'),
      other: at.locator('.pr-signature-other'),
      ink: () => pad.locator('path').getAttribute('d'),
      state: (state) => page.locator(`#${who} primal-signature[data-state="${state}"]`).waitFor().then(() => true, () => false),
      says: (words) => at.getByText(words).filter({ visible: true }).first().waitFor().then(() => true, () => false),
      draw: async (asleep = false) => {
        const { x, y, width, height } = await box();
        await page.mouse.move(x + width * 0.1, y + height * 0.8);
        await page.mouse.down();
        for (const [across, down] of [[0.3, 0.2], [0.5, 0.8], [0.7, 0.2], [0.9, 0.8]]) await page.mouse.move(x + width * across, y + height * down, { steps: 6 });
        await page.mouse.up();
        if (asleep) return;
        // WebKit hands over the last moves a frame later. All of them have to arrive: the line ends where the pointer let go.
        const arrived = await page.waitForFunction((who) => {
          const end = document.querySelector(`#${who} .pr-signature-ink path`)?.getAttribute('d')?.match(/L(\d+) (\d+)$/);
          return end && Math.hypot(end[1] - 810, end[2] - 240) < 20;
        }, who).then(() => true, () => false);
        must('the line stops before the pointer did', arrived);
      },
    };
  };
  const did = () => page.evaluate(() => (globalThis.did ?? []).slice());
  const ada = signs('ada');
  const dana = signs('dana');
  await ada.button.waitFor();
  must('Sign can be pressed before the scripts are ready', await ada.button.evaluate((el) => el.disabled));
  // Beside a taller neighbour, as in the page to copy, a line keeps to its column.
  const wide = await page.locator('#ada').evaluate((el) => {
    const part = el.querySelector('primal-signature');
    el.style.cssText = 'display: grid; block-size: 700px; inline-size: 300px';
    const width = part.querySelector('.pr-signature-line').getBoundingClientRect().width;
    el.style.cssText = '';
    return width;
  });
  must(`a stretched line is ${wide} wide in a column of 300`, wide <= 300);
  must('there is a seal before anyone signed', !(await page.locator('.pr-seal').count()));
  await ada.draw(true);
  release();
  await page.waitForFunction(() => document.querySelector('#ada .pr-signature-sign')?.disabled === false);

  // By hand: the line is where the pointer went.
  await page.waitForTimeout(300);
  must('a line from before the scripts were ready appeared later', !(await ada.ink()));
  const empty = await ada.box();
  await ada.draw();
  const drawn = await ada.ink();
  must(`the path isn't what the docs say: ${drawn}`, /^(M\d+ \d+(Q\d+ \d+ \d+ \d+)*L\d+ \d+)+$/.test(drawn ?? ''));
  const away = await ada.at.evaluate((el) => {
    const path = el.querySelector('.pr-signature-ink path').getBBox();
    return Math.max(Math.abs(path.x - 90), Math.abs(path.x + path.width - 810), Math.abs(path.y - 60), Math.abs(path.y + path.height - 240));
  });
  must(`the line is ${away} away from where it was drawn: ${drawn}`, away < 30);
  must('drawing signed something', !(await did()).length);

  // Lost, then sent again.
  await page.locator('#lose').click();
  await ada.button.dblclick();
  must("a lost signature isn't said to be unconfirmed", await ada.says("We couldn't confirm your signature"));
  must('a double click sent it twice', (await did()).length === 1);
  must(`the drawing changed after it was lost: ${await ada.ink()}`, (await ada.ink()) === drawn);
  await page.locator('#lose').click();

  // New words: it says so, and holds a press that is already on its way.
  await page.locator('#reword').click();
  must("it doesn't say that the document changed", await ada.says('The document has changed'));
  // By force: Playwright would wait until it can be pressed.
  await ada.button.click({ force: true });
  must('it signed words that had just changed', (await did()).length === 1);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1050);
  await ada.button.click();
  must('it is not signed', await ada.state('signed'));
  must('the focus is not on the record', await page.waitForFunction(() => document.activeElement?.matches('#ada .pr-signature-line')).then(() => true, () => false));
  must('it was sent more than once', (await did()).length === 2);
  must('the record shows another line than was drawn', (await ada.at.locator('.pr-signature-ink path').getAttribute('d')) === drawn);
  const full = await ada.box();
  must(`the line changed size: ${empty.width} × ${empty.height}, then ${full.width} × ${full.height}`, Math.abs(empty.height - full.height) < 1 && Math.abs(empty.width - full.width) < 1);
  must('there is a seal after one of two signed', !(await page.locator('.pr-seal').count()));

  // From the keyboard, each key twice.
  await dana.other.focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.activeElement?.matches('#dana textarea'));
  await page.keyboard.press('Enter');
  await page.keyboard.type('Dana Levi');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(100);
  must('Enter in the field signed', (await did()).length === 2);
  await dana.button.focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  must('typing a name does not sign', await dana.state('signed'));
  must('a typed name was not sent as typed, once', (await did()).slice(2).join() === 'dana typed Dana Levi');
  must('there is no seal once everyone signed', await page.locator('.pr-seal[data-new]').waitFor().then(() => true, () => false));

  // The page still shows the old words, and only the answer knows: nothing is signed until the new ones are there and a second has passed.
  await page.locator('#reword').click();
  await page.waitForTimeout(1050);
  await ada.draw();
  await page.locator('#late').click();
  let sent = (await did()).length;
  await ada.button.click();
  must("it doesn't say that the new words aren't here", await ada.says("The new words aren't on this page yet"));
  must('it was not sent once', (await did()).length === ++sent);
  await page.waitForTimeout(1050);
  await ada.button.click({ force: true });
  await page.keyboard.press('Escape');
  must('it sent a signature to words that are not on the page', (await did()).length === sent);
  await page.locator('#load').click();
  must("it doesn't ask to read the words that came", await ada.says('Read it again before you sign.'));
  await ada.button.click({ force: true });
  await page.keyboard.press('Escape');
  must('it signed words that had just come', (await did()).length === sent);
  await page.waitForTimeout(1050);
  await ada.button.click();
  must('it is not signed once the words are read', await ada.state('signed'));
  must('it was not sent once more', (await did()).length === sent + 1);

  // On the narrowest phone, with a long name: all of it is in sight, before and after.
  await page.locator('#reword').click();
  await page.waitForTimeout(1050);
  await page.setViewportSize({ width: 320, height: 640 });
  await ada.other.click();
  await page.keyboard.type('Wilhelmina Alexandrovna van der Hoeven-Montgomery Featherstonehaugh the Younger');
  const cut = () => ada.at.evaluate((el) => {
    const name = el.querySelector('textarea, bdi.pr-signature-typed');
    return Math.max(name.scrollHeight - name.clientHeight, name.scrollWidth - name.clientWidth, document.documentElement.scrollWidth - innerWidth);
  });
  must(`${await cut()} px of a long name can't be seen while it is typed`, (await cut()) <= 1);
  await ada.button.click();
  must('a long name is not signed', await ada.state('signed'));
  must(`a long name is ${await cut()} px too wide once signed`, (await cut()) <= 1);
  await page.setViewportSize({ width: 390, height: 844 });

  // Again in Hebrew. A double click goes over to typing, and stays there.
  await page.locator('#hebrew').click();
  await page.locator('#reword').click();
  must('the seal stayed on new words', await page.locator('.pr-seal').waitFor({ state: 'detached' }).then(() => true, () => false));
  await page.waitForTimeout(1050);
  await ada.other.dblclick();
  must('a double click went to typing and back', await ada.at.locator('textarea').waitFor().then(() => true, () => false));
  await ada.other.click();
  await ada.draw();
  must('the page is wider than the phone', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await ada.button.click();
  must('it is not signed in Hebrew', await ada.state('signed'));
  await context.close();

  // With a finger, which would otherwise scroll the page. Only Chromium lets a test move one.
  if (engine === 'chromium') {
    const phone = await browser.newContext({ viewport: { width: 390, height: 500 }, hasTouch: true, isMobile: true });
    const touched = await phone.newPage();
    await touched.goto(`${address}sign`);
    await touched.waitForFunction(() => document.querySelector('#ada .pr-signature-sign')?.disabled === false);
    const { x, y, width, height } = await touched.locator('#ada .pr-signature-line').evaluate((el) => (el.scrollIntoView({ block: 'center' }), el.getBoundingClientRect().toJSON()));
    const before = await touched.evaluate(() => scrollY);
    const finger = await phone.newCDPSession(touched);
    const touch = (type, across, down) => finger.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: x + width * across, y: y + height * down }] });
    await touch('touchStart', 0.2, 0.9);
    for (let i = 1; i <= 10; i++) await touch('touchMove', 0.2 + i * 0.05, 0.9 - i * 0.07);
    await touch('touchEnd');
    const line = await touched.locator('#ada .pr-signature-ink path').getAttribute('d');
    must(`a finger draws nothing that can be signed: ${line}`, (line ?? '').length > 60);
    must('a finger scrolled the page while it signed', (await touched.evaluate(() => scrollY)) === before);
    await touched.locator('#ada .pr-signature-sign').tap();
    must('it is not signed with a finger', await touched.locator('#ada [data-state="signed"]').waitFor().then(() => true, () => false));
    await phone.close();
  }
  console.log(`${engine}: an agreement is signed by hand and by keyboard`);
}

/**
 * Every button of a signature line, in every state it can be in, pressed once and twice: with the pointer fast and slowly, with Enter and
 * with the space bar. After two presses the server has what it has after one.
 */
async function onceAndTwice(browser) {
  const states = {
    empty: async () => {},
    drawn: async (at) => at.draw(),
    'typing, empty': async (at) => at.other.click(),
    typed: async (at) => (await at.other.click(), at.page.keyboard.type('Ada')),
    lost: async (at) => (await at.draw(), await at.page.locator('#lose').click(), await at.sign.click(), await at.says("We couldn't confirm"), at.page.locator('#lose').click()),
    'lost, typed': async (at) => (await states.typed(at), await at.page.locator('#lose').click(), await at.sign.click(), await at.says("We couldn't confirm"), at.page.locator('#lose').click()),
    'just changed': async (at) => (await at.draw(), await at.page.locator('#reword').click(), at.says('has changed')),
    'changed and read': async (at) => (await states['just changed'](at), at.page.waitForTimeout(1050)),
    'new words not here': async (at) => (await at.draw(), await at.page.locator('#late').click(), await at.sign.click(), at.says("aren't on this page yet")),
    'new words just here': async (at) => (await states['new words not here'](at), await at.page.locator('#load').click(), at.says('Read it again before you sign.')),
  };
  const ways = {
    'a double click': async (page, x, y, times) => page.mouse.click(x, y, { clickCount: times, delay: 10 }),
    'two slow clicks': async (page, x, y, times) => {
      for (let i = 0; i < times; i++) {
        await page.mouse.click(x, y);
        await page.waitForTimeout(350);
      }
    },
    'Enter': async (page, _x, _y, times) => {
      for (let i = 0; i < times; i++) await page.keyboard.press('Enter');
    },
    'the space bar': async (page, _x, _y, times) => {
      for (let i = 0; i < times; i++) await page.keyboard.press('Space');
    },
  };
  const cases = Object.keys(states).flatMap((state) => ['sign', 'other', 'clear'].flatMap((button) => Object.keys(ways).map((way) => ({ state, button, way }))));
  let done = 0;
  const after = async (page, { state, button, way }, times) => {
    await page.goto(`${address}sign`);
    await page.waitForFunction(() => document.querySelector('#ada .pr-signature-sign')?.disabled === false);
    const ada = page.locator('#ada');
    await states[state]({
      page,
      sign: ada.locator('.pr-signature-sign'),
      other: ada.locator('.pr-signature-other'),
      says: (words) => ada.getByText(words).filter({ visible: true }).first().waitFor(),
      draw: async () => {
        const { x, y, width, height } = await ada.locator('.pr-signature-line').evaluate((el) => (el.scrollIntoView({ block: 'center' }), el.getBoundingClientRect().toJSON()));
        await page.mouse.move(x + width * 0.1, y + height * 0.8);
        await page.mouse.down();
        for (const [across, down] of [[0.3, 0.2], [0.6, 0.8], [0.9, 0.3]]) await page.mouse.move(x + width * across, y + height * down, { steps: 4 });
        await page.mouse.up();
      },
    });
    // A button stays busy for a moment after its work, and a press then does nothing.
    await page.waitForFunction(() => !document.querySelector('#ada [aria-busy="true"]'));
    const target = ada.locator(`.pr-signature-${button}`);
    if (!(await target.isVisible())) return null;
    const { x, y, width, height } = await target.evaluate((el) => (el.scrollIntoView({ block: 'center' }), el.focus({ preventScroll: true }), el.getBoundingClientRect().toJSON()));
    // A press that lands beside the button would leave the same after one as after two, and prove nothing.
    if (!(await target.evaluate((el, [x, y]) => el.contains(document.elementFromPoint(x, y)), [x + width / 2, y + height / 2]))) problems.push(`chromium, sign, ${state}: ${way} misses ${button}`);
    await ways[way](page, x + width / 2, y + height / 2, times);
    await page.waitForTimeout(250);
    return page.evaluate(() => JSON.stringify([globalThis.did, ...[...document.querySelectorAll('primal-signature')].map((el) => el.dataset.state)]));
  };
  await Promise.all([0, 1, 2, 3].map(async () => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    for (let one = cases.shift(); one; one = cases.shift()) {
      const once = await after(page, one, 1);
      if (once === null) continue;
      const again = await after(page, one, 2);
      done++;
      if (once !== again) problems.push(`chromium, sign, ${one.state}: ${one.way} on ${one.button} leaves ${again}, and one press ${once}`);
    }
    await context.close();
  }));
  console.log(`chromium: ${done} presses on a signature line, once and twice`);
}

async function second(engine, browser, [width, height]) {
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  // Every kind of problem once, with how often.
  const found = new Map();
  const must = (what, is, where) => {
    if (is) return;
    const seen = found.get(what) ?? { where, times: 0 };
    seen.times++;
    found.set(what, seen);
  };
  page.on('pageerror', (e) => must(e.message.split('\n')[0], false, ''));
  await page.goto(`${address}second`);
  await page.waitForFunction(() => document.querySelector('#menu [aria-haspopup=menu]'));
  let presses = 0;
  for (const [shown, opener] of OPENERS) {
    for (let step = 0; step <= 12; step++) {
      // Where to press: the middle of the first and of the last line of what opens it.
      const points = await page.evaluate(([shown, opener, step]) => {
        globalThis.did.length = 0;
        for (const el of document.querySelectorAll('section[id]')) el.hidden = el.id !== shown;
        const section = document.getElementById(shown);
        section.style.top = '0';
        section.style.top = `${Math.max(0, ((innerHeight - section.offsetHeight) * step) / 12)}px`;
        const lines = [...section.querySelector(opener).getClientRects()].filter((r) => r.width > 4);
        return [lines[0], lines.at(-1)].slice(0, lines.length).map((r) => [r.x + r.width / 2, r.y + r.height / 2]).filter(([, y]) => y < innerHeight - 1);
      }, [shown, opener, step]);
      for (const [x, y] of points) {
        const where = `${shown} ${opener}, pressed at ${Math.round(x)}, ${Math.round(y)}`;
        // A double click, and now and then someone slower.
        await page.mouse.click(x, y);
        const layer = await page.evaluate(async ([shown, opener]) => {
          const open = () => document.querySelector(`#${shown} :popover-open`);
          for (const until = performance.now() + 500; !open() && performance.now() < until; ) await new Promise(requestAnimationFrame);
          const layer = open();
          if (!layer) return null;
          const l = layer.getBoundingClientRect();
          const t = document.querySelector(`#${shown} ${opener.includes('open-term') ? '.pr-open-term-turn' : opener}`).getBoundingClientRect();
          const buttons = [...layer.querySelectorAll('button')].map((b) => b.getBoundingClientRect().height);
          const accept = layer.querySelector('.pr-open-term-actions button')?.getBoundingClientRect();
          return {
            inside: l.top >= 0 && l.left >= 0 && l.bottom <= innerHeight + 0.5 && l.right <= innerWidth + 0.5,
            covers: l.top < t.bottom && l.bottom > t.top && Math.max(t.top, innerHeight - t.bottom) >= 140,
            button: Math.max(...buttons),
            height: l.height,
            // With room for the words above them, the answers are in sight without scrolling.
            answers: innerHeight < 600 || !accept || (accept.top >= l.top && accept.bottom <= l.bottom),
          };
        }, [shown, opener]);
        must('it does not open', layer, where);
        if (layer) {
          must('it leaves the window', layer.inside, where);
          must('it covers its button, and there is room beside it', !layer.covers, where);
          must(`a button in it is ${Math.round(layer.button)}px high`, layer.button <= 72, where);
          must('its answers are out of sight', layer.answers, where);
          if (shown === 'short') must(`it is ${Math.round(layer.height)}px high`, layer.height <= 300, where);
        }
        if (step % 6 === 3) await page.waitForTimeout(700);
        await page.mouse.click(x, y);
        presses++;
        const did = await page.evaluate(() => new Promise((r) => setTimeout(() => r(globalThis.did.splice(0)), 20)));
        must(`the second press did "${did[0]}"`, !did.length, where);
        await page.keyboard.press('Escape');
        // A menu's button waits this long after the menu closes.
        await page.evaluate((shown) => new Promise((r) => {
          const layer = document.querySelector(`#${shown} :popover-open`);
          layer?.hidePopover();
          setTimeout(r, shown === 'menu' || shown === 'popover' ? 400 : 30);
        }), shown);
      }
    }
  }
  // Back from writing, "Accept" may stand where "Go Back" was.
  for (let step = 0; step <= 12; step += 3) {
    await page.evaluate((step) => {
      for (const el of document.querySelectorAll('section[id]')) el.hidden = el.id !== 'short';
      const section = document.getElementById('short');
      section.style.top = `${((innerHeight - section.offsetHeight) * step) / 12}px`;
    }, step);
    await page.locator('#short .pr-open-term-turn').press('Enter');
    await page.waitForFunction(() => document.activeElement?.matches('#short .pr-open-term-stand'));
    await page.locator('#short .pr-open-term-other').press('Enter');
    const back = page.locator('#short .pr-open-term-actions button').last();
    await page.locator('#short textarea').waitFor();
    await back.scrollIntoViewIfNeeded();
    const box = await back.boundingBox();
    await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
    const did = await page.evaluate(() => new Promise((r) => setTimeout(() => r(globalThis.did.splice(0)), 20)));
    must(`a double click on Go Back did "${did[0]}"`, !did.length, `step ${step}`);
    await page.evaluate(() => document.querySelector('#short :popover-open')?.hidePopover());
    await page.waitForTimeout(30);
  }
  // In to write again, with words kept from before: twice in the same place, or Enter twice, sends nothing.
  const writing = () => page.waitForFunction(() => document.activeElement?.matches('textarea'));
  const close = () => page.evaluate(() => new Promise((r) => (document.querySelector(':popover-open')?.hidePopover(), setTimeout(r, 30))));
  const sent = async (what, where) => {
    const did = await page.evaluate(() => new Promise((r) => setTimeout(() => r(globalThis.did.splice(0)), 20)));
    must(`${what} did "${did[0]}"`, !did.length, where);
    presses++;
  };
  for (const shown of ['short', 'long']) {
    const turn = page.locator(`#${shown} .pr-open-term-turn`);
    const other = page.locator(`#${shown} .pr-open-term-other`);
    const stand = () => page.waitForFunction((shown) => document.activeElement?.matches(`#${shown} .pr-open-term-stand`), shown);
    for (let step = 0; step <= 12; step += 2) {
      const where = `${shown}, step ${step}`;
      await page.evaluate(([shown, step]) => {
        for (const el of document.querySelectorAll('section[id]')) el.hidden = el.id !== shown;
        const section = document.getElementById(shown);
        section.style.top = '0';
        section.style.top = `${Math.max(0, ((innerHeight - section.offsetHeight) * step) / 12)}px`;
      }, [shown, step]);
      await turn.press('Enter');
      await stand();
      if (!step) {
        await other.press('Enter');
        await writing();
        await page.keyboard.type('60 days');
        await page.keyboard.press('Escape');
        await other.waitFor();
      }
      await other.scrollIntoViewIfNeeded();
      const box = await other.boundingBox();
      const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
      await page.mouse.click(x, y);
      await writing();
      if (step % 4) await page.waitForTimeout(700);
      await page.mouse.click(x, y);
      await sent('a second press on Suggest Something Else', where);
      // Back to the answers, from wherever that press left it.
      await close();
      await turn.press('Enter');
      await page.waitForFunction(() => document.activeElement?.closest(':popover-open'));
      if (await page.locator(`#${shown} textarea`).count()) {
        await page.keyboard.press('Enter');
        await sent('a second Enter on the button of the term', where);
        await page.keyboard.press('Escape');
        await other.waitFor();
      }
      await other.press('Enter');
      await writing();
      await page.keyboard.press('Enter');
      await sent('a second Enter on Suggest Something Else', where);
      must('the words someone kept are gone', (await page.locator(`#${shown} textarea`).inputValue()) === '60 days', where);
      await page.locator(`#${shown} textarea`).press('Escape');
      await other.waitFor();
      await close();
    }
  }
  // Read, and then pressed: it works.
  for (const [shown, opener, item, does] of [['short', '.pr-open-term-turn', '.pr-open-term-actions button', 'accept short'], ['menu', '[primalMenuTrigger]', '[role=menuitem]:last-of-type', 'Delete Report']]) {
    await page.evaluate((shown) => {
      for (const el of document.querySelectorAll('section[id]')) el.hidden = el.id !== shown;
      document.getElementById(shown).style.top = '40%';
    }, shown);
    await page.locator(`#${shown} ${opener}`).click();
    await page.waitForTimeout(1050);
    await page.locator(`#${shown} ${item}`).first().click();
    await page.waitForTimeout(50);
    must(`"${does}" can't be pressed once it is read`, (await page.evaluate(() => globalThis.did.splice(0))).join() === does, '');
    await close();
  }
  for (const typed of [false, true]) {
    await page.evaluate(() => {
      for (const el of document.querySelectorAll('section[id]')) el.hidden = el.id !== 'long';
    });
    await page.locator('#long .pr-open-term-turn').press('Enter');
    await page.waitForFunction(() => document.activeElement?.matches('#long .pr-open-term-stand, #long textarea'));
    if (!(await page.locator('#long textarea').count())) await page.locator('#long .pr-open-term-other').press('Enter');
    await writing();
    if (typed) await page.keyboard.type('61 days');
    else await page.waitForTimeout(1050);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(50);
    must(`Enter doesn't send ${typed ? 'what was just typed' : 'kept words once they are read'}`, (await page.evaluate(() => globalThis.did.splice(0))).join() === 'suggest long', '');
    await close();
  }
  await context.close();
  for (const [what, { where, times }] of found) problems.push(`${engine}, pressed twice at ${width} × ${height}: ${what} (${times} times; first: ${where})`);
  return presses;
}

try {
  const [part, of] = (process.env.PART ?? '1/1').split('/').map(Number);
  for (const engine of process.argv.length > 2 ? process.argv.slice(2) : ['chromium']) {
    const options = engine !== 'chromium' ? {} : process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: 'chrome' };
    const browser = await engines[engine].launch(options);
    console.log(`${engine} ${browser.version()}`);
    const runs = PAGES.flatMap((path) => [
      [path, 'clicked', click, 'early'],
      [path, 'Enter pressed', key('Enter'), 'early'],
      [path, 'Space pressed', key('Space'), 'early'],
      [path, 'Enter in the field', enterInField, 'early'],
      ...(path.endsWith('comes') ? [] : [[path, 'clicked', click, 'reloaded'], [path, 'Enter in the field', enterInField, 'reloaded']]),
      // Ready, but these blocks still sleep. The rest are awake by now, and the first run has pressed them awake.
      ...(/^(interaction|hover|viewport)/.test(path) ? [[path, 'clicked', click, 'late'], [path, 'Enter pressed', key('Enter'), 'late'], [path, 'Enter in the field', enterInField, 'late']] : []),
    ]).filter((_, i) => i % of === part - 1);
    // A few at a time.
    const worker = async () => {
      for (let run; (run = runs.shift()); ) await check(engine, browser, ...run);
    };
    if (part <= 1) {
      await extras(engine, browser);
      await term(engine, browser);
      await sign(engine, browser);
      if (engine === 'chromium') await onceAndTwice(browser);
      const twice = await Promise.all(WINDOWS.map((size) => second(engine, browser, size)));
      console.log(`${engine}: ${twice.reduce((a, b) => a + b, 0)} pressed twice, at ${WINDOWS.length} sizes`);
    }
    if (part) await Promise.all(Array.from({ length: 6 }, worker));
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
console.log(`✔ ${checked} buttons pressed while the browser takes the page over: none does what it says it can't, and each says why, or works, once it is awake`);
process.exit(0);
