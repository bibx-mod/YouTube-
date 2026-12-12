/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef } from 'react';
import {
  ThumbsUp,
  ThumbsDown,
  MessageSquare,
  Share2,
  Volume2,
  VolumeX,
  Play,
  Plus,
  X,
  Send,
  Pencil,
  Settings,
  Check,
  Loader2,
  RotateCw,
} from 'lucide-react';
import type { ChannelProfile, CommentItem, VideoItem } from '../types';
import { useResolvedMediaUrl } from '../hooks/useResolvedMediaUrl';
import {
  computeMidrollSecond,
  formatCompactNumber,
  formatTimeAgo,
  getAvailableQualityTiers,
  getNativeQualityTier,
} from '../utils/media';
import { ShortsIcon } from './Icons';
import { VastAdOverlay } from './VastAdOverlay';

interface ShortsViewProps {
  videos: VideoItem[];
  comments: CommentItem[];
  myChannel: ChannelProfile;
  ownedVideoIds: string[];
  likedIds: string[];
  dislikedIds: string[];
  subscribedChannelIds: string[];
  onRecordView: (videoId: string) => void;
  onLike: (videoId: string) => void;
  onDislike: (videoId: string) => void;
  onToggleSubscribe: (channelId: string) => void;
  onShare: (video: VideoItem) => void;
  onEdit: (video: VideoItem) => void;
  onAddComment: (videoId: string, text: string) => void;
  onOpenUpload: () => void;
}

function ShortItemCard({
  video,
  commentsCount,
  isLiked,
  isDisliked,
  isSubscribed,
  isOwner,
  muted,
  onToggleMute,
  onRecordView,
  onLike,
  onDislike,
  onToggleSubscribe,
  onOpenComments,
  onShare,
  onEdit,
}: {
  video: VideoItem;
  commentsCount: number;
  isLiked: boolean;
  isDisliked: boolean;
  isSubscribed: boolean;
  isOwner: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onRecordView: () => void;
  onLike: () => void;
  onDislike: () => void;
  onToggleSubscribe: () => void;
  onOpenComments: () => void;
  onShare: () => void;
  onEdit: () => void;
}) {
  const [hasEntered, setHasEntered] = useState(false);
  const { url: playableUrl, error: sourceError, retry: retrySource } = useResolvedMediaUrl(
    hasEntered ? video : null
  );
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const autoRetryCountRef = useRef(0);
  const [paused, setPaused] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const [adPhase, setAdPhase] = useState<'preroll' | 'content' | 'midroll' | 'postroll'>('preroll');
  const [midrollDone, setMidrollDone] = useState(false);
  const [postrollCompleted, setPostrollCompleted] = useState(false);
  const midrollAtRef = useRef<number | null>(null);
  const [nativeDims, setNativeDims] = useState<{ w: number; h: number }>({
    w: video.width || 720,
    h: video.height || 1280,
  });
  const [selectedQuality, setSelectedQuality] = useState<'Auto' | number>('Auto');
  const [qualityMenuOpen, setQualityMenuOpen] = useState(false);
  const [canvasReady, setCanvasReady] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const nativeTier = getNativeQualityTier(nativeDims.w, nativeDims.h);
  const availableQualities = getAvailableQualityTiers(nativeDims.w, nativeDims.h);
  const isDownscaling = selectedQuality !== 'Auto' && selectedQuality < nativeTier;

  const attemptShortPlay = async () => {
    const el = videoRef.current;
    if (!el || !isVisible || adPhase !== 'content') return;
    try {
      await el.play();
      setPaused(false);
      setPlaybackError(null);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      el.muted = true;
      if (!muted) onToggleMute();
      try {
        await el.play();
        setPaused(false);
        setPlaybackError(null);
      } catch {
        setPaused(true);
      }
    }
  };

  const triggerShortFallback = () => {
    if (autoRetryCountRef.current < 2) {
      autoRetryCountRef.current += 1;
      setPlaybackError(null);
      setBuffering(true);
      setSelectedQuality('Auto');
      setCanvasReady(false);
      if (autoRetryCountRef.current === 2) {
        retrySource();
      } else {
        setReloadKey((k) => k + 1);
      }
    } else {
      setBuffering(false);
      setPlaybackError('Unable to play this Short.');
    }
  };

  React.useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        const visible = Boolean(entries[0]?.isIntersecting);
        setIsVisible(visible);
        if (visible) {
          setHasEntered(true);
          onRecordView();
        } else {
          videoRef.current?.pause();
        }
      },
      { threshold: 0.6 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [onRecordView]);

  React.useEffect(() => {
    if (!isVisible || adPhase !== 'content' || playbackError) return;
    if (videoRef.current && !paused) {
      attemptShortPlay();
    }
  }, [isVisible, adPhase, playableUrl, paused, reloadKey]);

  React.useEffect(() => {
    if (!isDownscaling || adPhase !== 'content') {
      setCanvasReady(false);
      return;
    }
    let rafId = 0;
    const draw = () => {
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
          setSelectedQuality('Auto');
          setCanvasReady(false);
          return;
        }
      }
      rafId = requestAnimationFrame(draw);
    };
    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [isDownscaling, adPhase, selectedQuality, nativeDims.w, nativeDims.h, nativeTier]);

  const togglePlay = () => {
    if (adPhase !== 'content') return;
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      attemptShortPlay();
    } else {
      el.pause();
      setPaused(true);
    }
  };

  return (
    <div
      ref={containerRef}
      className="snap-start shrink-0 w-full h-[calc(100vh-112px)] md:h-[calc(100vh-80px)] flex items-center justify-center md:py-3"
    >
      <div className="relative w-full h-full md:w-auto md:aspect-[9/16] md:max-h-full bg-black md:rounded-2xl overflow-hidden shadow-lg">
        {isVisible && adPhase === 'preroll' && (
          <VastAdOverlay
            key={`short-pre-${video.id}`}
            placement="preroll"
            compact
            onComplete={() => setAdPhase('content')}
          />
        )}

        {isVisible && adPhase === 'midroll' && (
          <VastAdOverlay
            key={`short-mid-${video.id}`}
            placement="midroll"
            compact
            onComplete={() => {
              setMidrollDone(true);
              setAdPhase('content');
            }}
          />
        )}

        {isVisible && adPhase === 'postroll' && (
          <VastAdOverlay
            key={`short-post-${video.id}`}
            placement="postroll"
            compact
            onComplete={() => {
              setPostrollCompleted(true);
              setAdPhase('content');
            }}
          />
        )}

        {(adPhase === 'content' || adPhase === 'midroll') && playableUrl ? (
          <>
            <video
              key={`${playableUrl}-${reloadKey}`}
              ref={videoRef}
              src={playableUrl}
              poster={video.thumbnailUrl}
              preload="auto"
              loop={postrollCompleted}
              playsInline
              autoPlay={isVisible && adPhase === 'content'}
              muted={muted}
              onLoadedMetadata={() => {
                const vid = videoRef.current;
                if (!vid) return;
                if (vid.videoWidth && vid.videoHeight) {
                  setNativeDims({ w: vid.videoWidth, h: vid.videoHeight });
                }
                if (Number.isFinite(vid.duration) && vid.duration > 0 && midrollAtRef.current === null) {
                  midrollAtRef.current = computeMidrollSecond(vid.duration);
                }
              }}
              onCanPlay={() => {
                setBuffering(false);
                if (isVisible && adPhase === 'content' && !paused && videoRef.current?.paused) {
                  attemptShortPlay();
                }
              }}
              onPlaying={() => {
                setBuffering(false);
                setPaused(false);
                setPlaybackError(null);
                autoRetryCountRef.current = 0;
              }}
              onWaiting={() => setBuffering(true)}
              onStalled={() => setBuffering(true)}
              onTimeUpdate={() => {
                const vid = videoRef.current;
                if (!vid || adPhase !== 'content') return;
                if (vid.currentTime >= 1.8 && (vid.videoWidth === 0 || vid.videoHeight === 0)) {
                  triggerShortFallback();
                  return;
                }
                if (midrollDone) return;
                if (midrollAtRef.current === null && Number.isFinite(vid.duration) && vid.duration > 0) {
                  midrollAtRef.current = computeMidrollSecond(vid.duration);
                }
                if (midrollAtRef.current !== null && vid.currentTime >= midrollAtRef.current) {
                  vid.pause();
                  setAdPhase('midroll');
                }
              }}
              onClick={togglePlay}
              onError={triggerShortFallback}
              onEnded={() => {
                if (!midrollDone) {
                  setAdPhase('midroll');
                } else if (!postrollCompleted) {
                  setAdPhase('postroll');
                }
              }}
              className={`w-full h-full ${
                nativeDims.w > nativeDims.h ? 'object-contain' : 'object-cover'
              } cursor-pointer ${
                isDownscaling && canvasReady ? 'opacity-0' : 'opacity-100'
              }`}
            />
            {isDownscaling && (
              <canvas
                ref={canvasRef}
                onClick={togglePlay}
                className={`absolute inset-0 w-full h-full ${
                  nativeDims.w > nativeDims.h ? 'object-contain' : 'object-cover'
                } cursor-pointer ${
                  canvasReady ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
                }`}
              />
            )}
          </>
        ) : (
          <img
            src={video.thumbnailUrl}
            alt={video.title}
            className="w-full h-full object-cover"
          />
        )}

        {/* Scrim */}
        <div className="absolute inset-0 bg-gradient-to-b from-black/20 via-transparent to-black/75 pointer-events-none" />

        {/* Buffering indicator */}
        {adPhase === 'content' && !paused && buffering && !playbackError && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <Loader2 className="w-7 h-7 text-white/85 animate-spin" />
          </div>
        )}

        {/* Playback or source error recovery */}
        {adPhase === 'content' && (playbackError || sourceError) && (
          <div className="absolute inset-0 z-20 bg-black/80 flex flex-col items-center justify-center gap-3 px-4 text-center text-white">
            <p className="text-xs sm:text-sm font-semibold">{playbackError || sourceError}</p>
            <button
              type="button"
              onClick={() => {
                autoRetryCountRef.current = 0;
                setPlaybackError(null);
                retrySource();
              }}
              className="h-9 px-4 rounded-full bg-white text-[#0f0f0f] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        )}

        {/* Pause indicator */}
        {paused && !playbackError && !sourceError && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="w-14 h-14 rounded-full bg-black/55 text-white flex items-center justify-center">
              <Play className="w-7 h-7 fill-white ml-0.5" />
            </div>
          </div>
        )}

        {/* Top-right Quality + Mute controls */}
        <div className="absolute top-3 right-3 z-20 flex items-center gap-2">
          <div className="relative">
            <button
              type="button"
              onClick={() => setQualityMenuOpen((o) => !o)}
              aria-label="Video quality"
              className="h-9 px-3 rounded-full bg-black/45 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:bg-black/65"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>{selectedQuality === 'Auto' ? `${nativeTier}p` : `${selectedQuality}p`}</span>
            </button>

            {qualityMenuOpen && (
              <div className="absolute right-0 top-11 w-44 rounded-xl bg-[#161616]/95 backdrop-blur-md text-white shadow-2xl border border-white/10 py-1 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedQuality('Auto');
                    setQualityMenuOpen(false);
                  }}
                  className="w-full px-3 py-2 flex items-center justify-between hover:bg-white/10 cursor-pointer"
                >
                  <span>Auto ({nativeTier}p)</span>
                  {selectedQuality === 'Auto' && <Check className="w-3.5 h-3.5 text-[#ff1744]" />}
                </button>
                {availableQualities.map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => {
                      setSelectedQuality(tier);
                      setQualityMenuOpen(false);
                    }}
                    className="w-full px-3 py-2 flex items-center justify-between hover:bg-white/10 cursor-pointer"
                  >
                    <span>{tier}p{tier >= 720 ? ' HD' : ''}</span>
                    {selectedQuality === tier && <Check className="w-3.5 h-3.5 text-[#ff1744]" />}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute' : 'Mute'}
            className="w-9 h-9 rounded-full bg-black/45 text-white flex items-center justify-center cursor-pointer hover:bg-black/65"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>

        {/* Bottom-left metadata */}
        <div className="absolute bottom-4 left-3 right-16 z-10 text-white space-y-2.5">
          <div className="flex items-center gap-2.5">
            <img
              src={video.channelAvatar}
              alt={video.channelName}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-cover"
            />
            <span className="text-sm font-semibold truncate">{video.channelHandle}</span>
            {!isOwner && (
              <button
                type="button"
                onClick={onToggleSubscribe}
                className={`h-8 px-3.5 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                  isSubscribed
                    ? 'bg-white/25 text-white'
                    : 'bg-white text-[#0f0f0f]'
                }`}
              >
                {isSubscribed ? 'Subscribed' : 'Subscribe'}
              </button>
            )}
          </div>
          <p className="text-sm font-medium line-clamp-2 leading-snug">{video.title}</p>
        </div>

        {/* Right-side vertical actions */}
        <div className="absolute bottom-4 right-2.5 z-10 flex flex-col items-center gap-4 text-white">
          <button type="button" onClick={onLike} className="flex flex-col items-center gap-1 cursor-pointer">
            <span
              className={`w-11 h-11 rounded-full flex items-center justify-center ${
                isLiked ? 'bg-white text-[#0f0f0f]' : 'bg-black/45 text-white'
              }`}
            >
              <ThumbsUp className={`w-5 h-5 ${isLiked ? 'fill-current' : ''}`} />
            </span>
            <span className="text-xs font-medium tabular-nums">
              {formatCompactNumber(video.likes)}
            </span>
          </button>

          <button type="button" onClick={onDislike} className="flex flex-col items-center gap-1 cursor-pointer">
            <span
              className={`w-11 h-11 rounded-full flex items-center justify-center ${
                isDisliked ? 'bg-white text-[#0f0f0f]' : 'bg-black/45 text-white'
              }`}
            >
              <ThumbsDown className={`w-5 h-5 ${isDisliked ? 'fill-current' : ''}`} />
            </span>
            <span className="text-xs font-medium">Dislike</span>
          </button>

          <button type="button" onClick={onOpenComments} className="flex flex-col items-center gap-1 cursor-pointer">
            <span className="w-11 h-11 rounded-full bg-black/45 text-white flex items-center justify-center">
              <MessageSquare className="w-5 h-5" />
            </span>
            <span className="text-xs font-medium tabular-nums">
              {formatCompactNumber(commentsCount)}
            </span>
          </button>

          <button type="button" onClick={onShare} className="flex flex-col items-center gap-1 cursor-pointer">
            <span className="w-11 h-11 rounded-full bg-black/45 text-white flex items-center justify-center">
              <Share2 className="w-5 h-5" />
            </span>
            <span className="text-xs font-medium">Share</span>
          </button>

          {isOwner && (
            <button type="button" onClick={onEdit} className="flex flex-col items-center gap-1 cursor-pointer">
              <span className="w-11 h-11 rounded-full bg-black/45 text-white flex items-center justify-center">
                <Pencil className="w-5 h-5" />
              </span>
              <span className="text-xs font-medium">Edit</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function ShortsView({
  videos,
  comments,
  myChannel,
  ownedVideoIds,
  likedIds,
  dislikedIds,
  subscribedChannelIds,
  onRecordView,
  onLike,
  onDislike,
  onToggleSubscribe,
  onShare,
  onEdit,
  onAddComment,
  onOpenUpload,
}: ShortsViewProps) {
  const [muted, setMuted] = useState(false);
  const [commentsVideoId, setCommentsVideoId] = useState<string | null>(null);
  const [commentText, setCommentText] = useState('');

  if (videos.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-24 px-4 text-center">
        <div className="w-16 h-16 rounded-full bg-[#f2f2f2] dark:bg-[#272727] flex items-center justify-center text-[#0f0f0f] dark:text-[#f1f1f1] mb-4">
          <ShortsIcon active className="w-8 h-8" />
        </div>
        <h2 className="text-lg font-semibold text-[#0f0f0f] dark:text-[#f1f1f1]">No Shorts yet</h2>
        <p className="text-sm text-[#606060] dark:text-[#aaaaaa] mt-1 max-w-xs">
          Upload a short vertical video to see it here.
        </p>
        <button
          type="button"
          onClick={onOpenUpload}
          className="mt-5 h-10 px-5 rounded-full bg-[#0f0f0f] dark:bg-[#f1f1f1] text-white dark:text-[#0f0f0f] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Create</span>
        </button>
      </div>
    );
  }

  const activeComments = commentsVideoId
    ? comments.filter((c) => c.videoId === commentsVideoId)
    : [];

  return (
    <>
      <div className="snap-y snap-mandatory overflow-y-auto h-[calc(100vh-112px)] md:h-[calc(100vh-56px)] no-scrollbar bg-black md:bg-transparent">
        {videos.map((video) => (
          <ShortItemCard
            key={video.id}
            video={video}
            commentsCount={comments.filter((c) => c.videoId === video.id).length}
            isLiked={likedIds.includes(video.id)}
            isDisliked={dislikedIds.includes(video.id)}
            isSubscribed={subscribedChannelIds.includes(video.channelId)}
            isOwner={video.channelId === myChannel.id || ownedVideoIds.includes(video.id)}
            muted={muted}
            onToggleMute={() => setMuted((m) => !m)}
            onRecordView={() => onRecordView(video.id)}
            onLike={() => onLike(video.id)}
            onDislike={() => onDislike(video.id)}
            onToggleSubscribe={() => onToggleSubscribe(video.channelId)}
            onOpenComments={() => setCommentsVideoId(video.id)}
            onShare={() => onShare(video)}
            onEdit={() => onEdit(video)}
          />
        ))}
      </div>

      {/* Comments Bottom Sheet */}
      {commentsVideoId && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-end md:items-center justify-center"
          onClick={() => setCommentsVideoId(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full md:max-w-md h-[65vh] bg-white dark:bg-[#212121] rounded-t-2xl md:rounded-2xl flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-black/10 dark:border-white/10">
              <h3 className="text-base font-bold text-[#0f0f0f] dark:text-[#f1f1f1] tabular-nums">
                Comments ({activeComments.length})
              </h3>
              <button
                type="button"
                onClick={() => setCommentsVideoId(null)}
                aria-label="Close comments"
                className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[#f2f2f2] dark:hover:bg-[#3f3f3f] text-[#0f0f0f] dark:text-[#f1f1f1] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {activeComments.map((c) => (
                <div key={c.id} className="flex items-start gap-3">
                  <img
                    src={c.authorAvatar}
                    alt={c.authorName}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-full object-cover shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs text-[#606060] dark:text-[#aaaaaa]">
                      <span className="font-semibold text-[#0f0f0f] dark:text-[#f1f1f1] mr-2">
                        {c.authorHandle}
                      </span>
                      <span>{formatTimeAgo(c.createdAtMs)}</span>
                    </div>
                    <p className="text-sm text-[#0f0f0f] dark:text-[#f1f1f1] mt-0.5 break-words">
                      {c.text}
                    </p>
                  </div>
                </div>
              ))}
              {activeComments.length === 0 && (
                <p className="text-sm text-[#606060] dark:text-[#aaaaaa] text-center py-8">
                  No comments yet.
                </p>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!commentText.trim()) return;
                onAddComment(commentsVideoId, commentText.trim());
                setCommentText('');
              }}
              className="p-3 border-t border-black/10 dark:border-white/10 flex items-center gap-2.5"
            >
              <img
                src={myChannel.avatar}
                alt={myChannel.name}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover shrink-0"
              />
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Add a comment..."
                className="flex-1 h-9 px-3 rounded-full bg-[#f2f2f2] dark:bg-[#272727] text-sm text-[#0f0f0f] dark:text-[#f1f1f1] placeholder-[#606060] dark:placeholder-[#aaaaaa] focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Send comment"
                className="w-9 h-9 rounded-full bg-[#065fd4] text-white flex items-center justify-center shrink-0 cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
