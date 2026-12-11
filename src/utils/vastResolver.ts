/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export const ALLOWED_SPOT_IDS = new Set(['6156748', '6156749', '6156750']);

export interface ResolvedVastAd {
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

function extractBestMediaFile(
  xml: string,
  preferHttps: boolean
): { url: string; type: string } | null {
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

export function getSpotOrder(rawSpot: string | undefined): string[] {
  const spot = String(rawSpot || '6156748');
  const primarySpot = ALLOWED_SPOT_IDS.has(spot) ? spot : '6156748';
  return Array.from(new Set([primarySpot, '6156750', '6156748', '6156749']));
}

export interface ResolveVastOptions {
  userAgent?: string;
  clientIp?: string;
  signal?: AbortSignal;
  browserMode?: boolean;
  hopTimeoutMs?: number;
}

export async function resolveVastChain(
  initialUrl: string,
  options: ResolveVastOptions = {}
): Promise<ResolvedVastAd | null> {
  const {
    userAgent = '',
    clientIp = '',
    signal,
    browserMode = false,
    hopTimeoutMs = 4000,
  } = options;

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
        if (userAgent) headers['User-Agent'] = userAgent;
        if (clientIp) headers['X-Forwarded-For'] = clientIp;
      }

      const res = await fetch(currentUrl, {
        headers,
        signal: controller.signal,
        ...(browserMode ? { credentials: 'omit' as const, cache: 'no-store' as const } : {}),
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

    impressions.push(...extractTagContents(xml, 'Impression'));
    clickTrackings.push(...extractTagContents(xml, 'ClickTracking'));
    extractTrackingEvents(xml, trackingEvents);

    const wrapperTagUris = extractTagContents(xml, 'VASTAdTagURI');
    if (wrapperTagUris.length > 0 && wrapperTagUris[0].startsWith('http')) {
      currentUrl = wrapperTagUris[0];
      continue;
    }

    const media = extractBestMediaFile(xml, browserMode);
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

export async function resolveVastForSpot(
  rawSpot: string | undefined,
  options: ResolveVastOptions = {}
): Promise<ResolvedVastAd | null> {
  const spotOrder = getSpotOrder(rawSpot);
  for (const spot of spotOrder) {
    if (options.signal?.aborted) return null;
    const resolved = await resolveVastChain(
      `https://bid.onclckstr.com/vast?spot_id=${spot}`,
      options
    );
    if (resolved) return resolved;
  }
  return null;
}
