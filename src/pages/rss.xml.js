import rss from '@astrojs/rss';
import { getCollection } from 'astro:content';
import { resolveBookMeta } from '../utils/bookMeta';

export async function GET(context) {
  const books = await getCollection('books', ({ data }) => data.publish && data.status === 'finished');

  const sorted = books.sort((a, b) => {
    const dateA = (a.data.dateFinished ?? a.data.dateStarted ?? new Date(0)).getTime();
    const dateB = (b.data.dateFinished ?? b.data.dateStarted ?? new Date(0)).getTime();
    return dateB - dateA;
  });

  return rss({
    title: 'books.kutzen.org — Finished Book Reviews',
    description: 'Reviews, highlights, and evergreen notes on finished books.',
    site: context.site,
    items: sorted.map((book) => {
      const { title, author } = resolveBookMeta(book);
      return {
        title: `${title} — ${author}`,
        pubDate: book.data.dateFinished ?? book.data.dateStarted ?? new Date(),
        description:
          book.data.tldr ??
          `Reading notes and review for ${title} by ${author}.`,
        link: `/${book.id}/`,
        categories: book.data.tags,
      };
    }),
    customData: '<language>en-us</language>',
  });
}
