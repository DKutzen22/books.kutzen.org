import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// Coerce blank/null YAML values (e.g., `year:` or `pages:`) to undefined so
// optional fields don't fail validation or coerce `null` dates to 1970-01-01.
const emptyToUndefined = <T extends z.ZodType>(schema: T) =>
  z.preprocess((val) => (val === null || val === '' ? undefined : val), schema);

const books = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/books' }),
  schema: z
    .object({
      // Either `isbn` (which auto-populates title/author via prebuild/predev)
      // or both `title` and `author` must be provided (enforced by `.refine` below).
      title: emptyToUndefined(z.string().optional()),
      subtitle: emptyToUndefined(z.string().optional()),
      author: emptyToUndefined(z.string().optional()),
      series: emptyToUndefined(z.string().optional()),
      seriesNumber: emptyToUndefined(z.number().optional()),
      status: z.enum(['reading', 'finished', 'want-to-read', 'abandoned']).default('finished'),
      rating: emptyToUndefined(z.number().min(1).max(5).optional()),
      favorite: z.boolean().default(false),
      publish: z.boolean().default(false),
      growth: z.enum(['seedling', 'budding', 'evergreen']).default('seedling'),
      dateStarted: emptyToUndefined(z.coerce.date().optional()),
      dateFinished: emptyToUndefined(z.coerce.date().optional()),
      tldr: emptyToUndefined(z.string().optional()),
      cover: emptyToUndefined(z.string().optional()),
      coverColor: emptyToUndefined(
        z
          .string()
          .regex(/^#[0-9a-fA-F]{3,8}$/, 'coverColor must be a hex color')
          .optional()
      ),
      tags: z.array(z.string()).default([]),
      isbn: emptyToUndefined(z.string().optional()),
      publisher: emptyToUndefined(z.string().optional()),
      year: emptyToUndefined(z.number().int().optional()),
      pages: emptyToUndefined(z.number().int().optional()),
    })
    .refine((data) => Boolean(data.isbn?.trim() || (data.title?.trim() && data.author?.trim())), {
      message: 'Provide either an isbn or both title and author.',
    }),
});

const shows = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/shows' }),
  schema: z.object({
    title: z.string(),
    studio: emptyToUndefined(z.string().optional()),
    episodes: emptyToUndefined(z.number().int().positive().optional()),
    year: emptyToUndefined(z.number().int().optional()),
    status: z.enum(['watching', 'completed', 'plan-to-watch', 'dropped']).default('completed'),
    rating: emptyToUndefined(z.number().min(1).max(5).optional()),
    favorite: z.boolean().default(false),
    publish: z.boolean().default(false),
    growth: z.enum(['seedling', 'budding', 'evergreen']).default('seedling'),
    dateStarted: emptyToUndefined(z.coerce.date().optional()),
    dateFinished: emptyToUndefined(z.coerce.date().optional()),
    tldr: emptyToUndefined(z.string().optional()),
    cover: emptyToUndefined(z.string().optional()),
    coverColor: emptyToUndefined(
      z
        .string()
        .regex(/^#[0-9a-fA-F]{3,8}$/, 'coverColor must be a hex color')
        .optional()
    ),
    tags: z.array(z.string()).default([]),
  }),
});

const music = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/music' }),
  schema: z.object({
    title: z.string(),
    artist: z.string(),
    album: emptyToUndefined(z.string().optional()),
    releaseType: z.enum(['album', 'ep', 'single', 'song', 'soundtrack', 'live']).default('album'),
    year: emptyToUndefined(z.number().int().optional()),
    status: z.enum(['listening', 'completed', 'want-to-listen']).default('completed'),
    rating: emptyToUndefined(z.number().min(1).max(5).optional()),
    favorite: z.boolean().default(false),
    publish: z.boolean().default(false),
    growth: z.enum(['seedling', 'budding', 'evergreen']).default('seedling'),
    dateListened: emptyToUndefined(z.coerce.date().optional()),
    tldr: emptyToUndefined(z.string().optional()),
    cover: emptyToUndefined(z.string().optional()),
    coverColor: emptyToUndefined(
      z
        .string()
        .regex(/^#[0-9a-fA-F]{3,8}$/, 'coverColor must be a hex color')
        .optional()
    ),
    tags: z.array(z.string()).default([]),
  }),
});

export const collections = { books, shows, music };
