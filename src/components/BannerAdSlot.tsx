/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';

const BANNER_SCRIPT_URL =
  'https://imperturbablemodel.com/bBXDVxsnd.GYl/0vYUWZcr/feumo9/uIZjUfl/kfPJTRcl3hM/jUMwxMN/jFkGtJNVzLcryLMLznE/3uMbwF';

interface BannerAdSlotProps {
  className?: string;
}

const KNOWN_GUARD_KEYS = new Set<string>(['ddb382']);

function clearBannerGlobalGuards() {
  const win = window as unknown as Record<string, unknown>;
  for (const key of KNOWN_GUARD_KEYS) {
    try {
      delete win[key];
    } catch {
      win[key] = false;
    }
  }
}

export function BannerAdSlot({ className = '' }: BannerAdSlotProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [hasAd, setHasAd] = useState(false);
  const [reloadAttempt, setReloadAttempt] = useState(0);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    let active = true;
    setHasAd(false);
    container.innerHTML = '';

    // Clear global singleton flags set by HilltopAds banner script so SPA route changes re-render reliably
    clearBannerGlobalGuards();

    // Mark any leftover script tags from unmounted slots so saveScriptTag binds to our fresh script
    const existingScripts = document.querySelectorAll(
      'script[src*="imperturbablemodel.com/bBXDVxsnd"]'
    );
    existingScripts.forEach((node) => {
      (node as HTMLScriptElement & { used?: boolean }).used = true;
    });

    const preWindowKeys = new Set(Object.keys(window));

    const checkRenderedAd = () => {
      if (!active || !container) return false;
      const iframe = container.querySelector('iframe');
      const img = container.querySelector('img');
      if (iframe || img) {
        setHasAd(true);
        return true;
      }
      return false;
    };

    const observer = new MutationObserver(() => {
      checkRenderedAd();
    });
    observer.observe(container, { childList: true, subtree: true });

    const anchor = document.createElement('div');
    container.appendChild(anchor);

    const script = document.createElement('script') as HTMLScriptElement & {
      settings?: Record<string, unknown>;
      used?: boolean;
    };
    script.settings = { fullscreen: false };
    script.src =
      reloadAttempt > 0
        ? `${BANNER_SCRIPT_URL}?cb=${Date.now()}`
        : BANNER_SCRIPT_URL;
    script.async = true;
    script.referrerPolicy = 'no-referrer-when-downgrade';
    script.onload = () => {
      // Record any new boolean guard flag created by the script so next mount can reset it
      for (const k of Object.keys(window)) {
        if (!preWindowKeys.has(k)) {
          const val = (window as unknown as Record<string, unknown>)[k];
          if (val === true && /^[a-z0-9]{4,12}$/i.test(k)) {
            KNOWN_GUARD_KEYS.add(k);
          }
        }
      }
      window.setTimeout(checkRenderedAd, 150);
    };

    try {
      container.insertBefore(script, anchor);
    } catch {
      // ignore insertion errors
    }

    // Retry once if the ad iframe didn't appear after 3.2s
    const retryTimer = window.setTimeout(() => {
      if (!active) return;
      if (!checkRenderedAd() && reloadAttempt < 2) {
        setReloadAttempt((prev) => prev + 1);
      }
    }, 3200);

    return () => {
      active = false;
      window.clearTimeout(retryTimer);
      observer.disconnect();
      clearBannerGlobalGuards();
      if (container) {
        container.innerHTML = '';
      }
    };
  }, [reloadAttempt]);

  return (
    <div
      className={
        hasAd
          ? `w-full rounded-xl bg-[#f9f9f9] dark:bg-[#181818] border border-black/5 dark:border-white/5 px-3 py-2.5 flex flex-col items-center justify-center overflow-hidden ${className}`
          : 'h-0 overflow-hidden opacity-0 pointer-events-none'
      }
      aria-hidden={!hasAd}
    >
      {hasAd && (
        <span className="text-[10px] uppercase tracking-wider font-medium text-[#606060] dark:text-[#aaaaaa] mb-1.5">
          Sponsored
        </span>
      )}
      <div
        ref={hostRef}
        className="w-full flex items-center justify-center overflow-hidden"
      />
    </div>
  );
}
