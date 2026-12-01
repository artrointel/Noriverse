import { statusSpecs } from './status.ts';
import type { BlockingStatus, StatusEffect } from './status.ts';
import type { Point } from './outpost.ts';
import type { CombatEffects } from './combat-effects.ts';

const blockedIcons = { poison: 'blockedPoison', shock: 'blockedShock', stun: 'blockedStun' } as const;
const statusArt = {
  ignition: ['burning', -4, .38],
  freeze: ['frozen', -2, .22],
  stun: ['stunned', -31, .72],
  poison: ['poisoned', -7, .41],
  shock: ['shocked', -15, .31],
} as const;

export function drawBlockedStatus(ctx: CanvasRenderingContext2D, effects: CombatEffects, point: Point, kind: BlockingStatus,
  age: number, reducedMotion: boolean) {
  const visibleFor = .65;
  if (age >= visibleFor) return;
  const shake = Math.min(1, age / .2);
  const offset = reducedMotion ? 0 : Math.sin(shake * Math.PI * 4) * (1 - shake) * 4;
  ctx.save();
  ctx.translate(point.x + offset, point.y);
  ctx.globalAlpha *= Math.min(1, (visibleFor - age) / .15);
  ctx.fillStyle = '#121a2ff5';
  ctx.strokeStyle = statusSpecs[kind].color;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(-9, -9, 18, 18, 5);
  ctx.fill();
  ctx.stroke();
  effects.draw(ctx, blockedIcons[kind], { x: 0, y: 0 });
  ctx.restore();
}

export function drawStatuses(ctx: CanvasRenderingContext2D, art: CombatEffects, point: Point, time: number,
  effects: readonly StatusEffect[], medicSlow = false) {
  if (medicSlow) {
    ctx.save();
    ctx.globalAlpha *= .58;
    art.loop(ctx, 'heal', point, time, .18);
    ctx.restore();
  }
  for (const { kind, level } of effects) {
    const [clip, y, scale] = statusArt[kind];
    art.loop(ctx, clip, { x: point.x, y: point.y + y }, time, scale * (level === 2 ? 1.22 : 1));
  }
}
