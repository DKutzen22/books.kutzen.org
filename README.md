# books.kutzen.org

Personal bookshelf, reading log, and evergreen book notes built with **Astro** and **MDX**, themed to match [kutzen.org](https://kutzen.org).

## Local Development & Preview

```bash
npm install
npm run dev
```

Open `http://localhost:4321` in your browser to preview with hot reload.

To preview the production static build locally:

```bash
npm run check
npm run build
npm run preview
```

## Adding Books

Create a `.md` or `.mdx` file in `src/content/books/` (see `templates/obsidian-book-template.md` for an Obsidian-compatible template). Frontmatter is validated by `src/content.config.ts`:

- `title`, `author`, `status` (`reading` | `finished` | `want-to-read` | `abandoned`)
- `rating` (`1`–`5`), `favorite` (`true` | `false`), `growth` (`seedling` | `budding` | `evergreen`)
- `dateStarted`, `dateFinished`, `tldr`, `cover`, `coverColor`, `tags`, `publisher`, `year`, `pages`, `isbn`

Finished books are automatically included in `/rss.xml` and `sitemap-index.xml`.

## Deployment

Pushing to `main` triggers `.github/workflows/deploy.yml` to typecheck, build `dist/`, and deploy to Cloudflare Pages (`books-kutzen-org`). Configure these repository secrets in GitHub:

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`
