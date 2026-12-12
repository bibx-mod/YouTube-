/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { MoreVertical, Share2, Trash2, Play, Pencil } from 'lucide-react';
import type { VideoItem, WatchProgressItem } from '../types';
import { formatDuration, formatTimeAgo, formatViews } from '../utils/media';

interface VideoCardProps {
  video: VideoItem;
  isOwner: boolean;
  watchProgress?: WatchProgressItem;
  onSelect: (video: VideoItem) => void;
  onShare: (video: VideoItem) => void;
  onEdit?: (video: VideoItem) => void;
  onDelete?: (video: VideoItem) => void;
  compact?: boolean;
}

export const VideoCard = React.memo(function VideoCard({
  video,
  isOwner,
  watchProgress,
  onSelect,
  onShare,
  onEdit,
  onDelete,
  compact = false,
}: VideoCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const isPortraitLong =
    !video.isShort && Boolean(video.width && video.height && video.height > video.width);
  const resumePct =
    watchProgress && watchProgress.duration > 0 && watchProgress.currentTime >= 2
      ? Math.min(100, Math.max(4, (watchProgress.currentTime / watchProgress.duration) * 100))
      : 0;

  if (compact) {
    return (
      <div
        onClick={() => onSelect(video)}
        className="flex gap-2.5 cursor-pointer group py-1"
      >
        <div className="relative w-40 aspect-video shrink-0 rounded-lg overflow-hidden bg-[#e5e5e5] dark:bg-[#272727]">
          {video.thumbnailUrl ? (
            <img
              src={video.thumbnailUrl}
              alt={video.title}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              className={`absolute inset-0 w-full h-full ${isPortraitLong ? 'object-contain bg-black' : 'object-cover'}`}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-[#606060] dark:text-[#aaaaaa]">
              <Play className="w-6 h-6" />
            </div>
          )}
          <span className="absolute bottom-1 right-1 bg-black/80 text-white text-[11px] font-medium px-1 py-0.5 rounded tabular-nums leading-none">
            {video.duration}
          </span>
          {resumePct > 0 && (
            <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/30">
              <div className="h-full bg-[#ff0000]" style={{ width: `${resumePct}%` }} />
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0 pr-1">
          <h4 className="text-sm font-medium text-[#0f0f0f] dark:text-[#f1f1f1] line-clamp-2 leading-snug">
            {video.title}
          </h4>
          <p className="text-xs text-[#606060] dark:text-[#aaaaaa] mt-1 truncate">
            {video.channelName}
          </p>
          <p className="text-xs text-[#606060] dark:text-[#aaaaaa] truncate tabular-nums">
            {formatViews(video.views)} · {formatTimeAgo(video.createdAtMs)}
          </p>
        </div>
      </div>
    );
  }

  return (
    <article className="flex flex-col cursor-pointer group relative">
      {/* Thumbnail: full-bleed on mobile, rounded-xl on >= sm */}
      <div
        onClick={() => onSelect(video)}
        className="relative w-full aspect-video sm:rounded-xl overflow-hidden bg-[#e5e5e5] dark:bg-[#272727]"
      >
        {video.thumbnailUrl ? (
          <img
            src={video.thumbnailUrl}
            alt={video.title}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className={`absolute inset-0 w-full h-full ${isPortraitLong ? 'object-contain bg-black' : 'object-cover'}`}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-[#606060] dark:text-[#aaaaaa]">
            <Play className="w-10 h-10" />
          </div>
        )}
        <span className="absolute bottom-2 right-2 bg-black/80 text-white text-xs font-medium px-1.5 py-0.5 rounded tabular-nums leading-none">
          {video.duration}
        </span>
        {resumePct > 0 && (
          <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/30">
            <div className="h-full bg-[#ff0000]" style={{ width: `${resumePct}%` }} />
          </div>
        )}
      </div>

      {/* Metadata Row */}
      <div className="flex items-start gap-3 px-3 pt-3 pb-5 sm:px-0 sm:pb-2">
        <button
          type="button"
          onClick={() => onSelect(video)}
          className="shrink-0 mt-0.5 cursor-pointer"
          aria-label={video.channelName}
        >
          <img
            src={video.channelAvatar}
            alt={video.channelName}
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-full object-cover"
          />
        </button>

        <div onClick={() => onSelect(video)} className="flex-1 min-w-0">
          <h3 className="text-[15px] sm:text-base font-medium text-[#0f0f0f] dark:text-[#f1f1f1] line-clamp-2 leading-[1.35]">
            {video.title}
          </h3>
          <div className="text-xs sm:text-[13px] text-[#606060] dark:text-[#aaaaaa] mt-1 leading-snug">
            <span className="hover:text-[#0f0f0f] dark:hover:text-[#f1f1f1]">{video.channelName}</span>
            <span className="mx-1">·</span>
            <span className="tabular-nums">{formatViews(video.views)}</span>
            <span className="mx-1">·</span>
            <span>{formatTimeAgo(video.createdAtMs)}</span>
          </div>
          {resumePct > 0 && watchProgress && (
            <p className="text-[11px] font-medium text-[#e11d48] mt-0.5 tabular-nums">
              Resume from {formatDuration(watchProgress.currentTime)}
            </p>
          )}
        </div>

        {/* 3-dot Menu */}
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen((prev) => !prev);
            }}
            aria-label="More options"
            className="w-9 h-9 -mr-1.5 rounded-full flex items-center justify-center text-[#0f0f0f] dark:text-[#f1f1f1] hover:bg-[#f2f2f2] dark:hover:bg-[#272727] cursor-pointer"
          >
            <MoreVertical className="w-5 h-5" />
          </button>

          {menuOpen && (
            <>
              <div
                className="fixed inset-0 z-20"
                onClick={(e) => {
                  e.stopPropagation();
                  setMenuOpen(false);
                }}
              />
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute right-0 top-10 z-30 w-44 bg-white dark:bg-[#282828] rounded-xl shadow-xl border border-black/10 dark:border-white/10 py-1.5"
              >
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onShare(video);
                  }}
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-[#0f0f0f] dark:text-[#f1f1f1] hover:bg-[#f2f2f2] dark:hover:bg-[#3f3f3f] cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Share</span>
                </button>
                {isOwner && onEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onEdit(video);
                    }}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-[#0f0f0f] dark:text-[#f1f1f1] hover:bg-[#f2f2f2] dark:hover:bg-[#3f3f3f] cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                    <span>Edit title</span>
                  </button>
                )}
                {isOwner && onDelete && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onDelete(video);
                    }}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-[#cc0000] dark:text-[#ff4e45] hover:bg-[#f2f2f2] dark:hover:bg-[#3f3f3f] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Delete</span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </article>
  );
});
