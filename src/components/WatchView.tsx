/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  ThumbsUp,
  ThumbsDown,
  Share2,
  Trash2,
  ChevronDown,
  ChevronUp,
  Send,
  ArrowLeft,
  RotateCcw,
  Pencil,
} from 'lucide-react';
import type { ChannelProfile, CommentItem, VideoItem, WatchProgressItem } from '../types';
import { useResolvedMediaUrl } from '../hooks/useResolvedMediaUrl';
import {
  computeMidrollSecond,
  formatCompactNumber,
  formatTimeAgo,
  formatViews,
} from '../utils/media';
import { VideoCard } from './VideoCard';
import { VastAdOverlay } from './VastAdOverlay';
import { YouTubePlayer } from './YouTubePlayer';

interface WatchViewProps {
  video: VideoItem;
  upNextVideos: VideoItem[];
  comments: CommentItem[];
  myChannel: ChannelProfile;
  ownedVideoIds: string[];
  watchProgressMap: Record<string, WatchProgressItem>;
  isLiked: boolean;
  isDisliked: boolean;
  isSubscribed: boolean;
  onBack: () => void;
  onSelectVideo: (video: VideoItem) => void;
  onLike: (videoId: string) => void;
  onDislike: (videoId: string) => void;
  onToggleSubscribe: (channelId: string) => void;
  onShare: (video: VideoItem) => void;
  onEdit: (video: VideoItem) => void;
  onDelete: (video: VideoItem) => void;
  onAddComment: (videoId: string, text: string) => void;
  onSaveProgress: (videoId: string, currentTime: number, duration: number) => void;
  onClearProgress: (videoId: string) => void;
}

function pickSessionMidrollSecond(duration: number, resumeFrom: number): number {
  const base = computeMidrollSecond(duration);
  if (resumeFrom <= 5 || duration <= 12) return base;
  const remaining = duration - resumeFrom;
  if (remaining > 16) {
    return Math.max(base, Math.min(duration - 5, Math.round(resumeFrom + remaining * 0.48)));
  }
  if (remaining > 6) {
    return Math.round(resumeFrom + remaining * 0.5);
  }
  return Math.max(2, Math.floor(duration - 2));
}

export function WatchView({
  video,
  upNextVideos,
  comments,
  myChannel,
  ownedVideoIds,
  watchProgressMap,
  isLiked,
  isDisliked,
  isSubscribed,
  onBack,
  onSelectVideo,
  onLike,
  onDislike,
  onToggleSubscribe,
  onShare,
  onEdit,
  onDelete,
  onAddComment,
  onSaveProgress,
  onClearProgress,
}: WatchViewProps) {
  const {
    url: playableUrl,
    loading: videoLoading,
    error: videoError,
    retry: retryVideoSource,
  } = useResolvedMediaUrl(video);
  const [adPhase, setAdPhase] = useState<'preroll' | 'content' | 'midroll' | 'postroll' | 'ended'>('preroll');
  const [midrollAtSeconds, setMidrollAtSeconds] = useState<number | null>(null);
  const [midrollDone, setMidrollDone] = useState(false);
  const [resumeAt, setResumeAt] = useState<number>(() => watchProgressMap[video.id]?.currentTime || 0);
  const [descExpanded, setDescExpanded] = useState(false);
  const [mobileCommentsOpen, setMobileCommentsOpen] = useState(false);
  const [commentText, setCommentText] = useState('');

  const lastSaveStampRef = useRef<number>(0);
  const latestPosRef = useRef<{ time: number; duration: number } | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    setAdPhase('preroll');
    setMidrollAtSeconds(null);
    setMidrollDone(false);
    setResumeAt(watchProgressMap[video.id]?.currentTime || 0);
    lastSaveStampRef.current = 0;
    latestPosRef.current = null;
    setDescExpanded(false);
    setMobileCommentsOpen(false);
    return () => {
      if (latestPosRef.current && latestPosRef.current.duration > 5) {
        onSaveProgress(video.id, latestPosRef.current.time, latestPosRef.current.duration);
      }
    };
  }, [video.id]);

  const videoComments = comments.filter((c) => c.videoId === video.id);
  const checkOwner = (v: VideoItem) => v.channelId === myChannel.id || ownedVideoIds.includes(v.id);
  const isOwner = checkOwner(video);

  const submitComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    onAddComment(video.id, commentText.trim());
    setCommentText('');
  };

  return (
    <div className="w-full max-w-[1440px] mx-auto pb-20 md:pb-10 lg:px-6 lg:pt-4">
      <div className="flex flex-col lg:flex-row gap-6">
        {/* Primary Column: Player + Metadata + Comments */}
        <div className="flex-1 min-w-0">
          {/* Video Player (sticky on mobile like YouTube app) */}
          <div className="sticky top-14 z-30 md:static bg-black w-full aspect-video sm:rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back"
              className="md:hidden absolute top-2.5 left-2.5 z-40 w-9 h-9 rounded-full bg-black/50 text-white flex items-center justify-center cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            {adPhase === 'preroll' && (
              <VastAdOverlay
                key={`pre-${video.id}`}
                placement="preroll"
                onComplete={() => setAdPhase('content')}
              />
            )}

            {adPhase === 'midroll' && (
              <VastAdOverlay
                key={`mid-${video.id}`}
                placement="midroll"
                onComplete={() => {
                  setMidrollDone(true);
                  setAdPhase('content');
                }}
              />
            )}

            {adPhase === 'postroll' && (
              <VastAdOverlay
                key={`post-${video.id}`}
                placement="postroll"
                onComplete={() => setAdPhase('ended')}
              />
            )}

            {adPhase === 'ended' && (
              <div className="absolute inset-0 z-20 bg-black/80 flex flex-col items-center justify-center gap-3 text-white">
                <button
                  type="button"
                  onClick={() => {
                    setMidrollDone(false);
                    setMidrollAtSeconds(null);
                    setResumeAt(0);
                    setAdPhase('preroll');
                  }}
                  className="h-11 px-6 rounded-full bg-white text-[#0f0f0f] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer hover:bg-white/90"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Replay video</span>
                </button>
              </div>
            )}

            {(adPhase === 'content' || adPhase === 'midroll') && playableUrl ? (
              <YouTubePlayer
                key={playableUrl}
                src={playableUrl}
                poster={video.thumbnailUrl}
                initialWidth={video.width}
                initialHeight={video.height}
                initialSeekSeconds={resumeAt}
                pausedByAd={adPhase === 'midroll'}
                midrollAtSeconds={midrollAtSeconds}
                midrollDone={midrollDone}
                onMetadataDuration={(dur) => {
                  setMidrollAtSeconds((prev) => prev ?? pickSessionMidrollSecond(dur, resumeAt));
                }}
                onTimeProgress={(cur, dur) => {
                  if (dur > 5) {
                    latestPosRef.current = { time: cur, duration: dur };
                    const now = Date.now();
                    if (now - lastSaveStampRef.current >= 1500) {
                      lastSaveStampRef.current = now;
                      onSaveProgress(video.id, cur, dur);
                    }
                  }
                  if (adPhase !== 'content' || midrollDone) return;
                  const target = midrollAtSeconds ?? pickSessionMidrollSecond(dur, resumeAt);
                  if (midrollAtSeconds === null && dur > 0) {
                    setMidrollAtSeconds(target);
                  }
                  if (dur > 0 && cur >= target) {
                    setAdPhase('midroll');
                  }
                }}
                onRetrySource={retryVideoSource}
                onEnded={() => {
                  latestPosRef.current = null;
                  onClearProgress(video.id);
                  if (!midrollDone) {
                    setAdPhase('midroll');
                  } else {
                    setAdPhase('postroll');
                  }
                }}
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-white/85 text-sm px-4 text-center">
                <span>{videoError || (videoLoading ? 'Loading video...' : '')}</span>
                {videoError && (
                  <button
                    type="button"
                    onClick={retryVideoSource}
                    className="h-9 px-4 rounded-full bg-white text-[#0f0f0f] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-white/90"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Retry</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Title & Info */}
          <div className="px-3 sm:px-0 pt-3">
            <h1 className="text-[18px] sm:text-xl font-bold text-[#0f0f0f] dark:text-[#f1f1f1] leading-snug">
              {video.title}
            </h1>

            {/* Compact stats on mobile */}
            <div className="flex items-center gap-1.5 text-xs text-[#606060] dark:text-[#aaaaaa] mt-1.5 md:hidden">
              <span className="tabular-nums">{formatViews(video.views)}</span>
              <span>·</span>
              <span>{formatTimeAgo(video.createdAtMs)}</span>
              <button
                type="button"
                onClick={() => setDescExpanded((prev) => !prev)}
                className="font-semibold text-[#0f0f0f] dark:text-[#f1f1f1] ml-1 cursor-pointer"
              >
                {descExpanded ? '...less' : '...more'}
              </button>
            </div>

            {/* Channel + Subscribe + Action Buttons */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mt-3">
              <div className="flex items-center justify-between sm:justify-start gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={video.channelAvatar}
                    alt={video.channelName}
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 rounded-full object-cover shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-sm sm:text-base font-semibold text-[#0f0f0f] dark:text-[#f1f1f1] truncate">
                      {video.channelName}
                    </div>
                    <div className="text-xs text-[#606060] dark:text-[#aaaaaa]">
                      {video.channelHandle}
                    </div>
                  </div>
                </div>

                {!isOwner && (
                  <button
                    type="button"
                    onClick={() => onToggleSubscribe(video.channelId)}
                    className={`h-9 px-4 rounded-full text-xs sm:text-sm font-semibold transition-colors cursor-pointer shrink-0 ml-2 ${
                      isSubscribed
                        ? 'bg-[#f2f2f2] dark:bg-[#272727] text-[#0f0f0f] dark:text-[#f1f1f1] hover:bg-[#e5e5e5] dark:hover:bg-[#3f3f3f]'
                        : 'bg-[#0f0f0f] dark:bg-[#f1f1f1] text-white dark:text-[#0f0f0f] hover:opacity-90'
                    }`}
                  >
                    {isSubscribed ? 'Subscribed' : 'Subscribe'}
                  </button>
                )}
              </div>

              {/* Action Pills Row */}
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 sm:pb-0">
                <div className="inline-flex items-center h-9 rounded-full bg-[#f2f2f2] dark:bg-[#272727] shrink-0 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => onLike(video.id)}
                    className={`h-full px-3.5 flex items-center gap-1.5 text-xs sm:text-sm font-medium hover:bg-[#e5e5e5] dark:hover:bg-[#3f3f3f] cursor-pointer transition-colors ${
                      isLiked
                        ? 'text-[#0f0f0f] dark:text-white font-semibold'
                        : 'text-[#0f0f0f] dark:text-[#f1f1f1]'
                    }`}
                  >
                    <ThumbsUp className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
                    <span className="tabular-nums">{formatCompactNumber(video.likes)}</span>
                  </button>
                  <div className="w-px h-5 bg-black/15 dark:bg-white/15" />
                  <button
                    type="button"
                    onClick={() => onDislike(video.id)}
                    aria-label="Dislike"
                    className="h-full px-3 flex items-center justify-center hover:bg-[#e5e5e5] dark:hover:bg-[#3f3f3f] text-[#0f0f0f] dark:text-[#f1f1f1] cursor-pointer transition-colors"
                  >
                    <ThumbsDown className={`w-4 h-4 ${isDisliked ? 'fill-current' : ''}`} />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onShare(video)}
                  className="h-9 px-3.5 rounded-full bg-[#f2f2f2] hover:bg-[#e5e5e5] dark:bg-[#272727] dark:hover:bg-[#3f3f3f] text-[#0f0f0f] dark:text-[#f1f1f1] text-xs sm:text-sm font-medium flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Share</span>
                </button>

                {isOwner && (
                  <>
                    <button
                      type="button"
                      onClick={() => onEdit(video)}
                      className="h-9 px-3.5 rounded-full bg-[#f2f2f2] hover:bg-[#e5e5e5] dark:bg-[#272727] dark:hover:bg-[#3f3f3f] text-[#0f0f0f] dark:text-[#f1f1f1] text-xs sm:text-sm font-medium flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                    >
                      <Pencil className="w-4 h-4" />
                      <span>Edit title</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(video)}
                      className="h-9 px-3.5 rounded-full bg-[#f2f2f2] hover:bg-[#e5e5e5] dark:bg-[#272727] dark:hover:bg-[#3f3f3f] text-[#cc0000] dark:text-[#ff4e45] text-xs sm:text-sm font-medium flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>Delete</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Description Box */}
            <div
              onClick={() => setDescExpanded((prev) => !prev)}
              className={`mt-3 rounded-xl bg-[#f2f2f2] dark:bg-[#272727] p-3 text-sm text-[#0f0f0f] dark:text-[#f1f1f1] cursor-pointer ${
                descExpanded ? 'block' : 'hidden md:block'
              }`}
            >
              <div className="font-semibold text-[13px] mb-1 tabular-nums">
                {formatViews(video.views)} · {formatTimeAgo(video.createdAtMs)} · {video.category}
              </div>
              <p className={`text-[13px] leading-relaxed whitespace-pre-line ${descExpanded ? '' : 'line-clamp-2'}`}>
                {video.description || 'No description provided.'}
              </p>
              <span className="inline-block mt-1 text-xs font-semibold text-[#0f0f0f] dark:text-[#f1f1f1]">
                {descExpanded ? 'Show less' : '...more'}
              </span>
            </div>

            {/* Mobile Comments Preview Card (tap to open full comments, just like YouTube mobile) */}
            <div className="mt-3 md:hidden">
              <button
                type="button"
                onClick={() => setMobileCommentsOpen((prev) => !prev)}
                className="w-full text-left rounded-xl bg-[#f2f2f2] dark:bg-[#272727] p-3 cursor-pointer"
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-sm font-semibold text-[#0f0f0f] dark:text-[#f1f1f1]">
                    Comments <span className="text-[#606060] dark:text-[#aaaaaa] font-normal tabular-nums">{videoComments.length}</span>
                  </span>
                  {mobileCommentsOpen ? (
                    <ChevronUp className="w-4 h-4 text-[#0f0f0f] dark:text-[#f1f1f1]" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-[#0f0f0f] dark:text-[#f1f1f1]" />
                  )}
                </div>
                {!mobileCommentsOpen && (
                  <div className="flex items-center gap-2">
                    <img
                      src={videoComments[0]?.authorAvatar || myChannel.avatar}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-6 h-6 rounded-full object-cover shrink-0"
                    />
                    <p className="text-xs text-[#0f0f0f] dark:text-[#f1f1f1] truncate">
                      {videoComments[0]?.text || 'Add a comment...'}
                    </p>
                  </div>
                )}
              </button>
            </div>

            {/* Full Comments Section (always visible on desktop, expandable on mobile) */}
            <div className={`mt-5 ${mobileCommentsOpen ? 'block' : 'hidden md:block'}`}>
              <h2 className="hidden md:block text-lg font-bold text-[#0f0f0f] dark:text-[#f1f1f1] mb-4 tabular-nums">
                {videoComments.length} {videoComments.length === 1 ? 'Comment' : 'Comments'}
              </h2>

              {/* Comment Composer */}
              <form onSubmit={submitComment} className="flex items-center gap-3 mb-5">
                <img
                  src={myChannel.avatar}
                  alt={myChannel.name}
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-full object-cover shrink-0"
                />
                <input
                  type="text"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Add a comment..."
                  className="flex-1 bg-transparent border-b border-black/20 dark:border-white/20 focus:border-[#0f0f0f] dark:focus:border-white py-1.5 text-sm text-[#0f0f0f] dark:text-[#f1f1f1] placeholder-[#606060] dark:placeholder-[#aaaaaa] focus:outline-none"
                />
                {commentText.trim() && (
                  <button
                    type="submit"
                    aria-label="Post comment"
                    className="h-9 px-4 rounded-full bg-[#065fd4] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:opacity-90"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Comment</span>
                  </button>
                )}
              </form>

              {/* Comments List */}
              <div className="space-y-4">
                {videoComments.map((c) => (
                  <div key={c.id} className="flex items-start gap-3">
                    <img
                      src={c.authorAvatar}
                      alt={c.authorName}
                      referrerPolicy="no-referrer"
                      className="w-9 h-9 rounded-full object-cover shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-semibold text-[#0f0f0f] dark:text-[#f1f1f1]">
                          {c.authorHandle || c.authorName}
                        </span>
                        <span className="text-[#606060] dark:text-[#aaaaaa]">
                          {formatTimeAgo(c.createdAtMs)}
                        </span>
                      </div>
                      <p className="text-sm text-[#0f0f0f] dark:text-[#f1f1f1] mt-0.5 leading-snug break-words">
                        {c.text}
                      </p>
                    </div>
                  </div>
                ))}

                {videoComments.length === 0 && (
                  <p className="text-sm text-[#606060] dark:text-[#aaaaaa] py-4">
                    No comments yet. Be the first to comment.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right Column (Up Next) */}
        <aside className="w-full lg:w-[390px] xl:w-[410px] shrink-0">
          {upNextVideos.length > 0 && (
            <>
              <div className="px-3 sm:px-0 mb-2 md:hidden text-sm font-semibold text-[#0f0f0f] dark:text-[#f1f1f1]">
                Up next
              </div>
              {/* Mobile full cards, Desktop compact list */}
              <div className="md:hidden">
                {upNextVideos.map((v) => (
                  <VideoCard
                    key={v.id}
                    video={v}
                    isOwner={checkOwner(v)}
                    watchProgress={watchProgressMap[v.id]}
                    onSelect={onSelectVideo}
                    onShare={onShare}
                    onEdit={onEdit}
                    onDelete={onDelete}
                  />
                ))}
              </div>
              <div className="hidden md:flex flex-col gap-2">
                {upNextVideos.map((v) => (
                  <VideoCard
                    key={v.id}
                    video={v}
                    compact
                    isOwner={checkOwner(v)}
                    watchProgress={watchProgressMap[v.id]}
                    onSelect={onSelectVideo}
                    onShare={onShare}
                    onEdit={onEdit}
                    onDelete={onDelete}
                  />
                ))}
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
