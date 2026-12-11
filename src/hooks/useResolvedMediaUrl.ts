/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from 'react';
import type { VideoItem } from '../types';
import { loadVideoUrlFromFirebase } from '../services/firebase';

export function useResolvedMediaUrl(video: VideoItem | null): {
  url: string;
  loading: boolean;
  error: string;
} {
  const [url, setUrl] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  useEffect(() => {
    if (!video) {
      setUrl('');
      setLoading(false);
      setError('');
      return;
    }

    let createdObjectUrl: string | null = null;
    let cancelled = false;

    async function resolve() {
      if (!video) return;
      setLoading(true);
      setError('');

      try {
        const resolved = await loadVideoUrlFromFirebase(video);
        if (!cancelled) {
          if (resolved.startsWith('blob:')) {
            createdObjectUrl = resolved;
          }
          setUrl(resolved);
          setLoading(false);
        } else if (resolved.startsWith('blob:')) {
          URL.revokeObjectURL(resolved);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load video right now. Please try again.');
          setLoading(false);
        }
      }
    }

    resolve();

    return () => {
      cancelled = true;
      if (createdObjectUrl) {
        URL.revokeObjectURL(createdObjectUrl);
      }
    };
  }, [video?.id, video?.videoUrl, video?.chunkCount]);

  return { url, loading, error };
}
