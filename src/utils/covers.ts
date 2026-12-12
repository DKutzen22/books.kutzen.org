import fs from 'node:fs';
import path from 'node:path';

interface CoverCacheEntry {
  sourceUrl: string;
  localPath: string;
  updatedAt?: string;
}

let coverCache: Record<string, CoverCacheEntry> | null = null;

function getCoverCache(): Record<string, CoverCacheEntry> {
  if (coverCache) return coverCache;
  try {
    const indexPath = path.resolve(process.cwd(), 'src', 'data', 'cover-cache.json');
    coverCache = JSON.parse(fs.readFileSync(indexPath, 'utf8')) as Record<string, CoverCacheEntry>;
  } catch {
    coverCache = {};
  }
  return coverCache;
}

/**
 * Strip non-ISBN characters so filenames match `scripts/fetch-covers.mjs`.
 */
export function normalizeIsbn(isbn?: string): string {
  return isbn ? isbn.replace(/[^0-9X]/gi, '').toUpperCase() : '';
}

/**
 * Resolve a cover URL against `src/data/cover-cache.json` so cached external covers
 * are served from `public/covers/...` when up to date.
 */
export function resolveCachedCover(
  collection: 'books' | 'music' | 'shows',
  id: string,
  cover?: string
): string | undefined {
  const trimmedCover = cover?.trim();
  if (!trimmedCover) return undefined;

  const entry = getCoverCache()[`${collection}/${id}`];
  if (entry && entry.sourceUrl === trimmedCover && entry.localPath) {
    const diskPath = path.resolve(process.cwd(), 'public', entry.localPath.replace(/^\/+/, ''));
    if (fs.existsSync(diskPath)) {
      return entry.localPath;
    }
  }

  return trimmedCover;
}

/**
 * Resolve a book cover in priority order:
 * 1. Explicit `cover` frontmatter override (using cached local copy if available)
 * 2. Cached local ISBN cover in `public/covers/<isbn>.jpg`
 * 3. `undefined` (renders typographic cloth-bound fallback)
 */
export function resolveBookCover(cover?: string, isbn?: string, id?: string): string | undefined {
  const trimmedCover = cover?.trim();
  if (trimmedCover) {
    return id ? resolveCachedCover('books', id, trimmedCover) : trimmedCover;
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
