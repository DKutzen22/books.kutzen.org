import { access, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  fetchJson,
  fetchWithRetry,
  isFreshNegativeCache,
  normalizeIsbn,
  parseFrontmatter,
  runPool,
} from './lib/frontmatter.mjs';

const BOOKS_DIR = path.resolve(process.cwd(), 'src/content/books');
const COVERS_DIR = path.resolve(process.cwd(), 'public/covers');
const NOT_FOUND_CACHE = path.join(COVERS_DIR, '.not-found.json');

// Reject 1x1 tracking pixels and "image not available" placeholder GIFs.
const MIN_BYTES = 5000;
const CONCURRENCY = 4;
const ALLOWED_MIME_PREFIXES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

async function fileExists(filePath) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function fetchValidImage(url) {
  const res = await fetchWithRetry(url);
  if (!res?.ok) return null;

  const contentType = (res.headers.get('content-type') ?? '').toLowerCase().split(';')[0].trim();
  if (contentType && !ALLOWED_MIME_PREFIXES.includes(contentType)) return null;

  const buffer = Buffer.from(await res.arrayBuffer());
  if (buffer.length <= MIN_BYTES) return null;
  return buffer;
}

async function fetchFromOpenLibrary(isbn) {
  const url = `https://covers.openlibrary.org/b/isbn/${encodeURIComponent(isbn)}-L.jpg?default=false`;
  return fetchValidImage(url);
}

async function getGoogleBooksUrls(isbn) {
  const data = await fetchJson(
    `https://www.googleapis.com/books/v1/volumes?q=isbn:${encodeURIComponent(isbn)}`
  );
  const thumb = data?.items?.[0]?.volumeInfo?.imageLinks?.thumbnail;
  if (!thumb) return null;

  const zoom1Url = thumb
    .replace(/^http:\/\//i, 'https://')
    .replace(/&edge=curl/gi, '');
  // Request zoom=0 for the uncropped high-res cover; zoom=1 is kept as a last-resort fallback.
  const zoom0Url = zoom1Url.replace(/zoom=1/gi, 'zoom=0');
  return { zoom0Url, zoom1Url };
}

async function fetchFromLongitood(isbn) {
  const data = await fetchJson(
    `https://bookcover.longitood.com/bookcover?isbn=${encodeURIComponent(isbn)}`
  );
  if (!data?.url) return null;
  return fetchValidImage(data.url);
}

async function fetchCoverWaterfall(isbn) {
  const gbUrls = await getGoogleBooksUrls(isbn);

  if (gbUrls?.zoom0Url) {
    const buf = await fetchValidImage(gbUrls.zoom0Url);
    if (buf) return { buffer: buf, source: 'Google Books (zoom=0)' };
  }

  const olBuf = await fetchFromOpenLibrary(isbn);
  if (olBuf) return { buffer: olBuf, source: 'Open Library' };

  const longitoodBuf = await fetchFromLongitood(isbn);
  if (longitoodBuf) return { buffer: longitoodBuf, source: 'Longitood' };

  if (gbUrls?.zoom1Url && gbUrls.zoom1Url !== gbUrls.zoom0Url) {
    const buf = await fetchValidImage(gbUrls.zoom1Url);
    if (buf) return { buffer: buf, source: 'Google Books (zoom=1 fallback)' };
  }

  return null;
}

async function main() {
  await mkdir(COVERS_DIR, { recursive: true });

  let negativeCache = {};
  try {
    negativeCache = JSON.parse(await readFile(NOT_FOUND_CACHE, 'utf8'));
  } catch {
    negativeCache = {};
  }

  let entries;
  try {
    entries = await readdir(BOOKS_DIR, { withFileTypes: true });
  } catch (err) {
    console.warn(`[fetch-covers] Could not read ${BOOKS_DIR}:`, err.message);
    return;
  }

  const isbnMap = new Map();
  for (const entry of entries) {
    if (!entry.isFile() || !/\.(md|mdx)$/i.test(entry.name)) continue;
    const content = await readFile(path.join(BOOKS_DIR, entry.name), 'utf8');
    const fm = parseFrontmatter(content);
    if (fm.publish === 'false') continue;

    const cleanIsbn = normalizeIsbn(fm.isbn);
    if (cleanIsbn && !isbnMap.has(cleanIsbn)) {
      isbnMap.set(cleanIsbn, entry.name);
    }
  }

  let fetched = 0;
  let skipped = 0;
  let notFound = 0;
  let negativeDirty = false;

  const jobs = Array.from(isbnMap.entries());
  await runPool(jobs, CONCURRENCY, async ([isbn, fileName]) => {
    const outPath = path.join(COVERS_DIR, `${isbn}.jpg`);
    if (await fileExists(outPath)) {
      if (negativeCache[isbn]) {
        delete negativeCache[isbn];
        negativeDirty = true;
      }
      skipped++;
      return;
    }

    if (isFreshNegativeCache(negativeCache[isbn])) {
      skipped++;
      return;
    }

    const result = await fetchCoverWaterfall(isbn);
    if (result) {
      await writeFile(outPath, result.buffer);
      if (negativeCache[isbn]) {
        delete negativeCache[isbn];
        negativeDirty = true;
      }
      fetched++;
      console.log(`[fetch-covers] Fetched ${isbn}.jpg (${result.source}) for ${fileName}`);
    } else {
      negativeCache[isbn] = new Date().toISOString();
      negativeDirty = true;
      notFound++;
      console.warn(`[fetch-covers] Warning: No cover found for ISBN ${isbn} (${fileName})`);
    }
  });

  if (negativeDirty) {
    await writeFile(NOT_FOUND_CACHE, JSON.stringify(negativeCache, null, 2) + '\n', 'utf8');
  }

  console.log(
    `[fetch-covers] Done — fetched: ${fetched}, skipped: ${skipped}, not found: ${notFound} (unique ISBNs: ${jobs.length})`
  );
}

main().catch((err) => {
  console.warn('[fetch-covers] Non-fatal error:', err);
});
