# books.kutzen.org

Personal bookshelf, reading log, and evergreen book notes built with **Astro** and **MDX**, themed to match [kutzen.org](https://kutzen.org) (including light/dark mode support).

## Features

- **Bookshelf & Filtering:** Showcases *Currently Reading*, *Favorites*, and the *Full Shelf* with client-side filtering by status, minimum rating, favorites, and tags.
- **Book Covers:** Supports explicit `cover` paths/URLs, automatically implies Open Library covers from `isbn` when `cover` is omitted, and falls back to a cloth-bound typographic cover tinted with `coverColor`.
- **Digital-Garden Growth Stages:** Optional `growth` indicator (`seedling`, `budding`, `evergreen`) to track how developed each book's notes are.
- **Syndication:** Generates `/rss.xml` for finished books and `sitemap-index.xml`.

## Local Development & Preview

```bash
npm install
npm run dev
```

Open `http://localhost:4321` in your browser to preview with hot reload.

To typecheck and preview the production static build locally:

```bash
npx astro check
npm run build
npm run preview
```

## Adding Books

Create a `.md` or `.mdx` file in `src/content/books/` (see `templates/obsidian-book-template.md` for an Obsidian-compatible template). Frontmatter is validated by `src/content.config.ts`:

- **Required:** `title`, `author`
- **Reading status:** `status` (`reading` | `finished` | `want-to-read` | `abandoned`), `rating` (`1`–`5`), `favorite` (`true` | `false`), `growth` (`seedling` | `budding` | `evergreen`)
- **Dates & notes:** `dateStarted`, `dateFinished`, `tldr`, `tags`
- **Metadata & cover:** `cover`, `coverColor`, `isbn`, `publisher`, `year`, `pages`

## Deployment

Pushing to `main` triggers `.github/workflows/deploy.yml` to typecheck, build `dist/`, and deploy to Cloudflare Pages (`books-kutzen-org`). Configure these repository secrets in GitHub:

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`
