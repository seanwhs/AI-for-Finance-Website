# AI for Finance Mastery — Website

The interactive learning hub for the **AI for Finance Mastery** suite: read both books and all
tutorial parts online, download the typeset PDFs, play **Alpha Runner** (a React Three Fiber
market simulator that makes the RL loop tangible), and manage a personal content library
(books, docs, comics, videos, stories) persisted in IndexedDB with JSON manifest export/import.

> Draft Edition. Educational material — not investment advice.

## Quick start

```bash
cd website
npm ci          # deterministic install from the committed package-lock.json
npm run dev     # http://localhost:5173/
```

## Production build & local verification

```bash
# Build with the subpath that GitHub Pages will use (replace RepoName):
VITE_BASE=/RepoName/ npm run build
npx serve dist -s
# open http://localhost:3000/RepoName/
```

The build's `postbuild` step copies `dist/index.html` → `dist/404.html`, so deep routes
(e.g. `/RepoName/books/main/ch05`) work on GitHub Pages via the SPA fallback.

## Deployment (GitHub Pages)

Push the repo — `.github/workflows/deploy-pages.yml` (at the repo root) will:

1. Auto-detect the app directory (`website/` in a monorepo, or the repo root if you copied
   `website/`'s contents into a standalone repository).
2. Run `npm ci` against the committed `package-lock.json` (npm cache enabled).
3. Build with `VITE_BASE: /${{ github.event.repository.name }}/`.
4. Ensure the `404.html` SPA fallback + `.nojekyll`, then publish `dist/` to Pages.

Enable **Settings → Pages → Source: GitHub Actions** once; everything else is automatic.

## Why the site works at any base path

- `vite.config.ts` uses `const base = process.env.VITE_BASE ?? "/";`
- The router is mounted as `<BrowserRouter basename={import.meta.env.BASE_URL}>`.
- Every asset/content URL goes through the `asset()` helper
  (`BASE_URL + path`) — no hardcoded absolute paths anywhere.
- `website/package-lock.json` is committed and synced with `package.json` (`npm ci` verified).

## Structure

```text
website/
├── package.json / package-lock.json
├── vite.config.ts            # base = process.env.VITE_BASE ?? "/"
├── index.html
├── public/
│   ├── favicon.svg
│   └── content/              # seeded, committed content
│       ├── books/            #   main-book.pdf, companion-workbook.pdf
│       ├── tutorials/        #   part-00 … part-05 markdown
│       ├── comics/           #   cartoons + book diagrams (PNG)
│       ├── stories/          #   short educational stories (markdown)
│       └── manifest.json     #   library manifest (export/import target)
└── src/
    ├── content/books/        # both books as structured JSON (bundled)
    ├── components/           # layout, search dialog, block renderer, ui/*
    ├── lib/                  # content loaders, storage (IndexedDB), markup
    └── pages/                # Home, Books/Reader, Tutorials/Reader, Game, Library, About
```

## Features

- **Learning hub** — full Main Book and Companion Workbook readers with chapter navigation,
  reading progress, interactive lab checklists (localStorage), collapsible answer keys.
- **Full tutorial series online** — markdown rendering with syntax highlighting and the
  per-part status banners.
- **PDF downloads** — both books' typeset PDFs are one click away everywhere.
- **Alpha Runner** — 3D game reinforcing the RL loop (state/action/reward, epsilon-greedy
  exploration, risk limits) with a post-run concept debrief.
- **Content library** — upload and categorize books/docs/comics/videos/stories; persisted in
  IndexedDB; export/import a JSON manifest to commit your collection back to the repo.
- **Search** — ⌘K / Ctrl+K full-text search across both books and all tutorial parts.

## Tech stack

React 19 · Vite · TypeScript · Tailwind CSS · shadcn/ui-style components (the `cn()` +
CSS-variables component pattern) · React Three Fiber + drei · React Router DOM v7.
