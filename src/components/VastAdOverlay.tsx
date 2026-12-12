/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import {
  AlertCircle,
  ExternalLink,
  Loader2,
  Play,
  RotateCw,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  claimNextAdProvider,
  fetchVastAd,
  fireVastBeacons,
  type AdProvider,
  type ResolvedVastAd,
} from '../utils/vast';

interface VastAdOverlayProps {
  placement: 'preroll' | 'midroll' | 'postroll';
  compact?: boolean;
  onComplete: () => void;
}

// 1x1 black pixel poster prevents Android Chrome from drawing its native default white play placeholder over <video>
const BLACK_POSTER =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAUEBAAAACwAAAAAAQABAAACAkQBADs=';

export function VastAdOverlay({
  placement,
  compact = false,
  onComplete,
}: VastAdOverlayProps) {
  const [ad, setAd] = useState<ResolvedVastAd | null>(null);
  const [mediaIndex, setMediaIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [adError, setAdError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [muted, setMuted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [duration, setDuration] = useState(15);

  const videoRef = useRef<HTMLVideoElement>(null);
  const completedRef = useRef(false);
  const autoRetryCountRef = useRef(0);
  const turnProviderRef = useRef<AdProvider>(claimNextAdProvider());
  const hasDecodedFrameRef = useRef(false);
  const mediaWatchdogRef = useRef<number | null>(null);
  const firedEventsRef = useRef<Set<string>>(new Set());
  const playPendingRef = useRef(false);

  const mediaCandidates = useMemo(() => {
    if (!ad) return [];
    return [ad.mediaUrl, ...(ad.alternateMediaUrls || [])].filter(Boolean);
  }, [ad]);

  const activeMediaUrl = mediaCandidates[mediaIndex] || ad?.mediaUrl || '';

  useEffect(() => {
    turnProviderRef.current = claimNextAdProvider();
    autoRetryCountRef.current = 0;
  }, [placement]);

  const clearMediaWatchdog = useCallback(() => {
    if (mediaWatchdogRef.current !== null) {
      window.clearTimeout(mediaWatchdogRef.current);
      mediaWatchdogRef.current = null;
    }
  }, []);

  const finishAd = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    clearMediaWatchdog();
    onComplete();
  }, [clearMediaWatchdog, onComplete]);

  const triggerFallbackOrError = useCallback(() => {
    if (completedRef.current) return;
    clearMediaWatchdog();
    if (autoRetryCountRef.current < 4) {
      autoRetryCountRef.current += 1;
      setAd(null);
      setMediaIndex(0);
      setLoading(true);
      setAttempt((n) => n + 1);
    } else {
      setLoading(false);
      setAd(null);
      setAdError('Ad failed to load. Please tap Try again.');
    }
  }, [clearMediaWatchdog]);

  const handleMediaFailure = useCallback(() => {
    if (completedRef.current) return;
    clearMediaWatchdog();
    if (mediaIndex + 1 < mediaCandidates.length) {
      hasDecodedFrameRef.current = false;
      setBuffering(true);
      setPaused(false);
      setMediaIndex((idx) => idx + 1);
      return;
    }
    triggerFallbackOrError();
  }, [clearMediaWatchdog, mediaIndex, mediaCandidates.length, triggerFallbackOrError]);

  useEffect(() => {
    completedRef.current = false;
    hasDecodedFrameRef.current = false;
    firedEventsRef.current = new Set();
    clearMediaWatchdog();
    setAd(null);
    setMediaIndex(0);
    setAdError(null);
    setLoading(true);
    setPaused(false);
    setBuffering(false);
    setElapsed(0);

    const controller = new AbortController();
    let active = true;

    const loadTimeout = window.setTimeout(() => {
      if (active && !completedRef.current && !videoRef.current?.currentTime) {
        controller.abort();
        triggerFallbackOrError();
      }
    }, 12000);

    const baseProvider = turnProviderRef.current;
    const otherProvider: AdProvider =
      baseProvider === 'hilltopads' ? 'onclicka' : 'hilltopads';
    const preferredProvider = attempt % 2 === 0 ? baseProvider : otherProvider;
    const preferApi = attempt >= 2 || preferredProvider === 'onclicka';

    fetchVastAd(placement, controller.signal, {
      preferredProvider,
      preferApi,
    }).then((resolved) => {
      if (!active || completedRef.current) return;
      window.clearTimeout(loadTimeout);
      if (!resolved || !resolved.mediaUrl) {
        triggerFallbackOrError();
        return;
      }
      setAd(resolved);
      setMediaIndex(0);
      setDuration(resolved.durationSeconds || 15);
      setLoading(false);
      fireVastBeacons(resolved.impressions);
    });

    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(loadTimeout);
      clearMediaWatchdog();
    };
  }, [placement, attempt, clearMediaWatchdog, triggerFallbackOrError]);

  const attemptVideoPlayback = useCallback(async () => {
    const el = videoRef.current;
    if (!el || completedRef.current || playPendingRef.current) return;
    playPendingRef.current = true;
    try {
      await el.play();
      setPaused(false);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        playPendingRef.current = false;
        return;
      }
      el.muted = true;
      setMuted(true);
      try {
        await el.play();
        setPaused(false);
      } catch (mutedErr) {
        if (mutedErr instanceof DOMException && mutedErr.name === 'AbortError') {
          playPendingRef.current = false;
          return;
        }
        setPaused(true);
      }
    } finally {
      playPendingRef.current = false;
    }
  }, []);

  // Attempt playback when activeMediaUrl changes and guard against black/stalled streams
  useEffect(() => {
    if (!activeMediaUrl || !videoRef.current) return;
    hasDecodedFrameRef.current = false;
    setBuffering(true);
    attemptVideoPlayback();

    clearMediaWatchdog();
    mediaWatchdogRef.current = window.setTimeout(() => {
      const el = videoRef.current;
      if (completedRef.current || !el) return;
      // Don't discard a valid ad that is merely paused awaiting user tap
      if (el.paused && el.readyState >= 1) {
        setBuffering(false);
        setPaused(true);
        return;
      }
      if (!hasDecodedFrameRef.current && (el.videoWidth === 0 || el.readyState < 2)) {
        handleMediaFailure();
      }
    }, 6500);

    return () => {
      clearMediaWatchdog();
    };
  }, [activeMediaUrl, attemptVideoPlayback, clearMediaWatchdog, handleMediaFailure]);

  const fireOnce = (eventKey: string) => {
    if (!ad || firedEventsRef.current.has(eventKey)) return;
    firedEventsRef.current.add(eventKey);
    fireVastBeacons(ad.trackingEvents[eventKey]);
  };

  const handleTimeUpdate = () => {
    const el = videoRef.current;
    if (!el || !ad) return;
    const cur = el.currentTime || 0;
    const total = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : duration;

    if (el.videoWidth > 0 && el.videoHeight > 0) {
      hasDecodedFrameRef.current = true;
      clearMediaWatchdog();
    }

    if (cur >= 1.8 && (el.videoWidth === 0 || el.videoHeight === 0)) {
      handleMediaFailure();
      return;
    }

    setElapsed(cur);
    if (total !== duration) setDuration(total);

    if (cur > 0.2) fireOnce('start');
    const ratio = total > 0 ? cur / total : 0;
    if (ratio >= 0.25) fireOnce('firstQuartile');
    if (ratio >= 0.5) fireOnce('midpoint');
    if (ratio >= 0.75) fireOnce('thirdQuartile');
  };

  const handleEnded = () => {
    fireOnce('complete');
    finishAd();
  };

  const handleSkip = () => {
    if (!ad) return;
    fireOnce('skip');
    finishAd();
  };

  const handleAdClick = () => {
    if (!ad) return;
    fireVastBeacons(ad.clickTrackings);
  };

  const skipThreshold = Math.max(20, Math.min(25, ad?.skipOffsetSeconds ?? 22));
  const secondsUntilSkip = Math.max(0, Math.ceil(skipThreshold - elapsed));
  const canSkip = elapsed >= skipThreshold;
  const remainingTotal = Math.max(0, Math.ceil(duration - elapsed));
  const isSkippableAd = duration > skipThreshold;
  const progressPct = duration > 0 ? Math.min(100, (elapsed / duration) * 100) : 0;

  return (
    <div className="absolute inset-0 z-30 bg-black flex items-center justify-center select-none">
      {loading ? (
        <div className="flex flex-col items-center gap-2 text-white/85 px-4 text-center">
          <Loader2 className="w-7 h-7 animate-spin" />
          <span className="text-xs font-medium">Loading ad...</span>
        </div>
      ) : adError ? (
        <div className="flex flex-col items-center justify-center gap-3 text-white px-6 text-center max-w-sm">
          <AlertCircle className="w-9 h-9 text-white/80" />
          <div>
            <p className="text-sm sm:text-base font-semibold">{adError}</p>
            <p className="text-xs text-white/70 mt-1">
              An ad is required to play this video.
            </p>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              autoRetryCountRef.current = 0;
              setAttempt((n) => n + 1);
            }}
            className="h-9 px-5 rounded-full bg-white text-[#0f0f0f] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-white/90"
          >
            <RotateCw className="w-4 h-4" />
            <span>Try again</span>
          </button>
        </div>
      ) : ad && activeMediaUrl ? (
        <>
          <video
            key={activeMediaUrl}
            ref={videoRef}
            src={activeMediaUrl}
            poster={BLACK_POSTER}
            preload="auto"
            autoPlay
            playsInline
            muted={muted}
            // @ts-expect-error referrerPolicy is valid on HTMLMediaElement in modern browsers
            referrerPolicy="no-referrer-when-downgrade"
            onClick={(e) => {
              e.stopPropagation();
              const el = videoRef.current;
              if (el && el.paused) {
                attemptVideoPlayback();
              }
            }}
            onLoadedData={() => {
              const el = videoRef.current;
              setBuffering(false);
              if (el && el.videoWidth > 0) {
                hasDecodedFrameRef.current = true;
                clearMediaWatchdog();
              }
              if (el && el.paused) {
                attemptVideoPlayback();
              }
            }}
            onCanPlay={() => {
              const el = videoRef.current;
              setBuffering(false);
              if (el && el.videoWidth > 0) {
                hasDecodedFrameRef.current = true;
                clearMediaWatchdog();
              }
              if (el && el.paused) {
                attemptVideoPlayback();
              }
            }}
            onPlaying={() => {
              const el = videoRef.current;
              setPaused(false);
              setBuffering(false);
              if (el && el.videoWidth > 0) {
                hasDecodedFrameRef.current = true;
                clearMediaWatchdog();
              }
            }}
            onPause={() => {
              setPaused(true);
            }}
            onWaiting={() => {
              setBuffering(true);
            }}
            onStalled={() => {
              setBuffering(true);
            }}
            onTimeUpdate={handleTimeUpdate}
            onEnded={handleEnded}
            onError={handleMediaFailure}
            className={`w-full h-full ${compact ? 'object-cover' : 'object-contain'} bg-black`}
          />

          {/* Interactive Play button if mobile browser paused playback */}
          {paused && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                attemptVideoPlayback();
              }}
              aria-label="Play ad"
              className="absolute z-20 w-14 h-14 rounded-full bg-black/70 hover:bg-black/85 border border-white/25 text-white flex items-center justify-center cursor-pointer shadow-lg"
            >
              <Play className="w-7 h-7 fill-white ml-0.5" />
            </button>
          )}

          {/* Buffering indicator while frames decode */}
          {!paused && buffering && (
            <div className="pointer-events-none absolute z-10 flex items-center justify-center">
              <Loader2 className="w-7 h-7 text-white/80 animate-spin" />
            </div>
          )}

          {/* Top-right Mute toggle */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              const next = !muted;
              setMuted(next);
              if (videoRef.current) videoRef.current.muted = next;
            }}
            aria-label={muted ? 'Unmute ad' : 'Mute ad'}
            className="absolute top-3 right-3 w-9 h-9 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          {/* Bottom-left YouTube Ad badge + Visit Advertiser CTA */}
          <div className="absolute bottom-4 left-3 z-10 flex items-center gap-2 max-w-[60%]">
            <div className="bg-black/75 backdrop-blur-sm text-white px-2.5 py-1 rounded text-xs font-medium flex items-center gap-1.5">
              <span className="text-[#ffcc00] font-bold">Ad</span>
              <span>·</span>
              <span className="tabular-nums">
                0:{remainingTotal.toString().padStart(2, '0')}
              </span>
            </div>

            {ad.clickThrough && (
              <a
                href={ad.clickThrough}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleAdClick}
                className="bg-white/95 hover:bg-white text-[#0f0f0f] px-3 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1 truncate cursor-pointer shadow"
              >
                <span className="truncate">Visit advertiser</span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
            )}
          </div>

          {/* Bottom-right YouTube Skip Ad button */}
          <div className="absolute bottom-4 right-3 z-10">
            {canSkip ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleSkip();
                }}
                className="h-9 px-4 rounded-full bg-black/85 hover:bg-black border border-white/25 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer shadow-lg"
              >
                <span>Skip</span>
                <SkipForward className="w-4 h-4 fill-white" />
              </button>
            ) : isSkippableAd ? (
              <div className="h-9 px-3.5 rounded-full bg-black/75 border border-white/20 text-white/90 text-xs font-medium inline-flex items-center tabular-nums">
                Skip in {secondsUntilSkip}
              </div>
            ) : (
              <div className="h-9 px-3.5 rounded-full bg-black/75 border border-white/20 text-white/90 text-xs font-medium inline-flex items-center tabular-nums">
                Video plays after ad
              </div>
            )}
          </div>

          {/* Signature YouTube Yellow Ad Progress Bar */}
          <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/20">
            <div
              className="h-full bg-[#ffcc00] transition-all duration-150"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </>
      ) : null}
    </div>
  );
}
