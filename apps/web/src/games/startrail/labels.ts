import type { Weapon } from './gear.ts';
import type { StatusKind } from './status.ts';
import type { SupportKind } from './support.ts';

export type GameLanguage = 'ko' | 'en';
export type SceneMessage = readonly [ko: string, en: string];
export const sceneText = { ko: (ko: string, _en: string) => ko, en: (_ko: string, en: string) => en };

export const weaponNamesEn = {
  pulse: 'Pulse Carbine', eagle: 'Desert Eagle', scout: 'Scout Pistol', ak: 'AK Rifle',
  shotgun: 'Shotgun', medical: 'Med Beam',
} satisfies Record<Weapon, string>;
export const supportNamesEn = { turret: 'Turret', drone: 'Drone', flare: 'Flare' } satisfies Record<SupportKind, string>;
export const statusNamesEn = {
  ignition: 'Burn', freeze: 'Frost', stun: 'Stun', poison: 'Poison', shock: 'Shock',
} satisfies Record<StatusKind, string>;
