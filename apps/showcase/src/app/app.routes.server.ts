import { RenderMode, ServerRoute } from '@angular/ssr';
import { CONTRACTS } from './pages/contracts/contracts';
import { SEED } from './pages/surfaces/reports';
import { AUTHENTICATION_MODES, SECTIONS } from './pages/surfaces/places';

/**
 * Every page of the showcase is prerendered to static HTML at build time, so a reader that runs
 * no JavaScript (most AI tools and crawlers) gets each page's full text from a plain fetch.
 * No server runs: Firebase Hosting serves the files.
 *
 * Addresses with a parameter list their values here, each from the source the page itself reads,
 * so a new contract gets its page with no change to this file.
 */
export const serverRoutes: ServerRoute[] = [
  { path: 'contracts/catalog/:id', renderMode: RenderMode.Prerender, getPrerenderParams: async () => CONTRACTS.map((c) => ({ id: c.id })) },
  { path: 'surfaces/authentication/:mode', renderMode: RenderMode.Prerender, getPrerenderParams: async () => AUTHENTICATION_MODES.map((m) => ({ mode: m.slug })) },
  { path: 'surfaces/settings/:section', renderMode: RenderMode.Prerender, getPrerenderParams: async () => SECTIONS.map((s) => ({ section: s.slug })) },
  { path: 'surfaces/list-detail/:slug', renderMode: RenderMode.Prerender, getPrerenderParams: async () => SEED.map((r) => ({ slug: r.slug })) },
  { path: '**', renderMode: RenderMode.Prerender },
];

