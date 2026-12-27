# Publishing Primal to npm

**TL;DR:** A release tag publishes the four packages to npmjs through npm Trusted Publishing (GitHub's OIDC token, no npm token stored). npm can only trust a publisher for a package that already exists, so each package's first version is staged by hand and approved on npmjs.com, and then its trusted publisher is set.

The packages belong to the npm organisation `myceliumllc`, which owns the `@myceliumllc` scope. Its owner is the npm user `nikothetsy`, who approves with a security key.

## Once: the first version of each package

From a clone at the commit to publish, signed in to npm as `nikothetsy`. Staging needs npm 11.15 or later and no security key; approving does.

```bash
git clone https://github.com/Mycelium-LLC/primal-ui.git && cd primal-ui
git checkout x.y.z           # the release tag, or the merge commit it will go on
nvm use                      # Node 24, from .nvmrc
npm ci
npm run build                # also builds dist/primal-angular
npm login
for p in packages/tokens packages/css packages/contracts dist/primal-angular; do
  (cd "$p" && npm stage publish --access public)
done
```

Then approve the four on npmjs.com under **Staged Packages**, in that order: tokens, css, contracts, angular. Until then npm shows each as an empty `0.0.0-stage`.

This first version has no provenance, since it isn't published from CI. Every later version has it.

The release that first said Primal is on npm was approved there before its tag was pushed, so the site never said it early. The Publish run skips a version that's already on npm.

## Once: each package's trusted publisher

Set these just before the next release's tag. npm drops a new trusted publisher that hasn't published anything within 2 days, and a tag whose version is already on npm publishes nothing.

For each of the four packages:

```bash
npm trust github @myceliumllc/primal-tokens --file publish.yml --repo Mycelium-LLC/primal-ui --allow-publish
```

Or on npmjs.com, on the package's **Settings** page, under **Trusted Publisher**, choose **GitHub Actions** and enter:

| Field | Value |
|---|---|
| Organization or user | `Mycelium-LLC` |
| Repository | `primal-ui` |
| Workflow filename | `publish.yml` |
| Environment name | leave empty |
| Allowed actions | tick `npm publish` |

npm doesn't check these when it saves them, so compare them by eye.

The packages: `@myceliumllc/primal-tokens`, `@myceliumllc/primal-css`, `@myceliumllc/primal-contracts`, `@myceliumllc/primal-angular`.

Then, on the same page under **Publishing access**, choose **Require two-factor authentication and disallow tokens**: from then on only the workflow, or a person with two-factor authentication, can publish.

## Every release after that

Push the tag `x.y.z` on main's merge commit (the release chain does). `.github/workflows/publish.yml` checks that the tag is the packages' version, runs the checks, builds, and publishes each package that isn't at that version yet, with provenance. It needs npm 11.5.1 or later, which it installs. A package not on npm yet is skipped with a notice, and a version already there is skipped, so a run can be repeated safely from Actions → Publish → Run workflow, on the tag.
