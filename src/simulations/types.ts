// ============================================================
// Standardized SimulationEngine Interface & Shared Types
// ============================================================

export const CANVAS_WIDTH = 1080;
export const CANVAS_HEIGHT = 1920;

export interface SimulationParams {
  gravity: number;       // 0 - 2
  speed: number;         // 0.2 - 3
  bounciness: number;    // 0 - 1
  objectCount: number;   // 1 - 30
  bgColor: string;       // hex color string
  palette: string[];     // array of neon hex colors
  hookTitle: string;     // text drawn at top of canvas
  polygonSides?: 3 | 6 | 8;   // shape selector for RhythmPolygon
  participantsText?: string;  // custom participant names for LineArena
  shrinkSpeed?: number;       // arena shrink speed (0.2 - 3) for LineArena
}

export interface SimulationCallbacks {
  onNote: (noteIndex?: number) => void;
  onBass: () => void;
}

export interface SimulationEngine {
  init(
    canvas: HTMLCanvasElement,
    params: SimulationParams,
    callbacks: SimulationCallbacks,
  ): void;
  update(dt: number): void;
  render(ctx: CanvasRenderingContext2D): void;
  onParamChange(params: Partial<SimulationParams>): void;
  reset(): void;
}
