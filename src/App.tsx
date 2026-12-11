import React, { useState } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import Navbar from './components/Navbar';
import Home from './pages/Home';
import StudioPage from './pages/StudioPage';
import RecordingsPage from './pages/RecordingsPage';
import { useTheme } from './hooks/useTheme';

function App() {
  const [theme, toggleTheme] = useTheme();
  const [searchQuery, setSearchQuery] = useState('');
  const location = useLocation();

  // Studio uses its own full-viewport layout — no global Navbar
  const isStudio = location.pathname.startsWith('/studio/');

  return (
    <div className="min-h-screen bg-[#0B0D13] dark:bg-[#0B0D13] transition-colors duration-300">
      {/* Ambient background blobs (home/recordings only) */}
      {!isStudio && (
        <div className="fixed inset-0 pointer-events-none overflow-hidden z-0" aria-hidden>
          <div className="
            absolute -top-40 -left-40 w-96 h-96 rounded-full
            bg-violet-700/20 blur-[120px] animate-pulse-slow
          " />
          <div className="
            absolute top-1/2 -right-40 w-80 h-80 rounded-full
            bg-cyan-700/15 blur-[100px] animate-pulse-slow animation-delay-2000
          " />
          <div className="
            absolute -bottom-20 left-1/3 w-64 h-64 rounded-full
            bg-fuchsia-700/10 blur-[80px] animate-pulse-slow animation-delay-4000
          " />
        </div>
      )}

      <div className="relative z-10">
        {!isStudio && (
          <Navbar theme={theme} onToggleTheme={toggleTheme} onSearch={setSearchQuery} />
        )}
        <Routes>
          <Route path="/"                      element={<Home searchQuery={searchQuery} />} />
          <Route path="/studio/:simulationId"  element={<StudioPage />} />
          <Route path="/recordings"            element={<RecordingsPage />} />
        </Routes>
      </div>
    </div>
  );
}

export default App;
