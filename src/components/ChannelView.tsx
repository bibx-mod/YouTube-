/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef } from 'react';
import { Plus, Upload, X, Clock, Play } from 'lucide-react';
import type { ChannelProfile, VideoItem, WatchProgressItem } from '../types';
import {
  compressImageToDataUrl,
  formatDuration,
  generateAvatarDataUrl,
} from '../utils/media';
import { VideoCard } from './VideoCard';
import { BannerAdSlot } from './BannerAdSlot';

interface ChannelViewProps {
  channel: ChannelProfile;
  ownedVideoIds: string[];
  myVideos: VideoItem[];
  likedVideos: VideoItem[];
  continueWatchingItems: Array<{ video: VideoItem; progress: WatchProgressItem }>;
  watchProgressMap: Record<string, WatchProgressItem>;
  onUpdateChannel: (updated: ChannelProfile) => void;
  onSelectVideo: (video: VideoItem) => void;
  onShare: (video: VideoItem) => void;
  onEdit: (video: VideoItem) => void;
  onDelete: (video: VideoItem) => void;
  onRemoveProgress: (videoId: string) => void;
  onOpenUpload: () => void;
}

export function ChannelView({
  channel,
  ownedVideoIds,
  myVideos,
  likedVideos,
  continueWatchingItems,
  watchProgressMap,
  onUpdateChannel,
  onSelectVideo,
  onShare,
  onEdit,
  onDelete,
  onRemoveProgress,
  onOpenUpload,
}: ChannelViewProps) {
  const [tab, setTab] = useState<'videos' | 'shorts' | 'continue' | 'liked'>('videos');
  const [editing, setEditing] = useState(false);
  const [nameInput, setNameInput] = useState(channel.name);
  const [handleInput, setHandleInput] = useState(channel.handle);
  const [descInput, setDescInput] = useState(channel.description);
  const [avatarInput, setAvatarInput] = useState(channel.avatar);
  const avatarFileRef = useRef<HTMLInputElement>(null);

  const regularVideos = myVideos.filter((v) => !v.isShort);
  const shortVideos = myVideos.filter((v) => v.isShort);
  const continueVideos = continueWatchingItems.map((i) => i.video);
  const displayed =
    tab === 'videos'
      ? regularVideos
      : tab === 'shorts'
        ? shortVideos
        : tab === 'continue'
          ? continueVideos
          : likedVideos;

  const openCustomize = () => {
    setNameInput(channel.name);
    setHandleInput(channel.handle);
    setDescInput(channel.description);
    setAvatarInput(channel.avatar);
    setEditing(true);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = nameInput.trim() || channel.name;
    const rawHandle = handleInput.trim() || cleanName.toLowerCase().replace(/[^a-z0-9]/g, '');
    const cleanHandle = rawHandle.startsWith('@') ? rawHandle : `@${rawHandle}`;
    onUpdateChannel({
      ...channel,
      name: cleanName,
      handle: cleanHandle,
      description: descInput.trim(),
      avatar: avatarInput || generateAvatarDataUrl(cleanName),
    });
    setEditing(false);
  };

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 pt-4 pb-20">
      {/* Channel Header (YouTube exact layout) */}
      <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 sm:gap-6 pb-5">
        <img
          src={channel.avatar}
          alt={channel.name}
          referrerPolicy="no-referrer"
          className="w-20 h-20 sm:w-32 sm:h-32 rounded-full object-cover shrink-0"
        />
        <div className="flex-1 text-center sm:text-left min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0f0f0f] dark:text-[#f1f1f1] truncate">
            {channel.name}
          </h1>
          <div className="text-xs sm:text-sm text-[#606060] dark:text-[#aaaaaa] mt-1">
            <span>{channel.handle}</span>
            <span className="mx-1.5">·</span>
            <span className="tabular-nums">{myVideos.length} videos</span>
          </div>
          {channel.description && (
            <p className="text-xs sm:text-sm text-[#606060] dark:text-[#aaaaaa] mt-2 line-clamp-2 max-w-2xl">
              {channel.description}
            </p>
          )}
          <div className="flex items-center justify-center sm:justify-start gap-2.5 mt-4">
            <button
              type="button"
              onClick={openCustomize}
              className="h-9 px-4 rounded-full bg-[#f2f2f2] hover:bg-[#e5e5e5] dark:bg-[#272727] dark:hover:bg-[#3f3f3f] text-[#0f0f0f] dark:text-[#f1f1f1] text-xs sm:text-sm font-medium cursor-pointer transition-colors"
            >
              Customize channel
            </button>
            <button
              type="button"
              onClick={onOpenUpload}
              className="h-9 px-4 rounded-full bg-[#f2f2f2] hover:bg-[#e5e5e5] dark:bg-[#272727] dark:hover:bg-[#3f3f3f] text-[#0f0f0f] dark:text-[#f1f1f1] text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Upload video</span>
            </button>
          </div>
        </div>
      </div>

      {/* Non-intrusive Banner Ad on Channel view */}
      <BannerAdSlot className="mb-5" />

      {/* Continue Watching Shelf right in Profile */}
      {continueWatchingItems.length > 0 && (
        <section className="mb-6 pt-4 border-t border-black/10 dark:border-white/10">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Clock className="w-5 h-5 text-[#e11d48]" />
              <h2 className="text-base sm:text-lg font-bold text-[#0f0f0f] dark:text-[#f1f1f1]">
                Continue watching
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setTab('continue')}
              className="text-xs font-semibold text-[#065fd4] cursor-pointer"
            >
              View all
            </button>
          </div>

          <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-2">
            {continueWatchingItems.map(({ video, progress }) => {
              const pct =
                progress.duration > 0
                  ? Math.min(100, Math.max(4, (progress.currentTime / progress.duration) * 100))
                  : 0;
              return (
                <div
                  key={video.id}
                  onClick={() => onSelectVideo(video)}
                  className="w-52 sm:w-60 shrink-0 cursor-pointer group relative"
                >
                  <div className="relative aspect-video rounded-xl overflow-hidden bg-[#e5e5e5] dark:bg-[#272727]">
                    {video.thumbnailUrl ? (
                      <img
                        src={video.thumbnailUrl}
                        alt={video.title}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className={`w-full h-full ${
                          !video.isShort && video.width && video.height && video.height > video.width
                            ? 'object-contain bg-black'
                            : 'object-cover'
                        }`}
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[#606060] dark:text-[#aaaaaa]">
                        <Play className="w-8 h-8" />
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveProgress(video.id);
                      }}
                      aria-label="Remove from Continue watching"
                      className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-black/65 hover:bg-black text-white flex items-center justify-center opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                    <span className="absolute bottom-2 right-2 bg-black/80 text-white text-[11px] font-medium px-1.5 py-0.5 rounded tabular-nums leading-none">
                      {formatDuration(progress.currentTime)} / {video.duration}
                    </span>
                    <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/30">
                      <div className="h-full bg-[#ff0000]" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                  <h3 className="text-sm font-medium text-[#0f0f0f] dark:text-[#f1f1f1] line-clamp-2 mt-2 leading-snug">
                    {video.title}
                  </h3>
                  <p className="text-xs text-[#e11d48] font-medium mt-0.5 tabular-nums">
                    Resume from {formatDuration(progress.currentTime)}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-6 border-b border-black/10 dark:border-white/10 mb-5 overflow-x-auto no-scrollbar">
        {(
          [
            { key: 'videos', label: 'Videos' },
            { key: 'shorts', label: 'Shorts' },
            { key: 'continue', label: 'Continue watching' },
            { key: 'liked', label: 'Liked videos' },
          ] as const
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`py-3 text-sm font-semibold whitespace-nowrap relative cursor-pointer transition-colors ${
              tab === t.key
                ? 'text-[#0f0f0f] dark:text-[#f1f1f1]'
                : 'text-[#606060] dark:text-[#aaaaaa] hover:text-[#0f0f0f] dark:hover:text-[#f1f1f1]'
            }`}
          >
            {t.label}
            {tab === t.key && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#0f0f0f] dark:bg-[#f1f1f1]" />
            )}
          </button>
        ))}
      </div>

      {/* Grid */}
      {displayed.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-4 gap-y-6 -mx-3 sm:mx-0">
          {displayed.map((video) => (
            <VideoCard
              key={video.id}
              video={video}
              isOwner={video.channelId === channel.id || ownedVideoIds.includes(video.id)}
              watchProgress={watchProgressMap[video.id]}
              onSelect={onSelectVideo}
              onShare={onShare}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          ))}
        </div>
      ) : (
        <div className="py-16 text-center">
          <p className="text-base font-medium text-[#0f0f0f] dark:text-[#f1f1f1]">
            {tab === 'liked'
              ? 'No liked videos yet'
              : tab === 'continue'
                ? 'No videos in progress'
                : 'No content uploaded yet'}
          </p>
          <p className="text-sm text-[#606060] dark:text-[#aaaaaa] mt-1">
            {tab === 'liked'
              ? 'Videos you like will appear here.'
              : tab === 'continue'
                ? 'Videos you start watching will appear here so you can resume right where you left off.'
                : 'Share your first video with viewers on Sextub.'}
          </p>
          {tab !== 'liked' && tab !== 'continue' && (
            <button
              type="button"
              onClick={onOpenUpload}
              className="mt-4 h-9 px-5 rounded-full bg-[#065fd4] text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Create</span>
            </button>
          )}
        </div>
      )}

      {/* Customize Channel Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={() => setEditing(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-[#212121] rounded-2xl p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-[#0f0f0f] dark:text-[#f1f1f1]">
                Customize channel
              </h2>
              <button
                type="button"
                onClick={() => setEditing(false)}
                aria-label="Close"
                className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[#f2f2f2] dark:hover:bg-[#3f3f3f] text-[#606060] dark:text-[#aaaaaa] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="flex items-center gap-4">
                <img
                  src={avatarInput}
                  alt="Channel avatar"
                  className="w-16 h-16 rounded-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => avatarFileRef.current?.click()}
                  className="h-9 px-4 rounded-full bg-[#f2f2f2] dark:bg-[#272727] text-xs font-semibold text-[#0f0f0f] dark:text-[#f1f1f1] cursor-pointer"
                >
                  Change photo
                </button>
                <input
                  ref={avatarFileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      const compressed = await compressImageToDataUrl(file, 256);
                      setAvatarInput(compressed);
                    }
                  }}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#606060] dark:text-[#aaaaaa] mb-1">
                  Name
                </label>
                <input
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  required
                  className="w-full h-10 px-3 rounded-lg border border-black/20 dark:border-white/20 bg-transparent text-sm text-[#0f0f0f] dark:text-[#f1f1f1] focus:outline-none focus:border-[#065fd4]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#606060] dark:text-[#aaaaaa] mb-1">
                  Handle
                </label>
                <input
                  type="text"
                  value={handleInput}
                  onChange={(e) => setHandleInput(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-black/20 dark:border-white/20 bg-transparent text-sm text-[#0f0f0f] dark:text-[#f1f1f1] focus:outline-none focus:border-[#065fd4]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#606060] dark:text-[#aaaaaa] mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={descInput}
                  onChange={(e) => setDescInput(e.target.value)}
                  className="w-full p-3 rounded-lg border border-black/20 dark:border-white/20 bg-transparent text-sm text-[#0f0f0f] dark:text-[#f1f1f1] focus:outline-none focus:border-[#065fd4]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="h-9 px-4 rounded-full text-sm font-medium text-[#0f0f0f] dark:text-[#f1f1f1] hover:bg-[#f2f2f2] dark:hover:bg-[#3f3f3f] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-9 px-5 rounded-full bg-[#065fd4] text-white text-sm font-semibold cursor-pointer"
                >
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
