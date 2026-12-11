// ============================================================
// Simulation Registry & Factory
// ============================================================

import type { SimulationEngine } from './types';
import { RingEscape } from './RingEscape';
import { NeonBallDoubler } from './NeonBallDoubler';
import { RhythmPolygon } from './RhythmPolygon';
import { LineArena } from './LineArena';
import { BeatPress } from './BeatPress';
import { RibbonLoop } from './RibbonLoop';
import { DefaultBounceSimulation } from './DefaultBounceSimulation';

export function createSimulation(simulationId: string): SimulationEngine {
  switch (simulationId) {
    case 'ring-escape':
      return new RingEscape();
    case 'neon-ball-doubler':
      return new NeonBallDoubler();
    case 'rhythm-polygon':
      return new RhythmPolygon();
    case 'line-arena':
      return new LineArena();
    case 'beat-press':
      return new BeatPress();
    case 'ribbon-loop':
      return new RibbonLoop();
    default:
      return new DefaultBounceSimulation();
  }
}

export function getDefaultObjectCount(simulationId: string): number {
  switch (simulationId) {
    case 'ring-escape':
      return 8;
    case 'neon-ball-doubler':
      return 1;
    case 'rhythm-polygon':
      return 1;
    case 'line-arena':
      return 8;
    case 'beat-press':
      return 3;
    case 'ribbon-loop':
      return 12;
    default:
      return 10;
  }
}
