// ============================================================
// Neon Palette presets — shared between StudioPage and future components
// ============================================================

export const NEON_PALETTES: Record<string, string[]> = {
  'Neon':    ['#7C3AED', '#06B6D4', '#F59E0B', '#EC4899', '#10B981', '#F97316'],
  'Sunset':  ['#F97316', '#EF4444', '#F59E0B', '#EC4899', '#8B5CF6', '#FB7185'],
  'Ocean':   ['#0EA5E9', '#06B6D4', '#14B8A6', '#6366F1', '#38BDF8', '#67E8F9'],
  'Forest':  ['#10B981', '#84CC16', '#22C55E', '#14B8A6', '#6EE7B7', '#A3E635'],
  'Mono':    ['#F8FAFC', '#94A3B8', '#CBD5E1', '#64748B', '#E2E8F0', '#475569'],
};

export const PALETTE_NAMES = Object.keys(NEON_PALETTES);
