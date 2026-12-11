/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import {
  Plus,
  ThumbsUp,
  Music,
  Gamepad2,
  Newspaper,
  Trophy,
  Smile,
  Cpu,
  Video,
  GraduationCap,
} from 'lucide-react';
import { HomeIcon, ShortsIcon, SubscriptionsIcon } from './Icons';
import type { AppRoute, ChannelProfile } from '../types';

interface SidebarProps {
  route: AppRoute;
  selectedCategory: string;
  expanded: boolean;
  onNavigate: (route: AppRoute) => void;
  onSelectCategory: (cat: string) => void;
  onOpenUpload: () => void;
  channel: ChannelProfile;
}

const EXPLORE_ITEMS = [
  { label: 'Music', icon: Music },
  { label: 'Gaming', icon: Gamepad2 },
  { label: 'News', icon: Newspaper },
  { label: 'Sports', icon: Trophy },
  { label: 'Comedy', icon: Smile },
  { label: 'Tech', icon: Cpu },
  { label: 'Vlogs', icon: Video },
  { label: 'Education', icon: GraduationCap },
];

export function DesktopSidebar({
  route,
  selectedCategory,
  expanded,
  onNavigate,
  onSelectCategory,
  channel,
}: SidebarProps) {
  if (!expanded) {
    return (
      <aside className="hidden md:flex flex-col w-[72px] shrink-0 bg-white dark:bg-[#0f0f0f] px-1 py-2 gap-1 sticky top-14 h-[calc(100vh-56px)] overflow-y-auto no-scrollbar">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className={`flex flex-col items-center justify-center py-3.5 px-1 rounded-xl gap-1.5 cursor-pointer transition-colors ${
            route === 'home'
              ? 'text-[#0f0f0f] dark:text-[#f1f1f1] font-medium'
              : 'text-[#0f0f0f] dark:text-[#f1f1f1] hover:bg-[#f2f2f2] dark:hover:bg-[#272727]'
          }`}
        >
          <HomeIcon active={route === 'home'} className="w-6 h-6" />
          <span className="text-[10px] leading-tight">Home</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('shorts')}
          className="flex flex-col items-center justify-center py-3.5 px-1 rounded-xl gap-1.5 text-[#0f0f0f] dark:text-[#f1f1f1] hover:bg-[#f2f2f2] dark:hover:bg-[#272727] cursor-pointer transition-colors"
        >
          <ShortsIcon active={route === 'shorts'} className="w-6 h-6" />
          <span className="text-[10px] leading-tight">Shorts</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('subscriptions')}
          className="flex flex-col items-center justify-center py-3.5 px-1 rounded-xl gap-1.5 text-[#0f0f0f] dark:text-[#f1f1f1] hover:bg-[#f2f2f2] dark:hover:bg-[#272727] cursor-pointer transition-colors"
        >
          <SubscriptionsIcon active={route === 'subscriptions'} className="w-6 h-6" />
          <span className="text-[10px] leading-tight truncate max-w-full">Subscriptions</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('you')}
          className="flex flex-col items-center justify-center py-3.5 px-1 rounded-xl gap-1.5 text-[#0f0f0f] dark:text-[#f1f1f1] hover:bg-[#f2f2f2] dark:hover:bg-[#272727] cursor-pointer transition-colors"
        >
          <img
            src={channel.avatar}
            alt={channel.name}
            referrerPolicy="no-referrer"
            className="w-6 h-6 rounded-full object-cover"
          />
          <span className="text-[10px] leading-tight">You</span>
        </button>
      </aside>
    );
  }

  return (
    <aside className="hidden md:flex flex-col w-[240px] shrink-0 bg-white dark:bg-[#0f0f0f] px-3 py-3 sticky top-14 h-[calc(100vh-56px)] overflow-y-auto no-scrollbar">
      <div className="space-y-0.5">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className={`w-full flex items-center gap-5 px-3 h-10 rounded-xl text-sm cursor-pointer transition-colors ${
            route === 'home' && selectedCategory === 'All'
              ? 'bg-[#f2f2f2] dark:bg-[#272727] font-semibold text-[#0f0f0f] dark:text-[#f1f1f1]'
              : 'text-[#0f0f0f] dark:text-[#f1f1f1] hover:bg-[#f2f2f2] dark:hover:bg-[#272727]'
          }`}
        >
          <HomeIcon active={route === 'home'} className="w-6 h-6 shrink-0" />
          <span className="truncate">Home</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('shorts')}
          className={`w-full flex items-center gap-5 px-3 h-10 rounded-xl text-sm cursor-pointer transition-colors ${
            route === 'shorts'
              ? 'bg-[#f2f2f2] dark:bg-[#272727] font-semibold text-[#0f0f0f] dark:text-[#f1f1f1]'
              : 'text-[#0f0f0f] dark:text-[#f1f1f1] hover:bg-[#f2f2f2] dark:hover:bg-[#272727]'
          }`}
        >
          <ShortsIcon active={route === 'shorts'} className="w-6 h-6 shrink-0" />
          <span className="truncate">Shorts</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('subscriptions')}
          className={`w-full flex items-center gap-5 px-3 h-10 rounded-xl text-sm cursor-pointer transition-colors ${
            route === 'subscriptions'
              ? 'bg-[#f2f2f2] dark:bg-[#272727] font-semibold text-[#0f0f0f] dark:text-[#f1f1f1]'
              : 'text-[#0f0f0f] dark:text-[#f1f1f1] hover:bg-[#f2f2f2] dark:hover:bg-[#272727]'
          }`}
        >
          <SubscriptionsIcon active={route === 'subscriptions'} className="w-6 h-6 shrink-0" />
          <span className="truncate">Subscriptions</span>
        </button>
      </div>

      <div className="my-3 border-t border-black/10 dark:border-white/10" />

      <div className="space-y-0.5">
        <button
          type="button"
          onClick={() => onNavigate('you')}
          className={`w-full flex items-center gap-5 px-3 h-10 rounded-xl text-sm cursor-pointer transition-colors ${
            route === 'you'
              ? 'bg-[#f2f2f2] dark:bg-[#272727] font-semibold text-[#0f0f0f] dark:text-[#f1f1f1]'
              : 'text-[#0f0f0f] dark:text-[#f1f1f1] hover:bg-[#f2f2f2] dark:hover:bg-[#272727]'
          }`}
        >
          <img
            src={channel.avatar}
            alt={channel.name}
            referrerPolicy="no-referrer"
            className="w-6 h-6 rounded-full object-cover shrink-0"
          />
          <span className="truncate">You</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onNavigate('you');
          }}
          className="w-full flex items-center gap-5 px-3 h-10 rounded-xl text-sm text-[#0f0f0f] dark:text-[#f1f1f1] hover:bg-[#f2f2f2] dark:hover:bg-[#272727] cursor-pointer transition-colors"
        >
          <ThumbsUp className="w-5 h-5 shrink-0 stroke-[1.75]" />
          <span className="truncate">Liked videos</span>
        </button>
      </div>

      <div className="my-3 border-t border-black/10 dark:border-white/10" />

      <div className="px-3 py-1.5 text-sm font-semibold text-[#0f0f0f] dark:text-[#f1f1f1]">
        Explore
      </div>
      <div className="space-y-0.5">
        {EXPLORE_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = route === 'home' && selectedCategory === item.label;
          return (
            <button
              key={item.label}
              type="button"
              onClick={() => {
                onSelectCategory(item.label);
                onNavigate('home');
              }}
              className={`w-full flex items-center gap-5 px-3 h-10 rounded-xl text-sm cursor-pointer transition-colors ${
                active
                  ? 'bg-[#f2f2f2] dark:bg-[#272727] font-semibold text-[#0f0f0f] dark:text-[#f1f1f1]'
                  : 'text-[#0f0f0f] dark:text-[#f1f1f1] hover:bg-[#f2f2f2] dark:hover:bg-[#272727]'
              }`}
            >
              <Icon className="w-5 h-5 shrink-0 stroke-[1.75]" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>
    </aside>
  );
}

export function MobileBottomNav({
  route,
  onNavigate,
  onOpenUpload,
  channel,
}: {
  route: AppRoute;
  onNavigate: (route: AppRoute) => void;
  onOpenUpload: () => void;
  channel: ChannelProfile;
}) {
  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#0f0f0f]/95 backdrop-blur-md border-t border-black/10 dark:border-white/10 h-14 pb-safe grid grid-cols-5 items-center">
      <button
        type="button"
        onClick={() => onNavigate('home')}
        className="flex flex-col items-center justify-center h-full text-[#0f0f0f] dark:text-[#f1f1f1] cursor-pointer"
      >
        <HomeIcon active={route === 'home'} className="w-6 h-6" />
        <span className={`text-[10px] mt-0.5 ${route === 'home' ? 'font-semibold' : 'font-normal'}`}>
          Home
        </span>
      </button>

      <button
        type="button"
        onClick={() => onNavigate('shorts')}
        className="flex flex-col items-center justify-center h-full text-[#0f0f0f] dark:text-[#f1f1f1] cursor-pointer"
      >
        <ShortsIcon active={route === 'shorts'} className="w-6 h-6" />
        <span className={`text-[10px] mt-0.5 ${route === 'shorts' ? 'font-semibold' : 'font-normal'}`}>
          Shorts
        </span>
      </button>

      <button
        type="button"
        onClick={onOpenUpload}
        aria-label="Create video"
        className="flex items-center justify-center h-full cursor-pointer"
      >
        <span className="w-9 h-9 rounded-full border border-[#0f0f0f]/30 dark:border-[#f1f1f1]/30 flex items-center justify-center text-[#0f0f0f] dark:text-[#f1f1f1] active:scale-95 transition-transform">
          <Plus className="w-5 h-5 stroke-[1.75]" />
        </span>
      </button>

      <button
        type="button"
        onClick={() => onNavigate('subscriptions')}
        className="flex flex-col items-center justify-center h-full text-[#0f0f0f] dark:text-[#f1f1f1] cursor-pointer"
      >
        <SubscriptionsIcon active={route === 'subscriptions'} className="w-6 h-6" />
        <span
          className={`text-[10px] mt-0.5 truncate max-w-[68px] ${
            route === 'subscriptions' ? 'font-semibold' : 'font-normal'
          }`}
        >
          Subscriptions
        </span>
      </button>

      <button
        type="button"
        onClick={() => onNavigate('you')}
        className="flex flex-col items-center justify-center h-full text-[#0f0f0f] dark:text-[#f1f1f1] cursor-pointer"
      >
        <img
          src={channel.avatar}
          alt={channel.name}
          referrerPolicy="no-referrer"
          className={`w-6 h-6 rounded-full object-cover ${
            route === 'you' ? 'ring-2 ring-[#0f0f0f] dark:ring-white' : ''
          }`}
        />
        <span className={`text-[10px] mt-0.5 ${route === 'you' ? 'font-semibold' : 'font-normal'}`}>
          You
        </span>
      </button>
    </nav>
  );
}
