import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideClientHydration, withEventReplay } from '@angular/platform-browser';
import { PreloadAllModules, provideRouter, withComponentInputBinding, withPreloading } from '@angular/router';
import { providePrimalRouteScroll, withPrimalTransitions } from '@mycelium-llc/primal-angular';
import { routes } from './app.routes';
import { providePageHead } from './page-head';

export const appConfig: ApplicationConfig = {
  providers: [provideBrowserGlobalErrorListeners(), provideClientHydration(withEventReplay()), providePageHead(), provideRouter(routes, withPrimalTransitions(), withPreloading(PreloadAllModules), withComponentInputBinding()), providePrimalRouteScroll({ scroller: () => document.getElementById('main') })],
};
