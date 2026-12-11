const ALLOWED_SPOT_IDS = new Set(['6156748', '6156749', '6156750']);

interface VercelLikeRequest {
  query?: Record<string, string | string[] | undefined>;
  headers?: Record<string, string | string[] | undefined>;
  url?: string;
}

interface VercelLikeResponse {
  statusCode: number;
  setHeader: (name: string, value: string) => void;
  end: (body?: string) => void;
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
  return decodeXmlEntities(raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1'));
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
    let url = stripCdata(match[2]);
    if (!url || !url.startsWith('http')) continue;
    if (url.startsWith('http://')) {
      url = `https://${url.slice(7)}`;
    }

    const typeMatch = attrs.match(/\btype=["']([^"']+)["']/i);
    const widthMatch = attrs.match(/\bwidth=["'](\d+)["']/i);
    const type = (typeMatch?.[1] || 'video/mp4').toLowerCase();
    const width = Number(widthMatch?.[1] || '0');

    if (
      (type.includes('mp4') || type.includes('webm') || url.includes('.mp4') || url.includes('.webm')) &&
      !type.includes('javascript') &&
      !type.includes('flash')
    ) {
      candidates.push({ url, type, width });
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => {
    const aMp4 = a.type.includes('mp4') ? 1 : 0;
    const bMp4 = b.type.includes('mp4') ? 1 : 0;
    if (aMp4 !== bMp4) return bMp4 - aMp4;
    const aIdeal = a.width >= 480 && a.width <= 1280 ? 1 : 0;
    const bIdeal = b.width >= 480 && b.width <= 1280 ? 1 : 0;
    if (aIdeal !== bIdeal) return bIdeal - aIdeal;
    return b.width - a.width;
  });

  return { url: candidates[0].url, type: candidates[0].type };
}

async function resolveVastChain(initialUrl: string, userAgent: string, clientIp: string) {
  const impressions: string[] = [];
  const clickTrackings: string[] = [];
  const trackingEvents: Record<string, string[]> = {};
  let currentUrl = initialUrl;

  for (let hop = 0; hop < 5; hop++) {
    if (!currentUrl || !currentUrl.startsWith('http')) break;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    let xml = '';

    try {
      const headers: Record<string, string> = {
        Accept: 'application/xml, text/xml, */*',
      };
      if (userAgent) headers['User-Agent'] = userAgent;
      if (clientIp) headers['X-Forwarded-For'] = clientIp;

      const res = await fetch(currentUrl, { headers, signal: controller.signal });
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

    const wrapperTagUris = extractTagContents(xml, 'VASTAdTagURI');
    if (wrapperTagUris.length > 0 && wrapperTagUris[0].startsWith('http')) {
      currentUrl = wrapperTagUris[0];
      continue;
    }

    const media = extractBestMediaFile(xml);
    if (!media) break;

    const adTitles = extractTagContents(xml, 'AdTitle');
    const clickThroughs = extractTagContents(xml, 'ClickThrough');
    const durations = extractTagContents(xml, 'Duration');
    const linearSkipMatch = xml.match(/<Linear\b[^>]*\bskipoffset=["']([^"']+)["']/i);

    const durationSeconds = parseHmsToSeconds(durations[0]) || 22;
    const rawSkip = parseHmsToSeconds(linearSkipMatch?.[1]);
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

function getHeader(
  headers: Record<string, string | string[] | undefined> | undefined,
  key: string
): string {
  const val = headers?.[key];
  if (Array.isArray(val)) return val[0] || '';
  return val || '';
}

export default async function handler(req: VercelLikeRequest, res: VercelLikeResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');

  try {
    let rawSpot = '6156748';
    const qSpot = req.query?.spot;
    if (typeof qSpot === 'string') {
      rawSpot = qSpot;
    } else if (Array.isArray(qSpot) && qSpot[0]) {
      rawSpot = qSpot[0];
    } else if (req.url) {
      const parsed = new URL(req.url, 'https://localhost');
      rawSpot = parsed.searchParams.get('spot') || '6156748';
    }

    const primarySpot = ALLOWED_SPOT_IDS.has(rawSpot) ? rawSpot : '6156748';
    const spotOrder = Array.from(new Set([primarySpot, '6156750', '6156748', '6156749']));

    const ua = getHeader(req.headers, 'user-agent');
    const forwardedFor = getHeader(req.headers, 'x-forwarded-for');
    const clientIp = forwardedFor.split(',')[0]?.trim() || '';

    let resolved = null;
    for (const spot of spotOrder) {
      resolved = await resolveVastChain(
        `https://bid.onclckstr.com/vast?spot_id=${spot}`,
        ua,
        clientIp
      );
      if (resolved) break;
    }

    if (!resolved) {
      res.statusCode = 204;
      res.end();
      return;
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(resolved));
  } catch {
    res.statusCode = 204;
    res.end();
  }
}
