import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as compiler from '@angular/compiler';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkFolders, checkTemplate } from './ux-check.mjs';

const check = (text) => checkTemplate({ text, line: 0, column: 0 }, 'test.html', compiler);
const broken = (text) => check(text).map((p) => p.rule);

test('a button that can be disabled must say why', () => {
  for (const html of [
    '<button disabled>Send Post</button>',
    '<button [disabled]="!photo()">Send Post</button>',
    '<button [attr.disabled]="photo() ? null : true">Send Post</button>',
    '<button aria-disabled="true">Send Post</button>',
    '<button [attr.aria-disabled]="!photo()">Send Post</button>',
    '<button primalButton [disabled]="!photo()" [unavailable]="why()">Send Post</button>',
    '<input type="submit" value="Send Post" [disabled]="!photo()" />',
    '<a primalButton href="/send" aria-disabled="true">Send Post</a>',
    '<a primalIconButton label="Send Post" href="/send" aria-disabled="true">+</a>',
    '<button disabled="false">Send Post</button>',
    '<button [attr.disabled]="false">Send Post</button>',
    '<button [ariaDisabled]="!photo()">Send Post</button>',
    '<button primalButton unavailable>Send Post</button>',
    '<button primalButton unavailable="">Send Post</button>',
  ])
    assert.deepEqual(broken(html), ['disabled-says-why'], html);
});

test('a button that says why, or never is disabled, passes', () => {
  for (const html of [
    '<button>Send Post</button>',
    '<button [disabled]="false">Send Post</button>',
    '<button aria-disabled="false">Send Post</button>',
    '<button primalButton [unavailable]="photo() ? null : \'Add a photo first.\'">Send Post</button>',
    '<button type="button" aria-disabled="true" popovertarget="why" aria-describedby="why">Send Post</button>',
    '<button primalButton [busy]="sending()" [disabled]="sending()">Send Post</button>',
    '<input type="text" disabled aria-label="Name" />',
    '<my-button [disabled]="true" />',
  ])
    assert.deepEqual(broken(html), [], html);
});

test("the app's own aria-disabled beside a reason stops it, and says what to take off", () => {
  for (const html of [
    '<button primalButton aria-disabled="true" [unavailable]="why()">Send Post</button>',
    '<button primalButton [attr.aria-disabled]="!photo()" [unavailable]="why()">Send Post</button>',
    '<button primalIconButton label="Send Post" [ariaDisabled]="!photo()" unavailable="Add a photo first.">+</button>',
    '<a primalButton href="/send" [attr.aria-disabled]="!photo()" [unavailable]="why()">Send Post</a>',
  ]) {
    assert.deepEqual(broken(html), ['disabled-says-why'], html);
    assert.match(check(html)[0].message, /Take the aria-disabled off/, html);
  }
});

test('a tab that can be disabled must say why', () => {
  assert.deepEqual(broken('<primal-tab label="Forecast" [disabled]="true" />'), ['tab-says-why']);
  assert.deepEqual(broken('<primal-tab label="Forecast" unavailable="Forecast needs three months of data." />'), []);
});

test('it looks inside every kind of block', () => {
  const b = '<button disabled>Send Post</button>';
  for (const html of [
    `@if (a) { ${b} }`,
    `@if (a) {} @else { ${b} }`,
    `@for (x of xs; track x) { ${b} }`,
    `@for (x of xs; track x) {} @empty { ${b} }`,
    `@switch (a) { @case (1) { ${b} } }`,
    `@switch (a) { @default { ${b} } }`,
    `@defer { ${b} }`,
    `@defer {} @placeholder { ${b} }`,
    `@defer {} @loading { ${b} }`,
    `@defer {} @error { ${b} }`,
    `<ng-template>${b}</ng-template>`,
    `<div *ngIf="a">${b}</div>`,
    `<button *ngIf="a" disabled>Send Post</button>`,
    `<my-card>${b}</my-card>`,
    `<ng-content>${b}</ng-content>`,
  ])
    assert.deepEqual(broken(html), ['disabled-says-why'], html);
});

test('a place can be allowed, with its reason', () => {
  const b = '<button [disabled]="first()">Previous</button>';
  assert.deepEqual(check(`<!-- primal-ok disabled-says-why: nothing comes before the first page -->\n${b}`), []);
  assert.match(check(`<!-- primal-ok disabled-says-why -->\n${b}`)[0].message, /gives no reason/);
  assert.match(check(`<!-- primal-ok disabled-says-wy: x -->\n${b}`)[0].message, /names no rule/);
  assert.match(check('<!-- primal-ok disabled-says-why: old -->\n<button>Next</button>')[0].message, /isn't needed/);
  // One comment is for the one element under it.
  assert.equal(check(`<!-- primal-ok disabled-says-why: nothing before it -->\n${b}\n${b}`).length, 1);
});

test('it says where', () => {
  const [p] = check('<div>\n  <button disabled>Send Post</button>\n</div>');
  assert.deepEqual([p.line, p.column], [2, 3]);
});

test('it names a template it can not read, and leaves out what it is told to', async () => {
  // Inside the repository, so that it finds Angular.
  const root = mkdtempSync(join(import.meta.dirname, '.ux-check-'));
  try {
    mkdirSync(join(root, 'src/emails'), { recursive: true });
    writeFileSync(join(root, 'src/emails/hello.html'), '{{#if name}}<button disabled>Hello</button>{{/if}}');
    writeFileSync(
      join(root, 'src/app.ts'),
      "const T = '<p></p>';\n@Component({ template: T })\nclass A {}\n@Component({ template: `<p>${T}</p>` })\nclass B {}\n@Component({ template: '<p>' + '</p>' })\nclass C {}\n@ng.Component({ template: '<button disabled>Send Post</button>' })\nclass D {}\n",
    );
    assert.ok((await checkFolders(['src'], root)).problems.some((p) => p.file.endsWith('hello.html')));
    const { problems, unread, templates } = await checkFolders(['src'], root, ['src/emails']);
    assert.deepEqual(unread.map((u) => u.line), [2, 4, 6]);
    assert.deepEqual(problems.map((p) => [p.line, p.rule]), [[8, 'disabled-says-why']]);
    assert.equal(templates, 1);
    await assert.rejects(checkFolders(['src'], root, ['src/mails']), /no such file or folder/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
