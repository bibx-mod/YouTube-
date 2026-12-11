/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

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

export async function fetchVastAd(
  placement: 'preroll' | 'midroll' | 'postroll',
  signal?: AbortSignal
): Promise<ResolvedVastAd | null> {
  const spotId =
    placement === 'preroll'
      ? '6156748'
      : placement === 'midroll'
        ? '6156750'
        : '6156749';
  try {
    const res = await fetch(`/api/vast?spot=${spotId}&_t=${Date.now()}`, {
      signal,
      cache: 'no-store',
    });
    if (res.status === 204 || !res.ok) return null;
    const data = (await res.json()) as ResolvedVastAd;
    if (!data || !data.mediaUrl) return null;
    return data;
  } catch {
    return null;
  }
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
