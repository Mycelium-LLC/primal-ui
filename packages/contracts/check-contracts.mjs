#!/usr/bin/env node
/**
 * Fails when a component has no contract, or its contract is incomplete (primal/catalog): every
 * Angular part the adapter declares must be named by a contract; every contract has its layer and
 * why, the three answers (promise, expectation, evidence), the seven parts, do and don't, its API
 * and a live example on a showcase page that exists. Every input says what it is for, and every
 * data attribute in primal.css is written down with its exact values.
 *
 *   node packages/contracts/check-contracts.mjs
 */

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readAdapter } from './adapter-api.mjs';
import { tests } from './ux-check.mjs';
import { validateFolder } from './validate.mjs';

function* walkText(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walkText(path);
    else if (entry.name.endsWith('.ts')) yield readFileSync(path, 'utf8');
  }
}

const root = fileURLToPath(new URL('../..', import.meta.url));
const here = join(root, 'packages/contracts');
// Each contract is complete (the same check a design system built on Primal runs on its own).
const { contracts, problems } = validateFolder(join(here, 'src'));

// Every Angular part the adapter declares is named by a contract.
/** Parts of a part, never written by an app. */
const INTERNAL = new Set(['button[primalTabButton]']);
const selectors = new Set();
const walk = (dir) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path);
    else if (entry.name.endsWith('.ts')) for (const m of readFileSync(path, 'utf8').matchAll(/selector:\s*'([^']+)'/g)) if (!INTERNAL.has(m[1])) selectors.add(m[1]);
  }
};
walk(join(root, 'packages/angular/src/lib'));
const named = new Set(contracts.flatMap(({ c }) => c.api?.angular ?? []));
for (const s of selectors) if (!named.has(s)) problems.push(`the Angular part "${s}" has no contract`);
for (const s of named) if (!selectors.has(s)) problems.push(`a contract names "${s}", which the adapter doesn't declare`);

// Every input, output and option says what it is for: the contracts print it.
const adapter = readAdapter(join(root, 'packages/angular/src/lib'));
for (const [of, members] of adapter.parts) for (const m of members) if (!m.about) problems.push(`${of}: ${m.name} has no comment saying what it is for`);
for (const { c } of contracts)
  for (const of of (c.api?.services ?? []).flatMap((s) => s.options)) for (const m of adapter.options.get(of) ?? []) if (!m.about) problems.push(`${of}: ${m.name} has no comment saying what it is for`);
for (const { file, c } of contracts)
  for (const s of c.api?.services ?? []) for (const of of s.options) if (!adapter.options.get(of)?.length) problems.push(`${file}: names the options ${of}, which the adapter doesn't declare`);

// Every attribute the CSS draws is written down with its exact values, and nothing is written down that isn't there.
const css = readFileSync(join(root, 'packages/css/src/primal.css'), 'utf8');
const source = [...walkText(join(root, 'packages/angular/src/lib'))].join('\n');
const drawn = new Set([...css.matchAll(/\[(data-[a-z-]+)(?:='([^']+)')?\]/g)].map((m) => (m[2] ? `${m[1]}=${m[2]}` : m[1])));
const written = new Set();
for (const { file, c } of contracts)
  for (const a of c.api?.attributes ?? []) {
    if (!a.name.startsWith('data-')) continue;
    const key = a.value ? `${a.name}=${a.value}` : a.name;
    written.add(key);
    const inScript = source.includes(`dataset['${a.name.slice(5).replace(/-(\w)/g, (_, l) => l.toUpperCase())}']`);
    if (!drawn.has(key) && !a.default && !inScript) problems.push(`${file}: ${key} is not in primal.css`);
  }
// Primal's own, or a site's: nobody writes them on a part.
const SITE_ONLY = new Set(['data-theme', 'data-above', 'data-early', 'data-scrolls', 'data-settling']);
for (const key of drawn) if (!written.has(key) && !SITE_ONLY.has(key)) problems.push(`primal.css draws ${key}, which no contract writes down`);

// Every UX rule a contract carries is one the checker tests, and the other way round.
const carried = contracts.flatMap(({ file, c }) => (c.checks ?? []).map(({ id }) => ({ file, id })));
for (const { file, id } of carried) if (!tests[id]) problems.push(`${file}: the check "${id}" is not tested in ux-check.mjs`);
for (const id of Object.keys(tests)) if (carried.filter((r) => r.id === id).length !== 1) problems.push(`ux-check.mjs tests "${id}", which must be in exactly one contract`);

// Every example is a page the showcase has.
const routes = readFileSync(join(root, 'apps/showcase/src/app/app.routes.ts'), 'utf8');
for (const { file, c } of contracts) {
  const path = c.example?.slice(1).split(/[?#]/)[0];
  const known = routes.includes(`'${path}'`) || (path && routes.includes(`'${path.split('/').slice(0, 2).join('/')}`)) || path?.startsWith('surfaces/list-detail');
  if (!known) problems.push(`${file}: its example ${c.example} is not a showcase page`);
}

if (problems.length) {
  console.error(`✖ ${problems.length} contract problem(s):`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
const layers = Object.groupBy(contracts, ({ c }) => c.layer);
console.log(
  `✔ contracts: ${contracts.length} complete (${layers.primitive?.length ?? 0} primitives, ${layers.cell?.length ?? 0} cells, ${layers.surface?.length ?? 0} surfaces); every one of the adapter's ${selectors.size} Angular parts has one`,
);
