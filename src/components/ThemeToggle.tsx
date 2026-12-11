import React from 'react';
import { Sun, Moon } from 'lucide-react';
import type { Theme } from '../hooks/useTheme';

interface ThemeToggleProps {
  theme: Theme;
  onToggle: () => void;
}

const ThemeToggle: React.FC<ThemeToggleProps> = ({ theme, onToggle }) => {
  return (
    <button
      id="theme-toggle-btn"
      onClick={onToggle}
      aria-label="Toggle theme"
      className="
        relative w-10 h-10 rounded-xl flex items-center justify-center
        transition-all duration-300 ease-out
        border border-white/10 hover:border-white/30
        bg-white/5 hover:bg-white/10
        dark:bg-white/5 dark:hover:bg-white/10
        light-bg-black/5 light-hover:bg-black/10
        group overflow-hidden
      "
    >
      <span className="
        absolute inset-0 rounded-xl opacity-0 group-hover:opacity-100
        transition-opacity duration-300
        bg-gradient-to-br from-violet-500/20 to-cyan-500/20
      " />
      {theme === 'dark' ? (
        <Sun
          size={18}
          className="relative text-amber-400 transition-transform duration-300 group-hover:rotate-12 group-hover:scale-110"
        />
      ) : (
        <Moon
          size={18}
          className="relative text-indigo-400 transition-transform duration-300 group-hover:-rotate-12 group-hover:scale-110"
        />
      )}
    </button>
  );
};

export default ThemeToggle;
