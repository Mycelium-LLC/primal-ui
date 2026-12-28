<p align="center">
  <a href="https://primal.myceliumllc.dev"><img src="https://primal.myceliumllc.dev/brand/primal-mark.png?v=2" width="96" height="96" alt="Mycelium Primal"></a>
</p>

<h1 align="center">@myceliumllc/primal-css</h1>

<p align="center">The CSS of Mycelium Primal: a reset and a classless base so every native HTML element reads right, layout and component classes, and Google Sans bundled. Works on any page, with or without a framework.</p>

<p align="center">
  <a href="https://primal.myceliumllc.dev">Site</a> ·
  <a href="https://primal.myceliumllc.dev/showcase/">Showcase</a> ·
  <a href="https://primal.myceliumllc.dev/showcase/contracts/catalog">Contracts</a> ·
  <a href="https://github.com/Mycelium-LLC/primal-ui">GitHub</a> ·
  <a href="https://github.com/Mycelium-LLC/primal-ui/blob/main/CHANGELOG.md">Changelog</a>
</p>

## Install

```bash
npm install @myceliumllc/primal-css
```

It brings the tokens with it. With pnpm, add `@myceliumllc/primal-tokens` too, so your page can link to its file.

## In 30 seconds

```html
<link rel="stylesheet" href="node_modules/@myceliumllc/primal-tokens/primal-tokens.css" />
<link rel="stylesheet" href="node_modules/@myceliumllc/primal-css/src/primal.css" />

<main class="pr-container">
  <h1>Hello</h1>
  <p>Plain HTML already reads right: type, spacing, links, lists, tables, forms.</p>
  <button class="pr-button-primary">Save Changes</button>
</main>
```

Light and dark follow the person's system, and right to left follows `dir="rtl"`. Every element, class and the markup to copy are in the [showcase](https://primal.myceliumllc.dev/showcase/). Never edit Primal's CSS: change the tokens in your own file, loaded after it.

The package also has `src/mycelium-badge.css`, the footer badge of Mycelium's own products. `primal.css` doesn't load it, and your app doesn't need it.

## The Primal packages

| Package | What it is |
|---|---|
| [`@myceliumllc/primal-tokens`](https://github.com/Mycelium-LLC/primal-ui/tree/main/packages/tokens) | The design tokens: CSS custom properties and JSON, light and dark |
| [`@myceliumllc/primal-css`](https://github.com/Mycelium-LLC/primal-ui/tree/main/packages/css) | Classless CSS: plain HTML reads right, plus layout and component classes |
| [`@myceliumllc/primal-angular`](https://github.com/Mycelium-LLC/primal-ui/tree/main/packages/angular) | The Angular 22+ adapter |
| [`@myceliumllc/primal-contracts`](https://github.com/Mycelium-LLC/primal-ui/tree/main/packages/contracts) | Every component's contract as JSON, and a checker for your own |

All four share one version. Mycelium Primal is an open-source design system by [Mycelium](https://myceliumllc.dev), built from first principles: use it as it is, or [fork it](https://github.com/Mycelium-LLC/primal-ui/blob/main/docs/fork.md) into your own.

## License

MIT. The Google Sans font files in `src/fonts` are under the SIL Open Font License 1.1 (`src/fonts/OFL.txt`).
