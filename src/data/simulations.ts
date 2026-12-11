export type Category =
  | 'Races & Battles'
  | 'Music & Rhythm'
  | 'Satisfying Physics'
  | 'Crush & Slice'
  | 'Escape & Challenges'
  | 'Hypnotic Loops';

export interface Simulation {
  id: string;
  title: string;
  category: Category;
  description: string;
  gradient: string;         // Tailwind gradient classes for thumbnail
  accentColor: string;      // hex accent for glow
  tags: string[];
  featured: boolean;
  defaultFavorite: boolean;
}

export const CATEGORIES: Category[] = [
  'Races & Battles',
  'Music & Rhythm',
  'Satisfying Physics',
  'Crush & Slice',
  'Escape & Challenges',
  'Hypnotic Loops',
];

export const simulations: Simulation[] = [
  {
    id: 'ring-escape',
    title: 'Ring Escape',
    category: 'Escape & Challenges',
    description: 'A glowing ball bounces inside shrinking neon rings — escape before they close!',
    gradient: 'from-violet-700 via-fuchsia-600 to-pink-500',
    accentColor: '#a855f7',
    tags: ['bouncing', 'neon', 'challenge'],
    featured: true,
    defaultFavorite: false,
  },
  {
    id: 'line-arena',
    title: 'Line Arena',
    category: 'Races & Battles',
    description: 'Last Light Elimination Ring — custom named orbs battle inside a shrinking hazard arena until one survivor wins!',
    gradient: 'from-cyan-600 via-teal-500 to-emerald-400',
    accentColor: '#06b6d4',
    tags: ['battle', 'elimination', 'last-light'],
    featured: true,
    defaultFavorite: false,
  },
  {
    id: 'beat-press',
    title: 'Beat Press',
    category: 'Crush & Slice',
    description: 'A rhythmic hydraulic press slams down on beat, crushing neon geometric blocks into multiplying particles.',
    gradient: 'from-orange-500 via-red-500 to-pink-600',
    accentColor: '#f97316',
    tags: ['crush', 'hydraulic', 'beat', 'ASMR'],
    featured: true,
    defaultFavorite: false,
  },
  {
    id: 'neon-ball-doubler',
    title: 'Neon Ball Doubler',
    category: 'Hypnotic Loops',
    description: "Every collision doubles the balls \u2014 an exponential neon explosion you can't look away from.",
    gradient: 'from-yellow-400 via-lime-400 to-green-500',
    accentColor: '#a3e635',
    tags: ['neon', 'exponential', 'hypnotic'],
    featured: true,
    defaultFavorite: true,
  },
  {
    id: 'rhythm-polygon',
    title: 'Rhythm Polygon',
    category: 'Music & Rhythm',
    description: 'A polygon morphs through 3-to-12 sides in perfect harmony with music frequencies.',
    gradient: 'from-indigo-600 via-blue-500 to-cyan-400',
    accentColor: '#6366f1',
    tags: ['polygon', 'music', 'morph'],
    featured: true,
    defaultFavorite: false,
  },
  {
    id: 'marble-crush',
    title: 'Marble Crush',
    category: 'Satisfying Physics',
    description: 'Hundreds of marbles cascade down a funnel, stacking in oddly satisfying patterns.',
    gradient: 'from-rose-500 via-pink-500 to-fuchsia-500',
    accentColor: '#ec4899',
    tags: ['marbles', 'physics', 'satisfying'],
    featured: false,
    defaultFavorite: false,
  },
  {
    id: 'domino-cascade',
    title: 'Domino Cascade',
    category: 'Satisfying Physics',
    description: 'A perfectly arranged domino chain falls in a mesmerizing wave of motion.',
    gradient: 'from-amber-500 via-orange-400 to-yellow-300',
    accentColor: '#f59e0b',
    tags: ['dominoes', 'chain', 'physics'],
    featured: false,
    defaultFavorite: true,
  },
  {
    id: 'blade-slice',
    title: 'Blade Slice',
    category: 'Crush & Slice',
    description: 'A razor-sharp blade slices through colorful objects frame by frame — oddly satisfying.',
    gradient: 'from-slate-600 via-gray-500 to-zinc-400',
    accentColor: '#94a3b8',
    tags: ['slice', 'blade', 'ASMR'],
    featured: false,
    defaultFavorite: false,
  },
  {
    id: 'pixel-race',
    title: 'Pixel Race',
    category: 'Races & Battles',
    description: 'Pixel racers compete across a procedurally generated track — who reaches the finish first?',
    gradient: 'from-green-600 via-teal-500 to-cyan-500',
    accentColor: '#10b981',
    tags: ['race', 'pixel', 'procedural'],
    featured: false,
    defaultFavorite: false,
  },
  {
    id: 'gravity-loop',
    title: 'Gravity Loop',
    category: 'Hypnotic Loops',
    description: 'Particles orbit invisible attractors in an endless gravitational dance.',
    gradient: 'from-purple-700 via-violet-600 to-indigo-500',
    accentColor: '#7c3aed',
    tags: ['gravity', 'particles', 'loop'],
    featured: false,
    defaultFavorite: false,
  },
  {
    id: 'echo-beats',
    title: 'Echo Beats',
    category: 'Music & Rhythm',
    description: 'Sound waves echo and stack visually, creating a stunning audio-visual landscape.',
    gradient: 'from-pink-600 via-rose-500 to-red-400',
    accentColor: '#f43f5e',
    tags: ['audio', 'wave', 'echo'],
    featured: false,
    defaultFavorite: false,
  },
  {
    id: 'tower-fall',
    title: 'Tower Fall',
    category: 'Escape & Challenges',
    description: 'Stack blocks as high as possible before gravity claims your tower in a dramatic collapse.',
    gradient: 'from-blue-700 via-sky-500 to-cyan-400',
    accentColor: '#0ea5e9',
    tags: ['tower', 'stacking', 'physics'],
    featured: false,
    defaultFavorite: false,
  },
  {
    id: 'ribbon-loop',
    title: 'Ribbon Loop',
    category: 'Hypnotic Loops',
    description: 'A seamless mathematical Lissajous ribbon fold with shifting neon gradients and ambient chimes.',
    gradient: 'from-fuchsia-600 via-violet-500 to-cyan-400',
    accentColor: '#d946ef',
    tags: ['lissajous', 'spirograph', 'seamless', 'loop'],
    featured: false,
    defaultFavorite: false,
  },
];
