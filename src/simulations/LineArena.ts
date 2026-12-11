// ============================================================
// LineArena Simulation (Races & Battles — Last Light / Elimination Ring)
// Custom named colored orbs battle inside a rotating & shrinking
// hazard arena with elimination feed log and winner banner.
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

interface FighterOrb {
  id: number;
  name: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  glowBurst: number;
  alive: boolean;
  trail: Array<{ x: number; y: number }>;
}

interface FeedEntry {
  name: string;
  color: string;
  remaining: number;
  alpha: number;
}

const CENTER_X = CANVAS_WIDTH / 2;
const CENTER_Y = 950;
const START_ARENA_R = 445;
const MIN_ARENA_R = 68;
const ORB_RADIUS = 24;
const MAX_TRAIL = 10;

export const DEFAULT_PARTICIPANTS = [
  'Nova',
  'Cyber',
  'Blaze',
  'Vortex',
  'Echo',
  'Pulse',
  'Zenith',
  'Prism',
].join('\n');

export function parseParticipantNames(text?: string): string[] {
  const raw = (text ?? DEFAULT_PARTICIPANTS)
    .split(/[\n,]+/)
    .map(s => s.trim())
    .filter(Boolean);
  return raw.length > 0 ? raw : ['Player 1', 'Player 2', 'Player 3', 'Player 4'];
}

export class LineArena implements SimulationEngine {
  private params!: SimulationParams;
  private callbacks!: SimulationCallbacks;

  private orbs: FighterOrb[] = [];
  private particles: Particle[] = [];
  private feedLog: FeedEntry[] = [];

  private arenaRadius = START_ARENA_R;
  private arenaAngle = 0;
  private hazardAngle = 0;
  private hazardPulse = 0;

  private winner: FighterOrb | null = null;
  private winnerTimer = 0;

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
    this.feedLog = [];
    this.arenaRadius = START_ARENA_R;
    this.arenaAngle = 0;
    this.hazardAngle = 0;
    this.hazardPulse = 0;
    this.winner = null;
    this.winnerTimer = 0;

    this.spawnFighters();
  }

  onParamChange(partial: Partial<SimulationParams>): void {
    const prevText = this.params.participantsText;
    const prevCount = this.params.objectCount;
    const prevPalette = this.params.palette;
    this.params = { ...this.params, ...partial };

    if (partial.participantsText !== undefined && partial.participantsText !== prevText) {
      this.reset();
      return;
    }

    if (partial.objectCount !== undefined && partial.objectCount !== prevCount) {
      this.reset();
      return;
    }

    if (partial.palette && partial.palette !== prevPalette) {
      const n = Math.max(1, this.orbs.length);
      this.orbs.forEach((orb, idx) => {
        orb.color = this.pickDistinctColor(idx, n);
      });
    }
  }

  private pickDistinctColor(idx: number, total: number): string {
    const palette = this.params.palette;
    if (idx < palette.length) return palette[idx];
    const hue = Math.round(((idx * 360) / Math.max(total, 6) + 25) % 360);
    return `hsl(${hue}, 92%, 62%)`;
  }

  private spawnFighters(): void {
    const parsed = parseParticipantNames(this.params.participantsText);
    const targetCount = Math.max(2, Math.min(30, Math.round(this.params.objectCount)));

    const names: string[] = [];
    for (let i = 0; i < targetCount; i++) {
      names.push(parsed[i] ?? `Orb ${i + 1}`);
    }

    const r = targetCount > 14 ? 19 : ORB_RADIUS;
    const spawnR = START_ARENA_R * 0.58;
    this.orbs = names.map((name, i) => {
      const a = (i / names.length) * Math.PI * 2 + Math.random() * 0.25;
      const dist = 70 + Math.random() * (spawnR - 70);
      const speed = 4.5 + Math.random() * 3.5;
      const vAngle = Math.random() * Math.PI * 2;
      return {
        id: i,
        name,
        x: CENTER_X + Math.cos(a) * dist,
        y: CENTER_Y + Math.sin(a) * dist,
        vx: Math.cos(vAngle) * speed,
        vy: Math.sin(vAngle) * speed,
        r,
        color: this.pickDistinctColor(i, names.length),
        glowBurst: 0.5,
        alive: true,
        trail: [],
      };
    });
  }

  private getHazardMines(): Array<{ x: number; y: number; r: number }> {
    const orbitR = this.arenaRadius * 0.52;
    const mineR = Math.max(13, Math.min(20, this.arenaRadius * 0.048));
    if (this.arenaRadius < 120) return [];
    return [0, 1, 2].map(k => {
      const a = this.hazardAngle + (k * Math.PI * 2) / 3;
      return {
        x: CENTER_X + Math.cos(a) * orbitR,
        y: CENTER_Y + Math.sin(a) * orbitR,
        r: mineR,
      };
    });
  }

  update(dt: number): void {
    const speedMult = this.params.speed;
    const shrinkMult = this.params.shrinkSpeed ?? 1.0;
    const gravityPull = this.params.gravity * 0.28;
    const bounciness = Math.max(0.4, this.params.bounciness);

    this.arenaAngle += 0.008 * speedMult * dt;
    this.hazardAngle -= 0.019 * speedMult * dt;
    this.hazardPulse = Math.max(0, this.hazardPulse - 0.05 * dt);

    updateParticles(this.particles, dt);

    // Fade feed entries slightly after full pile
    for (let i = 0; i < this.feedLog.length; i++) {
      this.feedLog[i].alpha = Math.max(0.25, 1 - i * 0.16);
    }

    // Winner celebration loop
    if (this.winner) {
      this.winnerTimer += dt;
      this.winner.x += (CENTER_X - this.winner.x) * Math.min(1, 0.06 * dt);
      this.winner.y += (CENTER_Y - this.winner.y) * Math.min(1, 0.06 * dt);
      this.winner.glowBurst = 0.7 + 0.3 * Math.sin(this.winnerTimer * 0.2);

      if (Math.random() < 0.35) {
        const angle = Math.random() * Math.PI * 2;
        const rad = 40 + Math.random() * 140;
        spawnSparks(
          this.particles,
          CENTER_X + Math.cos(angle) * rad,
          CENTER_Y + Math.sin(angle) * rad,
          this.winner.color,
          6,
          2,
          7,
        );
      }

      if (this.winnerTimer > 220) {
        this.reset();
      }
      return;
    }

    // Shrink the hazard ring
    this.arenaRadius = Math.max(
      MIN_ARENA_R,
      this.arenaRadius - 0.26 * shrinkMult * speedMult * dt,
    );

    const mines = this.getHazardMines();
    const aliveOrbs = this.orbs.filter(o => o.alive);

    for (const orb of aliveOrbs) {
      orb.trail.push({ x: orb.x, y: orb.y });
      if (orb.trail.length > MAX_TRAIL) orb.trail.shift();
      orb.glowBurst = Math.max(0, orb.glowBurst - 0.06 * dt);

      // Gentle battle wander + gravity component
      orb.vy += gravityPull * dt;
      const dxC = CENTER_X - orb.x;
      const dyC = CENTER_Y - orb.y;
      const distC = Math.hypot(dxC, dyC);
      if (distC > 10) {
        // Subtle inward pull keeps orbs fighting inside the ring until bumped or cornered
        const pull = 0.045 * (distC / Math.max(this.arenaRadius, 80));
        orb.vx += (dxC / distC) * pull * dt;
        orb.vy += (dyC / distC) * pull * dt;
      }

      // Slight random battle dash jitter
      orb.vx += (Math.random() - 0.5) * 0.28 * dt;
      orb.vy += (Math.random() - 0.5) * 0.28 * dt;

      // Clamp speed
      const spd = Math.hypot(orb.vx, orb.vy);
      const maxSpd = 10.5;
      const minSpd = 3.6;
      if (spd > maxSpd) {
        orb.vx = (orb.vx / spd) * maxSpd;
        orb.vy = (orb.vy / spd) * maxSpd;
      } else if (spd < minSpd && spd > 0.01) {
        orb.vx = (orb.vx / spd) * minSpd;
        orb.vy = (orb.vy / spd) * minSpd;
      }

      orb.x += orb.vx * speedMult * dt;
      orb.y += orb.vy * speedMult * dt;
    }

    // Elastic orb-orb collisions (knocking opponents toward hazards!)
    for (let i = 0; i < aliveOrbs.length; i++) {
      const a = aliveOrbs[i];
      for (let j = i + 1; j < aliveOrbs.length; j++) {
        const b = aliveOrbs[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minD = a.r + b.r;
        const distSq = dx * dx + dy * dy;
        if (distSq >= minD * minD || distSq < 0.0001) continue;

        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = (minD - dist) * 0.5;
        a.x -= nx * overlap;
        a.y -= ny * overlap;
        b.x += nx * overlap;
        b.y += ny * overlap;

        const rvx = b.vx - a.vx;
        const rvy = b.vy - a.vy;
        const dot = rvx * nx + rvy * ny;
        if (dot < 0) {
          const impulse = (1 + bounciness) * dot * 0.55;
          a.vx += impulse * nx;
          a.vy += impulse * ny;
          b.vx -= impulse * nx;
          b.vy -= impulse * ny;
          a.glowBurst = 0.7;
          b.glowBurst = 0.7;
        }
      }
    }

    // Check elimination against shrinking outer ring & orbiting hazard mines
    let remaining = aliveOrbs.length;
    for (const orb of aliveOrbs) {
      if (remaining <= 1) break;

      const distFromCenter = Math.hypot(orb.x - CENTER_X, orb.y - CENTER_Y);
      const hitOuterRing = distFromCenter >= this.arenaRadius - orb.r * 0.45;
      const hitMine = mines.some(
        m => Math.hypot(orb.x - m.x, orb.y - m.y) < orb.r + m.r * 0.85,
      );

      if (hitOuterRing || hitMine) {
        orb.alive = false;
        remaining--;
        this.hazardPulse = 1.0;

        spawnSparks(this.particles, orb.x, orb.y, orb.color, 28, 3.0, 11.0);
        this.callbacks.onBass();
        this.callbacks.onNote(remaining);

        this.feedLog.unshift({
          name: orb.name,
          color: orb.color,
          remaining,
          alpha: 1,
        });
        if (this.feedLog.length > 5) this.feedLog.pop();
      }
    }

    // Check if only 1 survivor remains
    const survivors = this.orbs.filter(o => o.alive);
    if (survivors.length === 1 && this.orbs.length > 1) {
      this.winner = survivors[0];
      this.winnerTimer = 0;
      spawnSparks(this.particles, this.winner.x, this.winner.y, this.winner.color, 45, 3.5, 13.0);
      this.callbacks.onBass();
      this.callbacks.onNote(9);
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    drawBackdrop(ctx, this.params.bgColor);

    const hazardColor = '#EF4444';

    // Outer danger aura outside the shrinking ring
    ctx.save();
    const dangerGrad = ctx.createRadialGradient(
      CENTER_X,
      CENTER_Y,
      Math.max(10, this.arenaRadius - 30),
      CENTER_X,
      CENTER_Y,
      this.arenaRadius + 55,
    );
    dangerGrad.addColorStop(0, 'transparent');
    dangerGrad.addColorStop(0.55, hexOrCssWithAlpha(hazardColor, 0.22 + this.hazardPulse * 0.22));
    dangerGrad.addColorStop(1, 'transparent');
    ctx.beginPath();
    ctx.arc(CENTER_X, CENTER_Y, this.arenaRadius + 55, 0, Math.PI * 2);
    ctx.fillStyle = dangerGrad;
    ctx.fill();

    // Rotating dashed warning ring outside
    ctx.save();
    ctx.translate(CENTER_X, CENTER_Y);
    ctx.rotate(this.arenaAngle);
    ctx.setLineDash([22, 18]);
    ctx.lineWidth = 3;
    ctx.strokeStyle = hexOrCssWithAlpha(hazardColor, 0.45);
    ctx.beginPath();
    ctx.arc(0, 0, this.arenaRadius + 18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Main shrinking elimination ring
    ctx.lineWidth = 8 + this.hazardPulse * 5;
    ctx.strokeStyle = this.hazardPulse > 0.5 ? '#ffffff' : hazardColor;
    ctx.shadowColor = hazardColor;
    ctx.shadowBlur = 22 + this.hazardPulse * 25;
    ctx.beginPath();
    ctx.arc(CENTER_X, CENTER_Y, this.arenaRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Orbiting hazard mines (active during battle)
    if (!this.winner) {
      const mines = this.getHazardMines();
      for (const m of mines) {
        ctx.save();
        ctx.translate(m.x, m.y);
        ctx.rotate(-this.hazardAngle * 3);
        ctx.fillStyle = '#FF2E54';
        ctx.shadowColor = '#FF2E54';
        ctx.shadowBlur = 22;
        ctx.beginPath();
        for (let p = 0; p < 8; p++) {
          const rad = p % 2 === 0 ? m.r * 1.15 : m.r * 0.55;
          const a = (p * Math.PI) / 4;
          if (p === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
          else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    // Sparks
    drawParticles(ctx, this.particles);

    // Alive participant orbs + crisp name labels
    const aliveOrbs = this.orbs.filter(o => o.alive);
    for (const orb of aliveOrbs) {
      drawGlowingBall(
        ctx,
        orb.x,
        orb.y,
        orb.r,
        orb.color,
        orb.glowBurst,
        orb.trail,
      );

      // Crisp name label pill above orb
      ctx.save();
      ctx.font = '700 22px Inter, Arial, sans-serif';
      const label = orb.name.slice(0, 14);
      const textW = ctx.measureText(label).width;
      const pillW = textW + 18;
      const pillH = 30;
      const pillX = orb.x - pillW / 2;
      const pillY = orb.y - orb.r - 40;

      ctx.fillStyle = 'rgba(7, 9, 14, 0.78)';
      ctx.strokeStyle = hexOrCssWithAlpha(orb.color, 0.7);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(pillX, pillY, pillW, pillH, 999);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, orb.x, pillY + pillH / 2 + 1);
      ctx.restore();
    }

    // Alive counter badge below arena
    ctx.save();
    ctx.font = '700 28px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.fillText(
      `ALIVE: ${aliveOrbs.length} / ${this.orbs.length}`,
      CENTER_X,
      CENTER_Y + START_ARENA_R + 48,
    );
    ctx.restore();

    // Elimination Feed Log at bottom of 9:16 canvas
    if (this.feedLog.length > 0) {
      const startY = 1485;
      this.feedLog.forEach((entry, idx) => {
        const y = startY + idx * 54;
        ctx.save();
        ctx.globalAlpha = entry.alpha;
        ctx.fillStyle = 'rgba(11, 13, 19, 0.78)';
        ctx.strokeStyle = hexOrCssWithAlpha(entry.color, 0.45);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(140, y, CANVAS_WIDTH - 280, 44, 14);
        ctx.fill();
        ctx.stroke();

        // Color dot
        ctx.fillStyle = entry.color;
        ctx.beginPath();
        ctx.arc(172, y + 22, 7, 0, Math.PI * 2);
        ctx.fill();

        // Text
        ctx.font = '600 24px Inter, Arial, sans-serif';
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${entry.name} eliminated`, 194, y + 23);

        ctx.font = '700 22px Inter, Arial, sans-serif';
        ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.textAlign = 'right';
        ctx.fillText(`${entry.remaining} left`, CANVAS_WIDTH - 165, y + 23);
        ctx.restore();
      });
    }

    // Bold Winner Celebration Banner
    if (this.winner) {
      const pulseScale = 1 + 0.03 * Math.sin(this.winnerTimer * 0.25);
      ctx.save();
      ctx.translate(CENTER_X, 520);
      ctx.scale(pulseScale, pulseScale);

      // Banner card
      ctx.fillStyle = 'rgba(11, 13, 19, 0.9)';
      ctx.strokeStyle = this.winner.color;
      ctx.lineWidth = 5;
      ctx.shadowColor = this.winner.color;
      ctx.shadowBlur = 40;
      ctx.beginPath();
      ctx.roundRect(-360, -105, 720, 210, 32);
      ctx.fill();
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.font = '800 32px Inter, Arial, sans-serif';
      ctx.fillStyle = '#FACC15';
      ctx.textAlign = 'center';
      ctx.fillText('🏆 LAST SURVIVOR WINNER', 0, -40);

      ctx.font = '900 72px Inter, Arial, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = this.winner.color;
      ctx.shadowBlur = 24;
      ctx.fillText(this.winner.name.toUpperCase(), 0, 38);
      ctx.restore();
    }

    drawVignette(ctx);
    drawHookTitle(ctx, this.params.hookTitle, this.winner?.color ?? hazardColor);
  }
}
