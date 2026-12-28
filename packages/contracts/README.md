<p align="center">
  <a href="https://primal.myceliumllc.dev"><img src="https://primal.myceliumllc.dev/brand/primal-mark.png?v=2" width="96" height="96" alt="Mycelium Primal"></a>
</p>

<h1 align="center">@myceliumllc/primal-contracts</h1>

<p align="center">Every Mycelium Primal component's contract as framework-independent JSON: what it promises, its states, keys, accessibility, failures and the markup to copy. With the schema, and a checker for your own.</p>

<p align="center">
  <a href="https://primal.myceliumllc.dev">Site</a> ·
  <a href="https://primal.myceliumllc.dev/showcase/">Showcase</a> ·
  <a href="https://primal.myceliumllc.dev/showcase/contracts/catalog">Contracts</a> ·
  <a href="https://github.com/Mycelium-LLC/primal-ui">GitHub</a> ·
  <a href="https://github.com/Mycelium-LLC/primal-ui/blob/main/CHANGELOG.md">Changelog</a>
</p>

## Install

```bash
npm install --save-dev @myceliumllc/primal-contracts
```

## In 30 seconds

Test your Angular app's templates against the UX rules Primal's parts carry, before every build. With the package installed as above, add this to your `package.json`:

```json
"scripts": {
  "prebuild": "primal-ux-check src",
  "build": "ng build"
}
```

```
src/app/post.html:12:3  This button can be disabled, and nothing says why. Give a Primal button the reason instead: [unavailable]="photo() ? null : 'Add a photo first.'".  [disabled-says-why]
```

A broken rule stops the build. It uses your app's own `@angular/compiler` and `typescript`, and reads `.html` templates and the ones inside components. Where a rule doesn't fit, allow that one place in the line above, with the reason:

```html
<!-- primal-ok disabled-says-why: the first page has nothing before it -->
<button type="button" [disabled]="page() === 1">Previous</button>
```

One comment counts for the element right under it.

Leave out files that aren't Angular templates, such as emails, with `--skip`, in the same script: `"prebuild": "primal-ux-check src --skip src/emails"`. A template put together in code can't be read here; the check names each one and goes on.

To run the check by hand:

```bash
npx -p @myceliumllc/primal-contracts primal-ux-check src
```

The rules so far are about buttons and tabs that can be disabled. Each is in its part's contract, under `checks`. For missing labels and picture descriptions, use [angular-eslint's template rules](https://www.npmjs.com/package/@angular-eslint/eslint-plugin-template).

Check a folder of your own contracts against Primal's schema:

```bash
npx -p @myceliumllc/primal-contracts primal-contracts-check contracts/
```

Or straight from the clone, without installing:

```bash
node /path/to/primal-ui/packages/contracts/validate.mjs contracts/
```

The folder must hold contracts only: every `.json` in it is read as one, named for its `id`. Read Primal's own from code:

```js
import catalog from '@myceliumllc/primal-contracts/contracts.json' with { type: 'json' };
console.log(catalog.contracts.length); // every primitive, cell and surface

const status = catalog.contracts.find((c) => c.id === 'status');
console.log(status.api.attributes); // the exact values: data-state="positive", "warning", …
```

Each contract carries what you need to write the part without opening its source: the markup, every attribute's exact values (`api.attributes`), and every Angular input, output and option with its type and default (`api.reference`), read from the adapter itself.

`schema.json` is the shape a contract takes. Browse them all in the [contract catalog](https://primal.myceliumllc.dev/showcase/contracts/catalog).

## The Primal packages

| Package | What it is |
|---|---|
| [`@myceliumllc/primal-tokens`](https://github.com/Mycelium-LLC/primal-ui/tree/main/packages/tokens) | The design tokens: CSS custom properties and JSON, light and dark |
| [`@myceliumllc/primal-css`](https://github.com/Mycelium-LLC/primal-ui/tree/main/packages/css) | Classless CSS: plain HTML reads right, plus layout and component classes |
| [`@myceliumllc/primal-angular`](https://github.com/Mycelium-LLC/primal-ui/tree/main/packages/angular) | The Angular 22+ adapter |
| [`@myceliumllc/primal-contracts`](https://github.com/Mycelium-LLC/primal-ui/tree/main/packages/contracts) | Every component's contract as JSON, a UX check for your app, and a checker for your own contracts |

All four share one version. Mycelium Primal is an open-source design system by [Mycelium](https://myceliumllc.dev), built from first principles: use it as it is, or [fork it](https://github.com/Mycelium-LLC/primal-ui/blob/main/docs/fork.md) into your own.

## License

MIT
