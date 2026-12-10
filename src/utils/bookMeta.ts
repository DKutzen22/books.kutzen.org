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
}

let cachedMap: Record<string, IsbnMetadata> | null = null;

function loadMetadataCache(): Record<string, IsbnMetadata> {
  if (cachedMap) return cachedMap;
  const cachePath = path.resolve(process.cwd(), 'src', 'data', 'isbn-metadata.json');
  try {
    cachedMap = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
  } catch {
    cachedMap = {};
  }
  return cachedMap ?? {};
}

/**
 * Resolve bibliographic metadata by merging frontmatter over cached ISBN data.
 */
export function resolveBookMeta(book: CollectionEntry<'books'>) {
  const data = book.data;
  const cleanIsbn = normalizeIsbn(data.isbn);
  const cached = cleanIsbn ? loadMetadataCache()[cleanIsbn] : undefined;

  return {
    title: data.title?.trim() || cached?.title || book.id,
    subtitle: data.subtitle?.trim() || cached?.subtitle || undefined,
    author: data.author?.trim() || cached?.author || 'Unknown Author',
    publisher: data.publisher?.trim() || cached?.publisher || undefined,
    year: data.year ?? cached?.year,
    pages: data.pages ?? cached?.pages,
  };
}
