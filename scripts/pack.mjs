#!/usr/bin/env node
/**
 * Builds Primal and packs its four packages as tarballs into dist/packs, so a project outside
 * this repository can install them before Primal is published:
 *
 *   npm run pack
 * It ends with the install line to run in the other project, each file written out in full, so it
 * works in every shell.
 */

import { execSync } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = join(root, 'dist/packs');
const run = (cmd, cwd = root) => execSync(cmd, { cwd, stdio: 'inherit' });

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

run('node packages/tokens/build.mjs');
run('node packages/contracts/build.mjs');
run('npx ng build primal-angular');
for (const dir of ['packages/tokens', 'packages/css', 'packages/contracts', 'dist/primal-angular']) run(`npm pack --pack-destination ${out}`, join(root, dir));

const packs = readdirSync(out).map((f) => join(out, f));
const line = (files) => `  npm install ${files.map((f) => (/\s/.test(f) ? `"${f}"` : f)).join(' ')}`;
console.log(`
✔ 4 packages in dist/packs. In your project, run:

${line(packs)}

Not on Angular? The tokens and the CSS are enough:

${line(packs.filter((f) => /-(tokens|css)-\d/.test(f)))}
`);
