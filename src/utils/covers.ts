import fs from 'node:fs';
import path from 'node:path';

/**
 * Strip non-ISBN characters so filenames match `scripts/fetch-covers.mjs`.
 */
export function normalizeIsbn(isbn?: string): string {
  return isbn ? isbn.replace(/[^0-9X]/gi, '').toUpperCase() : '';
}

/**
 * Resolve a book cover in priority order:
 * 1. Explicit `cover` frontmatter override
 * 2. Cached local ISBN cover in `public/covers/<isbn>.jpg`
 * 3. `undefined` (renders typographic cloth-bound fallback)
 */
export function resolveBookCover(cover?: string, isbn?: string): string | undefined {
  const trimmedCover = cover?.trim();
  if (trimmedCover) {
    return trimmedCover;
  }

  const cleanIsbn = normalizeIsbn(isbn);
  if (!cleanIsbn) {
    return undefined;
  }

  const cachedPath = path.resolve(process.cwd(), 'public', 'covers', `${cleanIsbn}.jpg`);
  if (fs.existsSync(cachedPath)) {
    return `/covers/${cleanIsbn}.jpg`;
  }

  return undefined;
}
