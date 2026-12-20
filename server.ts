import express from 'express';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const MAX_REDIRECTS = 5;
const MAX_BYTES = 2 * 1024 * 1024;
const USER_AGENT =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HarshOS/1.0 Safari/537.36';

interface BrowseBlock {
  type: 'h1' | 'h2' | 'h3' | 'p' | 'li' | 'code' | 'blockquote' | 'img';
  text?: string;
  src?: string;
  alt?: string;
}

interface BrowseLink {
  label: string;
  url: string;
}

interface SearchResult {
  title: string;
  url: string;
  snippet: string;
  source: string;
}

function isBlockedIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

function isBlockedIpv6(ip: string): boolean {
  const norm = ip.toLowerCase();
  if (norm === '::' || norm === '::1') return true;
  if (norm.startsWith('fc') || norm.startsWith('fd')) return true;
  if (norm.startsWith('fe80:')) return true;
  if (norm.startsWith('::ffff:')) {
    return isBlockedIpv4(norm.slice(7));
  }
  return false;
}

async function validatePublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL format');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http and https URLs are supported');
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!hostname || hostname === 'localhost' || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    throw new Error('Address is not reachable from the internet browser');
  }

  const ipType = net.isIP(hostname);
  if (ipType === 4 && isBlockedIpv4(hostname)) {
    throw new Error('Private or local network addresses are blocked');
  }
  if (ipType === 6 && isBlockedIpv6(hostname)) {
    throw new Error('Private or local network addresses are blocked');
  }

  if (ipType === 0) {
    try {
      const addresses = await dns.lookup(hostname, { all: true });
      if (addresses.length === 0) throw new Error('Host could not be resolved');
      for (const addr of addresses) {
        if (addr.family === 4 && isBlockedIpv4(addr.address)) {
          throw new Error('Private or local network addresses are blocked');
        }
        if (addr.family === 6 && isBlockedIpv6(addr.address)) {
          throw new Error('Private or local network addresses are blocked');
        }
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('blocked')) throw err;
      throw new Error(`Could not resolve host: ${hostname}`);
    }
  }

  return parsed;
}

async function safeFetch(rawUrl: string): Promise<{ finalUrl: string; contentType: string; text: string }> {
  let currentUrl = rawUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const validated = await validatePublicUrl(currentUrl);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);

    try {
      const res = await fetch(validated.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'text/html,application/xhtml+xml,text/plain,application/json;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      });

      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location');
        if (!loc) throw new Error(`Redirect (${res.status}) missing Location header`);
        currentUrl = new URL(loc, validated).toString();
        continue;
      }

      if (!res.ok) {
        throw new Error(`Remote server returned HTTP ${res.status} ${res.statusText}`);
      }

      const contentType = res.headers.get('content-type') || 'text/html';
      const arrayBuf = await res.arrayBuffer();
      const slice = arrayBuf.byteLength > MAX_BYTES ? arrayBuf.slice(0, MAX_BYTES) : arrayBuf;
      const text = new TextDecoder('utf-8', { fatal: false }).decode(slice);
      return { finalUrl: validated.toString(), contentType, text };
    } finally {
      clearTimeout(timeout);
    }
  }

  throw new Error('Too many redirects');
}

function decodeEntities(str: string): string {
  return str
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return Number.isFinite(n) && n > 0 && n < 0x10ffff ? String.fromCodePoint(n) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const n = parseInt(hex, 16);
      return Number.isFinite(n) && n > 0 && n < 0x10ffff ? String.fromCodePoint(n) : '';
    });
}

function stripTags(html: string): string {
  return decodeEntities(html.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function resolveHttpUrl(raw: string, base: string): string | null {
  try {
    const resolved = new URL(raw, base);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return null;
    return resolved.toString();
  } catch {
    return null;
  }
}

function extractReadablePage(html: string, baseUrl: string) {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? stripTags(titleMatch[1]) : new URL(baseUrl).hostname;

  const descMatch =
    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i) ||
    html.match(/<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i) ||
    html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']*)["']/i);
  const description = descMatch ? decodeEntities(descMatch[1]).trim() : '';

  // Remove non-content tags before extracting structured blocks
  const cleaned = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, '')
    .replace(/<svg[\s\S]*?<\/svg>/gi, '')
    .replace(/<nav[\s\S]*?<\/nav>/gi, '')
    .replace(/<footer[\s\S]*?<\/footer>/gi, '');

  const blocks: BrowseBlock[] = [];
  const tokenRegex = /<(h1|h2|h3|p|li|pre|blockquote)\b[^>]*>([\s\S]*?)<\/\1>|<img\b[^>]*>/gi;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(cleaned)) !== null && blocks.length < 180) {
    if (match[1]) {
      const tag = match[1].toLowerCase();
      const text = stripTags(match[2]);
      if (!text || text.length < 2) continue;
      if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'p' || tag === 'li' || tag === 'blockquote') {
        if (blocks.length > 0 && blocks[blocks.length - 1].text === text) continue;
        blocks.push({ type: tag, text: text.slice(0, 2000) });
      } else if (tag === 'pre') {
        blocks.push({ type: 'code', text: decodeEntities(match[2].replace(/<[^>]+>/g, '')).trim().slice(0, 3000) });
      }
    } else {
      const imgTag = match[0];
      const srcMatch = imgTag.match(/\ssrc=["']([^"']+)["']/i);
      const altMatch = imgTag.match(/\salt=["']([^"']*)["']/i);
      if (srcMatch) {
        const resolved = resolveHttpUrl(decodeEntities(srcMatch[1]), baseUrl);
        if (resolved && !/spacer|pixel|tracking|icon|\.svg/i.test(resolved)) {
          blocks.push({
            type: 'img',
            src: resolved,
            alt: altMatch ? decodeEntities(altMatch[1]).trim() : '',
          });
        }
      }
    }
  }

  // Extract top unique links for navigation inside HarshOS Browser
  const links: BrowseLink[] = [];
  const seenUrls = new Set<string>();
  const linkRegex = /<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  while ((match = linkRegex.exec(cleaned)) !== null && links.length < 40) {
    const label = stripTags(match[2]);
    if (!label || label.length < 2 || label.length > 90) continue;
    const resolved = resolveHttpUrl(decodeEntities(match[1]), baseUrl);
    if (!resolved || seenUrls.has(resolved)) continue;
    seenUrls.add(resolved);
    links.push({ label, url: resolved });
  }

  return { title, description, blocks, links };
}

async function runWebSearch(query: string): Promise<SearchResult[]> {
  const results: SearchResult[] = [];

  // Primary: DuckDuckGo HTML endpoint
  try {
    const ddgUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
    const { text } = await safeFetch(ddgUrl);
    const resultRegex = /<a[^>]+class=["'][^"']*result__a[^"']*["'][^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    const snippetRegex = /<a[^>]+class=["'][^"']*result__snippet[^"']*["'][^>]*>([\s\S]*?)<\/a>|<div[^>]+class=["'][^"']*result__snippet[^"']*["'][^>]*>([\s\S]*?)<\/div>/gi;

    const anchors: Array<{ url: string; title: string }> = [];
    let m: RegExpExecArray | null;
    while ((m = resultRegex.exec(text)) !== null && anchors.length < 12) {
      let rawHref = decodeEntities(m[1]);
      if (rawHref.startsWith('//')) rawHref = 'https:' + rawHref;
      try {
        const u = new URL(rawHref);
        const uddg = u.searchParams.get('uddg');
        if (uddg) rawHref = uddg;
      } catch {
        // leave as-is
      }
      const valid = resolveHttpUrl(rawHref, 'https://duckduckgo.com');
      const title = stripTags(m[2]);
      if (valid && title) anchors.push({ url: valid, title });
    }

    const snippets: string[] = [];
    while ((m = snippetRegex.exec(text)) !== null && snippets.length < 12) {
      snippets.push(stripTags(m[1] || m[2] || ''));
    }

    for (let i = 0; i < anchors.length; i++) {
      results.push({
        title: anchors[i].title,
        url: anchors[i].url,
        snippet: snippets[i] || '',
        source: new URL(anchors[i].url).hostname,
      });
    }
  } catch {
    // Fall through to Wikipedia API
  }

  // Fallback / enrichment: Wikipedia API (reliable JSON search)
  if (results.length < 3) {
    try {
      const wikiUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&srlimit=8`;
      const { text } = await safeFetch(wikiUrl);
      const data = JSON.parse(text) as {
        query?: { search?: Array<{ title: string; snippet: string }> };
      };
      for (const item of data.query?.search || []) {
        const url = `https://en.wikipedia.org/wiki/${encodeURIComponent(item.title.replace(/\s+/g, '_'))}`;
        results.push({
          title: item.title,
          url,
          snippet: stripTags(item.snippet || ''),
          source: 'en.wikipedia.org',
        });
      }
    } catch {
      // ignore fallback error
    }
  }

  return results;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, os: 'HarshOS', uptime: Math.round(process.uptime()) });
  });

  app.get('/api/resume-pdf', (_req, res) => {
    const rel = path.join('assets', 'aistudio', 'Harsh_Vishwakarma_Cyber_Security_20_12_2026_496befb8.pdf');
    const candidates = [path.resolve(__dirname, 'dist', rel), path.resolve(__dirname, 'public', rel)];
    const filePath = candidates.find((p) => fs.existsSync(p));
    if (!filePath) {
      res.status(404).json({ error: 'Resume PDF not found' });
      return;
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="Harsh_Vishwakarma_Cyber_Security.pdf"');
    res.sendFile(filePath);
  });

  app.get('/api/search', async (req, res) => {
    const q = String(req.query.q || '').trim();
    if (!q) {
      res.status(400).json({ error: 'Search query is required' });
      return;
    }
    try {
      const results = await runWebSearch(q.slice(0, 200));
      res.json({ query: q, results });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Search request failed',
        results: [],
      });
    }
  });

  app.get('/api/browse', async (req, res) => {
    const rawUrl = String(req.query.url || '').trim();
    if (!rawUrl) {
      res.status(400).json({ error: 'URL is required' });
      return;
    }
    try {
      const { finalUrl, contentType, text } = await safeFetch(rawUrl);
      if (contentType.includes('application/json')) {
        let pretty = text;
        try {
          pretty = JSON.stringify(JSON.parse(text), null, 2);
        } catch {
          // leave text as-is
        }
        res.json({
          url: finalUrl,
          hostname: new URL(finalUrl).hostname,
          title: finalUrl,
          description: 'JSON response',
          contentType,
          blocks: [{ type: 'code', text: pretty.slice(0, 12000) }],
          links: [],
        });
        return;
      }

      if (contentType.includes('text/plain')) {
        res.json({
          url: finalUrl,
          hostname: new URL(finalUrl).hostname,
          title: finalUrl,
          description: 'Plain text document',
          contentType,
          blocks: [{ type: 'code', text: text.slice(0, 12000) }],
          links: [],
        });
        return;
      }

      const extracted = extractReadablePage(text, finalUrl);
      res.json({
        url: finalUrl,
        hostname: new URL(finalUrl).hostname,
        contentType,
        ...extracted,
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Failed to load web page',
      });
    }
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found' });
  });

  const isProd = process.env.NODE_ENV === 'production' || process.argv.includes('--prod');
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtml = path.join(distDir, 'index.html');
    if (!fs.existsSync(indexHtml)) {
      console.error(`Missing production build at ${indexHtml}. Run "npm run build" first.`);
      process.exit(1);
    }
    app.use(express.static(distDir, { maxAge: '1d' }));
    app.get(/.*/, (_req, res) => {
      res.sendFile(indexHtml);
    });
  }

  const server = app.listen(PORT, HOST, () => {
    console.log(`HarshOS server (${isProd ? 'production' : 'development'}) listening on http://${HOST}:${PORT}`);
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}, shutting down HarshOS server...`);
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer();
