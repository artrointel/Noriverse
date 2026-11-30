import type { Point } from './outpost.ts';
import type { StatusKind } from './status.ts';
import { applyWeaponTuning } from './weapon-table.ts';
import type { Slot, Weapon } from './loadout.ts';

export { slots, weaponIds } from './loadout.ts';
export type { Slot, Weapon } from './loadout.ts';
export type WeaponSwap = { from: Slot | 'knife'; to: Slot; startedAt: number; reload?: boolean };

export const weapons = applyWeaponTuning();

export function dispersedHeading(heading: number, accuracy: number, random = Math.random) {
  return heading + (random() + random() - 1) * (1 - accuracy) * .46;
}
export type Impact = { damage: number; impulse: number; color: string; status?: StatusKind; chance?: number };
export type BulletSpec = { speed: number; range: number; impact: Impact; expiresClean?: boolean };
export type Bullet = Point & BulletSpec & { heading: number; traveled: number; lift: number };
export type SpentMetal = Point & {
  vx: number; vy: number; z: number; vz: number; angle: number; spin: number; age: number; kind: 'case' | 'slug'; volume: number;
};
export type MagazineSpec = { capacity: number; magazines: number; reload: number };
export type Magazine = {
  ammo: number;
  spare: number;
  reloadAt?: number;
};
export type Gun = Magazine & {
  weapon: Weapon;
  firedAt: number;
  reloadStage: number;
};

export function outOfAmmo(gun: Gun) {
  return weapons[gun.weapon].mode !== 'melee' && gun.ammo === 0 && gun.spare === 0 && gun.reloadAt === undefined;
}

export function refillMagazine(magazine: Magazine, stats: MagazineSpec) {
  magazine.ammo = stats.capacity;
  magazine.spare = Math.max(0, stats.magazines - 1);
  magazine.reloadAt = undefined;
}

export function startReload(magazine: Magazine, stats: MagazineSpec, now: number) {
  if (magazine.reloadAt !== undefined || magazine.spare <= 0 || magazine.ammo === stats.capacity) return false;
  magazine.ammo = 0;
  magazine.spare--;
  magazine.reloadAt = now;
  return true;
}

export function finishReload(magazine: Magazine, stats: MagazineSpec) {
  magazine.ammo = stats.capacity;
  magazine.reloadAt = undefined;
}

export function makeGun(weapon: Weapon): Gun {
  const { capacity, magazines } = weapons[weapon];
  return { weapon, ammo: capacity, spare: Math.max(0, magazines - 1), firedAt: -Infinity, reloadStage: 0 };
}

export const reloadStages = [.17, .54, .81] as const;
export const swapDuration = .3;
export const medical = { heal: 12, slow: .7, slowChance: .55, slowDuration: 1.1, cleanse: .5, aimCone: .62, selfRadius: 16 } as const;
export const knife = {
  cell: [0, 2], reach: 42, arc: .83, windup: .10, duration: .36, recovery: .13 * 1.3, comboWindow: 1,
  damage: 4, impulse: 4, color: '#acffe6',
} as const;

export function knifeSwingDirection(previous: { at: number; direction: 1 | -1 } | undefined, now: number): 1 | -1 {
  return previous && now - previous.at <= knife.comboWindow + 1e-7 ? previous.direction === 1 ? -1 : 1 : 1;
}

