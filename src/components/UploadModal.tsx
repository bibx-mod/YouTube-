/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef } from 'react';
import {
  Upload,
  X,
  Image as ImageIcon,
  Loader2,
  RotateCcw,
  Film,
  Check,
  Sparkles,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import type { ChannelProfile, VideoItem } from '../types';
import {
  MAX_VIDEO_SIZE_BYTES,
  compressImageToDataUrl,
  extractVideoMetadataAndThumbnail,
  type ExtractedVideoInfo,
} from '../utils/media';
import {
  createNotificationRecord,
  publishVideoToFirebase,
  uploadVideoStrictlyToFirebase,
} from '../services/firebase';
import { ShortsIcon } from './Icons';

export interface UploadProgressState {
  active: boolean;
  progress: number;
  status: string;
  title: string;
  thumbnailUrl: string;
}

interface UploadModalProps {
  channel: ChannelProfile;
  onClose: () => void;
  onProgressChange?: (state: UploadProgressState | null) => void;
  onPublished: (video: VideoItem) => void;
}

const UPLOAD_CATEGORIES = [
  'Entertainment',
  'Music',
  'Gaming',
  'Comedy',
  'Tech',
  'Vlogs',
  'Sports',
  'News',
  'Education',
];

const CONFETTI_ANGLES = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];

export function UploadModal({
  channel,
  onClose,
  onProgressChange,
  onPublished,
}: UploadModalProps) {
  const videoInputRef = useRef<HTMLInputElement>(null);
  const thumbInputRef = useRef<HTMLInputElement>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [videoInfo, setVideoInfo] = useState<ExtractedVideoInfo | null>(null);
  const [customThumbnail, setCustomThumbnail] = useState<string>('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Entertainment');
  const [videoFormat, setVideoFormat] = useState<'long' | 'short'>('long');
  const [error, setError] = useState<string>('');
  const [publishing, setPublishing] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const minimizedRef = useRef(false);
  const [publishedSuccess, setPublishedSuccess] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStatus, setUploadStatus] = useState('');

  const handleVideoSelected = async (file: File) => {
    setError('');
    if (file.size > MAX_VIDEO_SIZE_BYTES) {
      const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
      setError(`Video is ${sizeMb} MB. Please choose a video under 50 MB (max 5 minutes).`);
      return;
    }

    setExtracting(true);
    setSelectedFile(file);
    setCustomThumbnail('');

    try {
      const info = await extractVideoMetadataAndThumbnail(file);
      setVideoInfo(info);
    } catch (err) {
      setSelectedFile(null);
      setVideoInfo(null);
      setError(err instanceof Error ? err.message : 'Unable to process video.');
    } finally {
      setExtracting(false);
    }
  };

  const handleCustomThumbSelected = async (file: File) => {
    try {
      const compressed = await compressImageToDataUrl(file, 720);
      setCustomThumbnail(compressed);
    } catch {
      setError('Failed to load selected thumbnail image.');
    }
  };

  const activeThumbnail = customThumbnail || videoInfo?.autoThumbnailDataUrl || '';

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile || !videoInfo) {
      setError('Please select a video file first.');
      return;
    }
    if (!title.trim()) {
      setError('Please enter a video title.');
      return;
    }

    setError('');
    setPublishing(true);
    setUploadProgress(4);
    setUploadStatus('Preparing upload...');

    onProgressChange?.({
      active: true,
      progress: 4,
      status: 'Preparing upload...',
      title: title.trim(),
      thumbnailUrl: activeThumbnail,
    });

    try {
      const videoId = `vid_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

      const uploadResult = await uploadVideoStrictlyToFirebase(
        videoId,
        selectedFile,
        (pct, statusText) => {
          const nextPct = Math.max(6, Math.min(94, pct));
          setUploadProgress(nextPct);
          setUploadStatus(statusText);
          onProgressChange?.({
            active: true,
            progress: nextPct,
            status: statusText,
            title: title.trim(),
            thumbnailUrl: activeThumbnail,
          });
        }
      );

      setUploadProgress(97);
      setUploadStatus('Publishing video...');
      onProgressChange?.({
        active: true,
        progress: 97,
        status: 'Publishing video...',
        title: title.trim(),
        thumbnailUrl: activeThumbnail,
      });

      const isShort = videoFormat === 'short';

      const newVideo: VideoItem = {
        id: videoId,
        title: title.trim(),
        description: description.trim(),
        videoUrl: uploadResult.videoUrl,
        storageMode: uploadResult.storageMode,
        chunkCount: uploadResult.chunkCount,
        mimeType: uploadResult.mimeType,
        fileSizeBytes: uploadResult.fileSizeBytes,
        width: videoInfo.width,
        height: videoInfo.height,
        thumbnailUrl: activeThumbnail,
        thumbnailSource: customThumbnail ? 'custom' : 'auto',
        channelId: channel.id,
        channelName: channel.name,
        channelHandle: channel.handle,
        channelAvatar: channel.avatar,
        views: 0,
        likes: 0,
        dislikes: 0,
        category,
        duration: videoInfo.durationLabel,
        durationSeconds: Math.round(videoInfo.durationSeconds),
        isShort,
        createdAtMs: Date.now(),
      };

      await publishVideoToFirebase(newVideo);
      createNotificationRecord({
        id: `notif_upload_${newVideo.id}`,
        type: 'upload',
        recipientChannelId: 'all',
        actorChannelId: channel.id,
        actorName: channel.name,
        actorAvatar: channel.avatar,
        videoId: newVideo.id,
        videoTitle: newVideo.title,
        videoThumbnail: newVideo.thumbnailUrl,
        createdAtMs: Date.now(),
      });
      setUploadProgress(100);
      setUploadStatus('Published!');
      onProgressChange?.(null);
      if (minimizedRef.current) {
        onPublished(newVideo);
        return;
      }
      setPublishedSuccess(true);

      window.setTimeout(() => {
        onPublished(newVideo);
      }, 1450);
    } catch (err) {
      onProgressChange?.(null);
      minimizedRef.current = false;
      setMinimized(false);
      const msg =
        err instanceof Error
          ? err.message
          : 'Upload failed. Please check your connection and try again.';
      setError(msg);
      setPublishing(false);
    }
  };

  if (minimized && publishing && !publishedSuccess) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
      onClick={() => {
        if (!publishing) onClose();
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 24, scale: 0.98 }}
        transition={{ duration: 0.2 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-2xl max-h-[92vh] bg-white dark:bg-[#212121] rounded-t-2xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Top Animated Upload Strip inside Modal */}
        {publishing && !publishedSuccess && (
          <div className="w-full bg-[#f8f8f8] dark:bg-[#181818] border-b border-black/10 dark:border-white/10 px-5 py-3">
            <div className="flex items-center justify-between text-xs font-semibold text-[#0f0f0f] dark:text-[#f1f1f1] mb-2">
              <div className="flex items-center gap-2">
                <span className="inline-block w-2 h-2 rounded-full bg-[#e11d48] animate-ping" />
                <span>{uploadStatus || 'Uploading...'}</span>
              </div>
              <span className="tabular-nums text-[#e11d48] font-bold">{uploadProgress}%</span>
            </div>
            <div className="w-full h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden relative">
              <motion.div
                className="h-full rounded-full bg-gradient-to-r from-[#ff1744] via-[#e11d48] to-[#fb7185]"
                initial={{ width: '0%' }}
                animate={{ width: `${uploadProgress}%` }}
                transition={{ ease: 'easeOut', duration: 0.25 }}
              />
            </div>
          </div>
        )}

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-black/10 dark:border-white/10">
          <h2 className="text-lg font-semibold text-[#0f0f0f] dark:text-[#f1f1f1]">
            {publishedSuccess ? 'Video Published' : 'Upload videos'}
          </h2>
          <div className="flex items-center gap-2">
            {publishing && !publishedSuccess && (
              <button
                type="button"
                onClick={() => {
                  minimizedRef.current = true;
                  setMinimized(true);
                }}
                className="h-8 px-3 rounded-full bg-[#f2f2f2] hover:bg-[#e5e5e5] dark:bg-[#272727] dark:hover:bg-[#3f3f3f] text-xs font-semibold text-[#0f0f0f] dark:text-[#f1f1f1] cursor-pointer"
              >
                Upload in background
              </button>
            )}
            <button
              type="button"
              disabled={publishing}
              onClick={onClose}
              aria-label="Close"
              className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[#f2f2f2] dark:hover:bg-[#3f3f3f] text-[#606060] dark:text-[#aaaaaa] cursor-pointer disabled:opacity-40"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          <AnimatePresence mode="wait">
            {publishedSuccess ? (
              <motion.div
                key="published-celebration"
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                className="py-12 flex flex-col items-center justify-center text-center relative overflow-hidden"
              >
                {/* Radial Celebration Particles */}
                <div className="relative w-24 h-24 flex items-center justify-center mb-5">
                  {CONFETTI_ANGLES.map((deg, idx) => {
                    const rad = (deg * Math.PI) / 180;
                    const tx = Math.cos(rad) * 68;
                    const ty = Math.sin(rad) * 68;
                    return (
                      <motion.span
                        key={deg}
                        initial={{ x: 0, y: 0, scale: 0, opacity: 1 }}
                        animate={{ x: tx, y: ty, scale: [0, 1.2, 0.6], opacity: [1, 1, 0] }}
                        transition={{ duration: 0.9, ease: 'easeOut', delay: idx * 0.015 }}
                        className={`absolute w-2.5 h-2.5 rounded-full ${
                          idx % 3 === 0
                            ? 'bg-[#e11d48]'
                            : idx % 3 === 1
                              ? 'bg-[#ff1744]'
                              : 'bg-amber-400'
                        }`}
                      />
                    );
                  })}

                  <motion.div
                    initial={{ scale: 0, rotate: -30 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ type: 'spring', stiffness: 280, damping: 16 }}
                    className="w-20 h-20 rounded-full bg-gradient-to-br from-[#ff1744] to-[#e11d48] text-white flex items-center justify-center shadow-xl shadow-[#e11d48]/30"
                  >
                    <Check className="w-10 h-10 stroke-[3]" />
                  </motion.div>
                </div>

                <motion.h3
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.15 }}
                  className="text-xl font-bold text-[#0f0f0f] dark:text-[#f1f1f1] flex items-center gap-2"
                >
                  <span>Your video is live!</span>
                  <Sparkles className="w-5 h-5 text-[#e11d48]" />
                </motion.h3>
                <motion.p
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.25 }}
                  className="text-sm text-[#606060] dark:text-[#aaaaaa] mt-1.5 max-w-xs truncate"
                >
                  {title}
                </motion.p>
              </motion.div>
            ) : (
              <motion.div key="upload-form-body">
                {error && (
                  <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-[#cc0000]/10 text-[#cc0000] dark:text-[#ff4e45] text-sm">
                    {error}
                  </div>
                )}

                {!selectedFile ? (
                  <div className="py-10 flex flex-col items-center justify-center text-center">
                    <motion.button
                      type="button"
                      whileHover={{ scale: 1.06 }}
                      whileTap={{ scale: 0.96 }}
                      onClick={() => videoInputRef.current?.click()}
                      className="w-28 h-28 rounded-full bg-[#f2f2f2] dark:bg-[#161616] flex items-center justify-center text-[#606060] dark:text-[#aaaaaa] cursor-pointer mb-5"
                    >
                      <Upload className="w-11 h-11" />
                    </motion.button>
                    <p className="text-base font-medium text-[#0f0f0f] dark:text-[#f1f1f1]">
                      Select a video file to upload
                    </p>
                    <p className="text-xs text-[#606060] dark:text-[#aaaaaa] mt-1">
                      Max 5 minutes (up to 50 MB). Auto-thumbnail is captured at 1s if none is added.
                    </p>
                    <button
                      type="button"
                      onClick={() => videoInputRef.current?.click()}
                      className="mt-6 h-10 px-6 rounded-full bg-[#065fd4] hover:bg-[#0556bf] text-white text-sm font-semibold cursor-pointer transition-colors"
                    >
                      Select files
                    </button>
                  </div>
                ) : extracting ? (
                  <div className="py-16 flex flex-col items-center justify-center gap-3 text-center">
                    <Loader2 className="w-8 h-8 animate-spin text-[#e11d48]" />
                    <p className="text-sm font-medium text-[#0f0f0f] dark:text-[#f1f1f1]">
                      Preparing video &amp; capturing thumbnail...
                    </p>
                  </div>
                ) : (
                  <form id="nptub-upload-form" onSubmit={handlePublish} className="space-y-5">
                    {/* Video Format Choice: Long Video vs Short Video */}
                    <div>
                      <label className="block text-sm font-semibold text-[#0f0f0f] dark:text-[#f1f1f1] mb-2">
                        Video Type (required)
                      </label>
                      <div className="grid grid-cols-2 gap-3">
                        <button
                          type="button"
                          disabled={publishing}
                          onClick={() => setVideoFormat('long')}
                          className={`flex items-center gap-3 p-3 rounded-xl border text-left cursor-pointer transition-colors ${
                            videoFormat === 'long'
                              ? 'border-[#065fd4] bg-[#065fd4]/10 text-[#0f0f0f] dark:text-[#f1f1f1]'
                              : 'border-black/15 dark:border-white/15 hover:bg-[#f2f2f2] dark:hover:bg-[#272727] text-[#606060] dark:text-[#aaaaaa]'
                          }`}
                        >
                          <Film
                            className={`w-5 h-5 shrink-0 ${
                              videoFormat === 'long' ? 'text-[#065fd4]' : ''
                            }`}
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-[#0f0f0f] dark:text-[#f1f1f1]">
                              Long Video
                            </div>
                            <div className="text-[11px] text-[#606060] dark:text-[#aaaaaa] truncate">
                              Standard feed &amp; player
                            </div>
                          </div>
                        </button>

                        <button
                          type="button"
                          disabled={publishing}
                          onClick={() => setVideoFormat('short')}
                          className={`flex items-center gap-3 p-3 rounded-xl border text-left cursor-pointer transition-colors ${
                            videoFormat === 'short'
                              ? 'border-[#e11d48] bg-[#e11d48]/10 text-[#0f0f0f] dark:text-[#f1f1f1]'
                              : 'border-black/15 dark:border-white/15 hover:bg-[#f2f2f2] dark:hover:bg-[#272727] text-[#606060] dark:text-[#aaaaaa]'
                          }`}
                        >
                          <ShortsIcon
                            active={videoFormat === 'short'}
                            className={`w-5 h-5 shrink-0 ${
                              videoFormat === 'short' ? 'text-[#e11d48]' : ''
                            }`}
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-[#0f0f0f] dark:text-[#f1f1f1]">
                              Short Video
                            </div>
                            <div className="text-[11px] text-[#606060] dark:text-[#aaaaaa] truncate">
                              Vertical Shorts feed
                            </div>
                          </div>
                        </button>
                      </div>
                    </div>

                    {/* Thumbnail section */}
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <label className="text-sm font-semibold text-[#0f0f0f] dark:text-[#f1f1f1]">
                          Thumbnail
                        </label>
                        <span className="text-xs text-[#606060] dark:text-[#aaaaaa]">
                          {customThumbnail
                            ? 'Custom thumbnail selected'
                            : 'Auto-captured from video (1s)'}
                        </span>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-3 items-start">
                        <div className="relative w-full sm:w-52 aspect-video rounded-xl overflow-hidden bg-black shrink-0 border border-black/10 dark:border-white/10">
                          {activeThumbnail ? (
                            <img
                              src={activeThumbnail}
                              alt="Video thumbnail preview"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-white/60 text-xs">
                              No preview
                            </div>
                          )}
                          {videoInfo && (
                            <span className="absolute bottom-1.5 right-1.5 bg-black/80 text-white text-[11px] font-medium px-1.5 py-0.5 rounded tabular-nums">
                              {videoInfo.durationLabel}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={publishing}
                            onClick={() => thumbInputRef.current?.click()}
                            className="h-9 px-4 rounded-full bg-[#f2f2f2] hover:bg-[#e5e5e5] dark:bg-[#272727] dark:hover:bg-[#3f3f3f] text-[#0f0f0f] dark:text-[#f1f1f1] text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
                          >
                            <ImageIcon className="w-4 h-4" />
                            <span>Upload thumbnail</span>
                          </button>

                          {customThumbnail && (
                            <button
                              type="button"
                              disabled={publishing}
                              onClick={() => setCustomThumbnail('')}
                              className="h-9 px-4 rounded-full bg-[#f2f2f2] hover:bg-[#e5e5e5] dark:bg-[#272727] dark:hover:bg-[#3f3f3f] text-[#0f0f0f] dark:text-[#f1f1f1] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Use auto frame</span>
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={publishing}
                            onClick={() => videoInputRef.current?.click()}
                            className="h-9 px-4 rounded-full border border-black/15 dark:border-white/15 text-[#0f0f0f] dark:text-[#f1f1f1] text-xs font-semibold cursor-pointer hover:bg-[#f2f2f2] dark:hover:bg-[#272727]"
                          >
                            Change video
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Title */}
                    <div>
                      <label className="block text-sm font-semibold text-[#0f0f0f] dark:text-[#f1f1f1] mb-1.5">
                        Title <span className="text-[#e11d48]">*</span>
                      </label>
                      <input
                        type="text"
                        disabled={publishing}
                        value={title}
                        onChange={(e) => {
                          setTitle(e.target.value);
                          if (error) setError('');
                        }}
                        maxLength={100}
                        placeholder="Enter a title for your video"
                        autoFocus
                        required
                        className="w-full h-11 px-3.5 rounded-lg border border-black/20 dark:border-white/20 bg-transparent text-sm text-[#0f0f0f] dark:text-[#f1f1f1] focus:outline-none focus:border-[#065fd4]"
                      />
                    </div>

                    {/* Description */}
                    <div>
                      <label className="block text-sm font-semibold text-[#0f0f0f] dark:text-[#f1f1f1] mb-1.5">
                        Description
                      </label>
                      <textarea
                        rows={3}
                        disabled={publishing}
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        maxLength={2000}
                        placeholder="Tell viewers about your video"
                        className="w-full p-3.5 rounded-lg border border-black/20 dark:border-white/20 bg-transparent text-sm text-[#0f0f0f] dark:text-[#f1f1f1] focus:outline-none focus:border-[#065fd4]"
                      />
                    </div>

                    {/* Category */}
                    <div>
                      <label className="block text-sm font-semibold text-[#0f0f0f] dark:text-[#f1f1f1] mb-1.5">
                        Category
                      </label>
                      <select
                        disabled={publishing}
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg border border-black/20 dark:border-white/20 bg-white dark:bg-[#212121] text-sm text-[#0f0f0f] dark:text-[#f1f1f1] focus:outline-none focus:border-[#065fd4]"
                      >
                        {UPLOAD_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                  </form>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Hidden Inputs */}
        <input
          ref={videoInputRef}
          type="file"
          accept="video/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleVideoSelected(file);
            e.target.value = '';
          }}
        />
        <input
          ref={thumbInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleCustomThumbSelected(file);
            e.target.value = '';
          }}
        />

        {/* Footer Actions */}
        {selectedFile && !extracting && !publishedSuccess && (
          <div className="px-5 py-3 border-t border-black/10 dark:border-white/10 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={publishing}
              className="h-9 px-4 rounded-full text-sm font-medium text-[#0f0f0f] dark:text-[#f1f1f1] hover:bg-[#f2f2f2] dark:hover:bg-[#3f3f3f] cursor-pointer disabled:opacity-40"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="nptub-upload-form"
              disabled={publishing}
              className="h-9 px-5 rounded-full bg-gradient-to-r from-[#ff1744] to-[#e11d48] hover:opacity-95 text-white text-sm font-semibold cursor-pointer disabled:opacity-60 inline-flex items-center gap-2"
            >
              {publishing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Uploading...</span>
                </>
              ) : (
                <span>Publish</span>
              )}
            </button>
          </div>
        )}
      </motion.div>
    </div>
  );
}
