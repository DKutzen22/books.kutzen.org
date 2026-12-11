import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { resolveBookMeta } from '../utils/bookMeta';

export const GET: APIRoute = async () => {
  const [books, shows, music] = await Promise.all([
    getCollection('books', ({ data }) => data.publish),
    getCollection('shows', ({ data }) => data.publish),
    getCollection('music', ({ data }) => data.publish),
  ]);

  const items = [
    ...books.map((b) => {
      const { title, author } = resolveBookMeta(b);
      return {
        kind: 'Book',
        title,
        subtitle: author,
        href: `/books/${b.id}/`,
        tags: b.data.tags,
      };
    }),
    ...shows.map((s) => ({
      kind: 'Show',
      title: s.data.title,
      subtitle: s.data.studio ?? '',
      href: `/shows/${s.id}/`,
      tags: s.data.tags,
    })),
    ...music.map((m) => ({
      kind: 'Music',
      title: m.data.title,
      subtitle: m.data.artist,
      href: `/music/${m.id}/`,
      tags: m.data.tags,
    })),
  ];

  return new Response(JSON.stringify(items), {
    headers: { 'Content-Type': 'application/json' },
  });
};
