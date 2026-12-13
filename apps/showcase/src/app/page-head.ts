import { DOCUMENT, EnvironmentProviders, PLATFORM_ID, inject, makeEnvironmentProviders, provideEnvironmentInitializer } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { NavigationEnd, Router } from '@angular/router';
import { filter, skip } from 'rxjs';

/** One page's head, as scripts/site-postbuild.mjs writes it into the page and into page-heads.json. */
interface Head {
  title: string;
  description: string;
  canonical: string;
  markdown: string;
  robots?: string;
  ld: object;
}

/**
 * The page head on in-app moves.
 *
 * Every page's head (description, canonical address, social tags, markdown twin, structured data) is written
 * into its static HTML at build time by scripts/site-postbuild.mjs, which is what search engines
 * and AI tools read. Moving between pages in the browser keeps the first page's head, so this
 * reads the same heads from page-heads.json and puts the new page's in place. One source: the
 * build writes both; nothing here decides what a page says.
 */
export function providePageHead(): EnvironmentProviders {
  return makeEnvironmentProviders([
    provideEnvironmentInitializer(() => {
      if (!isPlatformBrowser(inject(PLATFORM_ID))) return;
      const doc = inject(DOCUMENT);
      const router = inject(Router);
      let heads: Promise<Record<string, Head>> | null = null;
      const load = () =>
        (heads ??= fetch(new URL('page-heads.json', doc.baseURI))
          .then((r): Promise<Record<string, Head>> | Record<string, Head> => (r.ok ? r.json() : {}))
          .catch((): Record<string, Head> => ({})));

      const element = <T extends HTMLElement>(selector: string, make: () => T): T => {
        let el = doc.head.querySelector<T>(selector);
        if (!el) {
          el = make();
          doc.head.append(el);
        }
        return el;
      };
      const meta = (name: string) => element(`meta[name="${name}"]`, () => Object.assign(doc.createElement('meta'), { name }));
      const property = (name: string) =>
        element(`meta[property="${name}"]`, () => {
          const m = doc.createElement('meta');
          m.setAttribute('property', name);
          return m;
        });
      const link = (rel: string, type?: string) =>
        element(type ? `link[rel="${rel}"][type="${type}"]` : `link[rel="${rel}"]`, () => {
          const l = doc.createElement('link');
          l.rel = rel;
          if (type) l.type = type;
          return l;
        });

      router.events
        .pipe(
          filter((e): e is NavigationEnd => e instanceof NavigationEnd),
          // The first page arrived with its own head in its HTML.
          skip(1),
        )
        .subscribe(async (e) => {
          const path = new URL(e.urlAfterRedirects, 'http://primal').pathname;
          const head = (await load())[path];
          if (!head || router.url !== e.urlAfterRedirects) return;
          meta('description').content = head.description;
          if (head.robots) meta('robots').content = head.robots;
          else doc.head.querySelector('meta[name="robots"]')?.remove();
          link('canonical').href = head.canonical;
          property('og:title').content = head.title;
          property('og:description').content = head.description;
          property('og:url').content = head.canonical;
          link('alternate', 'text/markdown').href = head.markdown;
          const ld = element('script#ld-page', () => Object.assign(doc.createElement('script'), { id: 'ld-page', type: 'application/ld+json' }));
          ld.textContent = JSON.stringify(head.ld).replace(/</g, '\\u003c');
        });
    }),
  ]);
}
