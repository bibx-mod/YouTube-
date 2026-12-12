/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { initializeApp, getApps } from 'firebase/app';
import {
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  collection,
  doc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  orderBy,
  limit,
  increment,
  runTransaction,
} from 'firebase/firestore';
import type {
  ChannelProfile,
  CommentItem,
  NotificationItem,
  VideoItem,
  WatchProgressItem,
} from '../types';
import {
  MAX_VIDEO_SIZE_BYTES,
  arrayBufferToBase64,
  base64ToUint8Array,
  generateAvatarDataUrl,
} from '../utils/media';

// User's Firebase project config with dedicated Nptub collections
const firebaseConfig = {
  apiKey: 'AIzaSyD-OUZUaYKjwFPzs679RfCmjEdhTbtBmxo',
  authDomain: 'taskearn-nepal-a859c.firebaseapp.com',
  databaseURL: 'https://taskearn-nepal-a859c.firebaseio.com',
  projectId: 'taskearn-nepal-a859c',
  storageBucket: 'taskearn-nepal-a859c.firebasestorage.app',
  messagingSenderId: '183001678220',
  appId: '1:183001678220:web:5af22be3d8110b3ab5d6a9',
};

// Separate collections isolated from legacy project collections
export const COLLECTIONS = {
  VIDEOS: 'nptub_videos',
  VIDEO_CHUNKS: 'nptub_video_chunks',
  COMMENTS: 'nptub_comments',
  CHANNELS: 'nptub_channels',
  VIDEO_VIEWS: 'nptub_video_views',
  NOTIFICATIONS: 'nptub_notifications',
} as const;

const LOCAL_KEYS = {
  CHANNEL: 'nptub_my_channel_v2',
  VIEWER_ID: 'nptub_viewer_id_v1',
  VIEWED_VIDEOS: 'nptub_viewed_videos_v1',
  LIKED_VIDEOS: 'nptub_liked_videos_v2',
  DISLIKED_VIDEOS: 'nptub_disliked_videos_v2',
  SUBSCRIPTIONS: 'nptub_subscriptions_v2',
  OWNED_VIDEOS: 'nptub_owned_videos_v1',
  WATCH_PROGRESS: 'nptub_watch_progress_v1',
  READ_NOTIFICATIONS: 'nptub_read_notifications_v1',
} as const;

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);

let db: ReturnType<typeof getFirestore>;
try {
  db = initializeFirestore(app, {
    experimentalAutoDetectLongPolling: true,
    localCache: memoryLocalCache(),
  });
} catch {
  db = getFirestore(app);
}

// In-memory LRU session cache (max 6 videos) so replaying/minimizing videos is instant without RAM bloat
const sessionBlobCache = new Map<string, Blob>();
const sessionObjectUrlCache = new Map<string, string>();
const MAX_SESSION_BLOBS = 6;

function setSessionBlob(videoId: string, blob: Blob) {
  if (sessionBlobCache.has(videoId)) {
    sessionBlobCache.delete(videoId);
    const oldUrl = sessionObjectUrlCache.get(videoId);
    if (oldUrl) {
      sessionObjectUrlCache.delete(videoId);
      URL.revokeObjectURL(oldUrl);
    }
  } else if (sessionBlobCache.size >= MAX_SESSION_BLOBS) {
    const oldestKey = sessionBlobCache.keys().next().value;
    if (oldestKey) {
      sessionBlobCache.delete(oldestKey);
      const oldUrl = sessionObjectUrlCache.get(oldestKey);
      if (oldUrl) {
        sessionObjectUrlCache.delete(oldestKey);
        URL.revokeObjectURL(oldUrl);
      }
    }
  }
  sessionBlobCache.set(videoId, blob);
}

function getOrCreateSessionObjectUrl(videoId: string, blob: Blob): string {
  const existing = sessionObjectUrlCache.get(videoId);
  if (existing) {
    // Refresh LRU order
    sessionObjectUrlCache.delete(videoId);
    sessionObjectUrlCache.set(videoId, existing);
    return existing;
  }
  const created = URL.createObjectURL(blob);
  sessionObjectUrlCache.set(videoId, created);
  return created;
}

// 680 KB raw binary -> ~929 KB base64 string, safely below Firestore's 1 MiB document limit
const CHUNK_RAW_BYTES = 680 * 1024;
const CHUNK_CONCURRENCY = 8;
const FIRESTORE_REST_BASE = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/(default)/documents`;

function stripUndefined<T extends object>(obj: T): T {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      clean[k] = v;
    }
  }
  return clean as T;
}

export interface FirebaseVideoUploadResult {
  storageMode: 'firestore_chunks';
  chunkCount: number;
  mimeType: string;
  fileSizeBytes: number;
  videoUrl: string;
}

async function uploadChunkFast(
  chunkId: string,
  videoId: string,
  index: number,
  base64Data: string
): Promise<void> {
  const url = `${FIRESTORE_REST_BASE}/${COLLECTIONS.VIDEO_CHUNKS}/${encodeURIComponent(chunkId)}?key=${firebaseConfig.apiKey}`;
  const body = JSON.stringify({
    fields: {
      videoId: { stringValue: videoId },
      index: { integerValue: String(index) },
      data: { stringValue: base64Data },
    },
  });

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body,
      });
      if (res.ok) return;
    } catch {
      // retry once, then fall back to SDK
    }
  }

  const chunkRef = doc(db, COLLECTIONS.VIDEO_CHUNKS, chunkId);
  await setDoc(chunkRef, {
    videoId,
    index,
    data: base64Data,
  });
}

async function fetchChunksParallelRest(
  videoId: string,
  chunkCount: number
): Promise<Array<{ index: number; data: string }> | null> {
  if (chunkCount <= 0) return null;
  const results = new Array<{ index: number; data: string }>(chunkCount);
  let nextIdx = 0;
  let failed = false;

  const worker = async () => {
    while (!failed) {
      const idx = nextIdx++;
      if (idx >= chunkCount) break;
      const chunkId = `${videoId}_chunk_${idx}`;
      const url = `${FIRESTORE_REST_BASE}/${COLLECTIONS.VIDEO_CHUNKS}/${encodeURIComponent(chunkId)}?key=${firebaseConfig.apiKey}`;
      try {
        const res = await fetch(url);
        if (!res.ok) {
          failed = true;
          return;
        }
        const json = (await res.json()) as {
          fields?: { data?: { stringValue?: string }; index?: { integerValue?: string } };
        };
        const dataStr = json.fields?.data?.stringValue;
        if (!dataStr) {
          failed = true;
          return;
        }
        results[idx] = { index: idx, data: dataStr };
      } catch {
        failed = true;
        return;
      }
    }
  };

  const workers = Array.from({ length: Math.min(CHUNK_CONCURRENCY, chunkCount) }, () => worker());
  await Promise.all(workers);
  return failed ? null : results;
}

/**
 * Strictly uploads the entire video file into Firebase Firestore (`nptub_video_chunks`)
 * using an 8-way parallel HTTP/2 worker pool with SDK fallback and strict rollback.
 */
export async function uploadVideoStrictlyToFirebase(
  videoId: string,
  file: File,
  onProgress: (pct: number, statusText: string) => void
): Promise<FirebaseVideoUploadResult> {
  if (file.size > MAX_VIDEO_SIZE_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    throw new Error(`Video size (${sizeMb} MB) exceeds the 50 MB upload limit.`);
  }

  const totalChunks = Math.max(1, Math.ceil(file.size / CHUNK_RAW_BYTES));
  const uploadedChunkIds: string[] = [];
  let completedChunks = 0;
  let uploadedBytes = 0;
  let nextIndex = 0;
  const startedAt = Date.now();
  const totalMb = (file.size / (1024 * 1024)).toFixed(1);

  const worker = async () => {
    while (true) {
      const index = nextIndex++;
      if (index >= totalChunks) break;

      const start = index * CHUNK_RAW_BYTES;
      const end = Math.min(file.size, start + CHUNK_RAW_BYTES);
      const sliceLen = end - start;
      const buffer = await file.slice(start, end).arrayBuffer();
      const base64Data = arrayBufferToBase64(buffer);
      const chunkId = `${videoId}_chunk_${index}`;

      await uploadChunkFast(chunkId, videoId, index, base64Data);
      uploadedChunkIds.push(chunkId);
      completedChunks += 1;
      uploadedBytes += sliceLen;

      const pct = Math.round((completedChunks / totalChunks) * 100);
      const uploadedMb = (uploadedBytes / (1024 * 1024)).toFixed(1);
      const elapsedSec = Math.max(0.3, (Date.now() - startedAt) / 1000);
      const speedMb = (uploadedBytes / (1024 * 1024) / elapsedSec).toFixed(1);
      onProgress(pct, `Uploading ${uploadedMb} / ${totalMb} MB (${speedMb} MB/s)`);
    }
  };

  try {
    const workers = Array.from({ length: Math.min(CHUNK_CONCURRENCY, totalChunks) }, () => worker());
    await Promise.all(workers);

    setSessionBlob(videoId, file);

    return {
      storageMode: 'firestore_chunks',
      chunkCount: totalChunks,
      mimeType: file.type || 'video/mp4',
      fileSizeBytes: file.size,
      videoUrl: '',
    };
  } catch {
    // Strict rollback: remove any partial chunks so nothing broken remains
    await Promise.all(
      uploadedChunkIds.map((id) =>
        deleteDoc(doc(db, COLLECTIONS.VIDEO_CHUNKS, id)).catch(() => {})
      )
    );
    throw new Error('Upload failed. Please check your connection and try again.');
  }
}

/**
 * Fetches all chunks for a video in parallel and returns an object URL.
 */
export async function loadVideoUrlFromFirebase(video: VideoItem): Promise<string> {
  if (video.videoUrl && !video.videoUrl.startsWith('blob:')) {
    return video.videoUrl;
  }

  const cachedBlob = sessionBlobCache.get(video.id);
  if (cachedBlob) {
    return getOrCreateSessionObjectUrl(video.id, cachedBlob);
  }

  let chunks: Array<{ index: number; data: string }> | null = null;
  if (video.chunkCount && video.chunkCount > 0) {
    chunks = await fetchChunksParallelRest(video.id, video.chunkCount);
  }

  if (!chunks) {
    const q = query(
      collection(db, COLLECTIONS.VIDEO_CHUNKS),
      where('videoId', '==', video.id)
    );
    const snapshot = await getDocs(q);
    if (snapshot.empty) {
      throw new Error('Video unavailable right now. Please try again.');
    }
    chunks = snapshot.docs
      .map((d) => d.data() as { index: number; data: string })
      .sort((a, b) => a.index - b.index);
  }

  const binaryParts = chunks.map((chunk) => {
    const bytes = base64ToUint8Array(chunk.data);
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  });
  const blob = new Blob(binaryParts, { type: video.mimeType || 'video/mp4' });
  setSessionBlob(video.id, blob);
  return getOrCreateSessionObjectUrl(video.id, blob);
}

/**
 * Publishes the video metadata + compact thumbnail strictly to Firestore (`nptub_videos`).
 * Rolls back uploaded chunks if the metadata write fails.
 */
export async function publishVideoToFirebase(video: VideoItem): Promise<void> {
  try {
    const payload = stripUndefined({
      ...video,
      videoUrl: video.videoUrl.startsWith('blob:') ? '' : video.videoUrl,
    });
    await setDoc(doc(db, COLLECTIONS.VIDEOS, video.id), payload);
  } catch {
    await deleteVideoChunksFromFirebase(video.id);
    throw new Error('Could not publish video. Please try again.');
  }
}

async function deleteVideoChunksFromFirebase(videoId: string): Promise<void> {
  try {
    const q = query(
      collection(db, COLLECTIONS.VIDEO_CHUNKS),
      where('videoId', '==', videoId)
    );
    const snapshot = await getDocs(q);
    await Promise.all(snapshot.docs.map((d) => deleteDoc(d.ref).catch(() => {})));
  } catch {
    // ignore cleanup errors
  }
}

export async function deleteVideoRecord(video: VideoItem): Promise<void> {
  sessionBlobCache.delete(video.id);
  const oldUrl = sessionObjectUrlCache.get(video.id);
  if (oldUrl) {
    sessionObjectUrlCache.delete(video.id);
    URL.revokeObjectURL(oldUrl);
  }
  await deleteDoc(doc(db, COLLECTIONS.VIDEOS, video.id));
  await deleteVideoChunksFromFirebase(video.id);
}

export async function updateVideoTitleRecord(
  videoId: string,
  title: string,
  description?: string
): Promise<void> {
  const trimmed = title.trim();
  if (!trimmed) {
    throw new Error('Title cannot be empty.');
  }
  const updates: Record<string, string> = { title: trimmed };
  if (description !== undefined) {
    updates.description = description.trim();
  }
  await updateDoc(doc(db, COLLECTIONS.VIDEOS, videoId), updates);
}

export function subscribeToVideos(
  onData: (videos: VideoItem[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, COLLECTIONS.VIDEOS), orderBy('createdAtMs', 'desc'), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const remoteVideos: VideoItem[] = snapshot.docs.map((d) => ({
        ...(d.data() as VideoItem),
        id: d.id,
      }));
      onData(remoteVideos);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export function subscribeToComments(
  onData: (comments: CommentItem[]) => void
): () => void {
  const q = query(collection(db, COLLECTIONS.COMMENTS), orderBy('createdAtMs', 'desc'), limit(300));
  return onSnapshot(
    q,
    (snapshot) => {
      const remoteComments: CommentItem[] = snapshot.docs.map((d) => ({
        ...(d.data() as CommentItem),
        id: d.id,
      }));
      onData(remoteComments);
    },
    () => {
      onData([]);
    }
  );
}

export function getViewerId(): string {
  try {
    const existing = localStorage.getItem(LOCAL_KEYS.VIEWER_ID);
    if (existing) return existing;
  } catch {
    // ignore
  }
  const viewerId = `viewer_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  try {
    localStorage.setItem(LOCAL_KEYS.VIEWER_ID, viewerId);
  } catch {
    // ignore
  }
  return viewerId;
}

export function getOrCreateAutoChannel(): ChannelProfile {
  try {
    const raw = localStorage.getItem(LOCAL_KEYS.CHANNEL);
    if (raw) {
      const parsed = JSON.parse(raw) as ChannelProfile;
      if (parsed && parsed.id && parsed.name) return parsed;
    }
  } catch {
    // ignore
  }

  const suffix = Math.floor(1000 + Math.random() * 9000);
  const name = `Creator ${suffix}`;
  const channel: ChannelProfile = {
    id: `ch_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    handle: `@creator${suffix}`,
    avatar: generateAvatarDataUrl(name),
    description: 'Welcome to my Sextub channel.',
    subscribers: 0,
    createdAtMs: Date.now(),
  };

  localStorage.setItem(LOCAL_KEYS.CHANNEL, JSON.stringify(channel));
  setDoc(doc(db, COLLECTIONS.CHANNELS, channel.id), channel).catch(() => {});
  return channel;
}

export function saveChannelProfile(channel: ChannelProfile): void {
  localStorage.setItem(LOCAL_KEYS.CHANNEL, JSON.stringify(channel));
  setDoc(doc(db, COLLECTIONS.CHANNELS, channel.id), channel, { merge: true }).catch(() => {});
}

/**
 * Counts strictly ONE unique view per viewer per video in Firebase Firestore.
 * Even if the same person watches 10 times, the count only increments once.
 */
export async function recordUniqueVideoView(videoId: string): Promise<boolean> {
  const viewerId = getViewerId();
  const viewedSet = readSetFromStorage(LOCAL_KEYS.VIEWED_VIDEOS);
  if (viewedSet.includes(videoId)) {
    return false;
  }

  const viewDocId = `${videoId}_${viewerId}`;
  const viewDocRef = doc(db, COLLECTIONS.VIDEO_VIEWS, viewDocId);
  const videoDocRef = doc(db, COLLECTIONS.VIDEOS, videoId);

  const incremented = await runTransaction(db, async (tx) => {
    const existingView = await tx.get(viewDocRef);
    if (existingView.exists()) {
      return false;
    }
    const videoSnap = await tx.get(videoDocRef);
    if (!videoSnap.exists()) {
      return false;
    }
    tx.set(viewDocRef, {
      videoId,
      viewerId,
      viewedAtMs: Date.now(),
    });
    tx.update(videoDocRef, {
      views: increment(1),
    });
    return true;
  }).catch(() => false);

  writeSetToStorage(LOCAL_KEYS.VIEWED_VIDEOS, [...viewedSet, videoId]);
  return incremented;
}

export async function toggleVideoLike(videoId: string, delta: number): Promise<void> {
  await updateDoc(doc(db, COLLECTIONS.VIDEOS, videoId), { likes: increment(delta) });
}

export async function toggleVideoDislike(videoId: string, delta: number): Promise<void> {
  await updateDoc(doc(db, COLLECTIONS.VIDEOS, videoId), { dislikes: increment(delta) });
}

export async function addCommentRecord(comment: CommentItem): Promise<void> {
  await setDoc(doc(db, COLLECTIONS.COMMENTS, comment.id), stripUndefined(comment));
}

export async function createNotificationRecord(item: NotificationItem): Promise<void> {
  try {
    await setDoc(doc(db, COLLECTIONS.NOTIFICATIONS, item.id), stripUndefined(item));
  } catch {
    // Non-blocking: notification failure should not disrupt core action
  }
}

export function subscribeToNotifications(
  myChannelId: string,
  onData: (notifications: NotificationItem[]) => void
): () => void {
  const q = query(
    collection(db, COLLECTIONS.NOTIFICATIONS),
    orderBy('createdAtMs', 'desc'),
    limit(80)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: NotificationItem[] = snapshot.docs
        .map((d) => ({
          ...(d.data() as NotificationItem),
          id: d.id,
        }))
        .filter(
          (n) =>
            n.actorChannelId !== myChannelId &&
            (n.recipientChannelId === myChannelId || n.type === 'upload')
        )
        .slice(0, 40);
      onData(items);
    },
    () => {
      onData([]);
    }
  );
}

export function readSetFromStorage(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeSetToStorage(key: string, items: string[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // ignore
  }
}

export function readWatchProgressMap(): Record<string, WatchProgressItem> {
  try {
    const raw = localStorage.getItem(LOCAL_KEYS.WATCH_PROGRESS);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, WatchProgressItem>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function persistWatchProgressMap(map: Record<string, WatchProgressItem>): void {
  try {
    const entries = Object.values(map)
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
      .slice(0, 50);
    const trimmed: Record<string, WatchProgressItem> = {};
    for (const item of entries) {
      trimmed[item.videoId] = item;
    }
    localStorage.setItem(LOCAL_KEYS.WATCH_PROGRESS, JSON.stringify(trimmed));
  } catch {
    // ignore
  }
}

export function saveWatchProgress(
  videoId: string,
  currentTime: number,
  duration: number
): Record<string, WatchProgressItem> {
  const map = readWatchProgressMap();
  if (!Number.isFinite(duration) || duration <= 5 || !Number.isFinite(currentTime) || currentTime < 2) {
    return map;
  }
  const finished = currentTime >= duration - 3 || currentTime / duration >= 0.96;
  if (finished) {
    delete map[videoId];
  } else {
    map[videoId] = {
      videoId,
      currentTime: Math.floor(currentTime),
      duration: Math.floor(duration),
      updatedAtMs: Date.now(),
    };
  }
  persistWatchProgressMap(map);
  return { ...map };
}

export function removeWatchProgress(videoId: string): Record<string, WatchProgressItem> {
  const map = readWatchProgressMap();
  if (map[videoId]) {
    delete map[videoId];
    persistWatchProgressMap(map);
  }
  return { ...map };
}

export { LOCAL_KEYS };
