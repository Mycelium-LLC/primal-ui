#!/usr/bin/env node
/**
 * Finishes dist/site for readers that run no browser: search engines, AI tools and their crawlers.
 * scripts/build-site.mjs runs it last, after the showcase is prerendered into dist/site/showcase.
 *
 *   1. The head of every page, written into its static HTML: a description, the canonical address,
 *      the markdown twin, social tags and structured data (JSON-LD). The same heads go to
 *      /showcase/page-heads.json, which the showcase reads on in-app moves (page-head.ts).
 *   2. A markdown twin beside every page: /showcase/start → /showcase/start.md, the landing page
 *      → /index.md, the showcase's overview → /showcase.md. Each contract's twin is written from
 *      its contract (packages/contracts), the rest are converted from their own prerendered HTML.
 *   3. /llms.txt (the index, linking every twin), /llms-full.txt (everything in one file),
 *      /sitemap.xml and /robots.txt.
 *
 * Nothing here is written by hand: every word comes from the pages, the contracts, the tokens or
 * the showcase's navigation. It fails rather than ship a thin page, a missing head, or two
 * indexable pages with the same title or description.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { transform } from 'esbuild';
import { JSDOM } from 'jsdom';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'dist/site');
const showcase = join(out, 'showcase');

export const SITE = 'https://primal.myceliumllc.dev';
const NAME = 'Mycelium Primal';
const OWNER = { name: 'Mycelium LLC', url: 'https://myceliumllc.dev' };
const REPO = 'https://github.com/Mycelium-LLC/primal-ui';
const LICENSE = { name: 'MIT License', url: `${REPO}/blob/main/LICENSE` };
const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;

const fail = (msg) => {
  console.error(`site-postbuild: ${msg}`);
  process.exit(1);
};
if (!existsSync(join(showcase, 'index.html'))) fail('no prerendered showcase in dist/site/showcase: run scripts/build-site.mjs.');

/* ── the sources the pages are built from ─────────────────────────────────── */
const contracts = JSON.parse(readFileSync(join(root, 'packages/contracts/contracts.json'), 'utf8')).contracts;
const tokens = JSON.parse(readFileSync(join(root, 'packages/tokens/primal-tokens.json'), 'utf8'));
/** The showcase's own navigation, imported as it is (a TypeScript file with no imports). */
async function loadTs(file) {
  const { code } = await transform(readFileSync(file, 'utf8'), { loader: 'ts', format: 'esm' });
  return import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
}
const { NAV } = await loadTs(join(root, 'apps/showcase/src/app/shell/nav.ts'));
const LAYER_TITLE = { primitive: 'primitive', cell: 'cell', surface: 'surface' };

/* ── the pages the prerender produced ─────────────────────────────────────── */
// The client-only shell is never served: every address has its own page.
rmSync(join(showcase, 'index.csr.html'), { force: true });

function prerendered(dir = showcase, acc = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) prerendered(full, acc);
    else if (name === 'index.html') acc.push('/' + relative(showcase, dir).split('\\').join('/'));
  }
  return acc;
}
/**
 * A route that only redirects (surfaces/authentication → its sign-in) prerenders as a refresh stub.
 * Hosting answers those addresses with a real 301 (firebase.json), so the stub is removed here,
 * and the build fails if firebase.json has no redirect for one.
 */
const hosting = JSON.parse(readFileSync(join(root, 'firebase.json'), 'utf8')).hosting;
for (const p of prerendered()) {
  const file = join(showcase, p.slice(1), 'index.html');
  const target = readFileSync(file, 'utf8').match(/<meta http-equiv="refresh" content="0; url=([^"]+)"/)?.[1];
  if (!target) continue;
  const source = `/showcase${p === '/' ? '' : p}`;
  if (!(hosting.redirects ?? []).some((r) => r.source === source && r.destination === target)) fail(`${source} redirects to ${target}, and firebase.json has no such redirect.`);
  rmSync(file);
}

/** Router paths: '/', '/start', '/contracts/catalog/button'. */
const routes = prerendered()
  .map((p) => (p === '/' ? '/' : p.replace(/\/$/, '')))
  .sort();

/** The public address of a showcase path, and of its markdown twin. */
const pageUrl = (p) => `${SITE}/showcase${p === '/' ? '' : p}`;
const twinPath = (p) => `/showcase${p === '/' ? '' : p}.md`;

/** A list-and-detail item is mock data inside one demo surface: it points at the surface, and is not listed. */
const isMockItem = (p) => /^\/surfaces\/list-detail\/.+/.test(p);

/** The section a page sits in, from the showcase's navigation. */
function sectionOf(p) {
  if (p.startsWith('/contracts/catalog/')) return { name: 'Contract catalog', path: '/contracts/catalog' };
  for (const s of NAV) {
    const page = s.pages.find((x) => p === x.path || p.startsWith(`${x.path}/`));
    if (page) return p === page.path ? { name: s.title } : { name: page.title, path: page.path };
  }
  return null;
}

/** When a page was first published and last changed, from git: the first and last commit to touch its source. */
function sourceOf(p) {
  if (p === '/') return 'apps/showcase/src/app/pages/overview';
  const contract = p.match(/^\/contracts\/catalog\/([^/]+)$/);
  if (contract) return `packages/contracts/src/${contract[1]}.json`;
  const parts = p.slice(1).split('/');
  while (parts.length) {
    const dir = `apps/showcase/src/app/pages/${parts.join('/')}`;
    if (existsSync(join(root, dir))) return dir;
    parts.pop();
  }
  return null;
}
function datesOf(spec) {
  if (!spec) return null;
  try {
    const log = execFileSync('git', ['log', '--format=%cI', '--', spec], { cwd: root }).toString().trim().split('\n').filter(Boolean);
    return log.length ? { datePublished: log.at(-1), dateModified: log[0] } : null;
  } catch {
    return null;
  }
}

/**
 * A meta description: whole sentences, in order, up to 160 characters, the length a results page
 * shows. When the opening sentence is short, the next ones that fit join it, so a page is never
 * described by one clipped line. Only a first sentence longer than 160 is cut, and says so (…).
 */
function snippet(text, max = 160) {
  text = text.replace(/\s+/g, ' ').trim();
  if (text.length <= max) return text;
  const sentences = (text.match(/[^.!?]+[.!?]+(?:\s|$)/g) ?? []).map((x) => x.trim());
  let s = '';
  for (const sentence of sentences) {
    const next = s ? `${s} ${sentence}` : sentence;
    if (next.length <= max) s = next;
    else if (s.length >= 100) break;
  }
  if (s) return s;
  const cut = text.slice(0, max - 1);
  return `${cut.slice(0, cut.lastIndexOf(' '))}…`;
}

/* ── HTML → markdown, for the pages written as HTML ───────────────────────── */
const BLOCK = new Set(['ARTICLE', 'ASIDE', 'BLOCKQUOTE', 'DD', 'DETAILS', 'DIV', 'DL', 'DT', 'FIELDSET', 'FIGCAPTION', 'FIGURE', 'FOOTER', 'FORM', 'HEADER', 'HR', 'LI', 'MAIN', 'NAV', 'OL', 'P', 'PRE', 'SECTION', 'SUMMARY', 'TABLE', 'UL']);
/** Controls, decoration and the showcase's own chrome: never content. */
const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'INPUT', 'SELECT', 'TEXTAREA', 'OPTION', 'CANVAS', 'VIDEO', 'AUDIO', 'IFRAME', 'OBJECT', 'EMBED', 'PICTURE', 'DIALOG']);
const abs = (href, base) => {
  try {
    return new URL(href, base).href;
  } catch {
    return href;
  }
};
const squash = (s) => s.replace(/[ \t\r\n]+/g, ' ');

function convert(node, base) {
  function inline(n) {
    let s = '';
    let prevEl = false;
    for (const child of n.childNodes) {
      const part = render(child, 0);
      if (!part) continue;
      const isEl = child.nodeType === 1;
      // Two elements that touch in the source sit apart on screen; without the CSS they would read as one word.
      if ((prevEl || isEl) && /[\p{L}\p{N}.!?:)\]*`%]$/u.test(s) && /^[\p{L}\p{N}“"'(\[*`!]/u.test(part)) s += ' ';
      s += part;
      prevEl = isEl;
    }
    return s;
  }
  function render(n, depth) {
    if (n.nodeType === 3) return squash(n.textContent);
    if (n.nodeType !== 1) return '';
    const tag = n.tagName;
    if (SKIP.has(tag) || n.getAttribute('aria-hidden') === 'true' || n.hidden) return '';
    // A code block's bar (its language and a Copy Code button) is chrome around the code.
    if (n.classList.contains('pr-code-block-bar') || n.classList.contains('pr-visually-hidden') || n.classList.contains('pr-surface-address')) return '';
    const text = () => squash(inline(n)).trim();
    // A specimen or demo frame shows a sample on the page. Its markdown stays marked as one: a quoted
    // example, its headings as bold lines, so a sample "Release notes" never reads as this page's section.
    if (n.matches('.pr-specimen, .pr-demo, .pr-surface-frame') && !n.parentElement?.closest('.pr-specimen, .pr-demo, .pr-surface-frame')) {
      const body = tidy(inline(n)).replace(/^#{1,6} (.+)$/gm, '**$1**');
      return body ? `\n\n${['*Example:*', '', ...body.split('\n')].map((l) => (l ? `> ${l}` : '>')).join('\n')}\n\n` : '';
    }
    switch (tag) {
      case 'H1':
      case 'H2':
      case 'H3':
      case 'H4':
      case 'H5':
      case 'H6': {
        const t = text();
        if (!t) return '';
        if (n.closest('li')) return `**${t}** `;
        return `\n\n${'#'.repeat(Number(tag[1]))} ${t}\n\n`;
      }
      case 'P':
      case 'FIGCAPTION':
      case 'SUMMARY':
      case 'CAPTION': {
        const t = text();
        return t ? `\n\n${tag === 'CAPTION' ? `*${t}*` : t}\n\n` : '';
      }
      case 'DT': {
        const t = text();
        return t ? `\n\n**${t}**\n` : '';
      }
      case 'DD': {
        const t = text();
        return t ? `${t}\n\n` : '';
      }
      case 'LEGEND': {
        const t = text();
        return t ? `\n\n**${t}**\n\n` : '';
      }
      case 'LABEL': {
        // A label around a control is one line of its own: "Hue +12°", never run into the next one.
        const t = text();
        if (!t) return '';
        return n.querySelector('input, select, textarea') ? `\n\n${t}\n\n` : t;
      }
      case 'BR':
        return '\n';
      case 'HR':
        return '\n\n---\n\n';
      case 'BUTTON': {
        // A button is a control. In a table of examples its label is the example, so it stays there.
        if (!n.closest('td, th')) return '';
        const t = text();
        return t ? `“${t}”` : '';
      }
      case 'STRONG':
      case 'B': {
        const t = text();
        return t ? `**${t}**` : '';
      }
      case 'EM':
      case 'I': {
        const t = text();
        return t ? `*${t}*` : '';
      }
      case 'S':
      case 'DEL': {
        const t = text();
        return t ? `~~${t}~~` : '';
      }
      case 'CODE': {
        if (n.parentElement?.tagName === 'PRE') return n.textContent;
        const t = n.textContent.trim();
        return t ? `\`${t.replace(/`/g, 'ˋ')}\`` : '';
      }
      case 'PRE': {
        const block = n.closest('primal-code-block');
        const lang = { TypeScript: 'ts', Template: 'html', HTML: 'html', CSS: 'css', JSON: 'json' }[block?.getAttribute('language') ?? ''] ?? '';
        return `\n\n\`\`\`${lang}\n${n.textContent.replace(/\n+$/, '')}\n\`\`\`\n\n`;
      }
      case 'A': {
        const href = n.getAttribute('href');
        const t = text();
        if (!t) return '';
        return href && !href.startsWith('#') && !href.startsWith('javascript:') ? `[${t}](${abs(href, base)})` : t;
      }
      case 'IMG': {
        const alt = (n.getAttribute('alt') ?? '').trim();
        return alt ? `![${alt}](${abs(n.getAttribute('src') ?? '', base)})` : '';
      }
      case 'UL':
      case 'OL':
      case 'MENU': {
        const items = [...n.children].filter((c) => c.tagName === 'LI');
        const lines = items
          .map((li, i) => {
            const body = tidy(inline(li).replace(/\n{2,}/g, '\n'));
            if (!body) return '';
            const pad = '  '.repeat(depth);
            return `${pad}${tag === 'OL' ? `${i + 1}.` : '-'} ${body
              .split('\n')
              .map((l, k) => (k ? `${pad}  ${l}` : l))
              .join('\n')}`;
          })
          .filter(Boolean);
        return lines.length ? `\n\n${lines.join('\n')}\n\n` : '';
      }
      case 'BLOCKQUOTE': {
        const body = tidy(inline(n));
        return body ? `\n\n${body.split('\n').map((l) => `> ${l}`).join('\n')}\n\n` : '';
      }
      case 'TABLE': {
        const caption = n.querySelector('caption');
        const rows = [...n.querySelectorAll('tr')]
          .map((tr) => [...tr.children].map((td) => squash(inline(td) || td.textContent).trim().replace(/\|/g, '\\|')))
          .filter((r) => r.some(Boolean));
        if (!rows.length) return '';
        const width = Math.max(...rows.map((r) => r.length));
        const line = (r) => `| ${Array.from({ length: width }, (_, i) => r[i] ?? '').join(' | ')} |`;
        const cap = caption ? `*${squash(caption.textContent).trim()}*\n\n` : '';
        return `\n\n${cap}${[line(rows[0]), `|${' --- |'.repeat(width)}`, ...rows.slice(1).map(line)].join('\n')}\n\n`;
      }
      default: {
        const inner = inline(n);
        return BLOCK.has(tag) || tag.includes('-') ? `\n\n${inner}\n\n` : inner;
      }
    }
  }
  return tidy(render(node, 0));
}

function tidy(md) {
  return md
    .split('\n')
    .map((l) => l.replace(/[ \t]+$/g, '').replace(/^ (?! )/, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/* ── each contract's twin, written from the contract itself ───────────────── */
function contractMarkdown(c) {
  const list = (items) => items.map((l) => `- ${l}`).join('\n');
  const code = (s) => s.map((x) => `\`${x}\``).join(', ');
  const usage = [];
  if (c.usage.import) usage.push('```ts', c.usage.import, '```', '');
  usage.push('```html', c.usage.markup, '```');
  return [
    `# ${c.name}`,
    '',
    `${c.name} is a ${LAYER_TITLE[c.layer]} in ${NAME}. ${c.layerWhy}`,
    '',
    `## How to use ${c.name} in Primal`,
    '',
    c.usage.import ? 'In Angular, import it and write the markup:' : 'Write the markup; the CSS in `@mycelium-llc/primal-css` styles it, with or without a framework:',
    '',
    ...usage,
    '',
    `See it live: ${pageUrl(c.example.split('?')[0])}`,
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
    '',
    '## API',
    '',
    `- **CSS:** ${code(c.api.css)}`,
    ...(c.api.angular?.length ? [`- **Angular:** ${code(c.api.angular)}`] : []),
    ...(c.api.inputs?.length ? ['- **Inputs and outputs:**', ...c.api.inputs.map((i) => `  - ${i}`)] : []),
    '',
    `The contract as data: \`${c.id}\` in ${SITE}/primal/contracts.json (schema: ${REPO}/blob/main/packages/contracts/schema.json).`,
  ].join('\n');
}

/* ── structured data ──────────────────────────────────────────────────────── */
const ORG_ID = `${SITE}/#org`;
const SITE_ID = `${SITE}/#website`;
const CODE_ID = `${SITE}/#primal`;
const org = { '@type': 'Organization', '@id': ORG_ID, name: OWNER.name, url: OWNER.url };
const website = { '@type': 'WebSite', '@id': SITE_ID, url: `${SITE}/`, name: NAME, inLanguage: 'en', publisher: { '@id': ORG_ID } };
const software = {
  '@type': 'SoftwareSourceCode',
  '@id': CODE_ID,
  name: NAME,
  description: 'An open-source design system where every element keeps a written promise: design tokens, classless CSS, Angular components and a contract for every component.',
  url: `${SITE}/`,
  codeRepository: REPO,
  license: 'https://opensource.org/licenses/MIT',
  programmingLanguage: ['CSS', 'TypeScript'],
  runtimePlatform: 'Angular 22',
  version,
  author: { '@id': ORG_ID },
  publisher: { '@id': ORG_ID },
};

function structuredData({ url, title, description, type, crumbs, dates, about }) {
  const page = {
    '@type': type,
    '@id': `${url}#page`,
    url,
    name: title,
    ...(type === 'TechArticle' ? { headline: title } : {}),
    description,
    inLanguage: 'en',
    isPartOf: { '@id': SITE_ID },
    about: about ?? { '@id': CODE_ID },
    author: { '@id': ORG_ID },
    publisher: { '@id': ORG_ID },
    license: LICENSE.url,
    isAccessibleForFree: true,
    ...(dates ?? {}),
  };
  const graph = [org, website, software, page];
  if (crumbs?.length)
    graph.push({
      '@type': 'BreadcrumbList',
      itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: c.url })),
    });
  return { '@context': 'https://schema.org', '@graph': graph };
}

/** Writes one page's head into its HTML: replaces what the template had, adds what it lacked. */
function writeHead(html, head) {
  const dom = new JSDOM(html);
  const { document } = dom.window;
  const h = document.head;
  const set = (selector, make) => {
    for (const el of h.querySelectorAll(selector)) el.remove();
    const el = make(document);
    h.append(el);
    return el;
  };
  const meta = (attr, key, content) =>
    set(`meta[${attr}="${key}"]`, (d) => {
      const m = d.createElement('meta');
      m.setAttribute(attr, key);
      m.setAttribute('content', content);
      return m;
    });
  const link = (rel, href, extra = {}) =>
    set(extra.type ? `link[rel="${rel}"][type="${extra.type}"]` : `link[rel="${rel}"]`, (d) => {
      const l = d.createElement('link');
      l.setAttribute('rel', rel);
      l.setAttribute('href', href);
      for (const [k, v] of Object.entries(extra)) l.setAttribute(k, v);
      return l;
    });
  meta('name', 'description', head.description);
  if (head.robots) meta('name', 'robots', head.robots);
  link('canonical', head.canonical);
  link('alternate', head.markdownUrl, { type: 'text/markdown', title: 'This page as markdown' });
  link('license', LICENSE.url);
  meta('property', 'og:type', head.ogType ?? 'article');
  meta('property', 'og:site_name', NAME);
  meta('property', 'og:title', head.title);
  meta('property', 'og:description', head.description);
  meta('property', 'og:url', head.canonical);
  // The Primal mark, square: a card the size of a mark, never a missing wide picture.
  meta('property', 'og:image', `${SITE}/brand/primal-mark.png`);
  meta('property', 'og:image:width', '256');
  meta('property', 'og:image:height', '256');
  meta('property', 'og:image:alt', 'The Primal mark');
  meta('name', 'twitter:card', 'summary');
  const ld = set('script#ld-page', (d) => {
    const s = d.createElement('script');
    s.id = 'ld-page';
    s.setAttribute('type', 'application/ld+json');
    return s;
  });
  ld.textContent = JSON.stringify(head.ld).replace(/</g, '\\u003c');
  return dom.serialize();
}

/* ── front matter and notice for every markdown file ──────────────────────── */
const notice = `${NAME} ${version} · © ${new Date().getFullYear()} ${OWNER.name} · ${LICENSE.name} (${LICENSE.url}) · ${SITE}/llms.txt`;
const front = (m) =>
  ['---', `title: ${JSON.stringify(m.title)}`, `url: ${m.canonical}`, `description: ${JSON.stringify(m.description)}`, `version: ${version}`, `publisher: ${OWNER.name}`, `license: ${LICENSE.name}`, '---'].join('\n');

/* ── 1 and 2: every showcase page ─────────────────────────────────────────── */
const pages = [];
const seenDescriptions = new Map();
for (const p of routes) {
  const file = join(showcase, p === '/' ? '' : p.slice(1), 'index.html');
  const html = readFileSync(file, 'utf8');
  const { document } = new JSDOM(html, { url: pageUrl(p) }).window;
  const title = (document.title || NAME).trim();
  const body = document.querySelector('.pr-page');
  if (!body) fail(`${p}: no page content in its HTML.`);
  const contract = contracts.find((c) => p === `/contracts/catalog/${c.id}`);

  // A place inside a surface ("Account · Settings · Primal") is named first, the same way for each.
  const [place, surface] = title.split(' · ');
  const isPlace = title.split(' · ').length === 3 && !contract && !isMockItem(p);
  let description;
  if (p === '/') description = software.description;
  else if (contract) description = snippet(`${contract.name}, a ${LAYER_TITLE[contract.layer]} in Primal: ${contract.promise} ${contract.expectation}`);
  else {
    const first = [...body.querySelectorAll('p')].find((x) => !x.closest('nav, .pr-demo, .pr-demo-row, [aria-hidden="true"]') && squash(x.textContent).trim().length > 40);
    if (!first) fail(`${p}: no paragraph to describe it by.`);
    const next = first.nextElementSibling?.tagName === 'P' ? ` ${squash(first.nextElementSibling.textContent)}` : '';
    description = snippet((isPlace ? `${place}, one place in Primal's ${surface.toLowerCase()} surface. ` : '') + squash(first.textContent) + next);
  }
  if (!isMockItem(p)) {
    if (seenDescriptions.has(description)) fail(`${p} and ${seenDescriptions.get(description)} have the same description.`);
    seenDescriptions.set(description, p);
  }

  const canonical = isMockItem(p) ? pageUrl('/surfaces/list-detail') : pageUrl(p);
  const section = sectionOf(p);
  const crumbs = [{ name: NAME, url: `${SITE}/` }, { name: 'Showcase', url: pageUrl('/') }];
  if (section?.path) crumbs.push({ name: section.name, url: pageUrl(section.path) });
  if (p !== '/') crumbs.push({ name: title.split(' · ')[0], url: pageUrl(p) });
  const dates = datesOf(sourceOf(p));
  const type = p === '/' || p === '/contracts/catalog' ? 'CollectionPage' : 'TechArticle';
  const head = {
    title,
    description,
    canonical,
    markdownUrl: `${SITE}${twinPath(p)}`,
    ld: structuredData({ url: pageUrl(p), title: title.replace(/ · Primal$/, ''), description, type, crumbs, dates }),
  };
  // The prerender's font preload is written from the server root (/media/…), past the base href.
  writeFileSync(file, writeHead(html.replaceAll('href="/media/', 'href="/showcase/media/'), head));

  let md = contract ? contractMarkdown(contract) : convert(body, pageUrl(p));
  if (!/^# /m.test(md)) md = `# ${title}\n\n${md}`;
  const words = md.split(/\s+/).length;
  if (words < 80) fail(`${p} came out with only ${words} words of markdown.`);
  const twin = join(out, twinPath(p).slice(1));
  mkdirSync(dirname(twin), { recursive: true });
  writeFileSync(twin, `${front(head)}\n\n${md}\n\n---\n\n${notice}\n`);
  pages.push({ path: p, ...head, section: section?.name, body: md, words, dates, listed: !isMockItem(p), contract });
}

// The same heads for in-app moves, keyed by the router's path.
writeFileSync(
  join(showcase, 'page-heads.json'),
  JSON.stringify(Object.fromEntries(pages.map((p) => [p.path, { title: p.title, description: p.description, canonical: p.canonical, markdown: p.markdownUrl, ld: p.ld }]))) + '\n',
);

// Titles: every listed page has its own.
const titles = new Map();
for (const p of pages.filter((x) => x.listed)) {
  if (titles.has(p.title)) fail(`${p.path} and ${titles.get(p.title)} have the same title, "${p.title}".`);
  titles.set(p.title, p.path);
}

/* ── the landing page ─────────────────────────────────────────────────────── */
{
  const file = join(out, 'index.html');
  const html = readFileSync(file, 'utf8');
  const { document } = new JSDOM(html, { url: `${SITE}/` }).window;
  const title = document.title.trim();
  const description = document.querySelector('meta[name="description"]').getAttribute('content');
  const head = {
    title,
    description,
    canonical: `${SITE}/`,
    markdownUrl: `${SITE}/index.md`,
    ogType: 'website',
    ld: structuredData({ url: `${SITE}/`, title: NAME, description, type: 'WebPage', dates: datesOf('apps/site') }),
  };
  // The landing page's own JSON-LD gives way to the shared graph.
  writeFileSync(file, writeHead(html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>\s*/, ''), head));
  const main = document.querySelector('main');
  const md = `# ${NAME}\n\n${convert(main, `${SITE}/`)}`;
  writeFileSync(join(out, 'index.md'), `${front(head)}\n\n${md}\n\n---\n\n${notice}\n`);
  pages.unshift({ path: null, ...head, body: md, listed: true, dates: datesOf('apps/site') });
}

/* ── 3. llms.txt, llms-full.txt, sitemap.xml, robots.txt ──────────────────── */
const listed = pages.filter((p) => p.listed);
const byPath = new Map(pages.filter((p) => p.path).map((p) => [p.path, p]));
/** The listed pages of one navigation section, in its order: each page, then the places inside it. */
const inSection = (s) => s.pages.flatMap((x) => listed.filter((p) => p.path && !p.contract && (p.path === x.path || p.path.startsWith(`${x.path}/`))));
const entry = (p) => `- [${p.title.replace(/ · Primal$/, '')}](${p.markdownUrl}): ${p.description}`;
const tokenGroups = [...new Set(Object.values(tokens).map((t) => t.group))];

const llms = [
  `# ${NAME}`,
  '',
  `> ${software.description} Version ${version}, MIT licensed, by ${OWNER.name}.`,
  '',
  'Every page below is a markdown file. Each is the same text as the web page at the address without `.md`.',
  `Primal is CSS that works on any web page (\`@mycelium-llc/primal-tokens\`, \`@mycelium-llc/primal-css\`), an Angular 22 adapter (\`@mycelium-llc/primal-angular\`) and a contract for every component (\`@mycelium-llc/primal-contracts\`). Start with Getting started; to use one component, open its contract.`,
  '',
  '## Start',
  '',
  entry(byPath.get('/start')),
  entry(byPath.get('/')),
  `- [The landing page](${SITE}/index.md): what Primal is, in one page.`,
  '',
  ...NAV.filter((s) => s.title !== 'Start').flatMap((s) => [
    `## ${s.title}`,
    '',
    ...inSection(s).map(entry),
    '',
  ]),
  `## Components (one contract each, ${contracts.length})`,
  '',
  ...contracts.map((c) => `- [${c.name}](${SITE}${twinPath(`/contracts/catalog/${c.id}`)}): ${c.layer}. ${c.promise}`),
  '',
  '## Data',
  '',
  `- [contracts.json](${SITE}/primal/contracts.json): every component's contract as JSON.`,
  `- [primal-tokens.json](${SITE}/primal/primal-tokens.json): every design token (${Object.keys(tokens).length}, groups: ${tokenGroups.join(', ')}) with its value and meaning.`,
  `- [primal-tokens.css](${SITE}/primal/primal-tokens.css) and [primal.css](${SITE}/primal/primal.css): the tokens and the core styles, as the site loads them.`,
  '',
  '## Optional',
  '',
  `- [Everything in one file](${SITE}/llms-full.txt): every page above, in this order.`,
  `- [Source on GitHub](${REPO}): the packages, the showcase and the starter app.`,
  `- [Fork guide](${REPO}/blob/main/docs/fork.md): make Primal the base of your own design system.`,
  `- [Changelog](${REPO}/blob/main/CHANGELOG.md)`,
  '',
  `${notice}`,
  '',
].join('\n');
writeFileSync(join(out, 'llms.txt'), llms);

// Every listed twin linked from llms.txt: the index is complete or the build fails.
for (const p of listed) if (!llms.includes(p.markdownUrl)) fail(`llms.txt does not link ${p.markdownUrl}.`);

const order = [
  pages[0],
  byPath.get('/start'),
  byPath.get('/'),
  ...NAV.filter((s) => s.title !== 'Start').flatMap(inSection),
  ...listed.filter((p) => p.contract),
];
const missing = listed.filter((p) => !order.includes(p));
if (missing.length) fail(`llms-full.txt leaves out ${missing.map((p) => p.canonical).join(', ')}.`);
const full = [`# ${NAME}: everything`, '', `> ${software.description}`, '', `Every page of ${SITE}, as markdown, in reading order. The index is ${SITE}/llms.txt.`, '', notice, '', ...order.flatMap((p) => ['', '---', '', `Source: ${p.canonical}`, '', p.body, '']), '---', '', notice, ''].join('\n');
writeFileSync(join(out, 'llms-full.txt'), full);

const lastmod = (p) => (p.dates?.dateModified ?? new Date().toISOString()).slice(0, 10);
writeFileSync(
  join(out, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${listed.map((p) => `  <url><loc>${p.canonical}</loc><lastmod>${lastmod(p)}</lastmod></url>`).join('\n')}\n</urlset>\n`,
);
writeFileSync(
  join(out, 'robots.txt'),
  `# ${NAME}: public and meant to be read, by people, search engines, crawlers and AI tools alike.
# Every page is static HTML, and every page has a markdown twin at its address plus .md.
User-agent: *
Allow: /

Sitemap: ${SITE}/sitemap.xml

# The index for language models (https://llmstxt.org): ${SITE}/llms.txt
# Everything in one file: ${SITE}/llms-full.txt
`,
);

// The tokens as data, beside the contracts the site already serves.
writeFileSync(join(out, 'primal/primal-tokens.json'), JSON.stringify(tokens, null, 2) + '\n');

console.log(
  `site-postbuild: ${pages.length} pages with heads and markdown twins (${pages.filter((p) => p.contract).length} from contracts) · ` +
    `sitemap ${listed.length} urls · llms-full.txt ${full.split(/\s+/).length} words`,
);
