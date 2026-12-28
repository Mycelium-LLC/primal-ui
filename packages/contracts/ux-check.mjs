#!/usr/bin/env node
/**
 * Checks an Angular app's templates against the UX rules Primal's contracts carry (their `checks`),
 * and fails when one is broken. Run it before the build, so the build stops:
 *
 *   npx -p @myceliumllc/primal-contracts primal-ux-check src
 *
 * It reads .html templates and the templates written inside components, with the app's own Angular
 * and TypeScript. When a rule doesn't fit one place, say so on the line above, with the reason:
 *
 *   <!-- primal-ok disabled-says-why: the first page has nothing before it -->
 *
 * Leave out what isn't an Angular template, such as emails:
 *
 *   npx -p @myceliumllc/primal-contracts primal-ux-check src --skip src/emails
 */

import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const contracts = JSON.parse(readFileSync(fileURLToPath(new URL('./contracts.json', import.meta.url)), 'utf8')).contracts;

/** Every rule the contracts carry: { id, says, fix, contract }. */
export const rules = contracts.flatMap((c) => (c.checks ?? []).map((rule) => ({ ...rule, contract: c.id })));

/** What an attribute or binding on an element says: its text, `true` for a bare attribute, or undefined. */
function value(el, name) {
  const input = el.inputs.find((i) => i.name === name);
  if (input) return input.value?.source ?? '';
  const attribute = el.attributes.find((a) => a.name === name);
  return attribute && (attribute.value === '' ? true : attribute.value);
}
/** Whether the browser disables it. Written out, `disabled="false"` still does, and so does [attr.disabled]="false". */
function disables(el, off) {
  const input = el.inputs.find((i) => i.name === 'disabled');
  if (input) return !off(input.value?.source ?? '') || (input.keySpan?.details ?? '').startsWith('attr.');
  return el.attributes.some((a) => a.name === 'disabled');
}
const BUTTON_INPUT = new Set(['button', 'submit', 'reset', 'image']);
const isButton = (el) => el.name === 'button' || (el.name === 'input' && BUTTON_INPUT.has(value(el, 'type'))) || (el.name === 'a' && ['primalButton', 'primalIconButton'].some((name) => value(el, name) !== undefined));

const BOTH = 'This button has [unavailable] and an aria-disabled of its own, so it can look ready while it is held. Take the aria-disabled off: [unavailable] writes it while there is a reason.';

/** How each rule is tested on one element: true when the element breaks it, or the words for this way of breaking it. */
export const tests = {
  'disabled-says-why'(el) {
    if (!isButton(el)) return false;
    const busy = value(el, 'busy');
    // Off for good, or off exactly while it works, which its spinner says.
    const off = (v) => v === undefined || v === 'false' || (typeof busy === 'string' && v === busy);
    // A native disabled button takes no press, so nothing written beside it can be shown.
    if (el.name !== 'a' && disables(el, off)) return true;
    // The button writes aria-disabled itself while there is a reason. The app's own beside it can make a held button look ready.
    if (value(el, 'unavailable') !== undefined && ['aria-disabled', 'ariaDisabled'].some((name) => value(el, name) !== undefined)) return BOTH;
    // Bare, it gives no words and holds nothing back.
    if (value(el, 'unavailable') === true) return true;
    const reason = value(el, 'unavailable') !== undefined || (value(el, 'popovertarget') !== undefined && value(el, 'aria-describedby') !== undefined);
    return !reason && !['aria-disabled', 'ariaDisabled'].every((name) => off(value(el, name)));
  },
  'tab-says-why': (el) => el.name === 'primal-tab' && ![undefined, 'false'].includes(value(el, 'disabled')),
};

/** The templates in one file: { text, line, column } with where each starts, counted from 0. Without a text it can't be read here. */
function templatesIn(file, text, ts) {
  if (file.endsWith('.html')) return [{ text, line: 0, column: 0 }];
  if (!text.includes('template')) return [];
  const found = [];
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const visit = (node) => {
    if (ts.isDecorator(node) && ts.isCallExpression(node.expression) && /(^|\.)Component$/.test(node.expression.expression.getText())) {
      const options = node.expression.arguments[0];
      const template = options && ts.isObjectLiteralExpression(options) && options.properties.find((p) => p.name?.getText() === 'template');
      if (template && template.initializer && ts.isStringLiteralLike(template.initializer)) {
        const at = source.getLineAndCharacterOfPosition(template.initializer.getStart() + 1);
        found.push({ text: template.initializer.text, line: at.line, column: at.character });
      } else if (template) {
        found.push({ line: source.getLineAndCharacterOfPosition(template.getStart()).line });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/** Every element in a parsed template, however deep, in @if, @for, @switch and @defer too. */
function* elements(node) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const n of node) yield* elements(n);
    return;
  }
  if (Array.isArray(node.attributes) && Array.isArray(node.inputs) && typeof node.name === 'string') yield node;
  for (const key of ['children', 'branches', 'groups', 'cases', 'empty', 'placeholder', 'loading', 'error']) yield* elements(node[key]);
}

const OK = /<!--\s*primal-ok\s+([a-z-]+)\s*(?::\s*(.*?))?\s*-->/gs;

/** Every problem in one template, as { line, column, rule, message }, with line and column counted from 1. */
export function checkTemplate(template, file, compiler) {
  const parsed = compiler.parseTemplate(template.text, file, { preserveWhitespaces: false });
  const place = (line, column) => ({ line: template.line + line + 1, column: (line ? 0 : template.column) + column + 1 });
  if (parsed.errors?.length) return [{ ...place(parsed.errors[0].span.start.line, parsed.errors[0].span.start.col), message: `Angular can't read this template: ${parsed.errors[0].msg}` }];

  const problems = [];
  const lineAt = (index) => template.text.slice(0, index).split('\n').length - 1;
  const allowed = [];
  for (const m of template.text.matchAll(OK)) {
    const at = place(lineAt(m.index), 0);
    if (!rules.some((r) => r.id === m[1])) problems.push({ ...at, message: `"primal-ok ${m[1]}" names no rule. The rules: ${rules.map((r) => r.id).join(', ')}` });
    else if (!m[2]) problems.push({ ...at, rule: m[1], message: `"primal-ok ${m[1]}" gives no reason. Write it after a colon` });
    else allowed.push({ rule: m[1], line: lineAt(m.index + m[0].length), used: false });
  }
  for (const el of elements(parsed.nodes)) {
    const { line, col } = el.startSourceSpan.start;
    for (const rule of rules) {
      const broken = tests[rule.id]?.(el);
      if (!broken) continue;
      const ok = allowed.find((a) => a.rule === rule.id && (a.line === line || a.line === line - 1));
      if (ok) ok.used = true;
      else problems.push({ ...place(line, col), rule: rule.id, message: broken === true ? `${rule.says} ${rule.fix}` : broken });
    }
  }
  for (const a of allowed) if (!a.used) problems.push({ ...place(a.line, 0), rule: a.rule, message: `"primal-ok ${a.rule}" isn't needed here. It counts for the element right under it, so move it there or take it off` });
  return problems.sort((a, b) => a.line - b.line || a.column - b.column);
}

const SKIP = new Set(['node_modules', 'dist', 'coverage']);
function* filesIn(path, skip) {
  if (skip.includes(path)) return;
  if (!statSync(path).isDirectory()) return yield path;
  for (const entry of readdirSync(path, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || SKIP.has(entry.name)) continue;
    const child = join(path, entry.name);
    if (entry.isDirectory()) yield* filesIn(child, skip);
    else if (/\.html$/.test(entry.name) || (/\.ts$/.test(entry.name) && !/\.(spec|test|d)\.ts$/.test(entry.name))) yield child;
  }
}

/** Every problem in the files and folders given, as { file, line, column, rule, message }, and the templates it couldn't read, as { file, line }. */
export async function checkFolders(paths, cwd = process.cwd(), skip = []) {
  for (const path of skip) if (!existsSync(resolve(cwd, path))) throw new Error(`--skip ${path}: there is no such file or folder.`);
  const need = createRequire(join(cwd, 'package.json'));
  const load = async (name) => {
    let path;
    try {
      path = need.resolve(name);
    } catch {
      throw new Error(`${name} isn't installed in ${cwd}. Run this in your Angular app's folder.`);
    }
    return import(pathToFileURL(path));
  };
  const compiler = await load('@angular/compiler');
  const ts = (await load('typescript')).default;
  let templates = 0;
  const problems = [];
  const unread = [];
  const skipped = skip.map((path) => resolve(cwd, path));
  for (const path of paths)
    for (const file of filesIn(resolve(cwd, path), skipped)) {
      const text = readFileSync(file, 'utf8');
      // The page Angular starts in is a document, not a template.
      if (file.endsWith('.html') && /<!doctype html/i.test(text)) continue;
      for (const template of templatesIn(file, text, ts)) {
        if (template.text === undefined) {
          unread.push({ file: relative(cwd, file), line: template.line + 1 });
          continue;
        }
        templates++;
        for (const p of checkTemplate(template, file, compiler)) problems.push({ file: relative(cwd, file), ...p });
      }
    }
  return { templates, problems, unread };
}

// Run as a command (npx links to it, so compare real paths), not when imported by another script.
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  try {
    const paths = [];
    const skip = [];
    const args = process.argv.slice(2);
    while (args.length) {
      const arg = args.shift();
      if (arg !== '--skip') paths.push(arg);
      else if (args.length) skip.push(args.shift());
      else throw new Error('--skip needs a file or folder after it.');
    }
    const { templates, problems, unread } = await checkFolders(paths.length ? paths : ['src'], process.cwd(), skip);
    for (const u of unread) console.warn(`${u.file}:${u.line}  Not checked: this template is put together in code. Write it as one string, or in its own .html file.`);
    if (!templates && !unread.length) throw new Error(`No templates found in ${paths.join(', ') || 'src'}.`);
    for (const p of problems) console.error(`${p.file}:${p.line}:${p.column}  ${p.message}${p.rule ? `  [${p.rule}]` : ''}`);
    if (problems.length) console.error(`\n✖ ${problems.length} UX ${problems.length === 1 ? 'problem' : 'problems'} in ${templates} templates`);
    else console.log(`✔ ${templates} templates keep Primal's UX rules (${rules.map((r) => r.id).join(', ')})${unread.length ? `; ${unread.length} not checked, named above` : ''}`);
    process.exitCode = problems.length ? 1 : 0;
  } catch (error) {
    console.error(`✖ ${error.message}`);
    process.exitCode = 1;
  }
}
