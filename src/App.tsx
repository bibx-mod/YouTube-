/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Upload, Sparkles, CheckCircle2, RefreshCw, Clock, Play, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import type {
  AppRoute,
  ChannelProfile,
  CommentItem,
  NotificationItem,
  VideoItem,
  WatchProgressItem,
} from './types';
import {
  LOCAL_KEYS,
  addCommentRecord,
  createNotificationRecord,
  deleteVideoRecord,
  getOrCreateAutoChannel,
  readSetFromStorage,
  readWatchProgressMap,
  recordUniqueVideoView,
  removeWatchProgress,
  saveChannelProfile,
  saveWatchProgress,
  subscribeToComments,
  subscribeToNotifications,
  subscribeToVideos,
  toggleVideoDislike,
  toggleVideoLike,
  updateVideoTitleRecord,
  writeSetToStorage,
} from './services/firebase';
import { formatDuration } from './utils/media';
import { Header } from './components/Header';
import { DesktopSidebar, MobileBottomNav } from './components/Sidebar';
import { VideoCard } from './components/VideoCard';
import { WatchView, type WatchSessionSnapshot } from './components/WatchView';
import { ShortsView } from './components/ShortsView';
import { UploadModal, type UploadProgressState } from './components/UploadModal';
import { EditVideoModal } from './components/EditVideoModal';
import { ChannelView } from './components/ChannelView';
import { ShortsIcon } from './components/Icons';
import { BannerAdSlot } from './components/BannerAdSlot';
import { Miniplayer, type MiniplayerSession } from './components/Miniplayer';

const CATEGORY_CHIPS = [
  'All',
  'Shorts',
  'Music',
  'Gaming',
  'News',
  'Sports',
  'Comedy',
  'Tech',
  'Vlogs',
  'Education',
];

export default function App() {
  const [route, setRoute] = useState<AppRoute>('home');
  const [sidebarExpanded, setSidebarExpanded] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [isDark, setIsDark] = useState<boolean>(() => {
    return localStorage.getItem('nptub_theme') === 'dark';
  });

  const [channel, setChannel] = useState<ChannelProfile>(() => getOrCreateAutoChannel());
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [loadingVideos, setLoadingVideos] = useState(true);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  const [likedIds, setLikedIds] = useState<string[]>(() =>
    readSetFromStorage(LOCAL_KEYS.LIKED_VIDEOS)
  );
  const [dislikedIds, setDislikedIds] = useState<string[]>(() =>
    readSetFromStorage(LOCAL_KEYS.DISLIKED_VIDEOS)
  );
  const [subscribedChannelIds, setSubscribedChannelIds] = useState<string[]>(() =>
    readSetFromStorage(LOCAL_KEYS.SUBSCRIPTIONS)
  );
  const [ownedVideoIds, setOwnedVideoIds] = useState<string[]>(() =>
    readSetFromStorage(LOCAL_KEYS.OWNED_VIDEOS)
  );
  const [watchProgressMap, setWatchProgressMap] = useState<Record<string, WatchProgressItem>>(
    () => readWatchProgressMap()
  );

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [readNotificationIds, setReadNotificationIds] = useState<string[]>(() =>
    readSetFromStorage(LOCAL_KEYS.READ_NOTIFICATIONS)
  );
  const [lastBrowseRoute, setLastBrowseRoute] = useState<'home' | 'subscriptions' | 'you'>('home');
  const [miniplayerSession, setMiniplayerSession] = useState<MiniplayerSession | null>(null);
  const [watchResumeOverride, setWatchResumeOverride] = useState<{
    videoId: string;
    currentTime: number;
    playing: boolean;
    prerollCompleted: boolean;
    midrollDone: boolean;
  } | null>(null);
  const watchSnapshotRef = useRef<WatchSessionSnapshot | null>(null);

  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [editingVideo, setEditingVideo] = useState<VideoItem | null>(null);
  const [uploadBanner, setUploadBanner] = useState<UploadProgressState | null>(null);
  const [publishCelebration, setPublishCelebration] = useState<string | null>(null);
  const [snackbar, setSnackbar] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    localStorage.setItem('nptub_theme', isDark ? 'dark' : 'light');
  }, [isDark]);

  useEffect(() => {
    setLoadingVideos(true);
    setFeedError(null);
    const unsubVideos = subscribeToVideos(
      (data) => {
        setVideos(data);
        setLoadingVideos(false);
        setFeedError(null);
      },
      () => {
        setLoadingVideos(false);
        setFeedError('Please check your connection and try again.');
      }
    );
    const unsubComments = subscribeToComments(setComments);
    const unsubNotifs = subscribeToNotifications(channel.id, setNotifications);
    return () => {
      unsubVideos();
      unsubComments();
      unsubNotifs();
    };
  }, [retryKey, channel.id]);

  const showSnackbar = (message: string) => {
    setSnackbar(message);
    window.setTimeout(() => {
      setSnackbar((curr) => (curr === message ? null : curr));
    }, 2800);
  };

  const activeVideo = useMemo(
    () => videos.find((v) => v.id === activeVideoId) || null,
    [videos, activeVideoId]
  );

  const routeRef = useRef<AppRoute>(route);
  routeRef.current = route;
  const activeVideoRef = useRef<VideoItem | null>(activeVideo);
  activeVideoRef.current = activeVideo;
  const lastBrowseRef = useRef<'home' | 'subscriptions' | 'you'>(lastBrowseRoute);
  lastBrowseRef.current = lastBrowseRoute;

  useEffect(() => {
    const onPopState = () => {
      if (routeRef.current !== 'watch') return;
      const snap = watchSnapshotRef.current;
      const vid = activeVideoRef.current;
      if (snap && snap.prerollCompleted && vid) {
        setMiniplayerSession({
          video: vid,
          playableUrl: snap.playableUrl,
          currentTime: snap.currentTime,
          playing: snap.playing,
          prerollCompleted: snap.prerollCompleted,
          midrollDone: snap.midrollDone,
        });
      }
      setActiveVideoId(null);
      setWatchResumeOverride(null);
      setRoute(lastBrowseRef.current);
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleRecordUniqueView = async (videoId: string) => {
    const didIncrement = await recordUniqueVideoView(videoId);
    if (didIncrement) {
      setVideos((prev) =>
        prev.map((v) => (v.id === videoId ? { ...v, views: v.views + 1 } : v))
      );
    }
  };

  const openVideo = (video: VideoItem) => {
    setMiniplayerSession(null);
    setWatchResumeOverride(null);
    setActiveVideoId(video.id);
    if (route !== 'watch') {
      try {
        window.history.pushState({ sextubWatch: video.id }, '');
      } catch {
        // ignore history restrictions
      }
    }
    setRoute('watch');
    handleRecordUniqueView(video.id);
  };

  const handleLike = async (videoId: string) => {
    const alreadyLiked = likedIds.includes(videoId);
    const alreadyDisliked = dislikedIds.includes(videoId);

    let nextLiked = likedIds;
    let nextDisliked = dislikedIds;

    if (alreadyLiked) {
      nextLiked = likedIds.filter((id) => id !== videoId);
      setVideos((prev) =>
        prev.map((v) => (v.id === videoId ? { ...v, likes: Math.max(0, v.likes - 1) } : v))
      );
    } else {
      nextLiked = [...likedIds, videoId];
      setVideos((prev) =>
        prev.map((v) => (v.id === videoId ? { ...v, likes: v.likes + 1 } : v))
      );
      if (alreadyDisliked) {
        nextDisliked = dislikedIds.filter((id) => id !== videoId);
      }
      showSnackbar('Added to Liked videos');
    }

    setLikedIds(nextLiked);
    setDislikedIds(nextDisliked);
    writeSetToStorage(LOCAL_KEYS.LIKED_VIDEOS, nextLiked);
    writeSetToStorage(LOCAL_KEYS.DISLIKED_VIDEOS, nextDisliked);

    try {
      await toggleVideoLike(videoId, alreadyLiked ? -1 : 1);
      if (!alreadyLiked && alreadyDisliked) {
        await toggleVideoDislike(videoId, -1);
      }
      if (!alreadyLiked) {
        const targetVideo = videos.find((v) => v.id === videoId);
        if (targetVideo && targetVideo.channelId !== channel.id) {
          createNotificationRecord({
            id: `notif_like_${videoId}_${channel.id}`,
            type: 'like',
            recipientChannelId: targetVideo.channelId,
            actorChannelId: channel.id,
            actorName: channel.name,
            actorAvatar: channel.avatar,
            videoId: targetVideo.id,
            videoTitle: targetVideo.title,
            videoThumbnail: targetVideo.thumbnailUrl,
            createdAtMs: Date.now(),
          });
        }
      }
    } catch {
      showSnackbar('Could not update like right now');
    }
  };

  const handleDislike = async (videoId: string) => {
    const alreadyDisliked = dislikedIds.includes(videoId);
    const alreadyLiked = likedIds.includes(videoId);

    let nextDisliked = dislikedIds;
    let nextLiked = likedIds;

    if (alreadyDisliked) {
      nextDisliked = dislikedIds.filter((id) => id !== videoId);
    } else {
      nextDisliked = [...dislikedIds, videoId];
      if (alreadyLiked) {
        nextLiked = likedIds.filter((id) => id !== videoId);
        setVideos((prev) =>
          prev.map((v) => (v.id === videoId ? { ...v, likes: Math.max(0, v.likes - 1) } : v))
        );
      }
    }

    setDislikedIds(nextDisliked);
    setLikedIds(nextLiked);
    writeSetToStorage(LOCAL_KEYS.DISLIKED_VIDEOS, nextDisliked);
    writeSetToStorage(LOCAL_KEYS.LIKED_VIDEOS, nextLiked);

    try {
      await toggleVideoDislike(videoId, alreadyDisliked ? -1 : 1);
      if (!alreadyDisliked && alreadyLiked) {
        await toggleVideoLike(videoId, -1);
      }
    } catch {
      showSnackbar('Could not update reaction right now');
    }
  };

  const handleToggleSubscribe = (targetChannelId: string) => {
    const exists = subscribedChannelIds.includes(targetChannelId);
    const next = exists
      ? subscribedChannelIds.filter((id) => id !== targetChannelId)
      : [...subscribedChannelIds, targetChannelId];
    setSubscribedChannelIds(next);
    writeSetToStorage(LOCAL_KEYS.SUBSCRIPTIONS, next);
    showSnackbar(exists ? 'Subscription removed' : 'Subscription added');
  };

  const handleShare = (video: VideoItem) => {
    const url = `${window.location.origin}/?v=${video.id}`;
    if (navigator.share) {
      navigator.share({ title: video.title, url }).catch(() => {});
    } else if (navigator.clipboard) {
      navigator.clipboard
        .writeText(url)
        .then(() => {
          showSnackbar('Link copied to clipboard');
        })
        .catch(() => {
          showSnackbar('Could not copy link');
        });
    }
  };

  const isVideoOwner = (v: VideoItem) =>
    v.channelId === channel.id || ownedVideoIds.includes(v.id);

  const handleSaveVideoEdit = async (
    videoId: string,
    newTitle: string,
    newDescription: string
  ) => {
    await updateVideoTitleRecord(videoId, newTitle, newDescription);
    setVideos((prev) =>
      prev.map((v) =>
        v.id === videoId ? { ...v, title: newTitle, description: newDescription } : v
      )
    );
    setEditingVideo(null);
    showSnackbar('Video title updated');
  };

  const handleSaveProgress = useCallback(
    (videoId: string, currentTime: number, duration: number) => {
      const updated = saveWatchProgress(videoId, currentTime, duration);
      setWatchProgressMap(updated);
    },
    []
  );

  const handleClearProgress = useCallback((videoId: string) => {
    const updated = removeWatchProgress(videoId);
    setWatchProgressMap(updated);
  }, []);

  const handleDeleteVideo = async (video: VideoItem) => {
    try {
      await deleteVideoRecord(video);
      setVideos((prev) => prev.filter((v) => v.id !== video.id));
      handleClearProgress(video.id);
      if (ownedVideoIds.includes(video.id)) {
        const nextOwned = ownedVideoIds.filter((id) => id !== video.id);
        setOwnedVideoIds(nextOwned);
        writeSetToStorage(LOCAL_KEYS.OWNED_VIDEOS, nextOwned);
      }
      if (activeVideoId === video.id) {
        setActiveVideoId(null);
        setRoute('home');
      }
      if (miniplayerSession?.video.id === video.id) {
        setMiniplayerSession(null);
      }
      showSnackbar('Video deleted');
    } catch {
      showSnackbar('Unable to delete video right now. Please try again.');
    }
  };

  const handleAddComment = async (videoId: string, text: string) => {
    const newComment: CommentItem = {
      id: `cmt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      videoId,
      authorId: channel.id,
      authorName: channel.name,
      authorHandle: channel.handle,
      authorAvatar: channel.avatar,
      text,
      likes: 0,
      createdAtMs: Date.now(),
    };
    setComments((prev) => [newComment, ...prev]);
    try {
      await addCommentRecord(newComment);
      const targetVideo = videos.find((v) => v.id === videoId);
      if (targetVideo && targetVideo.channelId !== channel.id) {
        createNotificationRecord({
          id: `notif_cmt_${newComment.id}`,
          type: 'comment',
          recipientChannelId: targetVideo.channelId,
          actorChannelId: channel.id,
          actorName: channel.name,
          actorAvatar: channel.avatar,
          videoId: targetVideo.id,
          videoTitle: targetVideo.title,
          videoThumbnail: targetVideo.thumbnailUrl,
          commentText: text,
          createdAtMs: Date.now(),
        });
      }
    } catch {
      setComments((prev) => prev.filter((c) => c.id !== newComment.id));
      showSnackbar('Unable to post comment right now. Please try again.');
    }
  };

  const handleUpdateChannel = (updated: ChannelProfile) => {
    setChannel(updated);
    saveChannelProfile(updated);
    showSnackbar('Channel updated');
  };

  const filteredVideos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return videos.filter((v) => {
      const matchesCat =
        selectedCategory === 'All'
          ? true
          : selectedCategory === 'Shorts'
            ? v.isShort
            : v.category === selectedCategory;
      const matchesQuery =
        !q ||
        v.title.toLowerCase().includes(q) ||
        v.channelName.toLowerCase().includes(q) ||
        v.description.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [videos, selectedCategory, searchQuery]);

  const regularHomeVideos = useMemo(
    () =>
      selectedCategory === 'Shorts'
        ? filteredVideos
        : filteredVideos.filter((v) => !v.isShort),
    [filteredVideos, selectedCategory]
  );

  const shortsFeed = useMemo(() => {
    const onlyShorts = videos.filter((v) => v.isShort);
    return onlyShorts;
  }, [videos]);

  const subscriptionVideos = useMemo(
    () => videos.filter((v) => subscribedChannelIds.includes(v.channelId)),
    [videos, subscribedChannelIds]
  );

  const myVideos = useMemo(
    () => videos.filter((v) => v.channelId === channel.id || ownedVideoIds.includes(v.id)),
    [videos, channel.id, ownedVideoIds]
  );

  const likedVideos = useMemo(
    () => videos.filter((v) => likedIds.includes(v.id)),
    [videos, likedIds]
  );

  const continueWatchingItems = useMemo(() => {
    const mapById = new Map(videos.map((v) => [v.id, v]));
    return Object.values(watchProgressMap)
      .filter((p) => p.currentTime >= 2 && p.duration > 5 && mapById.has(p.videoId))
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
      .map((progress) => ({
        video: mapById.get(progress.videoId)!,
        progress,
      }));
  }, [videos, watchProgressMap]);

  const handleNotificationClick = (notification: NotificationItem) => {
    if (!readNotificationIds.includes(notification.id)) {
      const nextRead = [notification.id, ...readNotificationIds].slice(0, 120);
      setReadNotificationIds(nextRead);
      writeSetToStorage(LOCAL_KEYS.READ_NOTIFICATIONS, nextRead);
    }
    const targetVideo = videos.find((v) => v.id === notification.videoId);
    if (targetVideo) {
      openVideo(targetVideo);
    } else {
      showSnackbar('This video is no longer available');
    }
  };

  const handleMarkAllNotificationsRead = () => {
    const merged = Array.from(
      new Set([...notifications.map((n) => n.id), ...readNotificationIds])
    ).slice(0, 150);
    setReadNotificationIds(merged);
    writeSetToStorage(LOCAL_KEYS.READ_NOTIFICATIONS, merged);
  };

  const handleMinimizeWatch = (snapshot: WatchSessionSnapshot) => {
    const vid = videos.find((v) => v.id === snapshot.videoId);
    if (vid && snapshot.prerollCompleted) {
      setMiniplayerSession({
        video: vid,
        playableUrl: snapshot.playableUrl,
        currentTime: snapshot.currentTime,
        playing: snapshot.playing,
        prerollCompleted: snapshot.prerollCompleted,
        midrollDone: snapshot.midrollDone,
      });
    }
    setActiveVideoId(null);
    setWatchResumeOverride(null);
    setRoute(lastBrowseRoute);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleExpandMiniplayer = (liveTime: number, isPlaying: boolean) => {
    if (!miniplayerSession) return;
    setWatchResumeOverride({
      videoId: miniplayerSession.video.id,
      currentTime: liveTime,
      playing: isPlaying,
      prerollCompleted: miniplayerSession.prerollCompleted,
      midrollDone: miniplayerSession.midrollDone,
    });
    setActiveVideoId(miniplayerSession.video.id);
    setMiniplayerSession(null);
    try {
      window.history.pushState({ sextubWatch: miniplayerSession.video.id }, '');
    } catch {
      // ignore history restrictions
    }
    setRoute('watch');
  };

  const navigateTo = (nextRoute: AppRoute) => {
    if (nextRoute === 'home' || nextRoute === 'subscriptions' || nextRoute === 'you') {
      setLastBrowseRoute(nextRoute);
    }
    if (route === 'watch' && nextRoute !== 'watch') {
      const snap = watchSnapshotRef.current;
      if (nextRoute !== 'shorts' && snap && snap.prerollCompleted && activeVideo) {
        setMiniplayerSession({
          video: activeVideo,
          playableUrl: snap.playableUrl,
          currentTime: snap.currentTime,
          playing: snap.playing,
          prerollCompleted: snap.prerollCompleted,
          midrollDone: snap.midrollDone,
        });
      }
      setActiveVideoId(null);
      setWatchResumeOverride(null);
    }
    if (nextRoute === 'shorts') {
      setMiniplayerSession(null);
    }
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  return (
    <div className="min-h-screen bg-white dark:bg-[#0f0f0f] text-[#0f0f0f] dark:text-[#f1f1f1] flex flex-col">
      <Header
        searchQuery={searchQuery}
        onSearchChange={(q) => {
          setSearchQuery(q);
          if (route === 'watch') navigateTo('home');
        }}
        onLogoClick={() => {
          setSelectedCategory('All');
          setSearchQuery('');
          navigateTo('home');
        }}
        onToggleSidebar={() => setSidebarExpanded((prev) => !prev)}
        onOpenUpload={() => setUploadOpen(true)}
        onOpenChannel={() => navigateTo('you')}
        channel={channel}
        isDark={isDark}
        onToggleTheme={() => setIsDark((d) => !d)}
        notifications={notifications}
        readNotificationIds={readNotificationIds}
        subscribedChannelIds={subscribedChannelIds}
        onNotificationClick={handleNotificationClick}
        onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
      />

      {/* Top Animated Uploading & Publish Celebration Bars */}
      <AnimatePresence>
        {uploadBanner?.active && (
          <motion.div
            key="global-top-upload-banner"
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            transition={{ duration: 0.2 }}
            className="sticky top-14 z-40 w-full bg-white/95 dark:bg-[#181818]/95 backdrop-blur-md border-b border-black/10 dark:border-white/10 shadow-sm"
          >
            <div className="max-w-[1440px] mx-auto px-3 sm:px-6 py-2.5 flex items-center gap-3">
              {uploadBanner.thumbnailUrl && (
                <img
                  src={uploadBanner.thumbnailUrl}
                  alt=""
                  className="w-11 h-7 rounded object-cover shrink-0 border border-black/10 dark:border-white/10"
                />
              )}
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2 text-xs font-semibold mb-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="inline-block w-2 h-2 rounded-full bg-[#e11d48] animate-ping shrink-0" />
                    <span className="truncate text-[#0f0f0f] dark:text-[#f1f1f1]">
                      {uploadBanner.status}
                    </span>
                    {uploadBanner.title && (
                      <span className="hidden sm:inline text-[#606060] dark:text-[#aaaaaa] font-normal truncate">
                        • {uploadBanner.title}
                      </span>
                    )}
                  </div>
                  <span className="tabular-nums text-[#e11d48] font-bold shrink-0">
                    {uploadBanner.progress}%
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                  <motion.div
                    className="h-full rounded-full bg-gradient-to-r from-[#ff1744] via-[#e11d48] to-[#fb7185]"
                    initial={{ width: '0%' }}
                    animate={{ width: `${uploadBanner.progress}%` }}
                    transition={{ ease: 'easeOut', duration: 0.25 }}
                  />
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {!uploadBanner?.active && publishCelebration && (
          <motion.div
            key="global-publish-celebration"
            initial={{ opacity: 0, y: -18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -16 }}
            transition={{ type: 'spring', stiffness: 320, damping: 24 }}
            className="sticky top-14 z-40 w-full bg-gradient-to-r from-[#ff1744] via-[#e11d48] to-[#be123c] text-white shadow-md"
          >
            <div className="max-w-[1440px] mx-auto px-3 sm:px-6 py-2.5 flex items-center justify-center gap-2.5 text-sm font-semibold">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span className="truncate">{publishCelebration}</span>
              <Sparkles className="w-4 h-4 shrink-0 animate-pulse" />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex flex-1 min-h-0">
        {route !== 'watch' && (
          <DesktopSidebar
            route={route}
            selectedCategory={selectedCategory}
            expanded={sidebarExpanded}
            onNavigate={navigateTo}
            onSelectCategory={setSelectedCategory}
            onOpenUpload={() => setUploadOpen(true)}
            channel={channel}
          />
        )}

        <main className="flex-1 min-w-0">
          {/* WATCH PAGE */}
          {route === 'watch' && activeVideo && (
            <WatchView
              video={activeVideo}
              upNextVideos={videos.filter((v) => v.id !== activeVideo.id)}
              comments={comments}
              myChannel={channel}
              ownedVideoIds={ownedVideoIds}
              watchProgressMap={watchProgressMap}
              isLiked={likedIds.includes(activeVideo.id)}
              isDisliked={dislikedIds.includes(activeVideo.id)}
              isSubscribed={subscribedChannelIds.includes(activeVideo.channelId)}
              initialPrerollDone={
                watchResumeOverride?.videoId === activeVideo.id
                  ? watchResumeOverride.prerollCompleted
                  : false
              }
              initialMidrollDone={
                watchResumeOverride?.videoId === activeVideo.id
                  ? watchResumeOverride.midrollDone
                  : false
              }
              initialResumeTime={
                watchResumeOverride?.videoId === activeVideo.id
                  ? watchResumeOverride.currentTime
                  : undefined
              }
              initialAutoPlay={
                watchResumeOverride?.videoId === activeVideo.id
                  ? watchResumeOverride.playing
                  : true
              }
              onBack={() => navigateTo(lastBrowseRoute)}
              onMinimize={handleMinimizeWatch}
              onSessionStateChange={(snap) => {
                watchSnapshotRef.current = snap;
              }}
              onSelectVideo={openVideo}
              onLike={handleLike}
              onDislike={handleDislike}
              onToggleSubscribe={handleToggleSubscribe}
              onShare={handleShare}
              onEdit={setEditingVideo}
              onDelete={handleDeleteVideo}
              onAddComment={handleAddComment}
              onSaveProgress={handleSaveProgress}
              onClearProgress={handleClearProgress}
            />
          )}

          {/* SHORTS PAGE */}
          {route === 'shorts' && (
            <ShortsView
              videos={shortsFeed}
              comments={comments}
              myChannel={channel}
              ownedVideoIds={ownedVideoIds}
              likedIds={likedIds}
              dislikedIds={dislikedIds}
              subscribedChannelIds={subscribedChannelIds}
              onRecordView={handleRecordUniqueView}
              onLike={handleLike}
              onDislike={handleDislike}
              onToggleSubscribe={handleToggleSubscribe}
              onShare={handleShare}
              onEdit={setEditingVideo}
              onAddComment={handleAddComment}
              onOpenUpload={() => setUploadOpen(true)}
            />
          )}

          {/* SUBSCRIPTIONS PAGE */}
          {route === 'subscriptions' && (
            <div className={`max-w-[1440px] mx-auto sm:px-6 pt-3 ${miniplayerSession ? 'pb-32 md:pb-24' : 'pb-20'}`}>
              <div className="px-3 sm:px-0 mb-5">
                <BannerAdSlot />
              </div>
              {subscriptionVideos.length > 0 ? (
                <>
                  <h2 className="px-3 sm:px-0 text-lg font-bold mb-4">Latest</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-4 gap-y-6">
                    {subscriptionVideos.map((video) => (
                      <VideoCard
                        key={video.id}
                        video={video}
                        isOwner={isVideoOwner(video)}
                        watchProgress={watchProgressMap[video.id]}
                        onSelect={openVideo}
                        onShare={handleShare}
                        onEdit={setEditingVideo}
                        onDelete={handleDeleteVideo}
                      />
                    ))}
                  </div>
                </>
              ) : (
                <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
                  <h2 className="text-xl font-bold text-[#0f0f0f] dark:text-[#f1f1f1]">
                    Don&apos;t miss new videos
                  </h2>
                  <p className="text-sm text-[#606060] dark:text-[#aaaaaa] mt-1.5 max-w-sm">
                    Subscribe to channels to see updates from your favorite creators here.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* YOU / CHANNEL PAGE */}
          {route === 'you' && (
            <ChannelView
              channel={channel}
              ownedVideoIds={ownedVideoIds}
              myVideos={myVideos}
              likedVideos={likedVideos}
              continueWatchingItems={continueWatchingItems}
              watchProgressMap={watchProgressMap}
              onUpdateChannel={handleUpdateChannel}
              onSelectVideo={openVideo}
              onShare={handleShare}
              onEdit={setEditingVideo}
              onDelete={handleDeleteVideo}
              onRemoveProgress={handleClearProgress}
              onOpenUpload={() => setUploadOpen(true)}
            />
          )}

          {/* HOME FEED */}
          {route === 'home' && (
            <div className={miniplayerSession ? 'pb-32 md:pb-24' : 'pb-20 md:pb-10'}>
              {/* Category Chips Row */}
              <div className="sticky top-14 z-30 bg-white/95 dark:bg-[#0f0f0f]/95 backdrop-blur-md px-3 sm:px-6 py-2.5 flex items-center gap-2.5 overflow-x-auto no-scrollbar">
                {CATEGORY_CHIPS.map((cat) => {
                  const active = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        if (cat === 'Shorts' && shortsFeed.length > 0 && selectedCategory === 'Shorts') {
                          navigateTo('shorts');
                        } else {
                          setSelectedCategory(cat);
                        }
                      }}
                      className={`h-8 px-3 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#0f0f0f] text-white dark:bg-[#f1f1f1] dark:text-[#0f0f0f]'
                          : 'bg-[#f2f2f2] text-[#0f0f0f] hover:bg-[#e5e5e5] dark:bg-[#272727] dark:text-[#f1f1f1] dark:hover:bg-[#3f3f3f]'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>

              <div className="max-w-[1440px] mx-auto sm:px-6 pt-2">
                {loadingVideos ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-4 gap-y-6 px-3 sm:px-0">
                    {[1, 2, 3, 4].map((n) => (
                      <div key={n} className="animate-pulse">
                        <div className="w-full aspect-video rounded-xl bg-[#e5e5e5] dark:bg-[#272727]" />
                        <div className="flex gap-3 mt-3">
                          <div className="w-9 h-9 rounded-full bg-[#e5e5e5] dark:bg-[#272727] shrink-0" />
                          <div className="flex-1 space-y-2">
                            <div className="h-4 bg-[#e5e5e5] dark:bg-[#272727] rounded w-5/6" />
                            <div className="h-3 bg-[#e5e5e5] dark:bg-[#272727] rounded w-1/2" />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : feedError ? (
                  <div className="flex flex-col items-center justify-center py-24 px-4 text-center">
                    <h2 className="text-lg font-semibold text-[#0f0f0f] dark:text-[#f1f1f1]">
                      Unable to load videos
                    </h2>
                    <p className="text-sm text-[#606060] dark:text-[#aaaaaa] mt-1 max-w-sm">
                      {feedError}
                    </p>
                    <button
                      type="button"
                      onClick={() => setRetryKey((k) => k + 1)}
                      className="mt-5 h-10 px-5 rounded-full bg-[#0f0f0f] dark:bg-[#f1f1f1] text-white dark:text-[#0f0f0f] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>Retry</span>
                    </button>
                  </div>
                ) : filteredVideos.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-24 px-4 text-center">
                    <div className="w-16 h-16 rounded-full bg-[#f2f2f2] dark:bg-[#272727] flex items-center justify-center text-[#606060] dark:text-[#aaaaaa] mb-4">
                      <Upload className="w-7 h-7" />
                    </div>
                    <h2 className="text-lg font-semibold text-[#0f0f0f] dark:text-[#f1f1f1]">
                      {videos.length === 0 ? 'No videos yet' : 'No results found'}
                    </h2>
                    <p className="text-sm text-[#606060] dark:text-[#aaaaaa] mt-1 max-w-sm">
                      {videos.length === 0
                        ? 'Upload your first video to get started on Sextub.'
                        : 'Try different keywords or remove search filters.'}
                    </p>
                    {videos.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => setUploadOpen(true)}
                        className="mt-5 h-10 px-5 rounded-full bg-[#065fd4] hover:bg-[#0556bf] text-white text-sm font-semibold cursor-pointer transition-colors"
                      >
                        Upload video
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setSelectedCategory('All');
                        }}
                        className="mt-5 h-9 px-4 rounded-full bg-[#f2f2f2] dark:bg-[#272727] text-sm font-medium cursor-pointer"
                      >
                        Clear filters
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    {/* Continue Watching Shelf on Home */}
                    {selectedCategory === 'All' && !searchQuery && continueWatchingItems.length > 0 && (
                      <section className="mb-6 pb-5 border-b border-black/10 dark:border-white/10 px-3 sm:px-0">
                        <div className="flex items-center justify-between mb-3">
                          <div className="flex items-center gap-2">
                            <Clock className="w-5 h-5 text-[#e11d48]" />
                            <h2 className="text-base sm:text-lg font-bold text-[#0f0f0f] dark:text-[#f1f1f1]">
                              Continue watching
                            </h2>
                          </div>
                          <button
                            type="button"
                            onClick={() => navigateTo('you')}
                            className="text-xs font-semibold text-[#065fd4] cursor-pointer"
                          >
                            View in profile
                          </button>
                        </div>

                        <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-1">
                          {continueWatchingItems.map(({ video, progress }) => {
                            const pct =
                              progress.duration > 0
                                ? Math.min(100, Math.max(4, (progress.currentTime / progress.duration) * 100))
                                : 0;
                            return (
                              <div
                                key={video.id}
                                onClick={() => openVideo(video)}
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
                                      handleClearProgress(video.id);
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

                    {/* Always-visible Non-intrusive Banner Ad near top of Home Feed */}
                    <div className="mb-5 px-3 sm:px-0">
                      <BannerAdSlot />
                    </div>

                    {/* Primary Video Grid */}
                    {regularHomeVideos.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-4 gap-y-6">
                        {regularHomeVideos.map((video) => (
                          <VideoCard
                            key={video.id}
                            video={video}
                            isOwner={isVideoOwner(video)}
                            watchProgress={watchProgressMap[video.id]}
                            onSelect={openVideo}
                            onShare={handleShare}
                            onEdit={setEditingVideo}
                            onDelete={handleDeleteVideo}
                          />
                        ))}
                      </div>
                    )}

                    {/* YouTube Shorts Shelf (only shown when real Shorts exist) */}
                    {selectedCategory === 'All' && !searchQuery && shortsFeed.length > 0 && (
                      <section className="mt-8 pt-6 border-t border-black/10 dark:border-white/10 px-3 sm:px-0">
                        <div className="flex items-center justify-between mb-4">
                          <div className="flex items-center gap-2">
                            <ShortsIcon active className="w-6 h-6 text-[#ff0000]" />
                            <h2 className="text-lg font-bold text-[#0f0f0f] dark:text-[#f1f1f1]">
                              Shorts
                            </h2>
                          </div>
                          <button
                            type="button"
                            onClick={() => navigateTo('shorts')}
                            className="text-xs font-semibold text-[#065fd4] cursor-pointer"
                          >
                            View all
                          </button>
                        </div>

                        <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2">
                          {shortsFeed.map((short) => (
                            <div
                              key={short.id}
                              onClick={() => navigateTo('shorts')}
                              className="w-40 sm:w-48 shrink-0 cursor-pointer group"
                            >
                              <div className="aspect-[9/16] rounded-xl overflow-hidden bg-[#e5e5e5] dark:bg-[#272727]">
                                <img
                                  src={short.thumbnailUrl}
                                  alt={short.title}
                                  loading="lazy"
                                  decoding="async"
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              </div>
                              <h3 className="text-sm font-medium text-[#0f0f0f] dark:text-[#f1f1f1] line-clamp-2 mt-2 leading-snug">
                                {short.title}
                              </h3>
                              <p className="text-xs text-[#606060] dark:text-[#aaaaaa] mt-0.5 tabular-nums">
                                {short.views} {short.views === 1 ? 'view' : 'views'}
                              </p>
                            </div>
                          ))}
                        </div>
                      </section>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* YouTube-style Floating Miniplayer Popup */}
      {miniplayerSession && route !== 'watch' && route !== 'shorts' && (
        <Miniplayer
          session={miniplayerSession}
          onExpand={handleExpandMiniplayer}
          onClose={() => setMiniplayerSession(null)}
          onSaveProgress={handleSaveProgress}
        />
      )}

      {/* Mobile Fixed Bottom Nav (hidden while watching a video so player + comments stay ergonomic) */}
      {route !== 'watch' && (
        <MobileBottomNav
          route={route}
          onNavigate={navigateTo}
          onOpenUpload={() => setUploadOpen(true)}
          channel={channel}
        />
      )}

      {/* Upload Modal */}
      {uploadOpen && (
        <UploadModal
          channel={channel}
          onClose={() => setUploadOpen(false)}
          onProgressChange={setUploadBanner}
          onPublished={(newVideo) => {
            setVideos((prev) => [newVideo, ...prev.filter((v) => v.id !== newVideo.id)]);
            const nextOwned = Array.from(new Set([newVideo.id, ...ownedVideoIds]));
            setOwnedVideoIds(nextOwned);
            writeSetToStorage(LOCAL_KEYS.OWNED_VIDEOS, nextOwned);
            setUploadOpen(false);
            setUploadBanner(null);
            const msg = `Published "${newVideo.title}" — your video is live!`;
            setPublishCelebration(msg);
            window.setTimeout(() => {
              setPublishCelebration((curr) => (curr === msg ? null : curr));
            }, 3800);
          }}
        />
      )}

      {/* Edit Video Modal (uploader only) */}
      {editingVideo && (
        <EditVideoModal
          video={editingVideo}
          onClose={() => setEditingVideo(null)}
          onSave={handleSaveVideoEdit}
        />
      )}

      {/* YouTube-style bottom-left Snackbar */}
      <AnimatePresence>
        {snackbar && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className={`fixed md:bottom-6 left-4 z-50 bg-[#212121] dark:bg-[#f1f1f1] text-white dark:text-[#0f0f0f] text-sm font-medium px-4 py-2.5 rounded-lg shadow-lg ${
              miniplayerSession && route !== 'watch' && route !== 'shorts'
                ? 'bottom-30'
                : 'bottom-16'
            }`}
          >
            {snackbar}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
