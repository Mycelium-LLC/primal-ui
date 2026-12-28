# The Mycelium badge

**TL;DR:** One line of HTML and one small CSS file put "A Mycelium product" at the end of a page, with Mycelium's mark, linking to myceliumllc.dev. It needs no framework, no script and no other part of Primal.

It is for products Mycelium makes, and no others. The code is MIT like the rest of Primal; the Mycelium name and mark are Mycelium's own. Nothing in Primal loads it by itself, so an app built on Primal never shows it by accident.

## Add it

1. Load `mycelium-badge.css`, one of these ways:
   - **With npm** (`npm install @myceliumllc/primal-css`), add `"node_modules/@myceliumllc/primal-css/src/mycelium-badge.css"` to `styles` in `angular.json`, or import `@myceliumllc/primal-css/src/mycelium-badge.css` where your bundler takes CSS.
   - **Without npm**, copy [the file](../packages/css/src/mycelium-badge.css) into your site and link to it. It loads nothing else.
2. Put the line in your footer. The same line works in an Angular template.

English:

```html
<a class="mycelium-badge" href="https://myceliumllc.dev">A Mycelium product</a>
```

Hebrew, which goes to Mycelium's Hebrew page:

```html
<a class="mycelium-badge" href="https://myceliumllc.dev/he" lang="he" dir="rtl">מבית Mycelium</a>
```

Use these words as they are, with no full stop. They live in your page, so a change of wording is a change to this one line.

## What it takes from your footer

- **The font, the size and the text colour.** The words are as readable as the rest of your footer, so check that its text meets 4.5:1.
- **The mark is Mycelium's red**, on light and on dark. On a coloured footer, add `data-mark="text"` and the mark takes the colour of the words.
- It is 44 pixels high, so a finger can press it. It opens in the same tab.

Your site's own link styles stay out of it, unless they are more specific than the badge's, as an Angular component's own styles can be. Then your link colour, weight or padding shows on it, and padding makes it taller. If that isn't what you want, leave `.mycelium-badge` out of that rule.

If your site sends a Content-Security-Policy, `img-src` has to allow `data:`. Without it the words show and the mark doesn't.
