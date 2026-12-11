import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Play, ChevronRight } from 'lucide-react';
import { simulations } from '../data/simulations';

const featured = simulations.filter(s => s.featured);

const FeaturedStrip: React.FC = () => {
  const navigate = useNavigate();

  return (
    <section id="featured-strip" className="mb-10">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold text-white/90 flex items-center gap-2">
          <span className="w-1 h-5 rounded-full bg-gradient-to-b from-violet-400 to-cyan-400 inline-block" />
          Quick Start Templates
        </h2>
        <button className="text-xs text-white/40 hover:text-violet-400 flex items-center gap-1 transition-colors">
          View all <ChevronRight size={13} />
        </button>
      </div>

      <div className="flex gap-4 overflow-x-auto pb-3 scroll-smooth snap-x snap-mandatory hide-scrollbar">
        {featured.map(sim => (
          <div
            key={sim.id}
            id={`featured-${sim.id}`}
            className="
              relative flex-shrink-0 w-56 h-36 rounded-2xl overflow-hidden
              snap-start cursor-pointer group
              border border-white/10
              hover:border-white/20 hover:scale-[1.02]
              transition-all duration-300
            "
            onClick={() => navigate(`/studio/${sim.id}`)}
          >
            {/* Gradient bg */}
            <div className={`absolute inset-0 bg-gradient-to-br ${sim.gradient} opacity-80`} />

            {/* Shimmer overlay */}
            <div className="
              absolute inset-0
              bg-gradient-to-br from-white/10 via-transparent to-black/40
            " />

            {/* Glow on hover */}
            <div
              className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300"
              style={{ boxShadow: `inset 0 0 40px ${sim.accentColor}40` }}
            />

            {/* Content */}
            <div className="absolute inset-0 p-4 flex flex-col justify-between">
              <span className="text-xs font-medium text-white/70 bg-black/30 backdrop-blur-sm rounded-md px-2 py-0.5 self-start">
                {sim.category}
              </span>
              <div>
                <p className="text-sm font-bold text-white leading-tight mb-2 drop-shadow">
                  {sim.title}
                </p>
                <button
                  id={`featured-open-${sim.id}`}
                  onClick={e => { e.stopPropagation(); navigate(`/studio/${sim.id}`); }}
                  className="
                    flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold
                    bg-white/20 hover:bg-white/30 backdrop-blur-sm
                    text-white border border-white/20 hover:border-white/40
                    transition-all duration-200
                    group-hover:bg-white/25
                  "
                >
                  <Play size={11} className="fill-white" />
                  Open Studio
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};

export default FeaturedStrip;
