export const slots = ['primary', 'sidearm'] as const;
export type Slot = typeof slots[number];
export const weaponIds = ['pulse', 'eagle', 'scout', 'ak', 'shotgun', 'medical', 'flame', 'sniper', 'orb', 'bounce',
  'grenade', 'frostTrap', 'axe', 'saber'] as const;
export type Weapon = typeof weaponIds[number];
export const supportKinds = ['turret', 'drone', 'flare', 'ammo', 'life', 'armor'] as const;
export type SupportKind = typeof supportKinds[number];

export type Loadout = Record<Slot, Weapon> & { support: SupportKind };
export const defaultLoadout: Loadout = { primary: 'pulse', sidearm: 'scout', support: 'turret' };
export type DeckCommand = { kind: 'weapon'; slot: Slot; id: Weapon } | { kind: 'support'; id: SupportKind };

export function readDeckCommand(value: unknown): DeckCommand | undefined {
  if (!value || typeof value !== 'object') return;
  const { kind, id, slot } = value as { kind?: unknown; id?: unknown; slot?: unknown };
  if (kind === 'weapon' && weaponIds.some(item => item === id) && (slot === 'primary' || slot === 'sidearm'))
    return { kind, id: id as Weapon, slot };
  if (kind === 'support' && supportKinds.some(item => item === id)) return { kind, id: id as SupportKind };
}

export function readLoadout(value: unknown): Loadout | undefined {
  if (!value || typeof value !== 'object') return;
  const raw = value as Partial<Loadout>;
  if (!weaponIds.some(id => id === raw.primary) || !weaponIds.some(id => id === raw.sidearm) ||
      !supportKinds.some(id => id === raw.support)) return;
  return { primary: raw.primary!, sidearm: raw.sidearm!, support: raw.support! };
}
