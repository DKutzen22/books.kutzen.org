import { access, mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fetchWithRetry, parseFrontmatter, runPool } from './lib/frontmatter.mjs';

const CONTENT_ROOT = path.resolve(process.cwd(), 'src/content');
const PUBLIC_ROOT = path.resolve(process.cwd(), 'public');
const INDEX_PATH = path.resolve(process.cwd(), 'src/data/cover-cache.json');
const COLLECTIONS = ['books', 'music', 'shows'];

const CONCURRENCY = 6;
const MIN_BYTES = 1000;
const MIME_TO_EXT = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/avif': '.avif',
};

async function fileExists(filePath) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function safeUnlink(filePath) {
  try {
    await unlink(filePath);
  } catch {
    // Ignore missing files
  }
}

async function loadIndex() {
  try {
    const raw = await readFile(INDEX_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

async function collectEntries() {
  const entries = [];
  for (const collection of COLLECTIONS) {
    const dir = path.join(CONTENT_ROOT, collection);
    let files = [];
    try {
      files = await readdir(dir);
    } catch {
      continue;
    }

    for (const file of files.sort()) {
      if (!/\.(md|mdx)$/i.test(file)) continue;
      const id = file.replace(/\.(md|mdx)$/i, '');
      const content = await readFile(path.join(dir, file), 'utf8');
      const fm = parseFrontmatter(content);
      const cover = typeof fm.cover === 'string' ? fm.cover.trim() : '';
      if (!/^https?:\/\//i.test(cover)) continue;

      entries.push({
        key: `${collection}/${id}`,
        collection,
        id,
        sourceUrl: cover,
      });
    }
  }
  return entries;
}

async function downloadCover(url) {
  const res = await fetchWithRetry(url);
  if (!res?.ok) return null;

  const contentType = (res.headers.get('content-type') ?? '').toLowerCase().split(';')[0].trim();
  const ext = MIME_TO_EXT[contentType] ?? (contentType === '' ? '.jpg' : null);
  if (!ext) return null;

  const buffer = Buffer.from(await res.arrayBuffer());
  if (buffer.length < MIN_BYTES) return null;

  return { buffer, ext };
}

async function main() {
  const prevIndex = await loadIndex();
  const entries = await collectEntries();
  const activeKeys = new Set(entries.map((e) => e.key));
  const nextIndex = {};

  let cachedCount = 0;
  let downloadedCount = 0;
  let replacedCount = 0;
  let prunedCount = 0;
  let failedCount = 0;

  // Prune entries whose markdown file or external cover URL was removed
  for (const [key, record] of Object.entries(prevIndex)) {
    if (!activeKeys.has(key)) {
      if (record?.localPath) {
        await safeUnlink(path.join(PUBLIC_ROOT, record.localPath.replace(/^\/+/, '')));
      }
      prunedCount++;
    }
  }

  const toFetch = [];
  for (const entry of entries) {
    const prev = prevIndex[entry.key];
    const prevDiskPath = prev?.localPath
      ? path.join(PUBLIC_ROOT, prev.localPath.replace(/^\/+/, ''))
      : null;

    if (prev && prev.sourceUrl === entry.sourceUrl && prevDiskPath && (await fileExists(prevDiskPath))) {
      nextIndex[entry.key] = prev;
      cachedCount++;
    } else {
      toFetch.push({ entry, prev, prevDiskPath });
    }
  }

  await runPool(toFetch, CONCURRENCY, async ({ entry, prev, prevDiskPath }) => {
    const result = await downloadCover(entry.sourceUrl);
    if (!result) {
      console.warn(`[cache-covers] Failed to download ${entry.key} (${entry.sourceUrl})`);
      // Keep previous cached entry if available so the site doesn't lose a working fallback
      if (prev && prevDiskPath && (await fileExists(prevDiskPath))) {
        nextIndex[entry.key] = prev;
      }
      failedCount++;
      return;
    }

    const relPath = `covers/${entry.collection}/${entry.id}${result.ext}`;
    const diskPath = path.join(PUBLIC_ROOT, relPath);
    await mkdir(path.dirname(diskPath), { recursive: true });

    if (prevDiskPath && prevDiskPath !== diskPath) {
      await safeUnlink(prevDiskPath);
    }

    await writeFile(diskPath, result.buffer);
    nextIndex[entry.key] = {
      sourceUrl: entry.sourceUrl,
      localPath: `/${relPath}`,
      updatedAt: new Date().toISOString(),
    };

    if (prev) {
      replacedCount++;
      console.log(`[cache-covers] Replaced ${entry.key} -> /${relPath}`);
    } else {
      downloadedCount++;
    }
  });

  const sortedIndex = Object.fromEntries(
    Object.entries(nextIndex).sort(([a], [b]) => a.localeCompare(b))
  );
  await mkdir(path.dirname(INDEX_PATH), { recursive: true });
  await writeFile(INDEX_PATH, `${JSON.stringify(sortedIndex, null, 2)}\n`, 'utf8');

  console.log(
    `[cache-covers] Index ready (${Object.keys(sortedIndex).length} entries): ` +
      `${cachedCount} unchanged, ${downloadedCount} new, ${replacedCount} replaced, ` +
      `${prunedCount} pruned, ${failedCount} failed.`
  );
}

main().catch((err) => {
  console.error('[cache-covers] Fatal error:', err);
  process.exit(1);
});
