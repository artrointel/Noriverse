import ambientUrl from '../../assets/startrail/pixelfx-ambient.png';
import combatUrl from '../../assets/startrail/pixelfx-combat.png';
import manifest from '../../assets/startrail/pixelfx-effects.json';
import type { Point } from './outpost.ts';

export const effectAtlasUrls = { ambient: ambientUrl, combat: combatUrl };
export type EffectAtlases = Record<keyof typeof effectAtlasUrls, HTMLImageElement>;
type Effect = keyof typeof manifest.effects;
type Cell = [sx: number, sy: number, width: number, height: number, x: number, y: number];
type Clip = { sheet: keyof EffectAtlases; seconds: number; frames: (Cell | null)[] };
type Brush = 'tracer' | 'pulse' | 'enemy' | 'alert' | 'sight' | 'medic' | 'chill' | 'warning';
type Marker = 'range' | 'hostileRange' | 'hostileFill' | 'lifeZone' | 'lift';
const clips = manifest.effects as unknown as Record<Effect, Clip>;

export function makeEffects(atlases: EffectAtlases) {
  function draw(ctx: CanvasRenderingContext2D, name: Effect, at: Point, phase = 0, sx = 1, sy = sx) {
    const { sheet, frames } = clips[name];
    const cell = frames[Math.min(frames.length - 1, Math.max(0, Math.floor(phase * frames.length)))];
    if (!cell) return;
    const [x, y, w, h, dx, dy] = cell;
    ctx.drawImage(atlases[sheet], x, y, w, h, at.x + dx * sx, at.y + dy * sy, w * sx, h * sy);
  }

  function loop(ctx: CanvasRenderingContext2D, name: Effect, at: Point, time: number, scale = 1) {
    draw(ctx, name, at, (Math.max(0, time) % clips[name].seconds) / clips[name].seconds, scale);
  }

  function aim(ctx: CanvasRenderingContext2D, name: Effect, at: Point, angle: number, phase: number, sx = 1, sy = sx, flip = false) {
    ctx.save();
    ctx.translate(at.x, at.y);
    ctx.rotate(angle);
    if (flip) ctx.scale(1, -1);
    draw(ctx, name, { x: 0, y: 0 }, phase, sx, sy);
    ctx.restore();
  }

  function beam(ctx: CanvasRenderingContext2D, name: Brush, from: Point, to: Point, thickness: number) {
    const x = to.x - from.x, y = to.y - from.y;
    const length = Math.hypot(x, y);
    if (length < .15) return;
    const clip = clips[name];
    const [sx, sy, w, h] = clip.frames[0]!;
    ctx.save();
    ctx.translate(from.x, from.y);
    ctx.rotate(Math.atan2(y, x));
    ctx.drawImage(atlases[clip.sheet], sx, sy, w, h, 0, -thickness / 2, length, thickness);
    ctx.restore();
  }

  function ring(ctx: CanvasRenderingContext2D, name: Marker, point: Point, radius: number) {
    if (radius > 0) draw(ctx, name, point, 0, radius / 63);
  }

  function screen(ctx: CanvasRenderingContext2D, name: 'fade' | 'danger', width: number, height: number) {
    const clip = clips[name];
    const [x, y, w, h] = clip.frames[0]!;
    ctx.drawImage(atlases[clip.sheet], x, y, w, h, 0, 0, width, height);
  }

  return { draw, loop, aim, beam, ring, screen };
}

export type CombatEffects = ReturnType<typeof makeEffects>;
