/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';

export function NptubLogo({ className = '' }: { className?: string }) {
  return (
    <div className={`inline-flex items-center gap-1.5 select-none ${className}`}>
      <svg
        width="34"
        height="24"
        viewBox="0 0 34 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="sextubBadgeGrad" x1="0" y1="0" x2="34" y2="24" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FF1744" />
            <stop offset="55%" stopColor="#E11D48" />
            <stop offset="100%" stopColor="#BE123C" />
          </linearGradient>
        </defs>
        {/* Sleek YouTube-inspired rounded capsule */}
        <path
          d="M33.28 3.76C32.89 2.34 31.76 1.22 30.33 0.84C27.72 0.15 17 0.15 17 0.15C17 0.15 6.28 0.15 3.67 0.84C2.24 1.22 1.11 2.34 0.72 3.76C0 6.35 0 12 0 12C0 12 0 17.65 0.72 20.24C1.11 21.66 2.24 22.78 3.67 23.16C6.28 23.85 17 23.85 17 23.85C17 23.85 27.72 23.85 30.33 23.16C31.76 22.78 32.89 21.66 33.28 20.24C34 17.65 34 12 34 12C34 12 34 6.35 33.28 3.76Z"
          fill="url(#sextubBadgeGrad)"
        />
        {/* Romantic heart-infused play symbol */}
        <path
          d="M12.3 7.65C11.15 8.32 10.75 9.85 11.2 11.28C11.8 13.2 13.75 15.1 16.55 16.38C17.05 16.61 17.62 16.56 18.08 16.28L23.15 13.2C24.18 12.58 24.18 11.12 23.15 10.5L18.05 7.45C17.28 6.99 16.32 7.2 15.72 7.82C15.18 8.38 14.52 8.38 13.98 7.82C13.52 7.34 12.82 7.35 12.3 7.65Z"
          fill="#FFFFFF"
        />
      </svg>
      <span className="font-brand text-[22px] font-bold tracking-[-0.02em] text-[#0f0f0f] dark:text-[#f1f1f1] leading-none">
        Sex<span className="text-[#e11d48]">tub</span>
      </span>
    </div>
  );
}

export function ShortsIcon({ active = false, className = 'w-6 h-6' }: { active?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      {active ? (
        <path
          d="M17.77 10.32c-.77-.32-1.2-.5-1.2-.5L18 9.06c1.84-.96 2.53-3.23 1.56-5.06s-3.24-2.53-5.07-1.56L6 6.94c-1.29.68-2.07 2.04-2 3.49.07 1.42.93 2.67 2.22 3.25.03.01 1.2.5 1.2.5L6 14.93c-1.83.97-2.53 3.24-1.56 5.07.97 1.83 3.24 2.53 5.07 1.56l8.5-4.5c1.29-.68 2.06-2.04 1.99-3.49-.07-1.42-.94-2.68-2.23-3.25zM10 14.65v-5.3L15 12l-5 2.65z"
          fill="currentColor"
        />
      ) : (
        <path
          d="M10 14.65v-5.3L15 12l-5 2.65zm7.77-4.33-1.2-.5L18 9.06c1.84-.96 2.53-3.23 1.56-5.06s-3.24-2.53-5.07-1.56L6 6.94c-1.29.68-2.07 2.04-2 3.49.07 1.42.93 2.67 2.22 3.25l1.2.5L6 14.93c-1.83.97-2.53 3.24-1.56 5.07.97 1.83 3.24 2.53 5.07 1.56l8.5-4.5c1.29-.68 2.06-2.04 1.99-3.49-.07-1.42-.94-2.68-2.23-3.25zm-.23 5.86-8.5 4.5c-1.34.71-3.01.2-3.72-1.14-.71-1.34-.2-3.01 1.14-3.72l2.04-1.08v-1.21l-.69-.28-1.11-.46c-.99-.41-1.65-1.35-1.7-2.41-.05-1.06.52-2.06 1.46-2.56l8.5-4.5c1.34-.71 3.01-.2 3.72 1.14.71 1.34.2 3.01-1.14 3.72L15.5 9.26v1.21l1.8.74c.99.41 1.65 1.35 1.7 2.41.05 1.06-.52 2.06-1.46 2.56z"
          fill="currentColor"
        />
      )}
    </svg>
  );
}

export function HomeIcon({ active = false, className = 'w-6 h-6' }: { active?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      {active ? (
        <path d="M4 21V10.08l8-6.96 8 6.96V21h-6v-6h-4v6H4z" fill="currentColor" />
      ) : (
        <path
          d="M12 4.44l7 6.09V20h-4v-6H9v6H5v-9.47l7-6.09m0-1.32l-8 6.96V21h6v-6h4v6h6V10.08l-8-6.96z"
          fill="currentColor"
        />
      )}
    </svg>
  );
}

export function SubscriptionsIcon({ active = false, className = 'w-6 h-6' }: { active?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      {active ? (
        <path
          d="M20 7H4V6h16v1zm2 2v12H2V9h20zm-7 6-5-3v6l5-3zm2-12H7v1h10V3z"
          fill="currentColor"
        />
      ) : (
        <path
          d="M10 18v-6l5 3-5 3zm7-15H7v1h10V3zm3 3H4v1h16V6zm2 3v12H2V9h20zm-1 1H3v10h18V10z"
          fill="currentColor"
        />
      )}
    </svg>
  );
}
