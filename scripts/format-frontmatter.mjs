import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const BOOKS_DIR = path.resolve(process.cwd(), 'src/content/books');

export const FIELD_ORDER = [
  'isbn',
  'title',
  'subtitle',
  'author',
  'series',
  'seriesNumber',
  'publish',
  'status',
  'rating',
  'favorite',
  'growth',
  'dateStarted',
  'dateFinished',
  'tldr',
  'tags',
  'cover',
  'coverColor',
  'publisher',
  'year',
  'pages',
];

const FIELD_COMMENTS = {
  isbn: 'Required if title/author are omitted; auto-implies cover, title, author, publisher, year, pages',
  title: 'Optional when isbn is set',
  subtitle: 'Optional',
  author: 'Optional when isbn is set',
  series: 'Optional series name',
  seriesNumber: 'Optional position in series (supports decimals like 2.5)',
  publish: 'Set to true when ready to display on the site',
  status: 'reading | finished | want-to-read | abandoned',
  rating: '1-5 (decimals like 4.5 supported)',
  favorite: 'true | false',
  growth: 'seedling | budding | evergreen',
  dateStarted: 'YYYY-MM-DD',
  dateFinished: 'YYYY-MM-DD',
  tldr: 'Short summary shown on the bookshelf card',
  tags: 'e.g. ["sci-fi", "engineering"]',
  cover: 'Optional: only needed to override the automatic ISBN cover',
  coverColor: 'Hex color for cloth fallback cover',
  publisher: 'Optional when isbn is set',
  year: 'Optional when isbn is set',
  pages: 'Optional when isbn is set',
};

const DEFAULT_VALUES = {
  publish: 'false',
  status: '"finished"',
  favorite: 'false',
  growth: '"seedling"',
  tags: '[]',
};

const ORDER_INDEX = new Map(FIELD_ORDER.map((key, idx) => [key, idx]));

function stripUnquotedComment(raw) {
  let quote = null;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (quote) {
      if (ch === quote && raw[i - 1] !== '\\') quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '#' && (i === 0 || /\s/.test(raw[i - 1]))) {
      return raw.slice(0, i).trim();
    }
  }
  return raw.trim();
}

function parseFrontmatterBlocks(rawFrontmatter) {
  const blocks = [];
  let current = null;

  for (const line of rawFrontmatter.split(/\r?\n/)) {
    const keyMatch = line.match(/^([A-Za-z0-9_]+):\s*(.*)$/);
    if (keyMatch) {
      if (current) blocks.push(current);
      current = {
        key: keyMatch[1],
        inlineVal: stripUnquotedComment(keyMatch[2]),
        extraLines: [],
      };
    } else if (current && line.trim()) {
      current.extraLines.push(line);
    }
  }
  if (current) blocks.push(current);
  return blocks;
}

function formatBlock(key, inlineVal, extraLines) {
  const comment = FIELD_COMMENTS[key];
  const val = inlineVal ?? DEFAULT_VALUES[key] ?? '';
  const head = val ? `${key}: ${val}` : `${key}:`;
  const firstLine = comment ? `${head} # ${comment}` : head;
  return extraLines?.length ? [firstLine, ...extraLines].join('\n') : firstLine;
}

function buildCanonicalFrontmatter(rawFrontmatter) {
  const blocks = parseFrontmatterBlocks(rawFrontmatter);
  const byKey = new Map();
  const customBlocks = [];

  for (const b of blocks) {
    if (ORDER_INDEX.has(b.key)) {
      byKey.set(b.key, b);
    } else {
      customBlocks.push(b);
    }
  }

  customBlocks.sort((a, b) => a.key.localeCompare(b.key));

  const lines = [];
  for (const key of FIELD_ORDER) {
    const existing = byKey.get(key);
    lines.push(formatBlock(key, existing?.inlineVal, existing?.extraLines));
  }
  for (const custom of customBlocks) {
    lines.push(formatBlock(custom.key, custom.inlineVal, custom.extraLines));
  }

  return lines.join('\n');
}

async function main() {
  const checkOnly = process.argv.includes('--check');
  const entries = await readdir(BOOKS_DIR, { withFileTypes: true });
  const files = entries
    .filter((e) => e.isFile() && /\.(md|mdx)$/i.test(e.name))
    .map((e) => e.name)
    .sort();

  const nonCanonical = [];
  let updated = 0;

  for (const name of files) {
    const filePath = path.join(BOOKS_DIR, name);
    const orig = await readFile(filePath, 'utf8');
    const match = orig.match(/^---\r?\n([\s\S]*?)\r?\n---(\r?\n?[\s\S]*)$/);
    if (!match) continue;

    const canonicalFm = buildCanonicalFrontmatter(match[1]);
    const rebuilt = `---\n${canonicalFm}\n---${match[2]}`;

    if (orig !== rebuilt) {
      if (checkOnly) {
        nonCanonical.push(name);
      } else {
        await writeFile(filePath, rebuilt, 'utf8');
        updated++;
      }
    }
  }

  if (checkOnly) {
    if (nonCanonical.length > 0) {
      console.error(
        `[frontmatter] ${nonCanonical.length} file(s) need frontmatter formatting (run \`npm run format-books\`):`
      );
      for (const name of nonCanonical.slice(0, 15)) {
        console.error(`  - ${name}`);
      }
      process.exit(1);
    }
    console.log(`[frontmatter] All ${files.length} book files follow canonical YAML order and comments.`);
  } else {
    console.log(`[frontmatter] Formatted ${updated}/${files.length} book files.`);
  }
}

main().catch((err) => {
  console.error('[frontmatter] Error:', err);
  process.exit(1);
});
