import fs from 'node:fs';
import path from 'node:path';
import type { CollectionEntry } from 'astro:content';
import { normalizeIsbn } from './covers';

export interface IsbnMetadata {
  title?: string;
  subtitle?: string;
  author?: string;
  publisher?: string;
  year?: number;
  pages?: number;
  _notFoundAt?: string;
}

export const STATUS_LABELS: Record<string, string> = {
  reading: 'Currently Reading',
  finished: 'Finished',
  'want-to-read': 'Want to Read',
  abandoned: 'Abandoned',
};

let prodCache: Record<string, IsbnMetadata> | null = null;
const warnedMissing = new Set<string>();

function loadMetadataCache(): Record<string, IsbnMetadata> {
  // In dev mode, re-read on each call so `npm run fetch-metadata` updates appear without restarting.
  if (!import.meta.env.DEV && prodCache) return prodCache;
  const cachePath = path.resolve(process.cwd(), 'src', 'data', 'isbn-metadata.json');
  try {
    const parsed = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
    if (!import.meta.env.DEV) prodCache = parsed;
    return parsed;
  } catch {
    return {};
  }
}

/**
 * Resolve bibliographic metadata by merging frontmatter over cached ISBN data.
 */
export function resolveBookMeta(book: CollectionEntry<'books'>) {
  const data = book.data;
  const cleanIsbn = normalizeIsbn(data.isbn);
  const rawCached = cleanIsbn ? loadMetadataCache()[cleanIsbn] : undefined;
  const cached = rawCached?.title ? rawCached : undefined;

  const title = data.title?.trim() || cached?.title || book.id;
  const author = data.author?.trim() || cached?.author || 'Unknown Author';

  if ((!data.title?.trim() || !data.author?.trim()) && !cached && !warnedMissing.has(book.id)) {
    warnedMissing.add(book.id);
    console.warn(
      `[bookMeta] Book "${book.id}" is missing title/author and has no cached ISBN metadata; run \`npm run fetch-metadata\`.`
    );
  }

  return {
    title,
    subtitle: data.subtitle?.trim() || cached?.subtitle || undefined,
    author,
    publisher: data.publisher?.trim() || cached?.publisher || undefined,
    year: data.year ?? cached?.year,
    pages: data.pages ?? cached?.pages,
  };
}

/**
 * Sort books by rating descending, then most recent date descending, then title alphabetically.
 */
export function sortBooksByRating(
  a: CollectionEntry<'books'>,
  b: CollectionEntry<'books'>
): number {
  const ratingA = a.data.rating ?? 0;
  const ratingB = b.data.rating ?? 0;
  if (ratingB !== ratingA) return ratingB - ratingA;

  const dateA = (a.data.dateFinished ?? a.data.dateStarted ?? new Date(0)).getTime();
  const dateB = (b.data.dateFinished ?? b.data.dateStarted ?? new Date(0)).getTime();
  if (dateB !== dateA) return dateB - dateA;

  return resolveBookMeta(a).title.localeCompare(resolveBookMeta(b).title);
}
