import React from 'react';
import { useTheme } from '../../context/ThemeContext';

export const ThemeToggle: React.FC = () => {
  const { isDark, toggleTheme } = useTheme();

  return (
    <div className="fixed bottom-6 left-6 z-50" role="group" aria-label="Theme switcher">
      <button
        type="button"
        onClick={toggleTheme}
        aria-pressed={isDark}
        aria-label={isDark ? 'Switch to Light mode' : 'Switch to Dark mode'}
        className="relative inline-flex items-center p-1 rounded-full bg-light-surface-container/95 dark:bg-dark-surface-container/95 backdrop-blur-md border border-light-outline dark:border-dark-outline shadow-[0_10px_28px_-6px_rgba(15,41,46,0.18)] dark:shadow-[0_10px_28px_-6px_rgba(0,0,0,0.55)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint-emerald"
      >
        <span
          aria-hidden="true"
          style={{ transform: isDark ? 'translateX(80px)' : 'translateX(0px)' }}
          className="absolute top-1 left-1 w-20 h-8 rounded-full bg-forest-slate dark:bg-luminous-mint transition-transform duration-theme-switch ease-theme-switch"
        />

        <span
          className={`relative z-10 w-20 h-8 inline-flex items-center justify-center gap-1.5 font-label text-label-sm transition-colors duration-theme-switch ${
            isDark
              ? 'text-dark-on-surface-variant'
              : 'text-on-forest-slate'
          }`}
        >
          <svg
            className="w-3.5 h-3.5 shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
          </svg>
          <span>Light</span>
        </span>

        <span
          className={`relative z-10 w-20 h-8 inline-flex items-center justify-center gap-1.5 font-label text-label-sm transition-colors duration-theme-switch ${
            isDark
              ? 'text-on-luminous-mint'
              : 'text-light-on-surface-variant'
          }`}
        >
          <svg
            className="w-3.5 h-3.5 shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
          </svg>
          <span>Dark</span>
        </span>
      </button>
    </div>
  );
};
