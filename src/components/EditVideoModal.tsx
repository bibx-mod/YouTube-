/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { X, Loader2, Pencil } from 'lucide-react';
import { motion } from 'motion/react';
import type { VideoItem } from '../types';

interface EditVideoModalProps {
  video: VideoItem;
  onClose: () => void;
  onSave: (videoId: string, title: string, description: string) => Promise<void>;
}

export function EditVideoModal({ video, onClose, onSave }: EditVideoModalProps) {
  const [title, setTitle] = useState(video.title);
  const [description, setDescription] = useState(video.description || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setError('Please enter a video title.');
      return;
    }

    setError('');
    setSaving(true);
    try {
      await onSave(video.id, trimmed, description.trim());
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to save changes. Please try again.'
      );
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
      onClick={() => {
        if (!saving) onClose();
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 20, scale: 0.98 }}
        transition={{ duration: 0.18 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg bg-white dark:bg-[#212121] rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-black/10 dark:border-white/10">
          <div className="flex items-center gap-2">
            <Pencil className="w-4 h-4 text-[#e11d48]" />
            <h2 className="text-base font-semibold text-[#0f0f0f] dark:text-[#f1f1f1]">
              Edit video details
            </h2>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-[#f2f2f2] dark:hover:bg-[#3f3f3f] text-[#606060] dark:text-[#aaaaaa] cursor-pointer disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="px-3.5 py-2.5 rounded-lg bg-[#cc0000]/10 text-[#cc0000] dark:text-[#ff4e45] text-sm">
              {error}
            </div>
          )}

          <div>
            <label className="block text-sm font-semibold text-[#0f0f0f] dark:text-[#f1f1f1] mb-1.5">
              Title <span className="text-[#e11d48]">*</span>
            </label>
            <input
              type="text"
              disabled={saving}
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

          <div>
            <label className="block text-sm font-semibold text-[#0f0f0f] dark:text-[#f1f1f1] mb-1.5">
              Description
            </label>
            <textarea
              rows={3}
              disabled={saving}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={2000}
              placeholder="Tell viewers about your video"
              className="w-full p-3.5 rounded-lg border border-black/20 dark:border-white/20 bg-transparent text-sm text-[#0f0f0f] dark:text-[#f1f1f1] focus:outline-none focus:border-[#065fd4]"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="h-9 px-4 rounded-full text-sm font-medium text-[#0f0f0f] dark:text-[#f1f1f1] hover:bg-[#f2f2f2] dark:hover:bg-[#3f3f3f] cursor-pointer disabled:opacity-40"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !title.trim()}
              className="h-9 px-5 rounded-full bg-[#065fd4] hover:bg-[#0556bf] text-white text-sm font-semibold cursor-pointer disabled:opacity-50 inline-flex items-center gap-2"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <span>Save</span>
              )}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
