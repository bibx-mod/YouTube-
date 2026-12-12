/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export const ALLOWED_SPOT_IDS = new Set(['6156748', '6156749', '6156750']);

export type AdProvider = 'hilltopads' | 'onclicka';

export const HILLTOP_VAST_URL =
  'https://realisticreply.com/dYm_FszLd.GWN/vdZfGRUA/Xesms9kuiZ/UelYkcP/TYcM3/M/jJMaxONkjoE/tJNAzGc/y/MrzyEN2zN/QB';

export const DEFAULT_BROWSER_UA =
  'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36';

export interface ResolvedVastAd {
  mediaUrl: string;
  mediaType: string;
  alternateMediaUrls?: string[];
  adTitle: string;
  clickThrough: string;
  durationSeconds: number;
  skipOffsetSeconds: number;
  impressions: string[];
  clickTrackings: string[];
  trackingEvents: Record<string, string[]>;
  provider?: AdProvider;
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

function extractCandidateMediaFiles(
  xml: string,
  preferHttps: boolean
): Array<{ url: string; type: string }> {
  const regex = /<MediaFile\b([^>]*)>([\s\S]*?)<\/MediaFile>/gi;
  const candidates: Array<{ url: string; type: string; width: number }> = [];
  let match: RegExpExecArray | null;

  while ((match = regex.exec(xml)) !== null) {
    const attrs = match[1];
    let url = stripCdata(match[2]);
    if (!url || !url.startsWith('http')) continue;
    if (preferHttps && url.startsWith('http://')) {
      url = `https://${url.slice(7)}`;
    }

    const typeMatch = attrs.match(/\btype=["']([^"']+)["']/i);
    const widthMatch = attrs.match(/\bwidth=["'](\d+)["']/i);
    const type = (typeMatch?.[1] || 'video/mp4').toLowerCase();
    const width = Number(widthMatch?.[1] || '0');

    if (
      (type.includes('mp4') ||
        type.includes('webm') ||
        url.includes('.mp4') ||
        url.includes('.webm')) &&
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
  const regex = /<Ad\b[^>]*>[\s\S]*?<\/Ad>/gi;
  const matches = xml.match(regex);
  return matches && matches.length > 0 ? matches : [xml];
}

export function getSpotOrder(rawSpot: string | undefined): string[] {
  const spot = String(rawSpot || '6156748');
  const primarySpot = ALLOWED_SPOT_IDS.has(spot) ? spot : '6156748';
  // Check primary spot and one fast backup spot to keep total latency crisp
  const backupSpot = primarySpot === '6156748' ? '6156750' : '6156748';
  return [primarySpot, backupSpot];
}

export interface ResolveVastOptions {
  userAgent?: string;
  clientIp?: string;
  referer?: string;
  signal?: AbortSignal;
  browserMode?: boolean;
  hopTimeoutMs?: number;
  provider?: AdProvider;
}

export async function resolveVastChain(
  initialUrl: string,
  options: ResolveVastOptions = {}
): Promise<ResolvedVastAd | null> {
  const {
    userAgent = '',
    clientIp = '',
    referer = 'https://sex-tub.vercel.app/',
    signal,
    browserMode = false,
    hopTimeoutMs = 3500,
    provider,
  } = options;

  const effectiveUa =
    userAgent && !/node|undici|vercel/i.test(userAgent) ? userAgent : DEFAULT_BROWSER_UA;

  const impressions: string[] = [];
  const clickTrackings: string[] = [];
  const trackingEvents: Record<string, string[]> = {};
  let currentUrl = initialUrl;

  for (let hop = 0; hop < 5; hop++) {
    if (signal?.aborted) return null;
    if (!currentUrl || (!currentUrl.startsWith('https://') && !currentUrl.startsWith('http://'))) {
      break;
    }
    if (browserMode && currentUrl.startsWith('http://')) {
      currentUrl = `https://${currentUrl.slice(7)}`;
    }

    const controller = new AbortController();
    const onOuterAbort = () => controller.abort();
    signal?.addEventListener('abort', onOuterAbort, { once: true });
    const timer = setTimeout(() => controller.abort(), hopTimeoutMs);

    let xml = '';
    try {
      const headers: Record<string, string> = {
        Accept: 'application/xml, text/xml, */*',
      };
      if (!browserMode) {
        headers['User-Agent'] = effectiveUa;
        if (referer) headers['Referer'] = referer;
        if (clientIp) headers['X-Forwarded-For'] = clientIp;
      }

      const res = await fetch(currentUrl, {
        headers,
        signal: controller.signal,
        ...(browserMode
          ? {
              credentials: 'omit' as const,
              cache: 'no-store' as const,
              referrerPolicy: 'no-referrer-when-downgrade' as const,
            }
          : {}),
      });
      clearTimeout(timer);
      signal?.removeEventListener('abort', onOuterAbort);
      if (!res.ok) break;
      xml = await res.text();
    } catch {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onOuterAbort);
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
      const mediaList = extractCandidateMediaFiles(block, true);
      if (mediaList.length === 0) continue;

      const adImpressions = [...impressions, ...extractTagContents(block, 'Impression')];
      const adClicks = [...clickTrackings, ...extractTagContents(block, 'ClickTracking')];
      const adEvents: Record<string, string[]> = {};
      for (const [k, v] of Object.entries(trackingEvents)) {
        adEvents[k] = [...v];
      }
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

    // Otherwise follow Wrapper hop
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

export async function resolveVastFromProvider(
  provider: AdProvider,
  rawSpot: string | undefined,
  options: ResolveVastOptions = {}
): Promise<ResolvedVastAd | null> {
  if (provider === 'hilltopads') {
    return resolveVastChain(HILLTOP_VAST_URL, { ...options, provider: 'hilltopads' });
  }

  const spotOrder = getSpotOrder(rawSpot);
  for (const spot of spotOrder) {
    if (options.signal?.aborted) return null;
    const resolved = await resolveVastChain(
      `https://bid.onclckstr.com/vast?spot_id=${spot}`,
      { ...options, provider: 'onclicka' }
    );
    if (resolved) return resolved;
  }
  return null;
}

export async function resolveVastForSpot(
  rawSpot: string | undefined,
  options: ResolveVastOptions = {}
): Promise<ResolvedVastAd | null> {
  const primary: AdProvider = options.provider === 'onclicka' ? 'onclicka' : 'hilltopads';
  const secondary: AdProvider = primary === 'hilltopads' ? 'onclicka' : 'hilltopads';

  const first = await resolveVastFromProvider(primary, rawSpot, options);
  if (first) return first;
  if (options.signal?.aborted) return null;

  return resolveVastFromProvider(secondary, rawSpot, options);
}
