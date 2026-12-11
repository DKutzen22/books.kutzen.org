export const HEADERS = { 'User-Agent': 'books.kutzen.org/1.0 (https://books.kutzen.org)' };
export const TIMEOUT_MS = 10_000;
export const NEGATIVE_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export function normalizeIsbn(isbn) {
  return isbn ? String(isbn).replace(/[^0-9X]/gi, '').toUpperCase() : '';
}

/**
 * Strip an unquoted `# comment` from a YAML scalar line while preserving `#` inside quotes.
 */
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

/**
 * Parse top-level scalar keys from YAML frontmatter without external dependencies.
 */
export function parseFrontmatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return {};

  const fm = {};
  for (const line of match[1].split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const kv = line.match(/^([A-Za-z0-9_]+):\s*(.*)$/);
    if (!kv) continue;
    const key = kv[1];
    let val = stripUnquotedComment(kv[2]);
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    fm[key] = val;
  }
  return fm;
}

export function isFreshNegativeCache(isoTimestamp) {
  if (!isoTimestamp) return false;
  const ts = Date.parse(isoTimestamp);
  return Number.isFinite(ts) && Date.now() - ts < NEGATIVE_CACHE_TTL_MS;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Fetch with exponential backoff + jitter on 429 and 5xx responses.
 */
export async function fetchWithRetry(url, maxRetries = 2) {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: HEADERS,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });

      if (res.status === 429 || (res.status >= 500 && res.status < 600)) {
        if (attempt < maxRetries) {
          const retryAfter = Number(res.headers.get('retry-after'));
          const baseMs = Number.isFinite(retryAfter) && retryAfter > 0
            ? retryAfter * 1000
            : 600 * 2 ** attempt;
          const jitter = Math.floor(Math.random() * 250);
          await sleep(baseMs + jitter);
          continue;
        }
        console.warn(`[fetch] HTTP ${res.status} (exhausted retries) for ${url}`);
        return null;
      }

      return res;
    } catch {
      if (attempt < maxRetries) {
        await sleep(400 * 2 ** attempt);
        continue;
      }
      return null;
    }
  }
  return null;
}

export async function fetchJson(url) {
  const res = await fetchWithRetry(url);
  if (!res?.ok) return null;
  try {
    return await res.json();
  } catch {
    return null;
  }
}

export async function runPool(items, concurrency, worker) {
  let index = 0;
  async function next() {
    while (index < items.length) {
      const current = items[index++];
      await worker(current);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, next)
  );
}
