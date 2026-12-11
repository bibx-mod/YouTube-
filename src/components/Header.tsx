/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import { Menu, Search, Plus, ArrowLeft, X, Moon, Sun } from 'lucide-react';
import { NptubLogo } from './Icons';
import type { ChannelProfile } from '../types';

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
}: HeaderProps) {
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const mobileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (mobileSearchOpen) {
      mobileInputRef.current?.focus();
    }
  }, [mobileSearchOpen]);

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
