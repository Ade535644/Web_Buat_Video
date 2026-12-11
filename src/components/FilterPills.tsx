import React from 'react';
import { Heart } from 'lucide-react';

export type FilterOption = 'All' | 'Races & Battles' | 'Music & Rhythm' | 'Satisfying Physics' | 'Crush & Slice' | 'Escape & Challenges' | 'Hypnotic Loops' | 'Favorites';

const FILTER_OPTIONS: FilterOption[] = [
  'All',
  'Races & Battles',
  'Music & Rhythm',
  'Satisfying Physics',
  'Crush & Slice',
  'Escape & Challenges',
  'Hypnotic Loops',
  'Favorites',
];

interface FilterPillsProps {
  active: FilterOption;
  onChange: (filter: FilterOption) => void;
}

const FilterPills: React.FC<FilterPillsProps> = ({ active, onChange }) => {
  return (
    <div id="filter-pills" className="flex flex-wrap gap-2 mb-6">
      {FILTER_OPTIONS.map(opt => {
        const isActive = active === opt;
        return (
          <button
            key={opt}
            id={`filter-pill-${opt.toLowerCase().replace(/[\s&]+/g, '-')}`}
            onClick={() => onChange(opt)}
            className={`
              flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium
              border transition-all duration-200 select-none
              ${isActive
                ? 'bg-violet-500/20 border-violet-500/50 text-violet-300 shadow-[0_0_12px_rgba(124,58,237,0.3)]'
                : 'bg-white/5 border-white/10 text-white/50 hover:text-white/80 hover:bg-white/8 hover:border-white/20'
              }
            `}
          >
            {opt === 'Favorites' && (
              <Heart
                size={11}
                className={isActive ? 'fill-violet-400 text-violet-400' : 'text-white/40'}
              />
            )}
            {opt}
          </button>
        );
      })}
    </div>
  );
};

export default FilterPills;
