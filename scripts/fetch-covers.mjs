import { access, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const BOOKS_DIR = path.resolve(process.cwd(), 'src/content/books');
const COVERS_DIR = path.resolve(process.cwd(), 'public/covers');
const MIN_BYTES = 5000;
const CONCURRENCY = 8;
const TIMEOUT_MS = 10_000;
const HEADERS = { 'User-Agent': 'books.kutzen.org/1.0 (https://books.kutzen.org)' };

async function fileExists(filePath) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

function extractIsbn(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return '';
  const isbnMatch = match[1].match(/^isbn:\s*["']?([^"'\r\n]+)["']?/m);
  if (!isbnMatch) return '';
  return isbnMatch[1].replace(/[^0-9X]/gi, '').toUpperCase();
}

async function fetchValidImage(url) {
  try {
    const res = await fetch(url, {
      headers: HEADERS,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') ?? '';
    if (contentType && !contentType.startsWith('image/')) return null;
    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.length <= MIN_BYTES) return null;
    return buffer;
  } catch {
    return null;
  }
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
  await mkdir(COVERS_DIR, { recursive: true });

  let entries;
  try {
    entries = await readdir(BOOKS_DIR, { withFileTypes: true });
  } catch (err) {
    console.warn(`[fetch-covers] Could not read ${BOOKS_DIR}:`, err.message);
    return;
  }

  const bookFiles = entries
    .filter((e) => e.isFile() && /\.(md|mdx)$/i.test(e.name))
    .map((e) => path.join(BOOKS_DIR, e.name));

  const isbnMap = new Map();
  for (const filePath of bookFiles) {
    const content = await readFile(filePath, 'utf8');
    const cleanIsbn = extractIsbn(content);
    if (cleanIsbn && !isbnMap.has(cleanIsbn)) {
      isbnMap.set(cleanIsbn, path.basename(filePath));
    }
  }

  let fetched = 0;
  let skipped = 0;
  let notFound = 0;

  const jobs = Array.from(isbnMap.entries());
  await runPool(jobs, async ([isbn, fileName]) => {
    const outPath = path.join(COVERS_DIR, `${isbn}.jpg`);
    if (await fileExists(outPath)) {
      skipped++;
      return;
    }

    const result = await fetchCoverWaterfall(isbn);
    if (result) {
      await writeFile(outPath, result.buffer);
      fetched++;
      console.log(`[fetch-covers] Fetched ${isbn}.jpg (${result.source}) for ${fileName}`);
    } else {
      notFound++;
      console.warn(`[fetch-covers] Warning: No cover found for ISBN ${isbn} (${fileName})`);
    }
  });

  console.log(
    `[fetch-covers] Done — fetched: ${fetched}, skipped: ${skipped}, not found: ${notFound} (unique ISBNs: ${jobs.length})`
  );
}

main().catch((err) => {
  console.warn('[fetch-covers] Non-fatal error:', err);
});
