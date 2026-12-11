// ============================================================
// DefaultBounceSimulation — Standardized fallback implementing
// SimulationEngine for catalog entries not yet specialized.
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
  drawParticles,
  drawVignette,
  spawnSparks,
  updateParticles,
  type Particle,
} from './utils';

interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  glowBurst: number;
  mass: number;
  trail: Array<{ x: number; y: number }>;
}

const MAX_TRAIL = 8;
const WALL_COOLDOWN_MS = 60;
const PAIR_COOLDOWN_MS = 80;

export class DefaultBounceSimulation implements SimulationEngine {
  private params!: SimulationParams;
  private callbacks!: SimulationCallbacks;

  private balls: Ball[] = [];
  private particles: Particle[] = [];
  private wallCooldown: number[] = [];
  private pairCooldown = new Map<string, number>();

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
    this.pairCooldown.clear();
    this.particles = [];
    this.spawnBalls();
  }

  onParamChange(partial: Partial<SimulationParams>): void {
    const prevCount = this.params.objectCount;
    const prevPalette = this.params.palette;
    this.params = { ...this.params, ...partial };

    if (partial.objectCount !== undefined && partial.objectCount !== prevCount) {
      this.spawnBalls();
    } else if (partial.palette && partial.palette !== prevPalette) {
      this.balls.forEach((b, i) => {
        b.color = this.params.palette[i % this.params.palette.length];
      });
    }
  }

  private spawnBalls(): void {
    const { objectCount, palette } = this.params;
    const count = Math.max(1, Math.min(30, Math.round(objectCount)));
    this.balls = [];
    this.wallCooldown = new Array(count).fill(0);

    for (let i = 0; i < count; i++) {
      const r = 36 + Math.random() * 44;
      const x = r + Math.random() * (CANVAS_WIDTH - r * 2);
      const y = r + Math.random() * (CANVAS_HEIGHT * 0.45);
      const speed = 5 + Math.random() * 7;
      const angle = Math.random() * Math.PI * 2;
      this.balls.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        r,
        color: palette[i % palette.length] ?? '#7C3AED',
        glowBurst: 0,
        mass: r * r,
        trail: [],
      });
    }
  }

  update(dt: number): void {
    const { gravity, speed, bounciness } = this.params;
    const now = performance.now();
    const g = gravity * 0.9;

    updateParticles(this.particles, dt);

    for (let i = 0; i < this.balls.length; i++) {
      const b = this.balls[i];
      b.trail.push({ x: b.x, y: b.y });
      if (b.trail.length > MAX_TRAIL) b.trail.shift();

      b.vy += g * dt;
      b.x += b.vx * speed * dt;
      b.y += b.vy * speed * dt;
      b.glowBurst = Math.max(0, b.glowBurst - 0.08 * dt);

      const wallCool = this.wallCooldown[i] ?? 0;
      let wallHit = false;

      if (b.x - b.r < 0) {
        b.x = b.r;
        b.vx = Math.abs(b.vx) * bounciness;
        wallHit = true;
      } else if (b.x + b.r > CANVAS_WIDTH) {
        b.x = CANVAS_WIDTH - b.r;
        b.vx = -Math.abs(b.vx) * bounciness;
        wallHit = true;
      }

      if (b.y - b.r < 0) {
        b.y = b.r;
        b.vy = Math.abs(b.vy) * bounciness;
        wallHit = true;
      } else if (b.y + b.r > CANVAS_HEIGHT) {
        b.y = CANVAS_HEIGHT - b.r;
        const prevVy = b.vy;
        b.vy = -Math.abs(b.vy) * bounciness;
        wallHit = true;
        if (Math.abs(prevVy) > 3 && now - wallCool > WALL_COOLDOWN_MS) {
          this.callbacks.onBass();
        }
      }

      if (wallHit && now - wallCool > WALL_COOLDOWN_MS) {
        this.wallCooldown[i] = now;
        b.glowBurst = 1;
        spawnSparks(this.particles, b.x, b.y, b.color, 6, 2, 6);
        this.callbacks.onNote(i % 10);
      }
    }

    for (let i = 0; i < this.balls.length; i++) {
      for (let j = i + 1; j < this.balls.length; j++) {
        const a = this.balls[i];
        const c = this.balls[j];
        const dx = c.x - a.x;
        const dy = c.y - a.y;
        const dist = Math.hypot(dx, dy);
        const minD = a.r + c.r;
        if (dist >= minD || dist === 0) continue;

        const key = `${i}-${j}`;
        const lastHit = this.pairCooldown.get(key) ?? 0;

        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = (minD - dist) * 0.5;
        const mt = a.mass + c.mass;
        a.x -= nx * overlap * (c.mass / mt);
        a.y -= ny * overlap * (c.mass / mt);
        c.x += nx * overlap * (a.mass / mt);
        c.y += ny * overlap * (a.mass / mt);

        const rvx = c.vx - a.vx;
        const rvy = c.vy - a.vy;
        const dot = rvx * nx + rvy * ny;
        if (dot < 0) {
          const impulse = (2 * dot) / mt;
          a.vx = (a.vx + impulse * c.mass * nx) * bounciness;
          a.vy = (a.vy + impulse * c.mass * ny) * bounciness;
          c.vx = (c.vx - impulse * a.mass * nx) * bounciness;
          c.vy = (c.vy - impulse * a.mass * ny) * bounciness;
        }

        if (now - lastHit > PAIR_COOLDOWN_MS) {
          this.pairCooldown.set(key, now);
          a.glowBurst = c.glowBurst = 1;
          this.callbacks.onNote((i + j) % 10);
        }
      }
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    drawBackdrop(ctx, this.params.bgColor);
    drawParticles(ctx, this.particles);

    for (const ball of this.balls) {
      drawGlowingBall(
        ctx,
        ball.x,
        ball.y,
        ball.r,
        ball.color,
        ball.glowBurst,
        ball.trail,
      );
    }

    drawVignette(ctx);
    drawHookTitle(ctx, this.params.hookTitle, this.params.palette[0] ?? '#7C3AED');
  }
}
