/**
 * Reads the Angular adapter's own source for each part's inputs and outputs: name, exact type,
 * default and what it does. The contracts carry them, so a person or a coding agent never has to
 * open the source or guess a value, and they can't drift from the code.
 */

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const files = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith('.ts') && !e.name.endsWith('.spec.ts') ? [join(dir, e.name)] : [],
  );

/** The text between an opening bracket at `from` and the one that closes it. */
function inside(text, from) {
  const pairs = { '(': ')', '<': '>', '{': '}', '[': ']' };
  const stack = [pairs[text[from]]];
  let quote = '';
  for (let i = from + 1; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = '';
    } else if (c === "'" || c === '"' || c === '`') quote = c;
    else if (c === '>' && text[i - 1] === '=') continue;
    else if (c === stack.at(-1)) {
      stack.pop();
      if (!stack.length) return text.slice(from + 1, i);
    } else if (pairs[c] && (c !== '<' || stack.at(-1) === '>')) stack.push(pairs[c]);
  }
  throw new Error(`no closing bracket after: ${text.slice(from, from + 60)}`);
}

/** A class's or an interface's body: up to the brace that closes it at the start of a line. */
const block = (text, from) => text.slice(from + 1, text.indexOf('\n}', from));

/** Splits at the commas that are not inside brackets or quotes. */
function split(text) {
  const out = [''];
  let depth = 0;
  let quote = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) quote = c === quote ? '' : quote;
    else if (/['"`]/.test(c)) quote = c;
    else if (/[([{<]/.test(c)) depth++;
    else if (/[)\]}]/.test(c) || (c === '>' && text[i - 1] !== '=')) depth--;
    if (c === ',' && !depth && !quote) out.push('');
    else out[out.length - 1] += c;
  }
  return out.map((s) => s.trim()).filter(Boolean);
}

const words = (comment = '') =>
  comment
    .replace(/^\s*\/\*\*|\*\/\s*$/g, '')
    .split('\n')
    .map((l) => l.replace(/^\s*\* ?/, '').trim())
    .join(' ')
    .trim();

const guess = (value) => (/^(true|false)$/.test(value) ? 'boolean' : /^-?\d/.test(value) ? 'number' : /^['"`]/.test(value) ? 'string' : 'unknown');

export function readAdapter(dir) {
  if (!existsSync(dir)) return { parts: new Map(), options: new Map() };
  const source = files(dir).map((f) => readFileSync(f, 'utf8'));
  const all = source.join('\n');

  // Unions are written out ('info' | 'success' | …), so the values to type are on the page.
  const unions = new Map([...all.matchAll(/export type (\w+) =\s*((?:\|?\s*(?:'[^']+'|\(string & \{\}\))\s*)+);/g)].map((m) => [m[1], m[2].trim().replace(/^\|\s*/, '').replace(/\s+/g, ' ').replace('(string & {})', 'string')]));
  const spell = (type) => type.replace(/\b\w+\b/g, (w) => unions.get(w) ?? w).replace(/\s+/g, ' ');

  const members = (body) => {
    const out = [];
    for (const m of body.matchAll(/(?:(\/\*\*(?:(?!\*\/)[\s\S])*\*\/)\s*)?^  (?:override )?readonly (\w+) = (input|model|output)(\.required)?(?=[<(])/gm)) {
      let at = m.index + m[0].length;
      let types = [];
      if (body[at] === '<') {
        const t = inside(body, at);
        types = split(t);
        at += t.length + 2;
      }
      const args = split(inside(body, at));
      const required = !!m[4];
      const options = required ? args[0] : args[1];
      const name = /alias: '(\w+)'/.exec(options ?? '')?.[1] ?? m[2];
      const value = required || m[3] === 'output' || args[0] === undefined || args[0] === 'undefined' ? undefined : args[0];
      const type = types[0] ? spell(types[0]) : /booleanAttribute/.test(options ?? '') ? 'boolean' : value === undefined ? 'void' : guess(value);
      out.push({ name, kind: m[3], type, ...(required && { required }), ...(value !== undefined && { default: value }), ...(m[1] && { about: words(m[1]) }) });
    }
    // An output fed by a stream: its type is the stream's.
    for (const m of body.matchAll(/(?:(\/\*\*(?:(?!\*\/)[\s\S])*\*\/)\s*)?^  readonly (\w+) = outputFromObservable\(this\.(\w+)\)/gm)) {
      const type = new RegExp(`${m[3]} = new Subject<(\\w+)>`).exec(body)?.[1] ?? 'unknown';
      out.push({ name: m[2], kind: 'output', type, ...(m[1] && { about: words(m[1]) }) });
    }
    return out;
  };

  const classes = new Map();
  for (const text of source)
    for (const m of text.matchAll(/export (?:abstract )?class (\w+)(?: extends (\w+))?[^{]*(?=\{)/g)) {
      const head = text.slice(0, m.index);
      const decorated = head.slice(Math.max(head.lastIndexOf('@Component('), head.lastIndexOf('@Directive('), head.lastIndexOf('\n}\n')));
      classes.set(m[1], { selector: /^@/.test(decorated) ? /selector:\s*'([^']+)'/.exec(decorated)?.[1] : undefined, parent: m[2], members: members(block(text, m.index + m[0].length)) });
    }

  const parts = new Map();
  for (const c of classes.values()) if (c.selector) {
      const own = new Set(c.members.map((m) => m.name));
      parts.set(c.selector, [...c.members, ...(classes.get(c.parent)?.members ?? []).filter((m) => !own.has(m.name))]);
    }

  // What a service takes: the fields of its options.
  const options = new Map();
  for (const m of all.matchAll(/export interface (\w+) (?=\{)/g)) {
    const body = block(all, m.index + m[0].length);
    options.set(
      m[1],
      [...body.matchAll(/(?:(\/\*\*(?:(?!\*\/)[\s\S])*\*\/)\s*)?^  (?:readonly )?(\w+)(\?)?: ([^;]+);/gm)].map((f) => ({
        name: f[2],
        kind: 'option',
        type: spell(f[4]),
        ...(!f[3] && { required: true }),
        ...(f[1] && { about: words(f[1]) }),
      })),
    );
  }
  return { parts, options };
}
