# .folio: Mycelium Primal's plan, as Folio loads it

| File | What it is |
|---|---|
| [`prd.json`](prd.json) | The baseline, **0.0.0**: the seed (a README only, 2026-10-20). It declares the nine chapters and holds no requirements, because nothing is built yet. |
| [`ledger.json`](ledger.json) | **The authored plan.** Every release from 0.1.0 to 1.0.0: what it adds, its goal, what Niko sees, its items, rollout and when it's done; plus Niko's decisions (`decisions`) and the questions only he can answer (`questionsForNiko`). |
| [`check-ledger.mjs`](check-ledger.mjs) | Checks the ledger against the PRD (`--fold <version>` prints the requirements at a release). Copied from Fenn. |

## The model

This is the same model Fenn, Meeny and Kyara use. The PRD at release N is the baseline plus every ledger release up to N:
`add` opens a requirement or feature, `change` rewords one, `retire` closes one, and nothing is ever deleted.
Addresses are `primal/<feature>/<requirement>`. Statements never name a screen, store or file.

| Release | Name | State (2026-10-20) |
|---|---|---|
| 0.0.0 | The seed (the baseline) | main @ ab3d82fe, README only |
| 0.1.0 | A base you can make your own (the shell with every page, tokens, themes, both directions) | shipped 2026-10-20 (#1 → 4d0284f, tag 0.1.0) |
| 0.2.0 | Plain HTML reads right (every native element accounted for) | shipped 2026-10-20 (#2 → afc5b00, tag 0.2.0) |
| 0.3.0 | Fields that never leave you guessing (forms) | shipped 2026-11-03 in 0.9.0 (#7 → 7075e36, tag 0.9.0) |
| 0.4.0 | Magma by default (Mycelium's Magma, ink and white; the primary's states and scale) | shipped 2026-11-03 in 0.9.0 (#7 → 7075e36, tag 0.9.0) |
| 0.5.0 | Every action answers (actions, feedback, the behaviour model) | shipped 2026-11-03 in 0.9.0 (#7 → 7075e36, tag 0.9.0) |
| 0.6.0 | You always know where you are (navigation, top layers, focus) | shipped 2026-11-03 in 0.9.0 (#7 → 7075e36, tag 0.9.0) |
| 0.7.0 | Things look like what they are (content, information, layout, first cells) | shipped 2026-11-03 in 0.9.0 (#7 → 7075e36, tag 0.9.0) |
| 0.8.0 | Whole places to work in (reference surfaces) | shipped 2026-11-03 in 0.9.0 (#7 → 7075e36, tag 0.9.0) |
| 0.9.0 | Every element keeps its promise (the contract catalog) | shipped 2026-11-03 in 0.9.0 (#7 → 7075e36, tag 0.9.0) |
| 1.0.0 | Open to everyone (open source, published packages, the acceptance test) | shipped 2026-11-14 (#9 → 1e17565, tag 1.0.0), live at primal.myceliumllc.dev; npm waits on Niko |
| 1.0.1 | On npm (full metadata, a README with the mark per package, Trusted Publishing) | shipped 2026-11-15 (#11 → c955b35, tag 1.0.1); npm after the first manual publish |
| 1.1.0 | Readable without a browser (prerendered pages, a head and a markdown twin each, llms.txt, sitemap, a real 404) | shipped 2026-12-13 (#13 → f36873b, tag 1.1.0), live at primal.myceliumllc.dev |
| 1.1.1 | Says how to get it today (npm is coming; build from a clone until then) | shipped 2026-12-26 (#15 → 3e315af, tag 1.1.1), live at primal.myceliumllc.dev |
| 1.2.0 | Right the first time (every part to a written standard, exact values and docs in the packages, Hebrew words) | shipped 2026-12-26 (#16 → 2f96089, tag 1.2.0), live at primal.myceliumllc.dev |
| 1.3.0 | Whole pages to copy (sign-in, settings, list and detail, working as they stand) | shipped 2026-12-26 (#17 → 4d429b6, tag 1.3.0), live at primal.myceliumllc.dev |
| 1.3.1 | The pages to copy, tightened (QA's notes on 1.3.0) | shipped 2026-12-26 (#18 → ee1c3ca) |
| 1.4.0 | Ask before acting (an agent's step approved by a person, and a work list) | shipped 2026-12-26 (#19 → 1710cec) |
| 1.4.1 | On npm (`@myceliumllc/primal-*`) | shipped 2026-12-27 (#20 → 3667429) |
| 1.5.0 | It says why (a button that can't be pressed yet answers with the reason) | shipped 2026-12-27 (#21 → 31b23d4) |
| 1.6.0 | The build checks it (an app's build stops when a button can be disabled and doesn't say why) | shipped 2026-12-28 (#22 → 5beaec2) |
| 1.6.1 | The check commands name their package | shipped 2026-12-28 (#23 → 43968df) |
| 1.7.0 | The open term (a value two sides settle inside its sentence) | shipped 2026-12-28 (#24 → 9a0f9cb) |
| 1.8.0 | A Mycelium product (the footer badge for Mycelium's products, and Primal's new icon) | shipped 2026-12-28 (#25 → 6ccdeb2) |
| 1.9.0 | Signature and seal (sign by hand or by typing; a stamp on what can't change any more) | in QA 2026-12-29 |

## Checking

```bash
node .folio/check-ledger.mjs              # exit 1 on any problem
node .folio/check-ledger.mjs --fold 0.1.0 # the requirements at a release
```

Niko approved the plan on 2026-10-20. It isn't loaded into Folio yet; it gets loaded with HQ's `folio-prd-to-vault.mjs` and
`folio-ledger-to-vault.mjs`, the same scripts Fenn's `.folio/README.md` describes.
