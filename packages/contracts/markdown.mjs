/**
 * Writes a contract as markdown: the page beside each web page in the catalog, and the docs that
 * ship inside the packages, so a person or a coding agent reads them where the code is.
 */

/** The exact values and every input, output and option, as tables. */
function apiMarkdown(api) {
  const cell = (s) => String(s).replace(/\|/g, '\\|');
  const table = (head, rows) => ['', `| ${head.join(' | ')} |`, `|${' --- |'.repeat(head.length)}`, ...rows.map((r) => `| ${r.map(cell).join(' | ')} |`)];
  const out = [];
  if (api.attributes?.length)
    out.push(
      '',
      '### Exact values',
      ...table(
        ['Write', 'On', 'It means'],
        api.attributes.map((a) => [`\`${a.value && !a.name.startsWith('--') ? `${a.name}="${a.value}"` : a.name}\``, `\`${a.on}\``, `${a.means}${a.default ? ' The default.' : ''}`]),
      ),
    );
  const write = (m) => ({ input: `[${m.name}]`, model: `[(${m.name})]`, output: `(${m.name})` })[m.kind] ?? m.name;
  for (const r of api.reference ?? []) {
    const call = api.services?.find((s) => s.options[0] === r.of)?.call;
    out.push(
      '',
      `### \`${r.of}\``,
      ...(call ? ['', call] : []),
      ...table(
        ['Name', 'What it is for', 'Type', 'Default'],
        r.members.map((m) => [`\`${write(m)}\``, m.about ?? '', `\`${m.type}\``, m.required ? 'Required' : m.default ? `\`${m.default}\`` : 'None']),
      ),
    );
  }
  if (api.notes?.length) out.push('', ...api.notes.map((n) => `- ${n}`));
  return out;
}

/** A contract as one markdown page: how to use it, what it promises, and every value it takes. */
export function contractMarkdown(c, { site = 'https://primal.myceliumllc.dev', repo = 'https://github.com/Mycelium-LLC/primal-ui' } = {}) {
  const list = (items) => items.map((l) => `- ${l}`).join('\n');
  const code = (s) => s.map((x) => `\`${x}\``).join(', ');
  const usage = [];
  if (c.usage.import) usage.push('```ts', c.usage.import, '```', '');
  usage.push('```html', c.usage.markup, '```');
  if (c.usage.component) usage.push('', 'The whole page in Angular, with its empty, waiting and failed states. It compiles as it stands; you supply the data:', '', '```ts', c.usage.component.trimEnd(), '```');
  return [
    `# ${c.name}`,
    '',
    `${c.name} is a ${c.layer} in Mycelium Primal. ${c.layerWhy}`,
    '',
    `## How to use ${c.name} in Primal`,
    '',
    c.usage.import ? 'In Angular, import it and write the markup:' : 'Write the markup; the CSS in `@myceliumllc/primal-css` styles it, with or without a framework:',
    '',
    ...usage,
    '',
    `See it live: ${site}/showcase${c.example.split('?')[0]}`,
    '',
    '## What it promises',
    '',
    `- **It promises:** ${c.promise}`,
    `- **Its presence says:** ${c.expectation}`,
    `- **It shows it kept it:** ${c.evidence}`,
    '',
    '## Behaviour',
    '',
    list(c.behaviour),
    '',
    '## Context',
    '',
    c.context,
    '',
    '## Relationships',
    '',
    list(c.relationships),
    '',
    '## States',
    '',
    list(c.states),
    '',
    '## Accessibility',
    '',
    list(c.accessibility),
    '',
    '## It never',
    '',
    list(c.failures),
    '',
    "## Do and don't",
    '',
    '**Do**',
    '',
    list(c.do),
    '',
    "**Don't**",
    '',
    list(c.dont),
    ...(c.checks?.length ? ['', '## Checked when you build', '', '`primal-ux-check` (in `@myceliumllc/primal-contracts`) stops the build on:', '', ...c.checks.map((r) => `- \`${r.id}\`: ${r.says} ${r.fix}`)] : []),
    '',
    '## API',
    '',
    `- **CSS:** ${code(c.api.css)}`,
    ...(c.api.angular?.length ? [`- **Angular:** ${code(c.api.angular)}`] : []),
    ...apiMarkdown(c.api),
    '',
    `The contract as data: \`${c.id}\` in ${site}/primal/contracts.json (schema: ${repo}/blob/main/packages/contracts/schema.json).`,
  ].join('\n');
}

/** The first file to read: how Primal is set up and used, then one line for each part. */
export function docsIndex(contracts, version) {
  const line = (c) => `- [${c.name}](${c.id}.md): ${c.promise}`;
  const layer = (id, title) => ['', `## ${title}`, '', ...contracts.filter((c) => c.layer === id).map(line)];
  return [
    `# Mycelium Primal ${version}: how to build with it`,
    '',
    'One file for each part, beside this one: the markup to copy, every input with its type and default, every attribute with its exact values, its keys, and what it must never do. Open the file of a part before you use it; nothing needs guessing.',
    '',
    '## Set up',
    '',
    '1. Load `@myceliumllc/primal-tokens/primal-tokens.css`, then `@myceliumllc/primal-css/src/primal.css`, then your own theme file. In Angular, list them in that order under `styles` in `angular.json`.',
    '2. In Angular 22 or later, import the group a part belongs to from `@myceliumllc/primal-angular`; each part names its import.',
    '3. For Hebrew and right to left, call `inject(PrimalPreferences).speak(primalHebrew)` once. It sets the words Primal says on its own, the messages under fields, `lang` and `dir`.',
    '4. Have the build test the UX: install `@myceliumllc/primal-contracts` as a dev dependency and add `"prebuild": "primal-ux-check src"` to the scripts in `package.json`. It names the file, the line and what to write.',
    '',
    '## Rules that hold everywhere',
    '',
    '- Write plain HTML first. Headings, lists, tables, links, buttons and fields are already styled with no class.',
    '- Use a token for every value: `var(--pr-gap-group)`, `var(--pr-color-text-muted)`. Never a raw colour or pixel size.',
    '- Use logical properties (`margin-inline-start`, not `margin-left`), so the page works right to left.',
    '- Fields carry their own gap. Put them straight in the form, with no stack around them.',
    "- A button's label is a verb and its object: \"Save Changes\". Give its work to `[run]`; it shows busy, stops a second press, and says the word your function returns.",
    '- Ask with a confirmation only when something cannot be undone. Otherwise do it, and offer Undo in a toast.',
    '- When a press removes its own button, move focus: `primalFocusAfterRemove(list)` just before you remove a row, or focus the heading in `afterNextRender`.',
    '- Wrap a name or number of the other direction in `<bdi>`.',
    ...layer('primitive', 'Primitives'),
    ...layer('cell', 'Cells'),
    ...layer('surface', 'Surfaces'),
    '',
    'The same, as data: `contracts.json` in `@myceliumllc/primal-contracts`. Live: https://primal.myceliumllc.dev/showcase/contracts/catalog',
    '',
  ].join('\n');
}
