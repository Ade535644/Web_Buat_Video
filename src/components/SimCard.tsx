import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Heart, Play, Tag } from 'lucide-react';
import type { Simulation } from '../data/simulations';

interface SimCardProps {
  sim: Simulation;
  isFavorite: boolean;
  onToggleFavorite: (id: string) => void;
}

const SimCard: React.FC<SimCardProps> = ({ sim, isFavorite, onToggleFavorite }) => {
  const navigate = useNavigate();

  return (
    <div
      id={`sim-card-${sim.id}`}
      className="
        group relative rounded-2xl overflow-hidden
        border border-white/[0.07] hover:border-white/20
        bg-white/[0.03] hover:bg-white/[0.06]
        transition-all duration-300
        hover:translate-y-[-2px]
        hover:shadow-[0_8px_32px_rgba(0,0,0,0.4)]
        flex flex-col
      "
    >
      {/* Thumbnail */}
      <div
        className="relative w-full aspect-video overflow-hidden cursor-pointer"
        onClick={() => navigate(`/studio/${sim.id}`)}
      >
        <div className={`absolute inset-0 bg-gradient-to-br ${sim.gradient}`} />
        <div className="absolute inset-0 bg-gradient-to-br from-white/10 via-transparent to-black/50" />

        {/* Hover glow */}
        <div
          className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500"
          style={{ background: `radial-gradient(ellipse at 50% 50%, ${sim.accentColor}30, transparent 70%)` }}
        />

        {/* Animated orb */}
        <div
          className="
            absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2
            w-12 h-12 rounded-full blur-xl opacity-50
            group-hover:opacity-80 group-hover:scale-150
            transition-all duration-700
          "
          style={{ background: sim.accentColor }}
        />

        {/* Category badge */}
        <span className="
          absolute top-2.5 left-2.5 text-[10px] font-semibold
          px-2 py-0.5 rounded-md
          bg-black/40 backdrop-blur-sm text-white/80
          border border-white/10
        ">
          {sim.category}
        </span>

        {/* Favorite button */}
        <button
          id={`favorite-btn-${sim.id}`}
          onClick={e => { e.stopPropagation(); onToggleFavorite(sim.id); }}
          aria-label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
          className="
            absolute top-2.5 right-2.5
            w-7 h-7 rounded-lg flex items-center justify-center
            bg-black/40 backdrop-blur-sm border border-white/10
            transition-all duration-200 hover:scale-110
          "
        >
          <Heart
            size={13}
            className={`transition-colors duration-200 ${
              isFavorite ? 'fill-rose-400 text-rose-400' : 'text-white/50 hover:text-rose-400'
            }`}
          />
        </button>

        {/* Play overlay on hover */}
        <div className="
          absolute inset-0 flex items-center justify-center
          opacity-0 group-hover:opacity-100 transition-opacity duration-300
        ">
          <div className="
            w-10 h-10 rounded-full flex items-center justify-center
            bg-white/20 backdrop-blur-sm border border-white/30
            scale-75 group-hover:scale-100 transition-transform duration-300
          ">
            <Play size={16} className="fill-white text-white ml-0.5" />
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="p-3.5 flex flex-col gap-2 flex-1">
        <h3 className="text-sm font-semibold text-white/90 leading-tight">{sim.title}</h3>
        <p className="text-xs text-white/40 leading-relaxed line-clamp-2 flex-1">{sim.description}</p>

        {/* Tags */}
        <div className="flex flex-wrap gap-1 mt-auto">
          {sim.tags.slice(0, 3).map(tag => (
            <span
              key={tag}
              className="
                flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-md
                bg-white/5 border border-white/8 text-white/40
              "
            >
              <Tag size={9} />
              {tag}
            </span>
          ))}
        </div>

        {/* Open Studio Button */}
        <button
          id={`open-studio-${sim.id}`}
          onClick={() => navigate(`/studio/${sim.id}`)}
          className="
            w-full mt-1 py-2 rounded-xl text-xs font-semibold
            border transition-all duration-200
            bg-white/5 border-white/10 text-white/60
            hover:bg-violet-500/15 hover:border-violet-500/40 hover:text-violet-300
            hover:shadow-[0_0_12px_rgba(124,58,237,0.2)]
            flex items-center justify-center gap-2
          "
        >
          <Play size={11} />
          Open Studio
        </button>
      </div>
    </div>
  );
};

export default SimCard;
