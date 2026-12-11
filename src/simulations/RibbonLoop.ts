// ============================================================
// RibbonLoop Simulation (Hypnotic Loops)
// Seamless mathematical Lissajous / spirograph ribbon fold
// animation with shifting neon gradients and periodic ambient
// chimes — engineered to loop cleanly with zero visible seam.
// ============================================================

import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  type SimulationCallbacks,
  type SimulationEngine,
  type SimulationParams,
} from './types';
import {
  drawBackdrop,
  drawGlowingBall,
  drawHookTitle,
  drawVignette,
  hexOrCssWithAlpha,
} from './utils';

const CENTER_X = CANVAS_WIDTH / 2;
const CENTER_Y = 1040;
const SEGMENTS = 220;
const TWO_PI = Math.PI * 2;

function parseHexRgb(hex: string): [number, number, number] {
  if (!hex.startsWith('#') || hex.length !== 7) return [168, 85, 247];
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
}

/**
 * Smoothly interpolates across a cyclic color palette over t in [0, 1).
 * Guarantees color(0) === color(1) for seamless looping.
 */
function sampleCyclicPalette(palette: string[], t: number, alpha = 1): string {
  const safe = palette.length > 0 ? palette : ['#7C3AED', '#06B6D4', '#EC4899'];
  const wrapped = ((t % 1) + 1) % 1;
  const scaled = wrapped * safe.length;
  const i0 = Math.floor(scaled) % safe.length;
  const i1 = (i0 + 1) % safe.length;
  const frac = scaled - Math.floor(scaled);

  const [r0, g0, b0] = parseHexRgb(safe[i0]);
  const [r1, g1, b1] = parseHexRgb(safe[i1]);
  const r = Math.round(r0 + (r1 - r0) * frac);
  const g = Math.round(g0 + (g1 - g0) * frac);
  const b = Math.round(b0 + (b1 - b0) * frac);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export class RibbonLoop implements SimulationEngine {
  private params!: SimulationParams;
  private callbacks!: SimulationCallbacks;

  private phase = 0; // normalized periodic phase [0, 2π)
  private lastSector = -1;

  init(
    canvas: HTMLCanvasElement,
    params: SimulationParams,
    callbacks: SimulationCallbacks,
  ): void {
    canvas.width = CANVAS_WIDTH;
    canvas.height = CANVAS_HEIGHT;
    this.params = { ...params };
    this.callbacks = callbacks;
    this.reset();
  }

  reset(): void {
    this.phase = 0;
    this.lastSector = -1;
  }

  onParamChange(partial: Partial<SimulationParams>): void {
    this.params = { ...this.params, ...partial };
  }

  update(dt: number): void {
    // Integer-periodic phase advance: full 2π loop in ~8 seconds at speed=1
    const angularRate = 0.013 * this.params.speed;
    this.phase = (this.phase + angularRate * dt) % TWO_PI;

    // Periodic ambient chimes across 8 evenly spaced phase checkpoints
    const sector = Math.floor((this.phase / TWO_PI) * 8) % 8;
    if (sector !== this.lastSector) {
      this.lastSector = sector;
      this.callbacks.onNote(sector);
    }
  }

  private evalCurve(
    u: number,
    phase: number,
    ampX: number,
    ampY: number,
    twistAmp: number,
  ): { x: number; y: number } {
    // Pure integer harmonics in both u and phase -> seamless f(phase + 2π) === f(phase)
    const spiroMod = 1 + 0.16 * Math.cos(4 * u - 2 * phase);
    const x =
      CENTER_X +
      ampX * Math.sin(3 * u + phase) * spiroMod +
      twistAmp * 0.22 * Math.cos(5 * u - phase);
    const y =
      CENTER_Y +
      ampY * Math.sin(2 * u + 2 * phase) * spiroMod +
      twistAmp * 0.22 * Math.sin(4 * u + phase);
    return { x, y };
  }

  render(ctx: CanvasRenderingContext2D): void {
    drawBackdrop(ctx, this.params.bgColor);

    const palette = this.params.palette;
    const strandCount = Math.max(1, Math.min(24, Math.round(this.params.objectCount)));
    const ampX = 395;
    const ampY = 470 + this.params.gravity * 65;
    const ribbonWidth = 34 + this.params.bounciness * 72;
    const phaseNorm = this.phase / TWO_PI;

    // Subtle glowing center aura pulsing periodically
    const auraR = 460 + 40 * Math.sin(this.phase * 2);
    const auraColor = sampleCyclicPalette(palette, phaseNorm, 0.12);
    const auraGrad = ctx.createRadialGradient(CENTER_X, CENTER_Y, 40, CENTER_X, CENTER_Y, auraR);
    auraGrad.addColorStop(0, auraColor);
    auraGrad.addColorStop(1, 'transparent');
    ctx.fillStyle = auraGrad;
    ctx.beginPath();
    ctx.arc(CENTER_X, CENTER_Y, auraR, 0, TWO_PI);
    ctx.fill();

    // Precompute spine points + tangent normals
    const spine: Array<{ x: number; y: number; nx: number; ny: number }> = [];
    for (let i = 0; i <= SEGMENTS; i++) {
      const u = (i / SEGMENTS) * TWO_PI;
      const p = this.evalCurve(u, this.phase, ampX, ampY, ribbonWidth);
      const pNext = this.evalCurve(u + 0.015, this.phase, ampX, ampY, ribbonWidth);
      const dx = pNext.x - p.x;
      const dy = pNext.y - p.y;
      const len = Math.hypot(dx, dy) || 1;
      spine.push({
        x: p.x,
        y: p.y,
        nx: -dy / len,
        ny: dx / len,
      });
    }

    // Draw layered ribbon fold strands
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let s = 0; s < strandCount; s++) {
      const strandFrac = strandCount === 1 ? 0 : (s / (strandCount - 1)) * 2 - 1; // [-1, 1]
      const isEdgeStrand = s === 0 || s === strandCount - 1;

      for (let i = 0; i < SEGMENTS; i++) {
        const u = (i / SEGMENTS) * TWO_PI;
        const a = spine[i];
        const b = spine[i + 1];

        // Twisting 3D ribbon fold factor (periodic in u & phase)
        const twistA = Math.cos(3 * u + this.phase);
        const twistB = Math.cos(3 * (u + TWO_PI / SEGMENTS) + this.phase);

        const offsetA = strandFrac * ribbonWidth * twistA;
        const offsetB = strandFrac * ribbonWidth * twistB;

        const x1 = a.x + a.nx * offsetA;
        const y1 = a.y + a.ny * offsetA;
        const x2 = b.x + b.nx * offsetB;
        const y2 = b.y + b.ny * offsetB;

        // Periodic gradient color shifted smoothly with phase
        const colorT = i / SEGMENTS + phaseNorm + s * 0.04;
        const alpha = isEdgeStrand ? 0.92 : 0.42 + 0.28 * Math.abs(twistA);

        ctx.strokeStyle = sampleCyclicPalette(palette, colorT, alpha);
        ctx.lineWidth = isEdgeStrand ? 4.5 : 2.6;
        if (isEdgeStrand) {
          ctx.shadowColor = sampleCyclicPalette(palette, colorT, 0.8);
          ctx.shadowBlur = 16;
        } else {
          ctx.shadowBlur = 0;
        }

        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Glowing phase-locked traveler nodes gliding seamlessly along the fold
    const nodeCount = 3;
    for (let k = 0; k < nodeCount; k++) {
      const u = (this.phase + (k * TWO_PI) / nodeCount) % TWO_PI;
      const pos = this.evalCurve(u, this.phase, ampX, ampY, ribbonWidth);
      const col = palette[k % palette.length] ?? '#d946ef';
      const hexOrRgba = col.startsWith('#') ? col : hexOrCssWithAlpha(col, 1);
      drawGlowingBall(ctx, pos.x, pos.y, 13, hexOrRgba, 0.65);
    }

    drawVignette(ctx);
    drawHookTitle(ctx, this.params.hookTitle, palette[0] ?? '#d946ef');
  }
}
