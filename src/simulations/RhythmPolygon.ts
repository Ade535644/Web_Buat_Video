// ============================================================
// RhythmPolygon Simulation (Music & Rhythm)
// A glowing ball bounces inside a rotating geometric polygon
// (triangle, hexagon, or octagon). Each edge hit triggers a
// sequential melody note, illuminates the struck wall, pulses
// the polygon scale, and spawns particle trails.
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
  hexOrCssWithAlpha,
  spawnSparks,
  updateParticles,
  type Particle,
} from './utils';

interface PolyBall {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  glowBurst: number;
  lastHitMs: number;
  trail: Array<{ x: number; y: number }>;
}

const CENTER_X = CANVAS_WIDTH / 2;
const CENTER_Y = 1040;
const BASE_ROT_SPEED = 0.011;
const MAX_TRAIL = 20;
const SUBSTEPS = 4;
const MAX_BALL_SPEED = 22;

export class RhythmPolygon implements SimulationEngine {
  private params!: SimulationParams;
  private callbacks!: SimulationCallbacks;

  private sides: 3 | 6 | 8 = 6;
  private angle = -Math.PI / 2;
  private scalePulse = 1.0;
  private edgeFlashes: number[] = [];
  private balls: PolyBall[] = [];
  private particles: Particle[] = [];
  private melodyStep = 0;

  init(
    canvas: HTMLCanvasElement,
    params: SimulationParams,
    callbacks: SimulationCallbacks,
  ): void {
    canvas.width = CANVAS_WIDTH;
    canvas.height = CANVAS_HEIGHT;
    this.params = { ...params };
    this.callbacks = callbacks;
    this.sides = this.sanitizeSides(params.polygonSides);
    this.reset();
  }

  private sanitizeSides(s?: number): 3 | 6 | 8 {
    if (s === 3 || s === 6 || s === 8) return s;
    return 6;
  }

  private getBaseRadius(): number {
    return this.sides === 3 ? 470 : 435;
  }

  reset(): void {
    this.sides = this.sanitizeSides(this.params.polygonSides);
    this.angle = -Math.PI / 2;
    this.scalePulse = 1.0;
    this.edgeFlashes = new Array(this.sides).fill(0);
    this.particles = [];
    this.melodyStep = 0;

    const count = Math.max(1, Math.min(30, Math.round(this.params.objectCount)));
    this.balls = [];
    for (let i = 0; i < count; i++) {
      this.balls.push(this.createBall(i, count));
    }
  }

  onParamChange(partial: Partial<SimulationParams>): void {
    const prevCount = this.params.objectCount;
    const prevPalette = this.params.palette;
    const prevSides = this.sides;
    this.params = { ...this.params, ...partial };

    if (partial.polygonSides !== undefined) {
      const nextSides = this.sanitizeSides(partial.polygonSides);
      if (nextSides !== prevSides) {
        this.sides = nextSides;
        this.edgeFlashes = new Array(this.sides).fill(0);
        // Keep balls safely inside new polygon apothem
        const safeR = this.getBaseRadius() * Math.cos(Math.PI / this.sides) * 0.6;
        for (const ball of this.balls) {
          const d = Math.hypot(ball.x - CENTER_X, ball.y - CENTER_Y);
          if (d > safeR) {
            const k = safeR / d;
            ball.x = CENTER_X + (ball.x - CENTER_X) * k;
            ball.y = CENTER_Y + (ball.y - CENTER_Y) * k;
          }
        }
      }
    }

    if (partial.objectCount !== undefined && partial.objectCount !== prevCount) {
      const target = Math.max(1, Math.min(30, Math.round(partial.objectCount)));
      if (target > this.balls.length) {
        for (let i = this.balls.length; i < target; i++) {
          this.balls.push(this.createBall(i, target));
        }
      } else if (target < this.balls.length) {
        this.balls.length = target;
      }
    }

    if (partial.palette && partial.palette !== prevPalette) {
      this.balls.forEach((b, i) => {
        b.color = this.params.palette[i % this.params.palette.length] ?? '#6366f1';
      });
    }
  }

  private createBall(idx: number, total: number): PolyBall {
    const palette = this.params.palette;
    const r = total > 8 ? 16 : 22;
    const spread = total === 1 ? 0 : (idx / total) * Math.PI * 2;
    const offset = total === 1 ? 0 : 65;
    const launchAngle = -Math.PI * 0.25 + idx * 0.7;
    const speed = 7.5 + (idx % 3) * 1.2;

    return {
      x: CENTER_X + Math.cos(spread) * offset,
      y: CENTER_Y - 50 + Math.sin(spread) * offset,
      vx: Math.cos(launchAngle) * speed,
      vy: Math.sin(launchAngle) * speed,
      r,
      color: palette[idx % palette.length] ?? '#6366f1',
      glowBurst: 0.7,
      lastHitMs: 0,
      trail: [],
    };
  }

  private getVertices(radius: number): Array<{ x: number; y: number }> {
    const verts: Array<{ x: number; y: number }> = [];
    for (let k = 0; k < this.sides; k++) {
      const a = this.angle + (k * Math.PI * 2) / this.sides;
      verts.push({
        x: CENTER_X + Math.cos(a) * radius,
        y: CENTER_Y + Math.sin(a) * radius,
      });
    }
    return verts;
  }

  update(dt: number): void {
    const speedMult = this.params.speed;
    const gravityAccel = this.params.gravity * 0.56;
    const bounciness = this.params.bounciness;
    const rotStep = BASE_ROT_SPEED * speedMult;
    const subDt = dt / SUBSTEPS;
    const now = performance.now();

    // Spring-back polygon scale pulse & edge flash decay
    this.scalePulse += (1.0 - this.scalePulse) * Math.min(1, 0.16 * dt);
    for (let k = 0; k < this.edgeFlashes.length; k++) {
      this.edgeFlashes[k] = Math.max(0, this.edgeFlashes[k] - 0.042 * dt);
    }

    // Record ribbon trail & emit ambient particle trails along ball paths
    for (const ball of this.balls) {
      ball.trail.push({ x: ball.x, y: ball.y });
      if (ball.trail.length > MAX_TRAIL) ball.trail.shift();
      ball.glowBurst = Math.max(0, ball.glowBurst - 0.065 * dt);

      const spd = Math.hypot(ball.vx, ball.vy);
      if (spd > 2 && Math.random() < 0.65) {
        if (this.particles.length >= 340) this.particles.shift();
        this.particles.push({
          x: ball.x + (Math.random() - 0.5) * ball.r * 0.7,
          y: ball.y + (Math.random() - 0.5) * ball.r * 0.7,
          vx: -ball.vx * 0.12 + (Math.random() - 0.5) * 1.1,
          vy: -ball.vy * 0.12 + (Math.random() - 0.5) * 1.1,
          r: 2.2 + Math.random() * 2.8,
          color: ball.color,
          alpha: 0.75,
          decay: 0.028 + Math.random() * 0.015,
        });
      }
    }

    updateParticles(this.particles, dt);

    // Sub-stepped polygon rotation + ball-edge collisions
    for (let s = 0; s < SUBSTEPS; s++) {
      this.angle += rotStep * subDt;
      const currentR = this.getBaseRadius() * this.scalePulse;
      const verts = this.getVertices(currentR);

      for (const ball of this.balls) {
        ball.vy += gravityAccel * subDt;
        ball.x += ball.vx * speedMult * subDt;
        ball.y += ball.vy * speedMult * subDt;

        // Clamp speed
        const curSpd = Math.hypot(ball.vx, ball.vy);
        if (curSpd > MAX_BALL_SPEED) {
          const k = MAX_BALL_SPEED / curSpd;
          ball.vx *= k;
          ball.vy *= k;
        }

        // Check every polygon edge
        for (let k = 0; k < this.sides; k++) {
          const a = verts[k];
          const b = verts[(k + 1) % this.sides];
          const abx = b.x - a.x;
          const aby = b.y - a.y;
          const lenSq = abx * abx + aby * aby;
          if (lenSq < 0.0001) continue;

          // Exact inward unit normal pointing toward polygon center
          const midX = (a.x + b.x) * 0.5;
          const midY = (a.y + b.y) * 0.5;
          let inNx = CENTER_X - midX;
          let inNy = CENTER_Y - midY;
          const inLen = Math.hypot(inNx, inNy);
          inNx /= inLen;
          inNy /= inLen;

          // Signed perpendicular distance from line AB into polygon interior
          const signedDist = (ball.x - a.x) * inNx + (ball.y - a.y) * inNy;

          // Closest point on segment AB
          const t = Math.max(0, Math.min(1, ((ball.x - a.x) * abx + (ball.y - a.y) * aby) / lenSq));
          const closestX = a.x + t * abx;
          const closestY = a.y + t * aby;
          const dx = ball.x - closestX;
          const dy = ball.y - closestY;
          const distToSeg = Math.hypot(dx, dy);

          // Collide if ball penetrates or escapes past this edge plane
          if (signedDist < ball.r && (distToSeg < ball.r || signedDist < 0)) {
            let nx = inNx;
            let ny = inNy;
            if (signedDist >= 0 && distToSeg > 0.0001) {
              nx = dx / distToSeg;
              ny = dy / distToSeg;
            }

            // Push ball cleanly back inside
            if (signedDist < 0) {
              ball.x += inNx * (ball.r - signedDist + 0.5);
              ball.y += inNy * (ball.r - signedDist + 0.5);
            } else {
              const push = ball.r - distToSeg + 0.5;
              ball.x += nx * push;
              ball.y += ny * push;
            }

            // Rotating wall velocity at contact point
            const wallVx = -rotStep * (closestY - CENTER_Y);
            const wallVy = rotStep * (closestX - CENTER_X);
            const relVx = ball.vx - wallVx;
            const relVy = ball.vy - wallVy;
            const dot = relVx * nx + relVy * ny;

            if (dot < 0) {
              const restitution = Math.max(0.18, bounciness);
              const boost = bounciness >= 0.6 ? 1.015 : 1.0;
              const newRelVx = (relVx - 2 * dot * nx) * restitution * boost;
              const newRelVy = (relVy - 2 * dot * ny) * restitution * boost;

              ball.vx = newRelVx + wallVx * 0.45;
              ball.vy = newRelVy + wallVy * 0.45;

              if (bounciness >= 0.55) {
                const postSpd = Math.hypot(ball.vx, ball.vy);
                if (postSpd < 9.5) {
                  const factor = 9.5 / Math.max(postSpd, 0.5);
                  ball.vx *= factor;
                  ball.vy *= factor;
                }
              }
            }

            if (now - ball.lastHitMs > 48) {
              ball.lastHitMs = now;
              const edgeColor =
                this.params.palette[k % this.params.palette.length] ?? '#6366f1';

              this.edgeFlashes[k] = 1.0;
              this.scalePulse = 1.068;
              ball.glowBurst = 1.0;
              ball.color = edgeColor;

              spawnSparks(this.particles, closestX, closestY, edgeColor, 14, 2.5, 9.5);
              this.callbacks.onNote(this.melodyStep++);
            }
          }
        }
      }
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    drawBackdrop(ctx, this.params.bgColor);

    const currentR = this.getBaseRadius() * this.scalePulse;
    const verts = this.getVertices(currentR);
    const palette = this.params.palette.length > 0 ? this.params.palette : ['#6366f1', '#06B6D4', '#EC4899'];

    // Subtle glowing polygon interior fill
    ctx.save();
    ctx.beginPath();
    verts.forEach((v, idx) => {
      if (idx === 0) ctx.moveTo(v.x, v.y);
      else ctx.lineTo(v.x, v.y);
    });
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.02)';
    ctx.fill();
    ctx.restore();

    // Draw each edge individually so struck walls illuminate dramatically
    for (let k = 0; k < this.sides; k++) {
      const a = verts[k];
      const b = verts[(k + 1) % this.sides];
      const flash = this.edgeFlashes[k] ?? 0;
      const edgeColor = palette[k % palette.length];

      // Outer halo when illuminated
      if (flash > 0.04) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineWidth = 18 + flash * 16;
        ctx.strokeStyle = hexOrCssWithAlpha(edgeColor, flash * 0.35);
        ctx.shadowColor = edgeColor;
        ctx.shadowBlur = 35;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.restore();
      }

      // Main neon edge
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineWidth = 8 + flash * 6;
      ctx.strokeStyle = flash > 0.55 ? '#ffffff' : edgeColor;
      ctx.shadowColor = edgeColor;
      ctx.shadowBlur = 16 + flash * 36;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.restore();
    }

    // Glowing vertices
    for (let k = 0; k < this.sides; k++) {
      const v = verts[k];
      const flash = Math.max(
        this.edgeFlashes[k] ?? 0,
        this.edgeFlashes[(k - 1 + this.sides) % this.sides] ?? 0,
      );
      const col = palette[k % palette.length];
      ctx.save();
      ctx.fillStyle = flash > 0.4 ? '#ffffff' : col;
      ctx.shadowColor = col;
      ctx.shadowBlur = 12 + flash * 20;
      ctx.beginPath();
      ctx.arc(v.x, v.y, 6 + flash * 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Particle trails & sparks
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

    drawVignette(ctx);
    drawHookTitle(ctx, this.params.hookTitle, palette[0]);
  }
}
