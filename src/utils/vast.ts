/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { resolveVastForSpot, type ResolvedVastAd } from './vastResolver';

export type { ResolvedVastAd };

async function fetchVastViaApi(
  spotId: string,
  signal?: AbortSignal
): Promise<ResolvedVastAd | null> {
  if (signal?.aborted) return null;

  const controller = new AbortController();
  const onOuterAbort = () => controller.abort();
  signal?.addEventListener('abort', onOuterAbort, { once: true });
  const timer = window.setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(`/api/vast?spot=${spotId}&_t=${Date.now()}`, {
      signal: controller.signal,
      cache: 'no-store',
    });
    window.clearTimeout(timer);
    signal?.removeEventListener('abort', onOuterAbort);

    if (res.status === 204 || !res.ok) return null;
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('application/json')) return null;

    const data = (await res.json()) as ResolvedVastAd;
    if (!data || !data.mediaUrl) return null;
    return data;
  } catch {
    window.clearTimeout(timer);
    signal?.removeEventListener('abort', onOuterAbort);
    return null;
  }
}

export async function fetchVastAd(
  placement: 'preroll' | 'midroll' | 'postroll',
  signal?: AbortSignal,
  preferApi = false
): Promise<ResolvedVastAd | null> {
  const spotId =
    placement === 'preroll'
      ? '6156748'
      : placement === 'midroll'
        ? '6156750'
        : '6156749';

  if (preferApi) {
    const apiAd = await fetchVastViaApi(spotId, signal);
    if (apiAd?.mediaUrl) return apiAd;
    if (signal?.aborted) return null;
  }

  // Resolve directly from visitor's browser (works on every static host,
  // Vercel, Netlify, Cloudflare, GitHub Pages, and preserves visitor IP/UA).
  const directAd = await resolveVastForSpot(spotId, {
    signal,
    browserMode: true,
    hopTimeoutMs: 3200,
  });
  if (directAd?.mediaUrl) {
    return directAd;
  }

  if (signal?.aborted || preferApi) return null;

  // Fallback to /api/vast (Express, Vercel, or Netlify Functions)
  return fetchVastViaApi(spotId, signal);
}

export function fireVastBeacons(urls: string[] | undefined): void {
  if (!urls || urls.length === 0) return;
  for (const rawUrl of urls) {
    const url = rawUrl.trim();
    if (!url || !url.startsWith('http')) continue;
    try {
      const img = new Image();
      img.referrerPolicy = 'no-referrer-when-downgrade';
      img.src = url;
    } catch {
      // ignore
    }
  }
}
