# books.kutzen.org

> A static personal bookshelf, reading log, and digital-garden library built with **Astro** and **MDX**, styled to match [kutzen.org](https://kutzen.org).

---

## Overview

`books.kutzen.org` turns a folder of Markdown/MDX book notes into a fast, zero-framework static site. It pairs an editorial bookshelf layout with build-time ISBN enrichment so adding a book requires minimal manual entry.

### How It Works

- **Content-First Library (`src/content/books/`):** Each book is a `.md` or `.mdx` file validated by Zod in `src/content.config.ts`. Books are organized into *Currently Reading*, *Favorites*, and a *Full Shelf* auto-sorted by rating and date.
- **Zero-Hotlink Cover & Metadata Pipeline (`scripts/`):**
  - `fetch-covers.mjs` scans every book's `isbn`, downloads covers at build time via a waterfall (**Google Books `zoom=0` → Open Library → Longitood → Google Books `zoom=1`**), and caches them locally in `public/covers/<isbn>.jpg`.
  - `fetch-metadata.mjs` fills in missing bibliographic fields (`title`, `subtitle`, `author`, `publisher`, `year`, `pages`) from `isbn` into `src/data/isbn-metadata.json`.
  - Any book without an image renders a clean, color-tinted cloth-bound cover.
- **Client-Side Shelf Filtering:** Filter the full shelf instantly by reading status, minimum rating, favorites, and topic tags with zero external dependencies.
- **Digital-Garden Maturity & Feeds:** Optional `growth` badges (`seedling` → `budding` → `evergreen`) track note maturity. Finished books are syndicated to `/rss.xml` alongside `sitemap-index.xml`.
- **Unified `kutzen.org` Theme:** Shares `kutzen.org`'s Flatly/Darkly light and dark palettes, typography (`Raleway`, `Nunito`, `Lato`, `IBM Plex Mono`), navbar, and footer.

---

## Running Locally

### Prerequisites

- **Node.js** `22+` (LTS) and **npm**

### Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Start the development server with hot reload
npm run dev
```

Open `http://localhost:4321` in your browser.

### Build & Preview Production

`npm run build` automatically runs `prebuild` (`fetch-covers` + `fetch-metadata`) before generating the static site in `dist/`:

```bash
# Typecheck Astro components and content schemas
npx astro check

# Fetch missing covers/metadata and build static output
npm run build

# Preview the production build locally
npm run preview
```

### Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start local dev server at `http://localhost:4321` |
| `npm run fetch-covers` | Download missing ISBN covers into `public/covers/` |
| `npm run fetch-metadata` | Cache missing ISBN metadata into `src/data/isbn-metadata.json` |
| `npm run check` | Run `astro check` diagnostics and schema validation |
| `npm run build` | Run `prebuild` fetchers and build static site to `dist/` |
| `npm run preview` | Serve `dist/` locally to verify the production build |

---

## Adding a Book

Create a `.md` or `.mdx` file in `src/content/books/` (use `templates/obsidian-book-template.md` for Obsidian). Series books follow the `series-slug_book-slug.md` naming convention.

At minimum, provide **either** an `isbn` (and let the build fetch title, author, publisher, year, pages, and cover) **or** both `title` and `author`:

```yaml
---
isbn: "9780593135204"
status: "finished"       # reading | finished | want-to-read | abandoned
rating: 5                # 1–5 (decimals like 4.5 supported)
favorite: true
growth: "evergreen"      # seedling | budding | evergreen
dateFinished: 2026-05-19
tldr: "A short one-sentence takeaway shown on the bookshelf card."
tags: ["sci-fi", "engineering"]
---

Your reading notes, quotes, and reflections go here.
```

---

## Project Structure

```text
.
├── .github/workflows/deploy.yml   # Automated Cloudflare Pages CI/CD
├── public/                        # Favicons, brand logos, cached covers/
├── scripts/
│   ├── fetch-covers.mjs           # Waterfall ISBN cover downloader
│   └── fetch-metadata.mjs         # Waterfall ISBN metadata cacher
├── src/
│   ├── components/                # BookCard, FilterBar, GrowthBadge
│   ├── content/books/             # Markdown/MDX book entries
│   ├── data/isbn-metadata.json    # Cached ISBN bibliographic metadata
│   ├── layouts/BaseLayout.astro   # Shared header, footer, theme toggle, SEO
│   ├── pages/                     # index.astro, [slug].astro, rss.xml.js
│   ├── styles/global.css          # Design tokens & prose typography
│   ├── utils/                     # Cover & metadata resolution helpers
│   └── content.config.ts          # Astro Content Layer Zod schema
├── templates/
│   └── obsidian-book-template.md  # Obsidian note template
└── astro.config.mjs               # Site URL & integrations (MDX, Sitemap)
```

---

## Deployment

Pushing to `main` triggers `.github/workflows/deploy.yml`, which runs `npm ci`, `npm run check`, `npm run build` (including ISBN cover and metadata fetching), and deploys `dist/` to Cloudflare Pages (`books-kutzen-org`).

Required GitHub repository secrets:
- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`
