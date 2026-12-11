// ============================================================
// Shared Canvas Rendering & Particle Helpers for Simulations
// ============================================================

import { CANVAS_WIDTH, CANVAS_HEIGHT } from './types';

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  alpha: number;
  decay: number;
}

/**
 * Clears the canvas with bgColor and draws a subtle dot-grid backdrop.
 */
export function drawBackdrop(
  ctx: CanvasRenderingContext2D,
  bgColor: string,
): void {
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  // Subtle dot-grid pattern
  ctx.fillStyle = 'rgba(255, 255, 255, 0.028)';
  const gs = 90;
  for (let gx = gs; gx < CANVAS_WIDTH; gx += gs) {
    for (let gy = gs; gy < CANVAS_HEIGHT; gy += gs) {
      ctx.beginPath();
      ctx.arc(gx, gy, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/**
 * Draws a radial dark vignette around the 9:16 frame edges.
 */
export function drawVignette(ctx: CanvasRenderingContext2D): void {
  const vig = ctx.createRadialGradient(
    CANVAS_WIDTH / 2,
    CANVAS_HEIGHT / 2,
    CANVAS_HEIGHT * 0.25,
    CANVAS_WIDTH / 2,
    CANVAS_HEIGHT / 2,
    CANVAS_HEIGHT * 0.9,
  );
  vig.addColorStop(0, 'transparent');
  vig.addColorStop(1, 'rgba(0, 0, 0, 0.52)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
}

/**
 * Draws the customizable Hook Title at the top of the 1080x1920 frame.
 */
export function drawHookTitle(
  ctx: CanvasRenderingContext2D,
  hookTitle: string,
  glowColor = '#7C3AED',
): void {
  const trimmed = hookTitle.trim();
  if (!trimmed) return;

  ctx.save();
  ctx.font = 'bold 74px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = glowColor;
  ctx.shadowBlur = 32;

  const maxW = CANVAS_WIDTH - 110;
  const words = trimmed.split(/\s+/);
  const lines: string[] = [];
  let line = '';

  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);

  lines.forEach((l, i) => ctx.fillText(l, CANVAS_WIDTH / 2, 110 + i * 88, maxW));
  ctx.restore();
}

/**
 * Draws a glowing neon ball with optional comet trail and collision burst.
 */
export function drawGlowingBall(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  glowBurst: number,
  trail?: Array<{ x: number; y: number }>,
): void {
  // Trail
  if (trail && trail.length > 1) {
    for (let t = 0; t < trail.length; t++) {
      const frac = (t + 1) / trail.length;
      ctx.save();
      ctx.globalAlpha = frac * 0.28;
      ctx.beginPath();
      ctx.arc(trail[t].x, trail[t].y, Math.max(1.5, r * frac * 0.72), 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.restore();
    }
  }

  // Outer radial glow
  const glowR = r + 26 + glowBurst * 48;
  const grd = ctx.createRadialGradient(x, y, r * 0.15, x, y, glowR);
  grd.addColorStop(0, hexOrCssWithAlpha(color, 0.7));
  grd.addColorStop(0.4, hexOrCssWithAlpha(color, 0.22));
  grd.addColorStop(1, 'transparent');

  ctx.beginPath();
  ctx.arc(x, y, glowR, 0, Math.PI * 2);
  ctx.fillStyle = grd;
  ctx.fill();

  // Inner specular ball body
  const bodyGrd = ctx.createRadialGradient(
    x - r * 0.3,
    y - r * 0.3,
    r * 0.06,
    x,
    y,
    r,
  );
  bodyGrd.addColorStop(0, '#ffffff');
  bodyGrd.addColorStop(0.28, color);
  bodyGrd.addColorStop(1, hexOrCssWithAlpha(color, 0.78));

  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = 16 + glowBurst * 34;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = bodyGrd;
  ctx.fill();
  ctx.restore();
}

/**
 * Updates particle positions, applies slight drag, and removes faded particles.
 */
export function updateParticles(particles: Particle[], dt: number): void {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.pow(0.96, dt);
    p.vy *= Math.pow(0.96, dt);
    p.alpha -= p.decay * dt;
    if (p.alpha <= 0.01) {
      particles.splice(i, 1);
    }
  }
}

/**
 * Renders active spark particles with soft glow.
 */
export function drawParticles(ctx: CanvasRenderingContext2D, particles: Particle[]): void {
  if (particles.length === 0) return;
  ctx.save();
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha));
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 10;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Spawns radial spark particles around (x, y).
 */
export function spawnSparks(
  particles: Particle[],
  x: number,
  y: number,
  color: string,
  count: number,
  speedMin = 2.5,
  speedMax = 9.5,
  maxPool = 360,
): void {
  for (let i = 0; i < count; i++) {
    if (particles.length >= maxPool) particles.shift();
    const angle = Math.random() * Math.PI * 2;
    const spd = speedMin + Math.random() * (speedMax - speedMin);
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd,
      r: 2.5 + Math.random() * 4.5,
      color,
      alpha: 1,
      decay: 0.022 + Math.random() * 0.02,
    });
  }
}

/**
 * Safely converts #RRGGBB or hsl(...) color into rgba/hsla with custom alpha.
 */
export function hexOrCssWithAlpha(color: string, alpha: number): string {
  const a = Math.max(0, Math.min(1, alpha));
  if (color.startsWith('#') && (color.length === 7 || color.length === 4)) {
    let r = 255;
    let g = 255;
    let b = 255;
    if (color.length === 7) {
      r = parseInt(color.slice(1, 3), 16);
      g = parseInt(color.slice(3, 5), 16);
      b = parseInt(color.slice(5, 7), 16);
    } else {
      r = parseInt(color[1] + color[1], 16);
      g = parseInt(color[2] + color[2], 16);
      b = parseInt(color[3] + color[3], 16);
    }
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }
  if (color.startsWith('hsl(')) {
    return color.replace('hsl(', 'hsla(').replace(')', `, ${a})`);
  }
  return color;
}

/**
 * Normalizes an angle difference to [-PI, PI].
 */
export function normalizeAngleDiff(a: number, b: number): number {
  let diff = (a - b) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}
