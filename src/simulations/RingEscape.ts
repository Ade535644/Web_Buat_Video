// ============================================================
// RingEscape Simulation (Escape & Challenges)
// Concentric rotating neon rings with gaps; glowing ball
// bounces under gravity, plays ascending scale notes, speeds
// up slightly on each hit, and shatters rings as it escapes.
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
  normalizeAngleDiff,
  spawnSparks,
  updateParticles,
  type Particle,
} from './utils';

interface Ring {
  radius: number;
  angle: number;
  gapAngle: number;
  rotSpeed: number;
  color: string;
  shattered: boolean;
  hitFlash: number;
  thickness: number;
}

interface Shockwave {
  radius: number;
  color: string;
  alpha: number;
}

const CENTER_X = CANVAS_WIDTH / 2;
const CENTER_Y = 1040;
const MIN_RING_R = 125;
const MAX_RING_R = 465;
const BALL_RADIUS = 20;
const MAX_TRAIL = 16;
const SUBSTEPS = 4;
const MAX_BALL_SPEED = 24;

export class RingEscape implements SimulationEngine {
  private params!: SimulationParams;
  private callbacks!: SimulationCallbacks;

  private rings: Ring[] = [];
  private particles: Particle[] = [];
  private shockwaves: Shockwave[] = [];

  private ball = {
    x: CENTER_X,
    y: CENTER_Y - 30,
    vx: 4.5,
    vy: -2.0,
    r: BALL_RADIUS,
    color: '#ffffff',
    glowBurst: 0,
    trail: [] as Array<{ x: number; y: number }>,
  };

  private noteStep = 0;
  private lastCollisionMs = 0;
  private victoryTimer = 0;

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
    this.particles = [];
    this.shockwaves = [];
    this.noteStep = 0;
    this.lastCollisionMs = 0;
    this.victoryTimer = 0;

    this.buildRings();
    this.spawnBall();
  }

  onParamChange(partial: Partial<SimulationParams>): void {
    const prevCount = this.params.objectCount;
    const prevPalette = this.params.palette;
    this.params = { ...this.params, ...partial };

    if (partial.objectCount !== undefined && partial.objectCount !== prevCount) {
      this.buildRings();
      // Keep ball safely inside outermost ring if ring layout changed dramatically
      const dist = Math.hypot(this.ball.x - CENTER_X, this.ball.y - CENTER_Y);
      if (dist > MAX_RING_R - this.ball.r) {
        this.spawnBall();
      }
    } else if (partial.palette && partial.palette !== prevPalette) {
      this.rings.forEach((ring, i) => {
        ring.color = this.params.palette[i % this.params.palette.length];
      });
      this.ball.color = this.params.palette[0] ?? '#ffffff';
    }
  }

  private buildRings(): void {
    const count = Math.max(1, Math.min(30, Math.round(this.params.objectCount)));
    const palette = this.params.palette.length > 0 ? this.params.palette : ['#7C3AED', '#06B6D4', '#EC4899'];
    this.rings = [];

    const thickness = count > 14 ? 7 : count > 9 ? 9 : 11;
    const span = MAX_RING_R - MIN_RING_R;

    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      const radius = MIN_RING_R + t * span;
      // Slightly wider angular gap for inner rings so the ball can escape smoothly
      const gapAngle = Math.max(0.52, 0.82 - t * 0.24);
      const dir = i % 2 === 0 ? 1 : -1;
      const baseRot = 0.014 + (1 - t) * 0.012;

      this.rings.push({
        radius,
        angle: (i * Math.PI * 0.65) % (Math.PI * 2),
        gapAngle,
        rotSpeed: dir * baseRot,
        color: palette[i % palette.length],
        shattered: false,
        hitFlash: 0,
        thickness,
      });
    }
  }

  private spawnBall(): void {
    const palette = this.params.palette;
    const angle = (Math.random() - 0.5) * Math.PI * 0.8 - Math.PI / 2;
    const initSpeed = 6.5;
    this.ball = {
      x: CENTER_X + (Math.random() - 0.5) * 24,
      y: CENTER_Y - 25,
      vx: Math.cos(angle) * initSpeed + (Math.random() > 0.5 ? 2.5 : -2.5),
      vy: Math.sin(angle) * initSpeed,
      r: BALL_RADIUS,
      color: palette[0] ?? '#a855f7',
      glowBurst: 0.6,
      trail: [],
    };
  }

  update(dt: number): void {
    const subDt = dt / SUBSTEPS;
    const speedMult = this.params.speed;
    const gravityAccel = this.params.gravity * 0.55;

    // Record trail once per frame
    this.ball.trail.push({ x: this.ball.x, y: this.ball.y });
    if (this.ball.trail.length > MAX_TRAIL) this.ball.trail.shift();

    this.ball.glowBurst = Math.max(0, this.ball.glowBurst - 0.06 * dt);

    // Update ring visuals & rotation
    let activeCount = 0;
    for (const ring of this.rings) {
      if (ring.shattered) continue;
      activeCount++;
      ring.angle += ring.rotSpeed * speedMult * dt;
      ring.hitFlash = Math.max(0, ring.hitFlash - 0.07 * dt);
    }

    // Update shockwaves & particles
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.radius += 7 * dt;
      sw.alpha -= 0.032 * dt;
      if (sw.alpha <= 0) this.shockwaves.splice(i, 1);
    }
    updateParticles(this.particles, dt);

    // Handle victory celebration & auto-loop
    if (activeCount === 0) {
      this.victoryTimer += dt;
      if (this.victoryTimer > 110) {
        this.reset();
        return;
      }
    }

    // Sub-stepped physics to prevent tunneling through ring walls
    for (let s = 0; s < SUBSTEPS; s++) {
      const prevDist = Math.hypot(this.ball.x - CENTER_X, this.ball.y - CENTER_Y);

      this.ball.vy += gravityAccel * subDt;
      this.ball.x += this.ball.vx * speedMult * subDt;
      this.ball.y += this.ball.vy * speedMult * subDt;

      // Clamp max velocity for clean playability
      const curSpd = Math.hypot(this.ball.vx, this.ball.vy);
      if (curSpd > MAX_BALL_SPEED) {
        const scale = MAX_BALL_SPEED / curSpd;
        this.ball.vx *= scale;
        this.ball.vy *= scale;
      }

      // Check viewport bounds if all rings shattered
      if (activeCount === 0) {
        this.bounceViewportBounds();
        continue;
      }

      // Find the innermost non-shattered ring that encloses or touches the ball
      for (const ring of this.rings) {
        if (ring.shattered) continue;

        const dx = this.ball.x - CENTER_X;
        const dy = this.ball.y - CENTER_Y;
        const dist = Math.hypot(dx, dy);
        if (dist < 0.0001) continue;

        const innerBound = ring.radius - ring.thickness * 0.5 - this.ball.r;
        const outerBound = ring.radius + ring.thickness * 0.5 + this.ball.r;

        // Is the ball aligned with the ring's opening gap?
        const ballAngle = Math.atan2(dy, dx);
        const angleDiff = Math.abs(normalizeAngleDiff(ballAngle, ring.angle));
        const inGap = angleDiff < ring.gapAngle * 0.5;

        if (inGap) {
          // Ball escaped outward past the ring!
          if (dist >= ring.radius + this.ball.r * 0.4 && prevDist < ring.radius + this.ball.r) {
            this.shatterRing(ring);
          }
          continue;
        }

        // Solid arc collision from inside
        if (prevDist <= ring.radius && dist >= innerBound) {
          const nx = -dx / dist;
          const ny = -dy / dist;
          this.ball.x = CENTER_X + (dx / dist) * (innerBound - 0.5);
          this.ball.y = CENTER_Y + (dy / dist) * (innerBound - 0.5);
          this.reflectOffRing(nx, ny, ring);
          break;
        }

        // Solid arc collision from outside (if ball fell back onto an outer edge)
        if (prevDist > ring.radius && dist <= outerBound) {
          const nx = dx / dist;
          const ny = dy / dist;
          this.ball.x = CENTER_X + nx * (outerBound + 0.5);
          this.ball.y = CENTER_Y + ny * (outerBound + 0.5);
          this.reflectOffRing(nx, ny, ring);
          break;
        }
      }
    }
  }

  private reflectOffRing(nx: number, ny: number, ring: Ring): void {
    const dot = this.ball.vx * nx + this.ball.vy * ny;
    if (dot < 0) {
      const bounciness = this.params.bounciness;
      // Apply restitution + slight speed escalation when bounciness is active
      const boost = bounciness >= 0.45 ? 1.018 : 1.0;
      const restitution = Math.max(0.15, bounciness);

      this.ball.vx = (this.ball.vx - 2 * dot * nx) * restitution * boost;
      this.ball.vy = (this.ball.vy - 2 * dot * ny) * restitution * boost;

      // Prevent ball from losing all energy and rolling lazily at the bottom
      if (bounciness >= 0.5) {
        const spd = Math.hypot(this.ball.vx, this.ball.vy);
        if (spd < 9.5) {
          const factor = 9.5 / Math.max(spd, 0.5);
          this.ball.vx *= factor;
          this.ball.vy *= factor;
        }
        // Subtle tangential nudge to prevent pure vertical trapping
        const tx = -ny;
        const ty = nx;
        const tangentNudge = (Math.random() - 0.5) * 1.4;
        this.ball.vx += tx * tangentNudge;
        this.ball.vy += ty * tangentNudge;
      }
    }

    const now = performance.now();
    if (now - this.lastCollisionMs > 48) {
      this.lastCollisionMs = now;
      ring.hitFlash = 1.0;
      this.ball.glowBurst = 1.0;
      this.ball.color = ring.color;

      // Emit sparks at impact point
      const contactX = this.ball.x - nx * this.ball.r;
      const contactY = this.ball.y - ny * this.ball.r;
      spawnSparks(this.particles, contactX, contactY, ring.color, 12, 2.5, 9.0);

      this.callbacks.onNote(this.noteStep++);
    }
  }

  private shatterRing(ring: Ring): void {
    ring.shattered = true;
    this.ball.glowBurst = 1.0;
    this.shockwaves.push({
      radius: ring.radius,
      color: ring.color,
      alpha: 0.9,
    });

    // Emit celebratory ring-shard sparks all around the shattered circumference
    const shardCount = 42;
    for (let i = 0; i < shardCount; i++) {
      const a = (i / shardCount) * Math.PI * 2;
      const sx = CENTER_X + Math.cos(a) * ring.radius;
      const sy = CENTER_Y + Math.sin(a) * ring.radius;
      const spd = 3 + Math.random() * 8;
      this.particles.push({
        x: sx,
        y: sy,
        vx: Math.cos(a) * spd + (Math.random() - 0.5) * 3,
        vy: Math.sin(a) * spd + (Math.random() - 0.5) * 3,
        r: 3 + Math.random() * 5,
        color: ring.color,
        alpha: 1,
        decay: 0.018 + Math.random() * 0.015,
      });
    }

    this.callbacks.onBass();
    this.callbacks.onNote(this.noteStep++);
  }

  private bounceViewportBounds(): void {
    const { bounciness } = this.params;
    if (this.ball.x - this.ball.r < 40) {
      this.ball.x = 40 + this.ball.r;
      this.ball.vx = Math.abs(this.ball.vx) * bounciness;
    } else if (this.ball.x + this.ball.r > CANVAS_WIDTH - 40) {
      this.ball.x = CANVAS_WIDTH - 40 - this.ball.r;
      this.ball.vx = -Math.abs(this.ball.vx) * bounciness;
    }
    if (this.ball.y - this.ball.r < 40) {
      this.ball.y = 40 + this.ball.r;
      this.ball.vy = Math.abs(this.ball.vy) * bounciness;
    } else if (this.ball.y + this.ball.r > CANVAS_HEIGHT - 40) {
      this.ball.y = CANVAS_HEIGHT - 40 - this.ball.r;
      this.ball.vy = -Math.abs(this.ball.vy) * bounciness;
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    drawBackdrop(ctx, this.params.bgColor);

    // Expanding shockwaves from shattered rings
    for (const sw of this.shockwaves) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, sw.alpha);
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = 5;
      ctx.shadowColor = sw.color;
      ctx.shadowBlur = 24;
      ctx.beginPath();
      ctx.arc(CENTER_X, CENTER_Y, sw.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Concentric rotating rings with gaps
    for (const ring of this.rings) {
      if (ring.shattered) continue;

      const startAngle = ring.angle + ring.gapAngle * 0.5;
      const endAngle = ring.angle + Math.PI * 2 - ring.gapAngle * 0.5;

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineWidth = ring.thickness + ring.hitFlash * 4;
      ctx.strokeStyle = ring.hitFlash > 0.45 ? '#ffffff' : ring.color;
      ctx.shadowColor = ring.color;
      ctx.shadowBlur = 16 + ring.hitFlash * 32;

      ctx.beginPath();
      ctx.arc(CENTER_X, CENTER_Y, ring.radius, startAngle, endAngle);
      ctx.stroke();

      // Subtle inner neon core glow on hit
      if (ring.hitFlash > 0.05) {
        ctx.globalAlpha = ring.hitFlash * 0.35;
        ctx.lineWidth = ring.thickness + 14;
        ctx.strokeStyle = hexOrCssWithAlpha(ring.color, 0.5);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Particles
    drawParticles(ctx, this.particles);

    // Glowing ball
    drawGlowingBall(
      ctx,
      this.ball.x,
      this.ball.y,
      this.ball.r,
      this.ball.color,
      this.ball.glowBurst,
      this.ball.trail,
    );

    drawVignette(ctx);
    drawHookTitle(ctx, this.params.hookTitle, this.params.palette[0] ?? '#7C3AED');
  }
}
