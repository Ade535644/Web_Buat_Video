import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Search, Video, Layers, X, Zap } from 'lucide-react';
import ThemeToggle from './ThemeToggle';
import type { Theme } from '../hooks/useTheme';

interface NavbarProps {
  theme: Theme;
  onToggleTheme: () => void;
  onSearch: (query: string) => void;
}

const Navbar: React.FC<NavbarProps> = ({ theme, onToggleTheme, onSearch }) => {
  const [searchValue, setSearchValue] = useState('');
  const location = useLocation();
  const navigate = useNavigate();

  const handleSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setSearchValue(val);
    onSearch(val);
    if (location.pathname !== '/') navigate('/');
  };

  const clearSearch = () => {
    setSearchValue('');
    onSearch('');
  };

  const navLinks = [
    { label: 'Studio Hub', to: '/', icon: <Layers size={15} /> },
    { label: 'My Recordings', to: '/recordings', icon: <Video size={15} /> },
  ];

  return (
    <header
      id="main-navbar"
      className="
        sticky top-0 z-50
        border-b border-white/[0.06] dark:border-white/[0.06]
        bg-[#0B0D13]/80 dark:bg-[#0B0D13]/80
        light:bg-white/80
        backdrop-blur-xl
        transition-colors duration-300
      "
    >
      <div className="max-w-screen-xl mx-auto px-4 h-16 flex items-center gap-4">
        {/* Logo */}
        <Link
          to="/"
          id="navbar-logo"
          className="flex items-center gap-2 mr-2 flex-shrink-0 group"
        >
          <div className="
            w-8 h-8 rounded-lg flex items-center justify-center
            bg-gradient-to-br from-violet-500 to-cyan-500
            shadow-[0_0_16px_rgba(124,58,237,0.5)]
            group-hover:shadow-[0_0_24px_rgba(124,58,237,0.7)]
            transition-shadow duration-300
          ">
            <Zap size={16} className="text-white fill-white" />
          </div>
          <span className="
            text-lg font-bold tracking-tight
            bg-gradient-to-r from-violet-400 via-cyan-400 to-violet-400
            bg-clip-text text-transparent
            bg-[length:200%_auto]
            group-hover:animate-gradient-x
          ">
            VidiStudio
          </span>
        </Link>

        {/* Nav Links */}
        <nav className="hidden md:flex items-center gap-1">
          {navLinks.map(link => {
            const active = location.pathname === link.to;
            return (
              <Link
                key={link.to}
                to={link.to}
                id={`nav-link-${link.label.toLowerCase().replace(/\s+/g, '-')}`}
                className={`
                  flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium
                  transition-all duration-200
                  ${active
                    ? 'text-violet-400 bg-violet-500/10 border border-violet-500/20'
                    : 'text-white/50 hover:text-white/90 hover:bg-white/5'
                  }
                `}
              >
                {link.icon}
                {link.label}
              </Link>
            );
          })}
        </nav>

        {/* Spacer */}
        <div className="flex-1" />

        {/* Search */}
        <div className="relative hidden sm:flex items-center max-w-xs w-full">
          <Search
            size={15}
            className="absolute left-3 text-white/30 pointer-events-none"
          />
          <input
            id="simulation-search"
            type="text"
            value={searchValue}
            onChange={handleSearch}
            placeholder="Search simulations..."
            className="
              w-full pl-9 pr-8 py-2 text-sm rounded-xl
              bg-white/5 border border-white/10
              text-white placeholder-white/30
              focus:outline-none focus:border-violet-500/50 focus:bg-white/8
              transition-all duration-200
            "
          />
          {searchValue && (
            <button
              onClick={clearSearch}
              className="absolute right-2.5 text-white/40 hover:text-white/70 transition-colors"
            >
              <X size={14} />
            </button>
          )}
        </div>

        {/* Theme Toggle */}
        <ThemeToggle theme={theme} onToggle={onToggleTheme} />
      </div>
    </header>
  );
};

export default Navbar;
