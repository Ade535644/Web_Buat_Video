import React, { useState, useMemo } from 'react';
import FeaturedStrip from '../components/FeaturedStrip';
import FilterPills, { type FilterOption } from '../components/FilterPills';
import SimCard from '../components/SimCard';
import { simulations } from '../data/simulations';
import { useFavorites } from '../hooks/useFavorites';
import { Search } from 'lucide-react';

interface HomeProps {
  searchQuery: string;
}

const Home: React.FC<HomeProps> = ({ searchQuery }) => {
  const [activeFilter, setActiveFilter] = useState<FilterOption>('All');
  const [favorites, toggleFavorite] = useFavorites();

  const filtered = useMemo(() => {
    return simulations.filter(sim => {
      const matchesCategory =
        activeFilter === 'All'
          ? true
          : activeFilter === 'Favorites'
          ? favorites.has(sim.id)
          : sim.category === activeFilter;

      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        sim.title.toLowerCase().includes(q) ||
        sim.category.toLowerCase().includes(q) ||
        sim.tags.some(t => t.toLowerCase().includes(q)) ||
        sim.description.toLowerCase().includes(q);

      return matchesCategory && matchesSearch;
    });
  }, [activeFilter, searchQuery, favorites]);

  return (
    <main id="home-page" className="max-w-screen-xl mx-auto px-4 py-8">
      {/* Hero tagline */}
      <div className="mb-8">
        <div className="inline-flex items-center gap-2 mb-3 px-3 py-1 rounded-full bg-violet-500/10 border border-violet-500/20">
          <span className="w-1.5 h-1.5 rounded-full bg-violet-400 animate-pulse" />
          <span className="text-xs font-medium text-violet-300">Fully Unlocked — Zero Limits</span>
        </div>
        <h1 className="text-3xl md:text-4xl font-bold text-white/95 leading-tight mb-2">
          Your Creator{' '}
          <span className="bg-gradient-to-r from-violet-400 via-cyan-400 to-violet-400 bg-clip-text text-transparent">
            Studio Hub
          </span>
        </h1>
        <p className="text-sm text-white/40 max-w-lg">
          {simulations.length} physics &amp; rhythm simulations. No paywalls, no watermarks, no credit limits.
          Everything you need to create viral content — instantly.
        </p>
      </div>

      {/* Featured strip */}
      <FeaturedStrip />

      {/* Catalog section */}
      <section id="catalog-section">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-base font-semibold text-white/80 flex items-center gap-2">
            <span className="w-1 h-4 rounded-full bg-gradient-to-b from-cyan-400 to-violet-400 inline-block" />
            All Simulations
            <span className="ml-1 text-xs font-normal text-white/30 bg-white/5 border border-white/10 px-2 py-0.5 rounded-full">
              {filtered.length}
            </span>
          </h2>
        </div>

        <FilterPills active={activeFilter} onChange={setActiveFilter} />

        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 gap-3 text-white/30">
            <Search size={32} className="opacity-30" />
            <p className="text-sm">No simulations match your search</p>
            <button
              onClick={() => { setActiveFilter('All'); }}
              className="text-xs text-violet-400 hover:text-violet-300 underline underline-offset-2"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filtered.map(sim => (
              <SimCard
                key={sim.id}
                sim={sim}
                isFavorite={favorites.has(sim.id)}
                onToggleFavorite={toggleFavorite}
              />
            ))}
          </div>
        )}
      </section>
    </main>
  );
};

export default Home;
