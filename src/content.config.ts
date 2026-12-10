import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const books = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/books' }),
  schema: z
    .object({
      title: z.string().optional(),
      subtitle: z.string().optional(),
      author: z.string().optional(),
      status: z.enum(['reading', 'finished', 'want-to-read', 'abandoned']).default('finished'),
      rating: z.number().min(1).max(5).optional(),
      favorite: z.boolean().default(false),
      publish: z.boolean().default(false),
      growth: z.enum(['seedling', 'budding', 'evergreen']).default('seedling'),
      dateStarted: z.coerce.date().optional(),
      dateFinished: z.coerce.date().optional(),
      tldr: z.string().optional(),
      cover: z.string().optional(),
      coverColor: z.string().optional(),
      tags: z.array(z.string()).default([]),
      isbn: z.string().optional(),
      publisher: z.string().optional(),
      year: z.number().int().optional(),
      pages: z.number().int().optional(),
    })
    .refine((data) => Boolean(data.isbn?.trim() || (data.title?.trim() && data.author?.trim())), {
      message: 'Provide either an isbn or both title and author.',
    }),
});

export const collections = { books };
