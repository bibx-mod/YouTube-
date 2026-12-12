/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Menu, Search, Plus, ArrowLeft, X, Moon, Sun, Bell, CheckCheck, ThumbsUp, MessageSquare, Upload } from 'lucide-react';
import { NptubLogo } from './Icons';
import { formatTimeAgo } from '../utils/media';
import type { ChannelProfile, NotificationItem } from '../types';

interface HeaderProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onLogoClick: () => void;
  onToggleSidebar: () => void;
  onOpenUpload: () => void;
  onOpenChannel: () => void;
  channel: ChannelProfile;
  isDark: boolean;
  onToggleTheme: () => void;
  notifications: NotificationItem[];
  readNotificationIds: string[];
  subscribedChannelIds: string[];
  onNotificationClick: (notification: NotificationItem) => void;
  onMarkAllNotificationsRead: () => void;
}

export function Header({
  searchQuery,
  onSearchChange,
  onLogoClick,
  onToggleSidebar,
  onOpenUpload,
  onOpenChannel,
  channel,
  isDark,
  onToggleTheme,
  notifications,
  readNotificationIds,
  subscribedChannelIds,
  onNotificationClick,
  onMarkAllNotificationsRead,
}: HeaderProps) {
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const mobileInputRef = useRef<HTMLInputElement>(null);
  const notifContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (mobileSearchOpen) {
      mobileInputRef.current?.focus();
    }
  }, [mobileSearchOpen]);

  useEffect(() => {
    if (!notifOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (notifContainerRef.current && !notifContainerRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNotifOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [notifOpen]);

  const readSet = useMemo(() => new Set(readNotificationIds), [readNotificationIds]);
  const unreadCount = useMemo(
    () => notifications.filter((n) => !readSet.has(n.id)).length,
    [notifications, readSet]
  );

  return (
    <header className="sticky top-0 z-40 h-14 bg-white/95 dark:bg-[#0f0f0f]/95 backdrop-blur-md px-3 sm:px-4 flex items-center justify-between gap-3 border-b border-black/5 dark:border-white/5 sm:border-b-0">
      {mobileSearchOpen ? (
        <div className="flex items-center w-full gap-2 md:hidden">
          <button
            type="button"
            onClick={() => setMobileSearchOpen(false)}
            aria-label="Close search"
            className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center hover:bg-[#f2f2f2] dark:hover:bg-[#272727] text-[#0f0f0f] dark:text-[#f1f1f1] cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex-1 flex items-center bg-[#f2f2f2] dark:bg-[#272727] rounded-full px-4 h-10">
            <input
              ref={mobileInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search Sextub"
              className="w-full bg-transparent text-sm text-[#0f0f0f] dark:text-[#f1f1f1] placeholder-[#606060] dark:placeholder-[#aaaaaa] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Clear search"
                className="p-1 text-[#606060] dark:text-[#aaaaaa] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setMobileSearchOpen(false)}
            aria-label="Submit search"
            className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center bg-[#f2f2f2] dark:bg-[#272727] text-[#0f0f0f] dark:text-[#f1f1f1] cursor-pointer"
          >
            <Search className="w-5 h-5" />
          </button>
        </div>
      ) : (
        <>
          {/* Left: Menu + Brand */}
          <div className="flex items-center gap-2 sm:gap-4 shrink-0">
            <button
              type="button"
              onClick={onToggleSidebar}
              aria-label="Menu"
              className="hidden md:flex w-10 h-10 rounded-full items-center justify-center hover:bg-[#f2f2f2] dark:hover:bg-[#272727] text-[#0f0f0f] dark:text-[#f1f1f1] cursor-pointer transition-colors"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={onLogoClick}
              className="flex items-center cursor-pointer py-1 focus:outline-none"
              aria-label="Sextub Home"
            >
              <NptubLogo />
            </button>
          </div>

          {/* Center: Desktop Search Bar */}
          <form
            onSubmit={(e) => e.preventDefault()}
            className="hidden md:flex items-center flex-1 max-w-[600px] mx-4"
          >
            <div className="flex items-center flex-1 h-10 border border-[#cccccc] dark:border-[#303030] rounded-l-full bg-white dark:bg-[#121212] px-4 focus-within:border-[#1c62b9] dark:focus-within:border-[#1c62b9]">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search"
                className="w-full bg-transparent text-[15px] text-[#0f0f0f] dark:text-[#f1f1f1] placeholder-[#606060] dark:placeholder-[#888888] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Clear search"
                  className="p-1 rounded-full hover:bg-[#f2f2f2] dark:hover:bg-[#272727] text-[#606060] dark:text-[#aaaaaa] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <button
              type="submit"
              aria-label="Search"
              className="h-10 w-16 flex items-center justify-center border border-l-0 border-[#cccccc] dark:border-[#303030] bg-[#f8f8f8] dark:bg-[#222222] hover:bg-[#f0f0f0] dark:hover:bg-[#2c2c2c] rounded-r-full text-[#0f0f0f] dark:text-[#f1f1f1] cursor-pointer transition-colors"
            >
              <Search className="w-5 h-5 stroke-[1.75]" />
            </button>
          </form>

          {/* Right: Actions */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {/* Mobile Search Button */}
            <button
              type="button"
              onClick={() => setMobileSearchOpen(true)}
              aria-label="Search"
              className="md:hidden min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center hover:bg-[#f2f2f2] dark:hover:bg-[#272727] text-[#0f0f0f] dark:text-[#f1f1f1] cursor-pointer"
            >
              <Search className="w-5 h-5" />
            </button>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              title={isDark ? 'Light mode' : 'Dark mode'}
              className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center hover:bg-[#f2f2f2] dark:hover:bg-[#272727] text-[#0f0f0f] dark:text-[#f1f1f1] cursor-pointer transition-colors"
            >
              {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>

            {/* Create Button (YouTube pill style) */}
            <button
              type="button"
              onClick={onOpenUpload}
              className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-[#f2f2f2] hover:bg-[#e5e5e5] dark:bg-[#272727] dark:hover:bg-[#3f3f3f] text-[#0f0f0f] dark:text-[#f1f1f1] text-sm font-medium cursor-pointer transition-colors whitespace-nowrap"
            >
              <Plus className="w-5 h-5 stroke-[1.8]" />
              <span>Create</span>
            </button>

            {/* Notifications Bell & Dropdown */}
            <div ref={notifContainerRef} className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                aria-label="Notifications"
                aria-expanded={notifOpen}
                className="relative min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center hover:bg-[#f2f2f2] dark:hover:bg-[#272727] text-[#0f0f0f] dark:text-[#f1f1f1] cursor-pointer transition-colors"
              >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-[#cc0000] text-white text-[10px] font-bold leading-none flex items-center justify-center tabular-nums ring-2 ring-white dark:ring-[#0f0f0f]">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="fixed sm:absolute top-14 sm:top-12 right-2 left-2 sm:left-auto sm:right-0 sm:w-[400px] max-h-[76vh] bg-white dark:bg-[#212121] rounded-2xl shadow-2xl border border-black/10 dark:border-white/10 overflow-hidden flex flex-col z-50">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-black/10 dark:border-white/10">
                    <h2 className="text-base font-semibold text-[#0f0f0f] dark:text-[#f1f1f1]">
                      Notifications
                    </h2>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={onMarkAllNotificationsRead}
                        className="text-xs font-semibold text-[#065fd4] dark:text-[#3ea6ff] hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        <span>Mark all read</span>
                      </button>
                    )}
                  </div>

                  <div className="flex-1 overflow-y-auto divide-y divide-black/5 dark:divide-white/5">
                    {notifications.length === 0 ? (
                      <div className="py-12 px-6 text-center">
                        <Bell className="w-10 h-10 mx-auto text-[#606060] dark:text-[#aaaaaa] opacity-50 mb-3" />
                        <p className="text-sm font-semibold text-[#0f0f0f] dark:text-[#f1f1f1]">
                          Your notifications live here
                        </p>
                        <p className="text-xs text-[#606060] dark:text-[#aaaaaa] mt-1">
                          Likes, comments on your videos, and new uploads will appear here.
                        </p>
                      </div>
                    ) : (
                      notifications.map((n) => {
                        const isUnread = !readSet.has(n.id);
                        const isSubscribedActor = subscribedChannelIds.includes(n.actorChannelId);
                        return (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              onNotificationClick(n);
                              setNotifOpen(false);
                            }}
                            className={`w-full text-left px-4 py-3 flex items-start gap-3 hover:bg-[#f2f2f2] dark:hover:bg-[#2c2c2c] transition-colors cursor-pointer ${
                              isUnread ? 'bg-[#065fd4]/[0.06] dark:bg-white/[0.06]' : ''
                            }`}
                          >
                            <div className="relative shrink-0 mt-0.5">
                              <img
                                src={n.actorAvatar}
                                alt={n.actorName}
                                referrerPolicy="no-referrer"
                                className="w-9 h-9 rounded-full object-cover"
                              />
                              <span
                                className={`absolute -bottom-1 -right-1 w-4 h-4 rounded-full flex items-center justify-center text-white ring-2 ring-white dark:ring-[#212121] ${
                                  n.type === 'like'
                                    ? 'bg-[#e11d48]'
                                    : n.type === 'comment'
                                      ? 'bg-[#065fd4]'
                                      : 'bg-[#0f0f0f] dark:bg-[#3f3f3f]'
                                }`}
                              >
                                {n.type === 'like' ? (
                                  <ThumbsUp className="w-2.5 h-2.5" />
                                ) : n.type === 'comment' ? (
                                  <MessageSquare className="w-2.5 h-2.5" />
                                ) : (
                                  <Upload className="w-2.5 h-2.5" />
                                )}
                              </span>
                            </div>

                            <div className="flex-1 min-w-0">
                              <p
                                className={`text-[13px] leading-snug text-[#0f0f0f] dark:text-[#f1f1f1] line-clamp-2 ${
                                  isUnread ? 'font-semibold' : 'font-normal'
                                }`}
                              >
                                {n.type === 'like' && (
                                  <>
                                    <span>{n.actorName}</span> liked your video: {n.videoTitle}
                                  </>
                                )}
                                {n.type === 'comment' && (
                                  <>
                                    <span>{n.actorName}</span> commented:{' '}
                                    <span className="text-[#606060] dark:text-[#aaaaaa]">
                                      &ldquo;{n.commentText}&rdquo;
                                    </span>
                                  </>
                                )}
                                {n.type === 'upload' && (
                                  <>
                                    <span>{n.actorName}</span> uploaded: {n.videoTitle}
                                  </>
                                )}
                              </p>
                              <div className="flex items-center gap-1.5 mt-1 text-[11px] text-[#606060] dark:text-[#aaaaaa]">
                                <span>{formatTimeAgo(n.createdAtMs)}</span>
                                {n.type === 'upload' && isSubscribedActor && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>Subscribed</span>
                                  </>
                                )}
                                {isUnread && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-semibold text-[#065fd4] dark:text-[#3ea6ff]">
                                      New
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>

                            {n.videoThumbnail && (
                              <img
                                src={n.videoThumbnail}
                                alt={n.videoTitle}
                                referrerPolicy="no-referrer"
                                className="w-16 aspect-video rounded-md object-cover shrink-0 bg-black/10"
                              />
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Channel Avatar */}
            <button
              type="button"
              onClick={onOpenChannel}
              aria-label="Your channel"
              className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center cursor-pointer"
            >
              <img
                src={channel.avatar}
                alt={channel.name}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover"
              />
            </button>
          </div>
        </>
      )}
    </header>
  );
}
