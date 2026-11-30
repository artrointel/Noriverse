import type { StatusKind } from './status.ts';
import type { SupportKind } from './support.ts';

export type GameLanguage = 'ko' | 'en';
export type SceneMessage = readonly [ko: string, en: string];
export const sceneText = { ko: (ko: string, _en: string) => ko, en: (_ko: string, en: string) => en };

export const supportNamesEn = { turret: 'Turret', drone: 'Drone', flare: 'Flare', ammo: 'Ammo Cache', life: 'Life Support', armor: 'Armor' } satisfies Record<SupportKind, string>;
export const statusNamesEn = {
  ignition: 'Burn', freeze: 'Frost', stun: 'Stun', poison: 'Poison', shock: 'Shock',
} satisfies Record<StatusKind, string>;
