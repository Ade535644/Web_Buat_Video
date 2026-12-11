// ============================================================
// BeatPress Simulation (Crush & Slice)
// A rhythmic hydraulic press slams vertically on beat, crushing
// spawning geometric blocks into multiplying miniature particles
// with subtle camera shake and bass-heavy Web Audio impacts.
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
  drawHookTitle,
  drawParticles,
  drawVignette,
  hexOrCssWithAlpha,
  spawnSparks,
  updateParticles,
  type Particle,
} from './utils';

type GeoShape = 'square' | 'triangle' | 'hexagon' | 'diamond';

interface GeoBlock {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number; // half-extent radius
  rot: number;
  vRot: number;
  shape: GeoShape;
  color: string;
  generation: number; // 0 = full block, 1 = fractured chunk
  crushed: boolean;
  squash: number; // 1 = normal, <1 = squashing right before shatter
}

interface CrushShockwave {
  y: number;
  width: number;
  alpha: number;
  color: string;
}

const CENTER_X = CANVAS_WIDTH / 2;
const ANVIL_Y = 1420;
const ANVIL_W = 780;
const PRESS_W = 700;
const PRESS_H = 116;
const PRESS_TOP_REST = 700; // bottom edge of press head when raised
const SHAPES: GeoShape[] = ['square', 'hexagon', 'triangle', 'diamond'];

export class BeatPress implements SimulationEngine {
  private params!: SimulationParams;
  private callbacks!: SimulationCallbacks;

  private blocks: GeoBlock[] = [];
  private particles: Particle[] = [];
  private shockwaves: CrushShockwave[] = [];

  private beatPhase = 0.05;
  private pressBottomY = PRESS_TOP_REST;
  private spawnedThisBeat = false;
  private slammedThisBeat = false;

  private shakeMag = 0;
  private impactFlash = 0;
  private crushCount = 0;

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
    this.blocks = [];
    this.particles = [];
    this.shockwaves = [];
    this.beatPhase = 0.14;
    this.pressBottomY = PRESS_TOP_REST;
    this.spawnedThisBeat = false;
    this.slammedThisBeat = false;
    this.shakeMag = 0;
    this.impactFlash = 0;
    this.crushCount = 0;

    this.spawnBlocks();
    this.spawnedThisBeat = true;
  }

  onParamChange(partial: Partial<SimulationParams>): void {
    const prevPalette = this.params.palette;
    const prevCount = this.params.objectCount;
    this.params = { ...this.params, ...partial };

    if (partial.palette && partial.palette !== prevPalette) {
      this.blocks.forEach((b, i) => {
        b.color = this.params.palette[i % this.params.palette.length] ?? '#f97316';
      });
    }

    if (partial.objectCount !== undefined && partial.objectCount !== prevCount && this.blocks.length === 0) {
      this.spawnBlocks();
    }
  }

  private spawnBlocks(): void {
    const palette = this.params.palette.length > 0 ? this.params.palette : ['#f97316', '#ec4899', '#06b6d4'];
    const count = Math.max(1, Math.min(10, Math.round(this.params.objectCount)));
    const span = Math.min(540, count * 125);

    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      const x = CENTER_X - span / 2 + t * span + (Math.random() - 0.5) * 18;
      const size = count > 5 ? 48 : count > 2 ? 64 : 88;
      const y = ANVIL_Y - size - 220 - Math.random() * 70;
      const color = palette[(this.crushCount + i) % palette.length];
      const shape = SHAPES[(this.crushCount + i) % SHAPES.length];

      this.blocks.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 2.2,
        vy: 1.5,
        size,
        rot: Math.random() * Math.PI,
        vRot: (Math.random() - 0.5) * 0.04,
        shape,
        color,
        generation: 0,
        crushed: false,
        squash: 1,
      });
    }
  }

  update(dt: number): void {
    const speedMult = this.params.speed;
    const gravityAccel = Math.max(0.25, this.params.gravity) * 0.85;
    const bounciness = this.params.bounciness;

    // Advance rhythmic beat phase [0, 1)
    const prevPhase = this.beatPhase;
    this.beatPhase = (this.beatPhase + 0.0155 * speedMult * dt) % 1;
    if (this.beatPhase < prevPhase) {
      this.spawnedThisBeat = false;
      this.slammedThisBeat = false;
    }

    // Spawn blocks when press lifts up
    if (this.beatPhase >= 0.14 && !this.spawnedThisBeat) {
      this.spawnedThisBeat = true;
      // Cap lingering chunks so anvil never overflows
      if (this.blocks.length > 24) {
        this.blocks = this.blocks.slice(-12);
      }
      this.spawnBlocks();
    }

    // Compute vertical hydraulic press trajectory on beat
    if (this.beatPhase < 0.36) {
      // Lift up smoothly
      const u = this.beatPhase / 0.36;
      const ease = 1 - Math.pow(1 - u, 3);
      this.pressBottomY = ANVIL_Y - ease * (ANVIL_Y - PRESS_TOP_REST);
    } else if (this.beatPhase < 0.68) {
      // Hover & subtle beat-pulse anticipation
      const hoverPulse = Math.sin(((this.beatPhase - 0.36) / 0.32) * Math.PI) * 14;
      this.pressBottomY = PRESS_TOP_REST - hoverPulse;
    } else if (this.beatPhase < 0.82) {
      // Fast accelerating slam onto anvil
      const u = (this.beatPhase - 0.68) / 0.14;
      const slamEase = u * u * u;
      this.pressBottomY = PRESS_TOP_REST + slamEase * (ANVIL_Y - PRESS_TOP_REST);
    } else {
      // Bottom hold
      this.pressBottomY = ANVIL_Y;
    }

    // Trigger anvil bass impact right at slam bottom
    if (this.beatPhase >= 0.81 && !this.slammedThisBeat) {
      this.slammedThisBeat = true;
      this.shakeMag = Math.max(this.shakeMag, 14);
      this.impactFlash = 1.0;
      this.callbacks.onBass();
      this.shockwaves.push({
        y: ANVIL_Y,
        width: PRESS_W * 0.6,
        alpha: 0.9,
        color: this.params.palette[this.crushCount % this.params.palette.length] ?? '#f97316',
      });
    }

    // Decay camera shake & flash
    this.shakeMag *= Math.pow(0.84, dt);
    if (this.shakeMag < 0.2) this.shakeMag = 0;
    this.impactFlash = Math.max(0, this.impactFlash - 0.065 * dt);

    // Update shockwaves & particles
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.width += 26 * dt;
      sw.alpha -= 0.045 * dt;
      if (sw.alpha <= 0) this.shockwaves.splice(i, 1);
    }
    updateParticles(this.particles, dt);

    // Apply gravity to particle shards so they cascade off the anvil satisfyingly
    for (const p of this.particles) {
      p.vy += gravityAccel * 0.45 * dt;
      if (p.y + p.r >= ANVIL_Y && p.y - p.r <= ANVIL_Y + 30 && Math.abs(p.x - CENTER_X) < ANVIL_W * 0.52) {
        if (p.vy > 0) {
          p.y = ANVIL_Y - p.r;
          p.vy = -p.vy * Math.max(0.25, bounciness * 0.65);
        }
      }
    }

    // Update blocks & check press crushing
    const pressLeft = CENTER_X - PRESS_W * 0.5;
    const pressRight = CENTER_X + PRESS_W * 0.5;
    const anvilLeft = CENTER_X - ANVIL_W * 0.5;
    const anvilRight = CENTER_X + ANVIL_W * 0.5;
    const slamming = this.beatPhase >= 0.68 && this.beatPhase < 0.85;

    const newChunks: GeoBlock[] = [];

    for (let i = this.blocks.length - 1; i >= 0; i--) {
      const b = this.blocks[i];
      b.vy += gravityAccel * dt;
      b.x += b.vx * speedMult * dt;
      b.y += b.vy * speedMult * dt;
      b.rot += b.vRot * speedMult * dt;

      // Land on anvil if horizontally above it
      const overAnvil = b.x + b.size * 0.4 > anvilLeft && b.x - b.size * 0.4 < anvilRight;
      if (overAnvil && b.y + b.size >= ANVIL_Y && b.y - b.size < ANVIL_Y + 40 && b.vy > 0) {
        b.y = ANVIL_Y - b.size;
        b.vy = -b.vy * Math.min(0.6, bounciness * 0.55);
        b.vx *= 0.88;
        b.vRot *= 0.8;
      }

      // Check press crush collision
      const underPress = b.x + b.size * 0.5 > pressLeft && b.x - b.size * 0.5 < pressRight;
      if (slamming && underPress && this.pressBottomY >= b.y - b.size * 0.85) {
        // Crush! Multiply into miniature shards + particle burst
        this.crushBlock(b, newChunks);
        this.blocks.splice(i, 1);
        continue;
      }

      // Remove blocks that fell off the bottom of the 9:16 screen
      if (b.y - b.size > CANVAS_HEIGHT + 80) {
        this.blocks.splice(i, 1);
      }
    }

    if (newChunks.length > 0) {
      this.blocks.push(...newChunks);
    }
  }

  private crushBlock(block: GeoBlock, outChunks: GeoBlock[]): void {
    this.crushCount++;
    this.shakeMag = Math.min(26, this.shakeMag + (block.generation === 0 ? 12 : 6));
    this.impactFlash = 1.0;

    // Bass-heavy audio impact + crisp harmonic overtone
    this.callbacks.onBass();
    this.callbacks.onNote(this.crushCount);

    // Multiply into flying miniature geometric chunks if generation 0
    if (block.generation === 0) {
      const chunkCount = 4;
      for (let c = 0; c < chunkCount; c++) {
        const dir = c < chunkCount / 2 ? -1 : 1;
        outChunks.push({
          x: block.x + dir * (16 + Math.random() * 24),
          y: Math.min(block.y, ANVIL_Y - 26),
          vx: dir * (5 + Math.random() * 8),
          vy: -(3 + Math.random() * 6),
          size: block.size * 0.36,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.22,
          shape: block.shape,
          color: block.color,
          generation: 1,
          crushed: false,
          squash: 1,
        });
      }
    }

    // Burst of multiplying miniature glowing particles
    const burstCount = block.generation === 0 ? 44 : 24;
    for (let k = 0; k < burstCount; k++) {
      if (this.particles.length >= 420) this.particles.shift();
      const side = Math.random() > 0.5 ? 1 : -1;
      const vx = side * (4 + Math.random() * 14);
      const vy = -(1.5 + Math.random() * 9);
      this.particles.push({
        x: block.x + (Math.random() - 0.5) * block.size,
        y: ANVIL_Y - 8 - Math.random() * 24,
        vx,
        vy,
        r: 3 + Math.random() * 5.5,
        color: k % 5 === 0 ? '#ffffff' : block.color,
        alpha: 1,
        decay: 0.014 + Math.random() * 0.014,
      });
    }

    spawnSparks(this.particles, block.x, ANVIL_Y - 12, block.color, 12, 3, 12, 420);
  }

  private drawGeoBlock(ctx: CanvasRenderingContext2D, b: GeoBlock): void {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.rot);
    ctx.scale(1 / b.squash, b.squash);

    ctx.fillStyle = hexOrCssWithAlpha(b.color, 0.28);
    ctx.strokeStyle = b.color;
    ctx.lineWidth = b.generation === 0 ? 7 : 4;
    ctx.shadowColor = b.color;
    ctx.shadowBlur = 22;

    const r = b.size;
    ctx.beginPath();
    if (b.shape === 'square') {
      ctx.roundRect(-r * 0.82, -r * 0.82, r * 1.64, r * 1.64, 14);
    } else if (b.shape === 'diamond') {
      ctx.moveTo(0, -r);
      ctx.lineTo(r, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r, 0);
      ctx.closePath();
    } else {
      const sides = b.shape === 'triangle' ? 3 : 6;
      for (let k = 0; k < sides; k++) {
        const a = (k * Math.PI * 2) / sides - Math.PI / 2;
        if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();

    // Inner core highlight
    ctx.fillStyle = hexOrCssWithAlpha('#ffffff', 0.45);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  render(ctx: CanvasRenderingContext2D): void {
    drawBackdrop(ctx, this.params.bgColor);

    // Apply subtle camera shake on hydraulic impact
    const shakeX = this.shakeMag > 0 ? (Math.random() - 0.5) * this.shakeMag * 2 : 0;
    const shakeY = this.shakeMag > 0 ? (Math.random() - 0.5) * this.shakeMag * 2 : 0;

    ctx.save();
    ctx.translate(shakeX, shakeY);

    const accent = this.params.palette[0] ?? '#f97316';

    // Upper press housing + piston shaft
    const shaftW = 140;
    const housingY = 340;
    const pressTopY = this.pressBottomY - PRESS_H;

    // Piston rod
    const rodGrad = ctx.createLinearGradient(CENTER_X - shaftW / 2, 0, CENTER_X + shaftW / 2, 0);
    rodGrad.addColorStop(0, '#1e2230');
    rodGrad.addColorStop(0.5, '#475569');
    rodGrad.addColorStop(1, '#1e2230');
    ctx.fillStyle = rodGrad;
    ctx.fillRect(CENTER_X - shaftW / 2, housingY, shaftW, Math.max(0, pressTopY - housingY));

    // Top mount bar
    ctx.fillStyle = '#141824';
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(CENTER_X - 240, housingY - 40, 480, 62, 16);
    ctx.fill();
    ctx.stroke();

    // Hydraulic press ram head
    ctx.save();
    ctx.fillStyle = '#181c2a';
    ctx.strokeStyle = this.impactFlash > 0.35 ? '#ffffff' : accent;
    ctx.lineWidth = 6;
    ctx.shadowColor = accent;
    ctx.shadowBlur = 18 + this.impactFlash * 34;
    ctx.beginPath();
    ctx.roundRect(CENTER_X - PRESS_W / 2, pressTopY, PRESS_W, PRESS_H, 20);
    ctx.fill();
    ctx.stroke();

    // Glowing beat pressure bar inside press head
    ctx.fillStyle = this.impactFlash > 0.3 ? '#ffffff' : accent;
    ctx.beginPath();
    ctx.roundRect(
      CENTER_X - PRESS_W * 0.38,
      pressTopY + PRESS_H * 0.36,
      PRESS_W * 0.76,
      14,
      999,
    );
    ctx.fill();
    ctx.restore();

    // Lower anvil platform
    ctx.save();
    ctx.fillStyle = '#141824';
    ctx.strokeStyle = this.impactFlash > 0.35 ? '#ffffff' : 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 6;
    ctx.shadowColor = accent;
    ctx.shadowBlur = 14 + this.impactFlash * 32;
    ctx.beginPath();
    ctx.roundRect(CENTER_X - ANVIL_W / 2, ANVIL_Y, ANVIL_W, 88, 22);
    ctx.fill();
    ctx.stroke();

    // Glowing impact strip on top of anvil
    ctx.fillStyle = hexOrCssWithAlpha(accent, 0.55 + this.impactFlash * 0.45);
    ctx.fillRect(CENTER_X - ANVIL_W * 0.46, ANVIL_Y, ANVIL_W * 0.92, 7);
    ctx.restore();

    // Shockwaves on anvil
    for (const sw of this.shockwaves) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, sw.alpha);
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = 6;
      ctx.shadowColor = sw.color;
      ctx.shadowBlur = 24;
      ctx.beginPath();
      ctx.moveTo(CENTER_X - sw.width * 0.5, sw.y);
      ctx.lineTo(CENTER_X + sw.width * 0.5, sw.y);
      ctx.stroke();
      ctx.restore();
    }

    // Active geometric blocks
    for (const block of this.blocks) {
      this.drawGeoBlock(ctx, block);
    }

    // Multiplying particle shards
    drawParticles(ctx, this.particles);

    ctx.restore(); // end camera shake

    drawVignette(ctx);
    drawHookTitle(ctx, this.params.hookTitle, accent);
  }
}
