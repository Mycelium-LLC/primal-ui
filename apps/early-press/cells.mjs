#!/usr/bin/env node
/**
 * Writes the page scripts/check-early-press.mjs presses (src/cells.html, not committed). Every kind
 * of button is written out in every kind of block, because Angular treats markup written in a block
 * differently from markup that comes in through an outlet.
 */
import { writeFileSync } from 'node:fs';
import { BLOCKS, REASONS } from './src/pages.mjs';

const why = '[unavailable]="why(reason)" [attr.data-cell]="id"';
const did = '(click)="did(id)"';
const TO = 'TO-FORM';
/** What each does when it may: `did` its own (click) or [run], or `sent`, `reset`, `opened` or `went`, by the browser. */
const buttons = {
  button: `<button primalButton type="button" class="yours" ${why} ${did}>Send Post</button>`,
  run: `<button primalButton type="button" ${why} [run]="run(id)">Publish Post</button>`,
  icon: `<button primalIconButton type="button" label="Copy Link" ${why} ${did}>+</button>`,
  item: `<button primalMenuItem type="button" ${why} ${did}>Rename Post</button>`,
  // The app's own [disabled], gone again by the time the server sends the page.
  loading: `<button primalButton type="button" ${why} ${did} [disabled]="loading()">Send Post</button>`,
  loadingattr: `<button primalIconButton type="button" label="Copy Link" ${why} ${did} [attr.disabled]="loading() ? '' : null">+</button>`,
  link: `<a primalButton href="#went" ${why} ${did}>Open Post</a>`,
  address: `<a primalButton href="#went" ${why}>Open Post</a>`,
  popover: `<button primalButton type="button" ${why} [attr.popovertarget]="'target:' + id">Show Post</button>`,
  command: `<button primalButton type="button" ${why} [attr.commandfor]="'target:' + id" command="show-popover">Show Post</button>`,
};
const senders = {
  submit: `<button primalButton type="submit" ${why} ${TO} ${did}>Save Post</button>`,
  typeless: `<button primalButton ${why} ${TO}>Save Post</button>`,
  iconsubmit: `<button primalIconButton type="submit" label="Save Post" ${why} ${TO}>+</button>`,
  itemsubmit: `<button primalMenuItem type="submit" ${why} ${TO}>Save Post</button>`,
  runsubmit: `<button primalButton type="submit" ${why} ${TO} [run]="run(id)">Save Post</button>`,
  loadingsubmit: `<button primalButton type="submit" ${why} ${TO} [disabled]="loading()">Save Post</button>`,
  reset: `<button primalButton type="reset" ${why} ${TO}>Clear Post</button>`,
};
const waits = ['interaction', 'hover', 'viewport'];
const on = { timer: 'on timer(300ms)', when: 'when open()' };
const inBlock = (block, body) => (block === 'page' ? body : `@defer (hydrate ${on[block] ?? `on ${block}`}) { ${body} }`);
const fields = (n) => ['Title', 'Text'].slice(0, n).map((name) => `<input type="text" aria-label="${name}" />`).join('');
const form = (inside) => `<form [id]="'form:' + id" (submit)="did('form:' + id)">${inside}</form>`;

/** Where the button is: outside a form, or in one of each kind the browser treats differently. */
const places = {
  none: (block, body) => `<div>${inBlock(block, body)}</div>`,
  two: (block, body) => form(fields(2) + inBlock(block, body)),
  one: (block, body) => form(fields(1) + inBlock(block, body)),
  empty: (block, body) => form(inBlock(block, body)),
  // First of two, so it is the one Enter in a field presses.
  other: (block, body) => form(fields(2) + inBlock(block, body) + '<button type="submit">Save Draft</button>'),
  linked: (block, body) => form(fields(2)) + inBlock(block, body),
  whole: (block, body) => inBlock(block, form(fields(2) + body)),
};

let count = 0;
/** One page for each block and reason, or one page would hold them all and take minutes to press. */
const page = (block) => {
  const cells = [];
  for (const around of waits.includes(block) ? ['alone', 'around'] : ['alone']) {
    const cell = (kind, html, place) => {
      const body = around === 'around' ? `<div><span data-wake>Post</span>${html}</div>` : html;
      const target = /popover|command/.test(kind) ? `<div popover="manual" [id]="'target:' + id">A post</div>` : '';
      const inside = places[place](block, body).replace(TO, place === 'linked' ? `[attr.form]="'form:' + id"` : '');
      if (/loading/.test(kind)) cells.push('    <!-- primal-ok disabled-says-why: it is disabled only while the server loads, to test just that -->');
      // A @let is known in its own view only, so each cell has one.
      cells.push(`    @if (true) { @let id = '${block}/${around}/${place}/${kind}/' + reason; <section [attr.data-at]="id" (click)="row(id)">${inside}${target}</section> }`);
    };
    for (const [kind, html] of Object.entries(buttons)) for (const place of ['none', 'two']) cell(kind, html, place);
    for (const [kind, html] of Object.entries(senders)) for (const place of ['two', 'one', 'empty', 'other', 'linked', 'whole']) cell(kind, html, place);
  }
  count += cells.filter((cell) => cell.includes('@let')).length * REASONS.length;
  return `  @case ('${block}') {\n${cells.join('\n')}\n  }`;
};
writeFileSync(
  new URL('./src/cells.html', import.meta.url),
  `<button primalButton type="button" data-cell="ready" [unavailable]="null" (click)="did('ready')">Save Draft</button>\n@switch (block) {\n${BLOCKS.map(page).join('\n')}\n  @case ('extras') { <pr-extras /> }\n  @case ('term') { <pr-early-term /> }\n  @case ('second') { <pr-early-second /> }\n  @case ('sign') { <pr-early-sign /> }\n}\n`,
);
console.log(`✔ ${count} buttons written to apps/early-press/src/cells.html`);
