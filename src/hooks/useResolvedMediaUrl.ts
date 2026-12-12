/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useCallback } from 'react';
import type { VideoItem } from '../types';
import { loadVideoUrlFromFirebase } from '../services/firebase';

export function useResolvedMediaUrl(video: VideoItem | null): {
  url: string;
  loading: boolean;
  error: string;
  retry: () => void;
} {
  const [url, setUrl] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [reloadNonce, setReloadNonce] = useState<number>(0);

  const retry = useCallback(() => {
    setReloadNonce((n) => n + 1);
  }, []);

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

      let lastErr: unknown = null;
      // Automatic fallback retry (up to 2 attempts) for transient network/chunk hiccups
      for (let attempt = 0; attempt < 2; attempt++) {
        if (cancelled) return;
        try {
          const resolved = await loadVideoUrlFromFirebase(video);
          if (!cancelled) {
            if (resolved.startsWith('blob:')) {
              createdObjectUrl = resolved;
            }
            setUrl(resolved);
            setLoading(false);
            return;
          } else if (resolved.startsWith('blob:')) {
            URL.revokeObjectURL(resolved);
            return;
          }
        } catch (err) {
          lastErr = err;
          if (attempt === 0) {
            await new Promise((r) => setTimeout(r, 600));
          }
        }
      }

      if (!cancelled) {
        setError(
          lastErr instanceof Error
            ? lastErr.message
            : 'Unable to load video right now. Please try again.'
        );
        setLoading(false);
      }
    }

    resolve();

    return () => {
      cancelled = true;
      if (createdObjectUrl) {
        URL.revokeObjectURL(createdObjectUrl);
      }
    };
  }, [video?.id, video?.videoUrl, video?.chunkCount, reloadNonce]);

  return { url, loading, error, retry };
}
