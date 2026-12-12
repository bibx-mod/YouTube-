/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  resolveVastFromProvider,
  type AdProvider,
  type ResolvedVastAd,
} from './vastResolver';

export type { AdProvider, ResolvedVastAd };

const TURN_STORAGE_KEY = 'sextub_vast_turn_v1';
let memoryTurn = 0;

export function claimNextAdProvider(): AdProvider {
  let turn = memoryTurn;
  try {
    const raw = window.sessionStorage.getItem(TURN_STORAGE_KEY);
    if (raw !== null) {
      const parsed = Number(raw);
      if (Number.isFinite(parsed) && parsed >= 0) {
        turn = parsed;
      }
    }
    window.sessionStorage.setItem(TURN_STORAGE_KEY, String(turn + 1));
  } catch {
    // ignore storage restrictions
  }
  memoryTurn = turn + 1;
  return turn % 2 === 0 ? 'hilltopads' : 'onclicka';
}

async function fetchVastViaApi(
  spotId: string,
  provider: AdProvider,
  signal?: AbortSignal
): Promise<ResolvedVastAd | null> {
  if (signal?.aborted) return null;

  const controller = new AbortController();
  const onOuterAbort = () => controller.abort();
  signal?.addEventListener('abort', onOuterAbort, { once: true });
  const timer = window.setTimeout(() => controller.abort(), 7000);

  try {
    const res = await fetch(
      `/api/vast?spot=${spotId}&provider=${provider}&_t=${Date.now()}`,
      {
        signal: controller.signal,
        cache: 'no-store',
      }
    );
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
  options: {
    preferredProvider?: AdProvider;
    preferApi?: boolean;
  } = {}
): Promise<ResolvedVastAd | null> {
  const spotId =
    placement === 'preroll'
      ? '6156748'
      : placement === 'midroll'
        ? '6156750'
        : '6156749';

  const primary: AdProvider = options.preferredProvider || 'hilltopads';
  const secondary: AdProvider = primary === 'hilltopads' ? 'onclicka' : 'hilltopads';
  const preferApi = Boolean(options.preferApi);

  // OnClickA's second hop (s.magsrv.com) blocks browser CORS, so route OnClickA through /api/vast first.
  if (preferApi || primary === 'onclicka') {
    const apiAd = await fetchVastViaApi(spotId, primary, signal);
    if (apiAd?.mediaUrl) return apiAd;
    if (signal?.aborted) return null;

    const directHilltop = await resolveVastFromProvider('hilltopads', spotId, {
      signal,
      browserMode: true,
      hopTimeoutMs: 3500,
    });
    if (directHilltop?.mediaUrl) return directHilltop;
    return null;
  }

  // HilltopAds has full browser CORS, so resolve directly first for lowest latency
  const directPrimary = await resolveVastFromProvider('hilltopads', spotId, {
    signal,
    browserMode: true,
    hopTimeoutMs: 3500,
  });
  if (directPrimary?.mediaUrl) {
    return directPrimary;
  }
  if (signal?.aborted) return null;

  // Failover to /api/vast (tries OnClickA + HilltopAds server-side without CORS limits)
  const apiFallback = await fetchVastViaApi(spotId, secondary, signal);
  if (apiFallback?.mediaUrl) return apiFallback;
  if (signal?.aborted) return null;

  // Final browser fallback on secondary provider in case backend isn't mounted
  return resolveVastFromProvider(secondary, spotId, {
    signal,
    browserMode: true,
    hopTimeoutMs: 3000,
  });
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
