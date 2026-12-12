/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  Settings,
  Check,
  ChevronRight,
  ChevronLeft,
  ChevronsLeft,
  ChevronsRight,
  RotateCcw,
  RotateCw,
  Loader2,
  AlertCircle,
  PictureInPicture2,
  ChevronDown,
} from 'lucide-react';
import {
  formatDuration,
  formatQualityLabel,
  getAvailableQualityTiers,
  getNativeQualityTier,
} from '../utils/media';

interface YouTubePlayerProps {
  src: string;
  poster: string;
  title?: string;
  initialWidth?: number;
  initialHeight?: number;
  initialSeekSeconds?: number;
  initialAutoPlay?: boolean;
  pausedByAd?: boolean;
  midrollAtSeconds?: number | null;
  midrollDone?: boolean;
  onMetadataDuration?: (durationSeconds: number) => void;
  onTimeProgress?: (currentTime: number, durationSeconds: number) => void;
  onPlayStateChange?: (playing: boolean) => void;
  onFullscreenChange?: (fullscreen: boolean) => void;
  onMinimize?: () => void;
  onRetrySource?: () => void;
  onEnded: () => void;
}

type SettingsTab = 'none' | 'main' | 'quality' | 'speed';

const PLAYBACK_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

export function YouTubePlayer({
  src,
  poster,
  title,
  initialWidth,
  initialHeight,
  initialSeekSeconds = 0,
  initialAutoPlay = true,
  pausedByAd = false,
  midrollAtSeconds = null,
  midrollDone = false,
  onMetadataDuration,
  onTimeProgress,
  onPlayStateChange,
  onFullscreenChange,
  onMinimize,
  onRetrySource,
  onEnded,
}: YouTubePlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hideTimerRef = useRef<number | null>(null);
  const wasPausedByAdRef = useRef(false);
  const didInitialSeekRef = useRef(false);
  const lastTapRef = useRef<{ time: number; side: 'left' | 'right' } | null>(null);
  const singleTapTimerRef = useRef<number | null>(null);
  const seekHideTimerRef = useRef<number | null>(null);
  const autoRetryCountRef = useRef(0);
  const pendingResumeTimeRef = useRef<number | null>(null);
  const hasDecodedFrameRef = useRef(false);
  const stallWatchdogRef = useRef<number | null>(null);

  const [seekFeedback, setSeekFeedback] = useState<{
    side: 'left' | 'right';
    seconds: number;
    key: number;
  } | null>(null);

  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedEnd, setBufferedEnd] = useState(0);
  const [nativeFullscreen, setNativeFullscreen] = useState(false);
  const [pseudoFullscreen, setPseudoFullscreen] = useState(false);
  const isFullscreen = nativeFullscreen || pseudoFullscreen;
  const allowAutoPlayRef = useRef(initialAutoPlay);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('none');
  const [buffering, setBuffering] = useState(true);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [canvasReady, setCanvasReady] = useState(false);

  const [nativeDims, setNativeDims] = useState<{ w: number; h: number }>({
    w: initialWidth || 1280,
    h: initialHeight || 720,
  });
  const [selectedQuality, setSelectedQuality] = useState<'Auto' | number>('Auto');
  const [playbackSpeed, setPlaybackSpeed] = useState(1);

  const nativeTier = useMemo(
    () => getNativeQualityTier(nativeDims.w, nativeDims.h),
    [nativeDims.w, nativeDims.h]
  );

  const availableQualities = useMemo(
    () => getAvailableQualityTiers(nativeDims.w, nativeDims.h),
    [nativeDims.w, nativeDims.h]
  );

  const isDownscaling =
    selectedQuality !== 'Auto' && selectedQuality < nativeTier;

  const scheduleHideControls = () => {
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    setControlsVisible(true);
    hideTimerRef.current = window.setTimeout(() => {
      if (videoRef.current && !videoRef.current.paused && settingsTab === 'none') {
        setControlsVisible(false);
      }
    }, 2600);
  };

  useEffect(() => {
    scheduleHideControls();
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      if (singleTapTimerRef.current) window.clearTimeout(singleTapTimerRef.current);
      if (seekHideTimerRef.current) window.clearTimeout(seekHideTimerRef.current);
      if (stallWatchdogRef.current) window.clearTimeout(stallWatchdogRef.current);
    };
  }, [settingsTab]);

  useEffect(() => {
    const unlockOrientation = () => {
      try {
        const orientation = screen.orientation as { unlock?: () => void } | undefined;
        orientation?.unlock?.();
      } catch {
        // ignore unsupported unlock
      }
    };
    const onFsChange = () => {
      const active = Boolean(document.fullscreenElement);
      setNativeFullscreen(active);
      if (!active) {
        unlockOrientation();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && pseudoFullscreen) {
        setPseudoFullscreen(false);
        unlockOrientation();
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [pseudoFullscreen]);

  useEffect(() => {
    onFullscreenChange?.(isFullscreen);
  }, [isFullscreen, onFullscreenChange]);

  useEffect(() => {
    return () => {
      try {
        const orientation = screen.orientation as { unlock?: () => void } | undefined;
        orientation?.unlock?.();
      } catch {
        // ignore
      }
    };
  }, []);

  const attemptSafePlay = async () => {
    const vid = videoRef.current;
    if (!vid || pausedByAd) return;
    try {
      await vid.play();
      setPlaying(true);
      setPlaybackError(null);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      vid.muted = true;
      setMuted(true);
      try {
        await vid.play();
        setPlaying(true);
        setPlaybackError(null);
      } catch (mutedErr) {
        if (mutedErr instanceof DOMException && mutedErr.name === 'AbortError') return;
        setPlaying(false);
        setControlsVisible(true);
      }
    }
  };

  const triggerAutoFallback = (reasonMessage?: string) => {
    const vid = videoRef.current;
    if (vid && Number.isFinite(vid.currentTime) && vid.currentTime > 1) {
      pendingResumeTimeRef.current = vid.currentTime;
    }
    if (autoRetryCountRef.current < 2) {
      autoRetryCountRef.current += 1;
      setPlaybackError(null);
      setBuffering(true);
      setSelectedQuality('Auto');
      setCanvasReady(false);
      if (autoRetryCountRef.current === 2 && onRetrySource) {
        onRetrySource();
      } else {
        setReloadKey((k) => k + 1);
      }
    } else {
      setBuffering(false);
      setPlaying(false);
      setControlsVisible(true);
      setPlaybackError(reasonMessage || 'Video playback failed. Please try again.');
    }
  };

  // Reset initial seek and error guards when src changes
  useEffect(() => {
    didInitialSeekRef.current = false;
    hasDecodedFrameRef.current = false;
    setPlaybackError(null);
    setBuffering(true);
    setCanvasReady(false);

    if (stallWatchdogRef.current) window.clearTimeout(stallWatchdogRef.current);
    if (!pausedByAd) {
      stallWatchdogRef.current = window.setTimeout(() => {
        const vid = videoRef.current;
        if (!vid || pausedByAd) return;
        if (!hasDecodedFrameRef.current && (vid.videoWidth === 0 || vid.readyState < 2)) {
          triggerAutoFallback('Video took too long to load. Please retry.');
        }
      }, 9000);
    }

    return () => {
      if (stallWatchdogRef.current) window.clearTimeout(stallWatchdogRef.current);
    };
  }, [src, reloadKey]);

  // Sync playback speed
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed, src, reloadKey]);

  // Pause immediately when mid-roll ad interrupts, and resume cleanly when ad finishes
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    if (pausedByAd) {
      wasPausedByAdRef.current = true;
      vid.pause();
      setSettingsTab('none');
    } else if (wasPausedByAdRef.current) {
      wasPausedByAdRef.current = false;
      attemptSafePlay();
    }
  }, [pausedByAd]);

  // Real resolution scaling via synced canvas when user picks a lower quality tier (e.g., 480p / 360p / 240p)
  useEffect(() => {
    if (!isDownscaling) {
      setCanvasReady(false);
      return;
    }
    let rafId = 0;

    const drawFrame = () => {
      const vid = videoRef.current;
      const cvs = canvasRef.current;
      if (vid && cvs && vid.readyState >= 2 && vid.videoWidth > 0 && vid.videoHeight > 0) {
        const vw = vid.videoWidth || nativeDims.w;
        const vh = vid.videoHeight || nativeDims.h;
        const shortTarget = typeof selectedQuality === 'number' ? selectedQuality : nativeTier;
        const scale = Math.min(1, shortTarget / Math.min(vw, vh));
        const tw = Math.max(2, Math.round(vw * scale));
        const th = Math.max(2, Math.round(vh * scale));
        if (cvs.width !== tw || cvs.height !== th) {
          cvs.width = tw;
          cvs.height = th;
        }
        try {
          const ctx = cvs.getContext('2d');
          if (ctx) {
            ctx.drawImage(vid, 0, 0, tw, th);
            setCanvasReady(true);
          }
        } catch {
          // Cross-origin canvas restriction fallback: switch back to Auto so video stays visible
          setSelectedQuality('Auto');
          setCanvasReady(false);
          return;
        }
      }
      rafId = requestAnimationFrame(drawFrame);
    };

    rafId = requestAnimationFrame(drawFrame);
    return () => cancelAnimationFrame(rafId);
  }, [isDownscaling, selectedQuality, nativeDims.w, nativeDims.h, nativeTier]);

  const togglePlay = () => {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      allowAutoPlayRef.current = true;
      attemptSafePlay();
    } else {
      allowAutoPlayRef.current = false;
      vid.pause();
    }
    scheduleHideControls();
  };

  const toggleMute = () => {
    const vid = videoRef.current;
    if (!vid) return;
    const next = !vid.muted;
    vid.muted = next;
    setMuted(next);
    if (!next && vid.volume === 0) {
      vid.volume = 0.7;
      setVolume(0.7);
    }
    scheduleHideControls();
  };

  const handleVolumeChange = (val: number) => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.volume = val;
    vid.muted = val === 0;
    setVolume(val);
    setMuted(val === 0);
    scheduleHideControls();
  };

  const handleSeek = (val: number) => {
    const vid = videoRef.current;
    if (!vid || pausedByAd) return;
    vid.currentTime = val;
    setCurrentTime(val);
    onTimeProgress?.(val, Number.isFinite(vid.duration) ? vid.duration : duration);
    scheduleHideControls();
  };

  const toggleFullscreen = async () => {
    const el = containerRef.current;
    const orientationApi = screen.orientation as
      | { lock?: (orientation: string) => Promise<void>; unlock?: () => void }
      | undefined;

    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
      setPseudoFullscreen(false);
      try {
        orientationApi?.unlock?.();
      } catch {
        // ignore
      }
      return;
    }

    if (pseudoFullscreen) {
      setPseudoFullscreen(false);
      try {
        orientationApi?.unlock?.();
      } catch {
        // ignore
      }
      return;
    }

    const isLandscapeVideo = nativeDims.w >= nativeDims.h;
    let enteredNative = false;
    if (el?.requestFullscreen) {
      try {
        await el.requestFullscreen();
        enteredNative = true;
      } catch {
        enteredNative = false;
      }
    }
    if (!enteredNative) {
      setPseudoFullscreen(true);
    }

    // Match YouTube mobile fullscreen orientation: lock landscape for 16:9 videos, portrait for 9:16 videos
    try {
      await orientationApi?.lock?.(isLandscapeVideo ? 'landscape' : 'portrait');
    } catch {
      // Desktop / unsupported browsers ignore orientation lock safely
    }
  };

  const seekBySeconds = (delta: number, side: 'left' | 'right') => {
    const vid = videoRef.current;
    if (!vid || pausedByAd) return;
    const maxDur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : duration;
    const nextTime = Math.max(0, Math.min(maxDur || vid.currentTime + delta, vid.currentTime + delta));
    vid.currentTime = nextTime;
    setCurrentTime(nextTime);
    onTimeProgress?.(nextTime, maxDur);

    setSeekFeedback((prev) => ({
      side,
      seconds: prev && prev.side === side ? prev.seconds + Math.abs(delta) : Math.abs(delta),
      key: Date.now(),
    }));
    if (seekHideTimerRef.current) window.clearTimeout(seekHideTimerRef.current);
    seekHideTimerRef.current = window.setTimeout(() => {
      setSeekFeedback(null);
    }, 680);
  };

  const handleSurfaceTap = (e: React.MouseEvent<HTMLElement>) => {
    if (pausedByAd) return;
    if (settingsTab !== 'none') {
      setSettingsTab('none');
      return;
    }
    const rect = containerRef.current?.getBoundingClientRect();
    const side: 'left' | 'right' =
      rect && e.clientX - rect.left < rect.width / 2 ? 'left' : 'right';
    const now = Date.now();

    if (
      lastTapRef.current &&
      now - lastTapRef.current.time < 320 &&
      lastTapRef.current.side === side
    ) {
      if (singleTapTimerRef.current) {
        window.clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      lastTapRef.current = { time: now, side };
      seekBySeconds(side === 'right' ? 10 : -10, side);
      return;
    }

    lastTapRef.current = { time: now, side };
    if (singleTapTimerRef.current) window.clearTimeout(singleTapTimerRef.current);
    singleTapTimerRef.current = window.setTimeout(() => {
      singleTapTimerRef.current = null;
      if (controlsVisible && playing) {
        setControlsVisible(false);
      } else {
        scheduleHideControls();
      }
    }, 250);
  };

  const playedPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const bufferedPct = duration > 0 ? Math.min(100, (bufferedEnd / duration) * 100) : 0;
  const activeQualityText =
    selectedQuality === 'Auto'
      ? `Auto (${nativeTier}p)`
      : formatQualityLabel(selectedQuality);

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onKeyDown={(e) => {
        if (pausedByAd) return;
        if (e.key === 'ArrowLeft' || e.key === 'j' || e.key === 'J') {
          e.preventDefault();
          seekBySeconds(-10, 'left');
        } else if (e.key === 'ArrowRight' || e.key === 'l' || e.key === 'L') {
          e.preventDefault();
          seekBySeconds(10, 'right');
        } else if (e.key === ' ' || e.key === 'k' || e.key === 'K') {
          e.preventDefault();
          togglePlay();
        } else if (e.key === 'm' || e.key === 'M') {
          e.preventDefault();
          toggleMute();
        } else if (e.key === 'f' || e.key === 'F') {
          e.preventDefault();
          toggleFullscreen();
        }
      }}
      onMouseMove={scheduleHideControls}
      onMouseLeave={() => {
        if (playing && settingsTab === 'none') setControlsVisible(false);
      }}
      className={
        pseudoFullscreen
          ? 'fixed inset-0 z-[70] w-screen h-[100dvh] bg-black select-none group overflow-hidden focus:outline-none'
          : 'relative w-full h-full bg-black select-none group overflow-hidden focus:outline-none'
      }
    >
      <video
        ref={videoRef}
        key={`${src}-${reloadKey}`}
        src={src}
        poster={poster}
        preload="auto"
        autoPlay={!pausedByAd && initialAutoPlay}
        playsInline
        muted={muted}
        onClick={handleSurfaceTap}
        onLoadedMetadata={() => {
          const vid = videoRef.current;
          if (!vid) return;
          if (vid.videoWidth && vid.videoHeight) {
            setNativeDims({ w: vid.videoWidth, h: vid.videoHeight });
            hasDecodedFrameRef.current = true;
            if (stallWatchdogRef.current) window.clearTimeout(stallWatchdogRef.current);
          }
          if (Number.isFinite(vid.duration) && vid.duration > 0) {
            setDuration(vid.duration);
            const targetSeek = pendingResumeTimeRef.current ?? initialSeekSeconds;
            if (
              targetSeek > 1 &&
              (!didInitialSeekRef.current || pendingResumeTimeRef.current !== null) &&
              targetSeek < vid.duration - 2
            ) {
              didInitialSeekRef.current = true;
              pendingResumeTimeRef.current = null;
              vid.currentTime = targetSeek;
              setCurrentTime(targetSeek);
            }
            onMetadataDuration?.(vid.duration);
          }
          vid.playbackRate = playbackSpeed;
        }}
        onLoadedData={() => {
          const vid = videoRef.current;
          setBuffering(false);
          if (vid && vid.videoWidth > 0) {
            hasDecodedFrameRef.current = true;
            if (stallWatchdogRef.current) window.clearTimeout(stallWatchdogRef.current);
          }
        }}
        onCanPlay={() => {
          const vid = videoRef.current;
          setBuffering(false);
          if (vid && vid.videoWidth > 0) {
            hasDecodedFrameRef.current = true;
            if (stallWatchdogRef.current) window.clearTimeout(stallWatchdogRef.current);
          }
          if (vid && vid.paused && !pausedByAd && !playbackError && allowAutoPlayRef.current) {
            attemptSafePlay();
          }
        }}
        onSeeked={() => {
          const vid = videoRef.current;
          if (vid && vid.paused && !pausedByAd && !playbackError && allowAutoPlayRef.current) {
            attemptSafePlay();
          }
        }}
        onTimeUpdate={() => {
          const vid = videoRef.current;
          if (!vid || pausedByAd) return;
          if (vid.videoWidth > 0 && vid.videoHeight > 0) {
            hasDecodedFrameRef.current = true;
            if (stallWatchdogRef.current) window.clearTimeout(stallWatchdogRef.current);
          } else if (vid.currentTime >= 1.8) {
            triggerAutoFallback('Unable to decode video stream.');
            return;
          }
          setCurrentTime(vid.currentTime);
          if (vid.buffered.length > 0) {
            setBufferedEnd(vid.buffered.end(vid.buffered.length - 1));
          }
          onTimeProgress?.(
            vid.currentTime,
            Number.isFinite(vid.duration) ? vid.duration : duration
          );
        }}
        onProgress={() => {
          const vid = videoRef.current;
          if (vid && vid.buffered.length > 0) {
            setBufferedEnd(vid.buffered.end(vid.buffered.length - 1));
          }
        }}
        onWaiting={() => {
          setBuffering(true);
        }}
        onStalled={() => {
          setBuffering(true);
        }}
        onPlaying={() => {
          setPlaying(true);
          onPlayStateChange?.(true);
          setBuffering(false);
          setPlaybackError(null);
          autoRetryCountRef.current = 0;
          hasDecodedFrameRef.current = true;
          if (stallWatchdogRef.current) window.clearTimeout(stallWatchdogRef.current);
        }}
        onPlay={() => {
          setPlaying(true);
          onPlayStateChange?.(true);
          scheduleHideControls();
        }}
        onPause={() => {
          setPlaying(false);
          onPlayStateChange?.(false);
          setControlsVisible(true);
          const vid = videoRef.current;
          if (vid && !pausedByAd && Number.isFinite(vid.duration) && vid.duration > 0) {
            onTimeProgress?.(vid.currentTime, vid.duration);
          }
        }}
        onError={() => {
          triggerAutoFallback('Video failed to play. Please try again.');
        }}
        onEnded={onEnded}
        className={`absolute inset-0 w-full h-full object-contain bg-black cursor-pointer ${
          isDownscaling && canvasReady ? 'opacity-0' : 'opacity-100'
        }`}
      />

      {/* Downscaled Quality Canvas (only visible once a real frame is drawn) */}
      {isDownscaling && (
        <canvas
          ref={canvasRef}
          onClick={handleSurfaceTap}
          className={`absolute inset-0 w-full h-full object-contain cursor-pointer ${
            canvasReady ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
          }`}
        />
      )}

      {/* YouTube Fullscreen Top Title Bar */}
      {isFullscreen && !pausedByAd && (controlsVisible || !playing) && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute inset-x-0 top-0 z-20 bg-gradient-to-b from-black/80 via-black/40 to-transparent px-4 pt-3 pb-6 flex items-center gap-3 text-white"
        >
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label="Exit fullscreen"
            className="w-9 h-9 rounded-full bg-black/40 hover:bg-black/65 flex items-center justify-center cursor-pointer shrink-0"
          >
            <ChevronDown className="w-5 h-5" />
          </button>
          {title && (
            <h2 className="text-sm sm:text-base font-semibold truncate">{title}</h2>
          )}
        </div>
      )}

      {/* Buffering Spinner */}
      {!pausedByAd && !playbackError && buffering && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <Loader2 className="w-8 h-8 text-white/85 animate-spin" />
        </div>
      )}

      {/* Playback Error + Retry Overlay */}
      {!pausedByAd && playbackError && (
        <div className="absolute inset-0 z-30 bg-black/90 flex flex-col items-center justify-center gap-3 text-white px-6 text-center">
          <AlertCircle className="w-9 h-9 text-white/80" />
          <p className="text-sm sm:text-base font-semibold">{playbackError}</p>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              autoRetryCountRef.current = 0;
              setPlaybackError(null);
              setBuffering(true);
              if (onRetrySource) {
                onRetrySource();
              } else {
                setReloadKey((k) => k + 1);
              }
            }}
            className="h-9 px-5 rounded-full bg-white text-[#0f0f0f] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-white/90"
          >
            <RotateCw className="w-4 h-4" />
            <span>Retry video</span>
          </button>
        </div>
      )}

      {/* YouTube Double-Tap ±10s Seek Ripple Overlay */}
      {seekFeedback && !pausedByAd && (
        <div
          key={seekFeedback.key}
          className={`pointer-events-none absolute inset-y-0 z-10 w-[46%] flex flex-col items-center justify-center text-white bg-white/15 backdrop-blur-[1px] animate-pulse ${
            seekFeedback.side === 'left'
              ? 'left-0 rounded-r-full'
              : 'right-0 rounded-l-full'
          }`}
        >
          {seekFeedback.side === 'left' ? (
            <ChevronsLeft className="w-8 h-8 mb-1" />
          ) : (
            <ChevronsRight className="w-8 h-8 mb-1" />
          )}
          <span className="text-xs sm:text-sm font-semibold tabular-nums">
            {seekFeedback.seconds} seconds
          </span>
        </div>
      )}

      {/* Center YouTube Controls (-10s | Play/Pause | +10s) - Only Play/Pause button toggles pause */}
      {!pausedByAd && (!playing || controlsVisible) && settingsTab === 'none' && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 flex items-center gap-6 sm:gap-9"
        >
          <button
            type="button"
            onClick={() => {
              seekBySeconds(-10, 'left');
              scheduleHideControls();
            }}
            aria-label="Rewind 10 seconds"
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-black/50 hover:bg-black/75 text-white flex flex-col items-center justify-center cursor-pointer transition-transform active:scale-90"
          >
            <RotateCcw className="w-4 h-4 sm:w-5 sm:h-5" />
            <span className="text-[9px] font-bold leading-none -mt-0.5">10</span>
          </button>

          <button
            type="button"
            onClick={togglePlay}
            aria-label={playing ? 'Pause' : 'Play'}
            className="w-14 h-14 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center cursor-pointer transition-transform active:scale-95"
          >
            {playing ? (
              <Pause className="w-7 h-7 fill-white" />
            ) : (
              <Play className="w-7 h-7 fill-white ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              seekBySeconds(10, 'right');
              scheduleHideControls();
            }}
            aria-label="Forward 10 seconds"
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-black/50 hover:bg-black/75 text-white flex flex-col items-center justify-center cursor-pointer transition-transform active:scale-90"
          >
            <RotateCw className="w-4 h-4 sm:w-5 sm:h-5" />
            <span className="text-[9px] font-bold leading-none -mt-0.5">10</span>
          </button>
        </div>
      )}

      {/* YouTube-style Settings / Quality Popup */}
      {settingsTab !== 'none' && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute bottom-14 right-3 z-30 w-60 max-h-[70%] overflow-y-auto rounded-xl bg-[#161616]/95 backdrop-blur-md text-white shadow-2xl border border-white/10 py-1.5 text-xs sm:text-sm"
        >
          {settingsTab === 'main' && (
            <>
              <button
                type="button"
                onClick={() => setSettingsTab('quality')}
                className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-white/10 cursor-pointer"
              >
                <span className="font-medium">Quality</span>
                <span className="flex items-center gap-1 text-white/80 text-xs">
                  <span>{activeQualityText}</span>
                  <ChevronRight className="w-4 h-4" />
                </span>
              </button>
              <button
                type="button"
                onClick={() => setSettingsTab('speed')}
                className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-white/10 cursor-pointer"
              >
                <span className="font-medium">Playback speed</span>
                <span className="flex items-center gap-1 text-white/80 text-xs">
                  <span>{playbackSpeed === 1 ? 'Normal' : `${playbackSpeed}x`}</span>
                  <ChevronRight className="w-4 h-4" />
                </span>
              </button>
            </>
          )}

          {settingsTab === 'quality' && (
            <>
              <button
                type="button"
                onClick={() => setSettingsTab('main')}
                className="w-full px-3 py-2 flex items-center gap-2 border-b border-white/10 font-semibold hover:bg-white/10 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Quality</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedQuality('Auto');
                  setSettingsTab('none');
                }}
                className="w-full px-3.5 py-2 flex items-center justify-between hover:bg-white/10 cursor-pointer"
              >
                <span>Auto ({nativeTier}p)</span>
                {selectedQuality === 'Auto' && <Check className="w-4 h-4 text-[#ff1744]" />}
              </button>
              {availableQualities.map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => {
                    setSelectedQuality(tier);
                    setSettingsTab('none');
                  }}
                  className="w-full px-3.5 py-2 flex items-center justify-between hover:bg-white/10 cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <span>{tier}p</span>
                    {tier >= 720 && (
                      <span className="text-[10px] font-bold px-1 py-0.5 rounded bg-[#e11d48] text-white leading-none">
                        {tier >= 2160 ? '4K' : 'HD'}
                      </span>
                    )}
                  </span>
                  {selectedQuality === tier && <Check className="w-4 h-4 text-[#ff1744]" />}
                </button>
              ))}
            </>
          )}

          {settingsTab === 'speed' && (
            <>
              <button
                type="button"
                onClick={() => setSettingsTab('main')}
                className="w-full px-3 py-2 flex items-center gap-2 border-b border-white/10 font-semibold hover:bg-white/10 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Playback speed</span>
              </button>
              {PLAYBACK_SPEEDS.map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => {
                    setPlaybackSpeed(spd);
                    setSettingsTab('none');
                  }}
                  className="w-full px-3.5 py-2 flex items-center justify-between hover:bg-white/10 cursor-pointer"
                >
                  <span>{spd === 1 ? 'Normal' : `${spd}x`}</span>
                  {playbackSpeed === spd && <Check className="w-4 h-4 text-[#ff1744]" />}
                </button>
              ))}
            </>
          )}
        </div>
      )}

      {/* Bottom Gradient Controls */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/85 via-black/45 to-transparent pt-6 pb-2 px-3 transition-opacity duration-200 ${
          !pausedByAd && (controlsVisible || !playing || settingsTab !== 'none')
            ? 'opacity-100 pointer-events-auto'
            : 'opacity-0 pointer-events-none'
        }`}
      >
        {/* Scrubber Bar */}
        <div className="relative w-full h-4 flex items-center group/seek cursor-pointer">
          <div className="w-full h-1 group-hover/seek:h-1.5 transition-all rounded-full bg-white/25 overflow-hidden relative">
            <div
              className="absolute inset-y-0 left-0 bg-white/40"
              style={{ width: `${bufferedPct}%` }}
            />
            <div
              className="absolute inset-y-0 left-0 bg-[#ff0000]"
              style={{ width: `${playedPct}%` }}
            />
            {midrollAtSeconds !== null && !midrollDone && duration > 0 && (
              <div
                className="absolute top-0 bottom-0 w-1.5 -ml-0.5 bg-[#ffcc00] z-10 rounded-full"
                style={{
                  left: `${Math.min(98, Math.max(2, (midrollAtSeconds / duration) * 100))}%`,
                }}
              />
            )}
          </div>
          <input
            type="range"
            min={0}
            max={duration || 0}
            step={0.1}
            value={currentTime}
            onChange={(e) => handleSeek(Number(e.target.value))}
            aria-label="Seek video"
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          />
        </div>

        {/* Control Buttons Row */}
        <div className="flex items-center justify-between gap-2 text-white">
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={playing ? 'Pause' : 'Play'}
              className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/15 cursor-pointer"
            >
              {playing ? <Pause className="w-4 h-4 fill-white" /> : <Play className="w-4 h-4 fill-white" />}
            </button>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={muted ? 'Unmute' : 'Mute'}
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/15 cursor-pointer"
              >
                {muted || volume === 0 ? (
                  <VolumeX className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                onChange={(e) => handleVolumeChange(Number(e.target.value))}
                aria-label="Volume"
                className="hidden sm:block w-16 accent-white h-1 cursor-pointer"
              />
            </div>

            <span className="text-[11px] sm:text-xs font-medium tabular-nums text-white/90 ml-1">
              {formatDuration(currentTime)} / {formatDuration(duration)}
            </span>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {/* Quality Quick Pill */}
            <button
              type="button"
              onClick={() =>
                setSettingsTab((curr) => (curr === 'quality' ? 'none' : 'quality'))
              }
              className="h-7 px-2 rounded-md bg-white/15 hover:bg-white/25 text-[11px] font-semibold text-white cursor-pointer flex items-center gap-1"
            >
              <span>
                {selectedQuality === 'Auto' ? `${nativeTier}p` : `${selectedQuality}p`}
              </span>
              {(selectedQuality === 'Auto' ? nativeTier : selectedQuality) >= 720 && (
                <span className="text-[9px] font-bold px-1 rounded bg-[#e11d48] text-white leading-tight">
                  HD
                </span>
              )}
            </button>

            {/* Settings Gear */}
            <button
              type="button"
              onClick={() =>
                setSettingsTab((curr) => (curr === 'none' ? 'main' : 'none'))
              }
              aria-label="Quality and playback settings"
              className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/15 cursor-pointer"
            >
              <Settings
                className={`w-4 h-4 transition-transform duration-200 ${
                  settingsTab !== 'none' ? 'rotate-45' : ''
                }`}
              />
            </button>

            {/* Miniplayer */}
            {onMinimize && (
              <button
                type="button"
                onClick={onMinimize}
                aria-label="Minimize to miniplayer"
                title="Miniplayer"
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/15 cursor-pointer"
              >
                <PictureInPicture2 className="w-4 h-4" />
              </button>
            )}

            {/* Fullscreen */}
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/15 cursor-pointer"
            >
              {isFullscreen ? (
                <Minimize className="w-4 h-4" />
              ) : (
                <Maximize className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
