const ALLOWED_SPOT_IDS = new Set(['6156748', '6156749', '6156750']);
const HILLTOP_VAST_URL =
  'https://realisticreply.com/dYm_FszLd.GWN/vdZfGRUA/Xesms9kuiZ/UelYkcP/TYcM3/M/jJMaxONkjoE/tJNAzGc/y/MrzyEN2zN/QB';
const DEFAULT_BROWSER_UA =
  'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36';

type AdProvider = 'hilltopads' | 'onclicka';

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

function extractCandidateMediaFiles(xml: string): Array<{ url: string; type: string }> {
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

  candidates.sort((a, b) => {
    const aMp4 = a.type.includes('mp4') ? 1 : 0;
    const bMp4 = b.type.includes('mp4') ? 1 : 0;
    if (aMp4 !== bMp4) return bMp4 - aMp4;
    const aIdeal = a.width >= 360 && a.width <= 1280 ? 1 : 0;
    const bIdeal = b.width >= 360 && b.width <= 1280 ? 1 : 0;
    if (aIdeal !== bIdeal) return bIdeal - aIdeal;
    return b.width - a.width;
  });

  const seen = new Set<string>();
  const unique: Array<{ url: string; type: string }> = [];
  for (const c of candidates) {
    if (!seen.has(c.url)) {
      seen.add(c.url);
      unique.push({ url: c.url, type: c.type });
    }
  }
  return unique;
}

function splitAdElements(xml: string): string[] {
  const matches = xml.match(/<Ad\b[^>]*>[\s\S]*?<\/Ad>/gi);
  return matches && matches.length > 0 ? matches : [xml];
}

async function resolveVastChain(
  initialUrl: string,
  userAgent: string,
  clientIp: string,
  referer: string,
  provider: AdProvider
) {
  const effectiveUa =
    userAgent && !/node|undici|vercel/i.test(userAgent) ? userAgent : DEFAULT_BROWSER_UA;
  const impressions: string[] = [];
  const clickTrackings: string[] = [];
  const trackingEvents: Record<string, string[]> = {};
  let currentUrl = initialUrl;

  for (let hop = 0; hop < 5; hop++) {
    if (!currentUrl || !currentUrl.startsWith('http')) break;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    let xml = '';

    try {
      const headers: Record<string, string> = {
        Accept: 'application/xml, text/xml, */*',
        'User-Agent': effectiveUa,
        Referer: referer || 'https://sex-tub.vercel.app/',
      };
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

    const adBlocks = splitAdElements(xml);
    const parsedAds: Array<{
      mediaList: Array<{ url: string; type: string }>;
      adImpressions: string[];
      adClicks: string[];
      adEvents: Record<string, string[]>;
      adTitle: string;
      clickThrough: string;
      durationSeconds: number;
      skipOffsetSeconds: number;
    }> = [];

    for (const block of adBlocks) {
      const mediaList = extractCandidateMediaFiles(block);
      if (mediaList.length === 0) continue;

      const adImpressions = [...impressions, ...extractTagContents(block, 'Impression')];
      const adClicks = [...clickTrackings, ...extractTagContents(block, 'ClickTracking')];
      const adEvents: Record<string, string[]> = {};
      for (const [k, v] of Object.entries(trackingEvents)) adEvents[k] = [...v];
      extractTrackingEvents(block, adEvents);

      const adTitles = extractTagContents(block, 'AdTitle');
      const clickThroughs = extractTagContents(block, 'ClickThrough');
      const durations = extractTagContents(block, 'Duration');
      const linearSkipMatch = block.match(/<Linear\b[^>]*\bskipoffset=["']([^"']+)["']/i);

      const durationSeconds = parseHmsToSeconds(durations[0]) || 22;
      const rawSkip = parseHmsToSeconds(linearSkipMatch?.[1]);
      const skipOffsetSeconds = rawSkip >= 20 && rawSkip <= 25 ? rawSkip : 22;

      parsedAds.push({
        mediaList,
        adImpressions,
        adClicks,
        adEvents,
        adTitle: adTitles[0] || 'Sponsored Ad',
        clickThrough: clickThroughs[0] || '',
        durationSeconds,
        skipOffsetSeconds,
      });
    }

    if (parsedAds.length > 0) {
      const primaryAd = parsedAds[0];
      const allUrls = parsedAds.flatMap((p) => p.mediaList.map((m) => m.url));
      const alternates = Array.from(
        new Set(allUrls.filter((u) => u !== primaryAd.mediaList[0].url))
      ).slice(0, 5);

      return {
        mediaUrl: primaryAd.mediaList[0].url,
        mediaType: primaryAd.mediaList[0].type,
        alternateMediaUrls: alternates,
        adTitle: primaryAd.adTitle,
        clickThrough: primaryAd.clickThrough,
        durationSeconds: primaryAd.durationSeconds,
        skipOffsetSeconds: primaryAd.skipOffsetSeconds,
        impressions: Array.from(new Set(primaryAd.adImpressions)),
        clickTrackings: Array.from(new Set(primaryAd.adClicks)),
        trackingEvents: primaryAd.adEvents,
        provider,
      };
    }

    const wrapperBlock = adBlocks.find((b) => /<VASTAdTagURI/i.test(b)) || adBlocks[0] || xml;
    impressions.push(...extractTagContents(wrapperBlock, 'Impression'));
    clickTrackings.push(...extractTagContents(wrapperBlock, 'ClickTracking'));
    extractTrackingEvents(wrapperBlock, trackingEvents);

    const wrapperTagUris = extractTagContents(wrapperBlock, 'VASTAdTagURI');
    if (wrapperTagUris.length > 0 && wrapperTagUris[0].startsWith('http')) {
      currentUrl = wrapperTagUris[0];
      continue;
    }

    break;
  }

  return null;
}

async function resolveProvider(
  provider: AdProvider,
  spotOrder: string[],
  ua: string,
  clientIp: string,
  referer: string
) {
  if (provider === 'hilltopads') {
    return resolveVastChain(HILLTOP_VAST_URL, ua, clientIp, referer, 'hilltopads');
  }
  for (const spot of spotOrder) {
    const resolved = await resolveVastChain(
      `https://bid.onclckstr.com/vast?spot_id=${spot}`,
      ua,
      clientIp,
      referer,
      'onclicka'
    );
    if (resolved) return resolved;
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

function getQueryParam(req: VercelLikeRequest, key: string): string {
  const qVal = req.query?.[key];
  if (typeof qVal === 'string') return qVal;
  if (Array.isArray(qVal) && qVal[0]) return qVal[0];
  if (req.url) {
    const parsed = new URL(req.url, 'https://localhost');
    return parsed.searchParams.get(key) || '';
  }
  return '';
}

export default async function handler(req: VercelLikeRequest, res: VercelLikeResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');

  try {
    const rawSpot = getQueryParam(req, 'spot') || '6156748';
    const rawProvider = getQueryParam(req, 'provider');
    const primary: AdProvider = rawProvider === 'onclicka' ? 'onclicka' : 'hilltopads';
    const secondary: AdProvider = primary === 'hilltopads' ? 'onclicka' : 'hilltopads';

    const primarySpot = ALLOWED_SPOT_IDS.has(rawSpot) ? rawSpot : '6156748';
    const backupSpot = primarySpot === '6156748' ? '6156750' : '6156748';
    const spotOrder = [primarySpot, backupSpot];

    const ua = getHeader(req.headers, 'user-agent');
    const referer = getHeader(req.headers, 'referer') || getHeader(req.headers, 'origin') || 'https://sex-tub.vercel.app/';
    const forwardedFor = getHeader(req.headers, 'x-forwarded-for');
    const clientIp = forwardedFor.split(',')[0]?.trim() || '';

    const resolved =
      (await resolveProvider(primary, spotOrder, ua, clientIp, referer)) ||
      (await resolveProvider(secondary, spotOrder, ua, clientIp, referer));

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
