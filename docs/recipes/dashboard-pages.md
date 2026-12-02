# Publish the dashboard to GitHub Pages

The dashboard is one static build. The same files that `npx playblocks dashboard` serves locally can be published to GitHub Pages from CI.

1. In the repository settings, set **Pages → Build and deployment → Source** to **GitHub Actions**.
2. Add this workflow as `.github/workflows/dashboard.yml`. It runs the tests, builds the dashboard from the run records, and publishes it.

```yaml
name: Dashboard
on:
  workflow_dispatch:
  push:
    branches: [main]
permissions:
  contents: read
  pages: write
  id-token: write
concurrency:
  group: pages
  cancel-in-progress: true
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npx playblocks test || true   # records are written even when tests fail
      - run: npx playblocks dashboard build --out site
      - uses: actions/upload-pages-artifact@v3
        with:
          path: site
  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - id: deployment
        uses: actions/deploy-pages@v4
```

To keep history across runs, store `playblocks-results/` somewhere durable (an artifact, a branch, or shared storage) and restore it before `dashboard build`.

A local dashboard can read the published index too: open `http://127.0.0.1:4173/?src=https://<owner>.github.io/<repo>/index.db`. GitHub Pages allows cross-origin reads, so rows from both indexes appear together.

Records are already masked, so the published index holds no secrets in clear text. Review what your tests record (entity ids, logs) before publishing a dashboard of a private project on a public site.
