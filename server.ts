import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_SPOT_IDS = new Set(['6156748', '6156749', '6156750']);

interface ResolvedVastAd {
  mediaUrl: string;
  mediaType: string;
  adTitle: string;
  clickThrough: string;
  durationSeconds: number;
  skipOffsetSeconds: number;
  impressions: string[];
  clickTrackings: string[];
  trackingEvents: Record<string, string[]>;
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function stripCdata(raw: string): string {
  const cleaned = raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  return decodeXmlEntities(cleaned);
}

function extractTagContents(xml: string, tagName: string): string[] {
  const regex = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'gi');
  const results: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(xml)) !== null) {
    const val = stripCdata(match[1]);
    if (val) results.push(val);
  }
  return results;
}

function parseHmsToSeconds(hms: string | undefined): number {
  if (!hms) return 0;
  const trimmed = hms.trim();
  if (trimmed.endsWith('%')) return 0;
  const parts = trimmed.split(':').map(Number);
  if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  if (parts.length === 2 && parts.every((n) => Number.isFinite(n))) {
    return parts[0] * 60 + parts[1];
  }
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : 0;
}

function extractTrackingEvents(xml: string, target: Record<string, string[]>) {
  const regex = /<Tracking\b[^>]*\bevent=["']([^"']+)["'][^>]*>([\s\S]*?)<\/Tracking>/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(xml)) !== null) {
    const eventName = match[1].trim();
    const url = stripCdata(match[2]);
    if (!url || !eventName) continue;
    if (!target[eventName]) target[eventName] = [];
    target[eventName].push(url);
  }
}

function extractBestMediaFile(xml: string): { url: string; type: string } | null {
  const regex = /<MediaFile\b([^>]*)>([\s\S]*?)<\/MediaFile>/gi;
  const candidates: Array<{ url: string; type: string; width: number }> = [];
  let match: RegExpExecArray | null;

  while ((match = regex.exec(xml)) !== null) {
    const attrs = match[1];
    const url = stripCdata(match[2]);
    if (!url || !url.startsWith('http')) continue;

    const typeMatch = attrs.match(/\btype=["']([^"']+)["']/i);
    const widthMatch = attrs.match(/\bwidth=["'](\d+)["']/i);
    const type = (typeMatch?.[1] || 'video/mp4').toLowerCase();
    const width = Number(widthMatch?.[1] || '0');

    if (type.includes('mp4') || type.includes('webm') || url.includes('.mp4') || url.includes('.webm')) {
      candidates.push({ url, type, width });
    }
  }

  if (candidates.length === 0) return null;
  // Prefer mp4 with reasonable HD resolution (720-1280px)
  candidates.sort((a, b) => {
    const aMp4 = a.type.includes('mp4') ? 1 : 0;
    const bMp4 = b.type.includes('mp4') ? 1 : 0;
    if (aMp4 !== bMp4) return bMp4 - aMp4;
    return b.width - a.width;
  });

  return { url: candidates[0].url, type: candidates[0].type };
}

async function resolveVastChain(
  initialUrl: string,
  userAgent: string,
  clientIp: string
): Promise<ResolvedVastAd | null> {
  const impressions: string[] = [];
  const clickTrackings: string[] = [];
  const trackingEvents: Record<string, string[]> = {};
  let currentUrl = initialUrl;

  for (let hop = 0; hop < 5; hop++) {
    if (!currentUrl || !currentUrl.startsWith('https://')) break;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);

    let xml = '';
    try {
      const headers: Record<string, string> = {
        Accept: 'application/xml, text/xml, */*',
      };
      if (userAgent) headers['User-Agent'] = userAgent;
      if (clientIp) headers['X-Forwarded-For'] = clientIp;

      const res = await fetch(currentUrl, {
        headers,
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) break;
      xml = await res.text();
    } catch {
      clearTimeout(timer);
      break;
    }

    if (!xml || !xml.includes('<VAST')) break;

    impressions.push(...extractTagContents(xml, 'Impression'));
    clickTrackings.push(...extractTagContents(xml, 'ClickTracking'));
    extractTrackingEvents(xml, trackingEvents);

    // Check if there is another Wrapper hop
    const wrapperTagUris = extractTagContents(xml, 'VASTAdTagURI');
    if (wrapperTagUris.length > 0 && wrapperTagUris[0].startsWith('http')) {
      currentUrl = wrapperTagUris[0];
      continue;
    }

    // Reached InLine ad
    const media = extractBestMediaFile(xml);
    if (!media) break;

    const adTitles = extractTagContents(xml, 'AdTitle');
    const clickThroughs = extractTagContents(xml, 'ClickThrough');
    const durations = extractTagContents(xml, 'Duration');
    const linearSkipMatch = xml.match(/<Linear\b[^>]*\bskipoffset=["']([^"']+)["']/i);

    const durationSeconds = parseHmsToSeconds(durations[0]) || 22;
    const rawSkip = parseHmsToSeconds(linearSkipMatch?.[1]);
    // Enforce 20-25s skip window (22s default) overriding short 5s advertiser tags
    const skipOffsetSeconds = rawSkip >= 20 && rawSkip <= 25 ? rawSkip : 22;

    return {
      mediaUrl: media.url,
      mediaType: media.type,
      adTitle: adTitles[0] || 'Sponsored Ad',
      clickThrough: clickThroughs[0] || '',
      durationSeconds,
      skipOffsetSeconds,
      impressions: Array.from(new Set(impressions)),
      clickTrackings: Array.from(new Set(clickTrackings)),
      trackingEvents,
    };
  }

  return null;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);

  app.get('/api/vast', async (req, res) => {
    try {
      const rawSpot = String(req.query.spot || '6156748');
      const primarySpot = ALLOWED_SPOT_IDS.has(rawSpot) ? rawSpot : '6156748';
      const spotOrder = Array.from(new Set([primarySpot, '6156750', '6156748', '6156749']));

      const ua = String(req.headers['user-agent'] || '');
      const ip = String(req.ip || '');

      let resolved: ResolvedVastAd | null = null;
      for (const spot of spotOrder) {
        resolved = await resolveVastChain(
          `https://bid.onclckstr.com/vast?spot_id=${spot}`,
          ua,
          ip
        );
        if (resolved) break;
      }

      if (!resolved) {
        res.status(204).end();
        return;
      }

      res.json(resolved);
    } catch {
      res.status(204).end();
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('Server error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  const PORT = 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Sextub server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
