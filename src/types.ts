/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface VideoItem {
  id: string;
  title: string;
  description: string;
  videoUrl: string;
  storageMode?: 'firestore_chunks' | 'firebase_storage';
  mimeType?: string;
  chunkCount?: number;
  fileSizeBytes?: number;
  width?: number;
  height?: number;
  thumbnailUrl: string;
  thumbnailSource: 'auto' | 'custom';
  channelId: string;
  channelName: string;
  channelHandle: string;
  channelAvatar: string;
  views: number;
  likes: number;
  dislikes: number;
  category: string;
  duration: string;
  durationSeconds: number;
  isShort: boolean;
  createdAtMs: number;
}

export interface CommentItem {
  id: string;
  videoId: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  authorAvatar: string;
  text: string;
  likes: number;
  createdAtMs: number;
}

export interface ChannelProfile {
  id: string;
  name: string;
  handle: string;
  avatar: string;
  description: string;
  subscribers: number;
  createdAtMs: number;
}

export type AppRoute = 'home' | 'shorts' | 'subscriptions' | 'you' | 'watch';

export interface WatchProgressItem {
  videoId: string;
  currentTime: number;
  duration: number;
  updatedAtMs: number;
}

export type NotificationType = 'like' | 'comment' | 'upload';

export interface NotificationItem {
  id: string;
  type: NotificationType;
  recipientChannelId: string;
  actorChannelId: string;
  actorName: string;
  actorAvatar: string;
  videoId: string;
  videoTitle: string;
  videoThumbnail: string;
  commentText?: string;
  createdAtMs: number;
}


