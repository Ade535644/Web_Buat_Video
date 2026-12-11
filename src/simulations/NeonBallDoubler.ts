// ============================================================
// NeonBallDoubler Simulation (Satisfying Physics)
// A glowing ball bounces inside a circular arena; every wall
// collision spawns a duplicate ball with a shifted hue and plays
// a harmonic note until the arena fills with colorful motion.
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

interface DoublerBall {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  hue: number;
  color: string;
  glowBurst: number;
  mass: number;
  lastWallMs: number;
  trail: Array<{ x: number; y: number }>;
}

const CENTER_X = CANVAS_WIDTH / 2;
const CENTER_Y = 1040;
const ARENA_RADIUS = 455;
const MAX_BALLS = 110;
const MAX_TRAIL = 8;
const WALL_COOLDOWN_MS = 140;
const SUBSTEPS = 2;

function hueToColor(hue: number): string {
  return `hsl(${Math.round(((hue % 360) + 360) % 360)}, 95%, 62%)`;
}

export class NeonBallDoubler implements SimulationEngine {
  private params!: SimulationParams;
  private callbacks!: SimulationCallbacks;

  private balls: DoublerBall[] = [];
  private particles: Particle[] = [];
  private arenaFlash = 0;
  private arenaFlashColor = '#a3e635';
  private baseHue = 110;
  private lastBassMs = 0;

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
    this.balls = [];
    this.particles = [];
    this.arenaFlash = 0;
    this.baseHue = this.extractInitialHue();

    const startCount = Math.max(1, Math.min(30, Math.round(this.params.objectCount)));
    for (let i = 0; i < startCount; i++) {
      this.balls.push(this.createStarterBall(i, startCount));
    }
  }

  onParamChange(partial: Partial<SimulationParams>): void {
    const prevCount = this.params.objectCount;
    const prevPalette = this.params.palette;
    this.params = { ...this.params, ...partial };

    if (partial.objectCount !== undefined && partial.objectCount !== prevCount) {
      const target = Math.max(1, Math.min(MAX_BALLS, Math.round(partial.objectCount)));
      if (target > this.balls.length) {
        const toAdd = target - this.balls.length;
        for (let i = 0; i < toAdd; i++) {
          this.balls.push(this.createStarterBall(this.balls.length, target));
        }
      } else if (target < this.balls.length) {
        this.balls.length = target;
      }
    }

    if (partial.palette && partial.palette !== prevPalette) {
      this.baseHue = this.extractInitialHue();
      this.balls.forEach((b, idx) => {
        b.hue = (this.baseHue + idx * 24) % 360;
        b.color = hueToColor(b.hue);
      });
    }
  }

  private extractInitialHue(): number {
    const hex = this.params.palette[0] ?? '#a3e635';
    if (!hex.startsWith('#') || hex.length !== 7) return 180;
    const r = parseInt(hex.slice(1, 3), 16) / 255;
    const g = parseInt(hex.slice(3, 5), 16) / 255;
    const b = parseInt(hex.slice(5, 7), 16) / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    if (max === min) return 260;
    const d = max - min;
    let h = 0;
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    return Math.round(h * 60);
  }

  private createStarterBall(idx: number, total: number): DoublerBall {
    const spreadAngle = total === 1 ? -Math.PI * 0.35 : (idx / total) * Math.PI * 2;
    const offsetR = total === 1 ? 45 : 140;
    const r = total > 12 ? 22 : 34;
    const hue = (this.baseHue + idx * 28) % 360;
    const speed = 7.5 + Math.random() * 2.5;
    const vAngle = spreadAngle + 0.6;

    return {
      x: CENTER_X + Math.cos(spreadAngle) * offsetR,
      y: CENTER_Y - 120 + Math.sin(spreadAngle) * offsetR * 0.6,
      vx: Math.cos(vAngle) * speed,
      vy: Math.sin(vAngle) * speed,
      r,
      hue,
      color: hueToColor(hue),
      glowBurst: 0.8,
      mass: r * r,
      lastWallMs: 0,
      trail: [],
    };
  }

  update(dt: number): void {
    const subDt = dt / SUBSTEPS;
    const gravityAccel = this.params.gravity * 0.58;
    const speedMult = this.params.speed;
    const bounciness = this.params.bounciness;
    const now = performance.now();

    this.arenaFlash = Math.max(0, this.arenaFlash - 0.06 * dt);
    updateParticles(this.particles, dt);

    // Record trails once per frame
    for (const ball of this.balls) {
      ball.trail.push({ x: ball.x, y: ball.y });
      if (ball.trail.length > MAX_TRAIL) ball.trail.shift();
      ball.glowBurst = Math.max(0, ball.glowBurst - 0.07 * dt);
    }

    for (let s = 0; s < SUBSTEPS; s++) {
      const pendingSpawns: DoublerBall[] = [];

      // Integrate & circular arena wall collisions
      for (const ball of this.balls) {
        ball.vy += gravityAccel * subDt;
        ball.x += ball.vx * speedMult * subDt;
        ball.y += ball.vy * speedMult * subDt;

        // Clamp speed to keep simulation stable
        const spd = Math.hypot(ball.vx, ball.vy);
        if (spd > 21) {
          const k = 21 / spd;
          ball.vx *= k;
          ball.vy *= k;
        }

        const dx = ball.x - CENTER_X;
        const dy = ball.y - CENTER_Y;
        const dist = Math.hypot(dx, dy);
        const maxDist = ARENA_RADIUS - ball.r;

        if (dist >= maxDist && dist > 0.0001) {
          // Inward unit normal
          const nx = -dx / dist;
          const ny = -dy / dist;

          // Reposition inside arena wall
          ball.x = CENTER_X + (dx / dist) * (maxDist - 0.5);
          ball.y = CENTER_Y + (dy / dist) * (maxDist - 0.5);

          const dot = ball.vx * nx + ball.vy * ny;
          if (dot < 0) {
            const restitution = Math.max(0.15, bounciness);
            const boost = bounciness >= 0.65 ? 1.015 : 1.0;
            ball.vx = (ball.vx - 2 * dot * nx) * restitution * boost;
            ball.vy = (ball.vy - 2 * dot * ny) * restitution * boost;

            // Keep lively motion inside the arena when bounciness is high
            if (bounciness >= 0.65) {
              const postSpd = Math.hypot(ball.vx, ball.vy);
              if (postSpd < 8.5) {
                const factor = 8.5 / Math.max(postSpd, 0.5);
                ball.vx *= factor;
                ball.vy *= factor;
              }
            }
          }

          if (now - ball.lastWallMs > WALL_COOLDOWN_MS) {
            ball.lastWallMs = now;
            ball.glowBurst = 1.0;

            const contactX = CENTER_X + (dx / dist) * ARENA_RADIUS;
            const contactY = CENTER_Y + (dy / dist) * ARENA_RADIUS;

            this.arenaFlash = 0.85;
            this.arenaFlashColor = ball.color;

            spawnSparks(this.particles, contactX, contactY, ball.color, 7, 2.0, 7.5);

            // Harmonic note mapped to hue position
            const noteIdx = Math.floor((ball.hue / 360) * 10);
            this.callbacks.onNote(noteIdx);

            // Bass punch on lower-arena impacts
            if (ny < -0.55 && now - this.lastBassMs > 240) {
              this.lastBassMs = now;
              this.callbacks.onBass();
            }

            // Spawn duplicate ball with shifted hue until arena fills
            if (this.balls.length + pendingSpawns.length < MAX_BALLS) {
              const newHue = (ball.hue + 24) % 360;
              const newR = Math.max(15, ball.r * 0.965);
              const diverge = (Math.random() > 0.5 ? 1 : -1) * (0.28 + Math.random() * 0.25);
              const cos = Math.cos(diverge);
              const sin = Math.sin(diverge);

              pendingSpawns.push({
                x: ball.x + nx * 6,
                y: ball.y + ny * 6,
                vx: ball.vx * cos - ball.vy * sin,
                vy: ball.vx * sin + ball.vy * cos,
                r: newR,
                hue: newHue,
                color: hueToColor(newHue),
                glowBurst: 1.0,
                mass: newR * newR,
                lastWallMs: now,
                trail: [],
              });
            }
          }
        }
      }

      if (pendingSpawns.length > 0) {
        this.balls.push(...pendingSpawns);
      }

      // Elastic ball-ball collisions
      for (let i = 0; i < this.balls.length; i++) {
        const a = this.balls[i];
        for (let j = i + 1; j < this.balls.length; j++) {
          const b = this.balls[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const minD = a.r + b.r;
          const distSq = dx * dx + dy * dy;
          if (distSq >= minD * minD || distSq < 0.0001) continue;

          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = minD - dist;
          const mt = a.mass + b.mass;

          a.x -= nx * overlap * (b.mass / mt);
          a.y -= ny * overlap * (b.mass / mt);
          b.x += nx * overlap * (a.mass / mt);
          b.y += ny * overlap * (a.mass / mt);

          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const dot = rvx * nx + rvy * ny;
          if (dot < 0) {
            const restitution = Math.max(0.2, Math.min(1, bounciness));
            const impulse = ((1 + restitution) * dot) / mt;
            a.vx += impulse * b.mass * nx;
            a.vy += impulse * b.mass * ny;
            b.vx -= impulse * a.mass * nx;
            b.vy -= impulse * a.mass * ny;
          }
        }
      }
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    drawBackdrop(ctx, this.params.bgColor);

    // Circular arena subtle inner fill
    ctx.save();
    const arenaGrad = ctx.createRadialGradient(
      CENTER_X,
      CENTER_Y,
      ARENA_RADIUS * 0.15,
      CENTER_X,
      CENTER_Y,
      ARENA_RADIUS,
    );
    arenaGrad.addColorStop(0, 'rgba(255, 255, 255, 0.015)');
    arenaGrad.addColorStop(1, 'rgba(255, 255, 255, 0.04)');
    ctx.beginPath();
    ctx.arc(CENTER_X, CENTER_Y, ARENA_RADIUS, 0, Math.PI * 2);
    ctx.fillStyle = arenaGrad;
    ctx.fill();

    // Arena glowing perimeter ring
    ctx.lineWidth = 8 + this.arenaFlash * 4;
    ctx.strokeStyle = this.arenaFlash > 0.35 ? this.arenaFlashColor : 'rgba(255, 255, 255, 0.35)';
    ctx.shadowColor = this.arenaFlashColor;
    ctx.shadowBlur = 18 + this.arenaFlash * 28;
    ctx.stroke();
    ctx.restore();

    // Sparks
    drawParticles(ctx, this.particles);

    // Balls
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

    // Subtle live ball counter inside arena bottom area (clean HUD-free style or minimal count)
    ctx.save();
    ctx.font = '600 28px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
    ctx.fillText(`${this.balls.length} / ${MAX_BALLS}`, CENTER_X, CENTER_Y + ARENA_RADIUS + 56);
    ctx.restore();

    drawVignette(ctx);
    drawHookTitle(ctx, this.params.hookTitle, this.arenaFlashColor);
  }
}
