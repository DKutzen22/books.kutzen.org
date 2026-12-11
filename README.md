# books.kutzen.org

> A static personal bookshelf, reading log, and digital-garden library built with **Astro** and **MDX**, styled to match [kutzen.org](https://kutzen.org).

---

## Overview

`books.kutzen.org` turns a folder of Markdown/MDX book notes into a fast, zero-framework static site. It pairs an editorial bookshelf layout with build-time ISBN enrichment so adding a book requires minimal manual entry.

### How It Works

- **Content-First Library (`src/content/books/`):** Each book is a `.md` or `.mdx` file validated by Zod in `src/content.config.ts`. Books are organized into *Currently Reading*, *Favorites*, and a *Full Shelf* auto-sorted by rating and date, with optional `series` / `seriesNumber` tracking and in-series navigation.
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

- **Node.js** `22+` (see `.nvmrc`) and **npm**

### Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Fetch any missing ISBN covers/metadata & start the dev server
npm run dev
```

Open `http://localhost:4321` in your browser. Both `npm run dev` (`predev`) and `npm run build` (`prebuild`) automatically run `fetch-covers` and `fetch-metadata` before starting Astro.

### Build & Preview Production

```bash
# Typecheck Astro components and content schemas
npm run check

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
| `npm run format-books` | Normalize YAML field order, missing keys, and inline comments across all books |
| `npm run check-frontmatter` | Verify all book files match the canonical YAML order and comments |
| `npm run check` | Run frontmatter checks, `astro check` diagnostics, and schema validation |
| `npm run build` | Run `prebuild` fetchers and build static site to `dist/` |
| `npm run preview` | Serve `dist/` locally to verify the production build |

---

## Adding a Book

Create a `.md` or `.mdx` file in `src/content/books/` (use `templates/obsidian-book-template.md` for Obsidian). Series books follow the `series-slug_book-slug.md` naming convention and can set `series` and `seriesNumber` (supports decimals like `2.5`) to display series labels and previous/next series links.

At minimum, set `publish: true` and provide **either** an `isbn` (and let `predev`/`prebuild` fetch title, author, publisher, year, pages, and cover) **or** both `title` and `author` (books with `publish: false` are kept as unpublished drafts). Run `npm run format-books` to populate any omitted canonical fields and inline comments automatically:

```yaml
---
isbn: "9780593135204"
publish: true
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

> **ISBN Caching:** Covers are saved to `public/covers/<isbn>.jpg` (with a 30-day negative cache in `public/covers/.not-found.json`) and metadata to `src/data/isbn-metadata.json`. You can commit updated cache files to git or let CI cache them via `actions/cache`.

---

## Project Structure

```text
.
├── .github/workflows/deploy.yml   # Automated Cloudflare Pages CI/CD
├── public/                        # Favicons, brand logos, cached covers/
├── scripts/
│   ├── fetch-covers.mjs           # Waterfall ISBN cover downloader
│   ├── fetch-metadata.mjs         # Waterfall ISBN metadata cacher
│   └── format-frontmatter.mjs     # Canonical YAML field & comment formatter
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

Pull requests and pushes to `main` run `.github/workflows/deploy.yml`, which restores the ISBN cache (`actions/cache`), fetches any missing covers/metadata, runs `npm run check` + `astro build`, and (on `main`) deploys `dist/` to Cloudflare Pages (`books-kutzen-org`).

### Cloudflare Pages Setup
1. Create a Cloudflare Pages project named `books-kutzen-org` (and attach your custom domain, e.g., `books.kutzen.org`, under **Custom domains**).
2. Add these GitHub repository secrets:
   - `CLOUDFLARE_API_TOKEN` (with **Cloudflare Pages: Edit** permission)
   - `CLOUDFLARE_ACCOUNT_ID`
3. If forking for your own domain, update `site` in `astro.config.mjs`, `User-Agent` in `scripts/lib/frontmatter.mjs`, and header/footer links in `src/layouts/BaseLayout.astro`.
