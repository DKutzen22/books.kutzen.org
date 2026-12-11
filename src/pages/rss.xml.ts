import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { getCollection } from 'astro:content';
import { resolveBookMeta } from '../utils/bookMeta';

export async function GET(context: APIContext) {
  // Only published, finished books are syndicated to RSS.
  const books = await getCollection('books', ({ data }) => data.publish && data.status === 'finished');

  const sorted = books.sort((a, b) => {
    const dateA = (a.data.dateFinished ?? a.data.dateStarted ?? new Date(0)).getTime();
    const dateB = (b.data.dateFinished ?? b.data.dateStarted ?? new Date(0)).getTime();
    return dateB - dateA;
  });

  return rss({
    title: 'shelf.kutzen.org — Finished Book Reviews',
    description: 'Reviews, highlights, and evergreen notes on finished books.',
    site: context.site!,
    items: sorted.map((book) => {
      const { title, author } = resolveBookMeta(book);
      // Omit pubDate when undated so aggregators don't treat old books as newly published each build.
      const pubDate = book.data.dateFinished ?? book.data.dateStarted;
      const description =
        book.data.tldr?.trim() || `Reading notes and review for ${title} by ${author}.`;

      return {
        title: `${title} — ${author}`,
        ...(pubDate ? { pubDate } : {}),
        description,
        link: `/books/${book.id}/`,
        categories: book.data.tags,
      };
    }),
    customData: '<language>en-us</language>',
  });
}
