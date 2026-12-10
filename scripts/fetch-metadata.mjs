import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const BOOKS_DIR = path.resolve(process.cwd(), 'src/content/books');
const CACHE_FILE = path.resolve(process.cwd(), 'src/data/isbn-metadata.json');
const CONCURRENCY = 6;
const TIMEOUT_MS = 10_000;
const HEADERS = { 'User-Agent': 'books.kutzen.org/1.0 (https://books.kutzen.org)' };

function parseFrontmatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return {};
  const fm = {};
  for (const line of match[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z0-9_]+):\s*(.*)$/);
    if (!kv) continue;
    const key = kv[1];
    let val = kv[2].trim();
    val = val.replace(/\s+#.*$/, '').trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    fm[key] = val;
  }
  return fm;
}

function normalizeIsbn(isbn) {
  return isbn ? isbn.replace(/[^0-9X]/gi, '').toUpperCase() : '';
}

function parseYear(raw) {
  if (!raw) return undefined;
  const m = String(raw).match(/\b(\d{4})\b/);
  return m ? Number(m[1]) : undefined;
}

async function fetchJson(url) {
  try {
    const res = await fetch(url, {
      headers: HEADERS,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

async function fetchFromGoogleBooks(isbn) {
  const data = await fetchJson(
    `https://www.googleapis.com/books/v1/volumes?q=isbn:${encodeURIComponent(isbn)}`
  );
  const info = data?.items?.[0]?.volumeInfo;
  if (!info?.title) return null;
  return {
    title: info.title,
    subtitle: info.subtitle || undefined,
    author: Array.isArray(info.authors) && info.authors.length > 0 ? info.authors.join(', ') : undefined,
    publisher: info.publisher || undefined,
    year: parseYear(info.publishedDate),
    pages: typeof info.pageCount === 'number' && info.pageCount > 0 ? info.pageCount : undefined,
  };
}

async function fetchFromOpenLibrary(isbn) {
  const key = `ISBN:${isbn}`;
  const data = await fetchJson(
    `https://openlibrary.org/api/books?bibkeys=${encodeURIComponent(key)}&format=json&jscmd=data`
  );
  const info = data?.[key];
  if (!info?.title) return null;
  return {
    title: info.title,
    subtitle: info.subtitle || undefined,
    author:
      Array.isArray(info.authors) && info.authors.length > 0
        ? info.authors.map((a) => a.name).filter(Boolean).join(', ')
        : undefined,
    publisher:
      Array.isArray(info.publishers) && info.publishers.length > 0
        ? info.publishers[0]?.name || undefined
        : undefined,
    year: parseYear(info.publish_date),
    pages:
      typeof info.number_of_pages === 'number' && info.number_of_pages > 0
        ? info.number_of_pages
        : undefined,
  };
}

async function fetchMetadataWaterfall(isbn) {
  const gb = await fetchFromGoogleBooks(isbn);
  const ol = !gb || !gb.author || !gb.publisher || !gb.pages ? await fetchFromOpenLibrary(isbn) : null;
  if (!gb && !ol) return null;

  return {
    title: gb?.title ?? ol?.title,
    subtitle: gb?.subtitle ?? ol?.subtitle,
    author: gb?.author ?? ol?.author,
    publisher: gb?.publisher ?? ol?.publisher,
    year: gb?.year ?? ol?.year,
    pages: gb?.pages ?? ol?.pages,
  };
}

async function runPool(items, worker) {
  let index = 0;
  async function next() {
    while (index < items.length) {
      const current = items[index++];
      await worker(current);
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, items.length) }, next));
}

async function main() {
  await mkdir(path.dirname(CACHE_FILE), { recursive: true });

  let cache = {};
  try {
    cache = JSON.parse(await readFile(CACHE_FILE, 'utf8'));
  } catch {
    cache = {};
  }

  let entries = [];
  try {
    entries = await readdir(BOOKS_DIR, { withFileTypes: true });
  } catch (err) {
    console.warn(`[fetch-metadata] Could not read ${BOOKS_DIR}:`, err.message);
    return;
  }

  const needed = new Map();
  for (const entry of entries) {
    if (!entry.isFile() || !/\.(md|mdx)$/i.test(entry.name)) continue;
    const content = await readFile(path.join(BOOKS_DIR, entry.name), 'utf8');
    const fm = parseFrontmatter(content);
    const isbn = normalizeIsbn(fm.isbn);
    if (!isbn) continue;

    const missingCore = !fm.title || !fm.author || !fm.publisher || !fm.year || !fm.pages;
    if (missingCore && !cache[isbn] && !needed.has(isbn)) {
      needed.set(isbn, entry.name);
    }
  }

  let fetched = 0;
  let notFound = 0;

  await runPool(Array.from(needed.entries()), async ([isbn, fileName]) => {
    const meta = await fetchMetadataWaterfall(isbn);
    if (meta?.title) {
      cache[isbn] = Object.fromEntries(
        Object.entries(meta).filter(([, v]) => v !== undefined)
      );
      fetched++;
      console.log(`[fetch-metadata] Cached metadata for ISBN ${isbn} (${fileName})`);
    } else {
      notFound++;
      console.warn(`[fetch-metadata] Warning: No metadata found for ISBN ${isbn} (${fileName})`);
    }
  });

  await writeFile(CACHE_FILE, JSON.stringify(cache, null, 2) + '\n', 'utf8');
  console.log(
    `[fetch-metadata] Done — fetched: ${fetched}, cached total: ${Object.keys(cache).length}, not found: ${notFound}`
  );
}

main().catch((err) => {
  console.warn('[fetch-metadata] Non-fatal error:', err);
});
