/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Play, Pause, X, Maximize2, VolumeX, Volume2 } from 'lucide-react';
import type { VideoItem } from '../types';
import { useResolvedMediaUrl } from '../hooks/useResolvedMediaUrl';

export interface MiniplayerSession {
  video: VideoItem;
  playableUrl?: string;
  currentTime: number;
  playing: boolean;
  prerollCompleted: boolean;
  midrollDone: boolean;
}

interface MiniplayerProps {
  session: MiniplayerSession;
  onExpand: (liveTime: number, isPlaying: boolean) => void;
  onClose: () => void;
  onSaveProgress: (videoId: string, currentTime: number, duration: number) => void;
}

export function Miniplayer({
  session,
  onExpand,
  onClose,
  onSaveProgress,
}: MiniplayerProps) {
  const [forceResolve, setForceResolve] = useState(false);
  // Use passed playableUrl immediately if valid; fall back to useResolvedMediaUrl if missing or errored
  const { url: resolvedUrl } = useResolvedMediaUrl(
    !session.playableUrl || forceResolve ? session.video : null
  );
  const activeUrl = (!forceResolve ? session.playableUrl : '') || resolvedUrl;

  const videoRef = useRef<HTMLVideoElement>(null);
  const didSeekRef = useRef(false);
  const shouldPlayRef = useRef(session.playing);
  const playPendingRef = useRef(false);
  const lastSavedAtRef = useRef(0);

  const [playing, setPlaying] = useState(session.playing);
  const [muted, setMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(session.currentTime);
  const [duration, setDuration] = useState(session.video.durationSeconds || 0);

  const isPortraitLong =
    !session.video.isShort &&
    Boolean(session.video.width && session.video.height && session.video.height > session.video.width);

  useEffect(() => {
    didSeekRef.current = false;
    playPendingRef.current = false;
    shouldPlayRef.current = session.playing;
    setCurrentTime(session.currentTime);
    setPlaying(session.playing);
  }, [session.video.id, activeUrl]);

  const tryPlay = useCallback(async () => {
    const vid = videoRef.current;
    if (!vid || playPendingRef.current || !shouldPlayRef.current) return;
    if (!vid.paused) {
      setPlaying(true);
      return;
    }
    playPendingRef.current = true;
    try {
      await vid.play();
      setPlaying(true);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        playPendingRef.current = false;
        return;
      }
      // Browser blocked unmuted autoplay after navigation — mute briefly & keep live video running
      vid.muted = true;
      setMuted(true);
      try {
        await vid.play();
        setPlaying(true);
      } catch (mutedErr) {
        if (!(mutedErr instanceof DOMException && mutedErr.name === 'AbortError')) {
          setPlaying(false);
        }
      }
    } finally {
      playPendingRef.current = false;
    }
  }, []);

  // Kick off playback as soon as URL mounts or becomes ready (even if onCanPlay already fired)
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !activeUrl) return;
    if (shouldPlayRef.current && vid.readyState >= 2 && vid.paused) {
      tryPlay();
    }
  }, [activeUrl, tryPlay]);

  const togglePlay = (e: React.MouseEvent) => {
    e.stopPropagation();
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      shouldPlayRef.current = true;
      tryPlay();
    } else {
      shouldPlayRef.current = false;
      vid.pause();
      setPlaying(false);
    }
  };

  const toggleMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    const vid = videoRef.current;
    if (!vid) return;
    const next = !vid.muted;
    vid.muted = next;
    setMuted(next);
  };

  const handleExpand = () => {
    const vid = videoRef.current;
    const liveTime =
      vid && Number.isFinite(vid.currentTime) ? vid.currentTime : currentTime;
    const isPlaying = vid ? !vid.paused || shouldPlayRef.current : playing;
    onExpand(liveTime, isPlaying);
  };

  const pct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      role="region"
      aria-label="Miniplayer"
      className="fixed bottom-14 left-0 right-0 md:left-auto md:bottom-4 md:right-4 md:w-[340px] z-40 bg-white/95 dark:bg-[#212121]/95 backdrop-blur-md border-t border-black/10 dark:border-white/10 md:border md:rounded-xl shadow-2xl overflow-hidden"
    >
      <div className="flex items-center md:block">
        {/* Live video preview */}
        <div
          onClick={handleExpand}
          className="relative w-28 h-16 md:w-full md:h-auto md:aspect-video bg-black shrink-0 overflow-hidden cursor-pointer group"
        >
          {activeUrl ? (
            <video
              key={activeUrl}
              ref={videoRef}
              src={activeUrl}
              poster={session.video.thumbnailUrl}
              autoPlay={session.playing}
              muted={muted}
              playsInline
              preload="auto"
              onLoadedMetadata={() => {
                const vid = videoRef.current;
                if (!vid) return;
                if (Number.isFinite(vid.duration) && vid.duration > 0) {
                  setDuration(vid.duration);
                }
                if (
                  !didSeekRef.current &&
                  session.currentTime > 0.5 &&
                  (!vid.duration || session.currentTime < vid.duration - 1)
                ) {
                  didSeekRef.current = true;
                  vid.currentTime = session.currentTime;
                }
                if (shouldPlayRef.current && vid.paused) {
                  tryPlay();
                }
              }}
              onLoadedData={() => {
                const vid = videoRef.current;
                if (vid && shouldPlayRef.current && vid.paused) {
                  tryPlay();
                }
              }}
              onSeeked={() => {
                const vid = videoRef.current;
                if (vid && shouldPlayRef.current && vid.paused) {
                  tryPlay();
                }
              }}
              onCanPlay={() => {
                const vid = videoRef.current;
                if (vid && shouldPlayRef.current && vid.paused) {
                  tryPlay();
                }
              }}
              onTimeUpdate={() => {
                const vid = videoRef.current;
                if (!vid) return;
                setCurrentTime(vid.currentTime);
                const dur = Number.isFinite(vid.duration) ? vid.duration : duration;
                if (dur > 5) {
                  const now = Date.now();
                  if (now - lastSavedAtRef.current >= 2000) {
                    lastSavedAtRef.current = now;
                    onSaveProgress(session.video.id, vid.currentTime, dur);
                  }
                }
              }}
              onPlaying={() => setPlaying(true)}
              onPlay={() => setPlaying(true)}
              onPause={() => {
                const vid = videoRef.current;
                // Do not show paused state if seeking or waiting to auto-resume
                if (vid && vid.seeking && shouldPlayRef.current) return;
                if (!shouldPlayRef.current) {
                  setPlaying(false);
                } else if (vid && vid.paused && !vid.ended) {
                  // Only flip UI to paused if an explicit external pause occurred
                  setPlaying(false);
                }
              }}
              onError={() => {
                if (!forceResolve && session.playableUrl) {
                  setForceResolve(true);
                }
              }}
              onEnded={() => {
                shouldPlayRef.current = false;
                setPlaying(false);
                handleExpand();
              }}
              className="absolute inset-0 w-full h-full object-contain bg-black"
            />
          ) : (
            <img
              src={session.video.thumbnailUrl}
              alt={session.video.title}
              referrerPolicy="no-referrer"
              className={`absolute inset-0 w-full h-full ${isPortraitLong ? 'object-contain bg-black' : 'object-cover'}`}
            />
          )}

          {/* Quick Mute / Unmute badge if Miniplayer auto-muted */}
          {muted && activeUrl && (
            <button
              type="button"
              onClick={toggleMute}
              aria-label="Unmute miniplayer"
              title="Tap to unmute"
              className="absolute bottom-1.5 left-1.5 z-10 h-6 px-2 rounded-full bg-black/75 hover:bg-black text-white text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <VolumeX className="w-3 h-3" />
              <span className="hidden md:inline">Unmute</span>
            </button>
          )}

          {!muted && activeUrl && (
            <button
              type="button"
              onClick={toggleMute}
              aria-label="Mute miniplayer"
              className="hidden md:flex absolute bottom-1.5 left-1.5 z-10 w-7 h-7 rounded-full bg-black/65 hover:bg-black text-white items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5" />
            </button>
          )}

          {/* Desktop hover Expand / Close controls */}
          <div className="hidden md:flex items-center justify-between absolute top-2 right-2 gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleExpand();
              }}
              aria-label="Expand player"
              title="Expand"
              className="w-8 h-8 rounded-full bg-black/70 hover:bg-black text-white flex items-center justify-center cursor-pointer"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
              aria-label="Close miniplayer"
              title="Close"
              className="w-8 h-8 rounded-full bg-black/70 hover:bg-black text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Title + Play/Pause + Close */}
        <div className="flex-1 min-w-0 flex items-center justify-between gap-2 px-3 py-1.5 md:py-2.5">
          <button
            type="button"
            onClick={handleExpand}
            className="flex-1 min-w-0 text-left cursor-pointer"
          >
            <div className="text-xs sm:text-[13px] font-semibold text-[#0f0f0f] dark:text-[#f1f1f1] truncate">
              {session.video.title}
            </div>
            <div className="text-[11px] text-[#606060] dark:text-[#aaaaaa] truncate">
              {session.video.channelName}
            </div>
          </button>

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={playing ? 'Pause' : 'Play'}
              className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center hover:bg-[#f2f2f2] dark:hover:bg-[#3f3f3f] text-[#0f0f0f] dark:text-[#f1f1f1] cursor-pointer"
            >
              {playing ? (
                <Pause className="w-5 h-5 fill-current" />
              ) : (
                <Play className="w-5 h-5 fill-current ml-0.5" />
              )}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
              aria-label="Close miniplayer"
              className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center hover:bg-[#f2f2f2] dark:hover:bg-[#3f3f3f] text-[#0f0f0f] dark:text-[#f1f1f1] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

      {/* Progress Indicator */}
      <div className="h-[2px] w-full bg-black/10 dark:bg-white/10">
        <div className="h-full bg-[#ff0000]" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
