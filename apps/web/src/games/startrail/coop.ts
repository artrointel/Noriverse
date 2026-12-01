import { roomCapacity } from '../../../../../packages/protocol/games.ts';
import type { Role } from '../../../../../packages/protocol/rooms.ts';
import type { Frame } from './render.ts';
import type { StartrailMode, StartrailStage } from './round.ts';
import { startrailStages } from './round.ts';
import type { Point } from './outpost.ts';
import { readDeckCommand, readLoadout, slots, supportKinds, weaponIds } from './loadout.ts';
import type { DeckCommand, Loadout, Slot } from './loadout.ts';
import type { SceneMessage } from './labels.ts';

export const pilotKeys = { primary: 1, sidearm: 2, reload: 4, interact: 8, roll: 16, knife: 32, light: 64,
  support: 128, turret: 256, drone: 512, flare: 1024 } as const;
const keyMask = 2047;

export type PilotInput = { x: -1 | 0 | 1; y: -1 | 0 | 1; aim: Point; held: number; pressed: number; deck?: DeckCommand };
const axis = (n: unknown): n is -1 | 0 | 1 => n === -1 || n === 0 || n === 1;
const keys = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 && n <= keyMask;

export function readPilotInput(raw: unknown): PilotInput | undefined {
  if (!raw || typeof raw !== 'object') return;
  const { x, y, held, pressed, aim } = raw as Partial<PilotInput>;
  if (!axis(x) || !axis(y) || !keys(held) || !keys(pressed) || !aim || typeof aim !== 'object'
    || !Number.isFinite(aim.x) || !Number.isFinite(aim.y) || Math.abs(aim.x) > 4096 || Math.abs(aim.y) > 4096) return;
  const deck = readDeckCommand((raw as Partial<PilotInput>).deck);
  return { x, y, held, pressed, aim: { x: aim.x, y: aim.y }, ...(deck ? { deck } : {}) };
}

type PilotFields = 'player' | 'hp' | 'selected' | 'guns' | 'reload' | 'flashlightOn' | 'actionTime'
  | 'roll' | 'walkFrame' | 'knifeEquipped' | 'swapping' | 'slash' | 'showHealth' | 'selection' | 'medicalBeam';
export type PilotFrame = Pick<Frame, PilotFields>;
export type VisualGear = Pick<Frame['support'], 'selected' | 'stock' | 'turretAmmo'> & {
  charge: { turret: number; drone: number };
};
export type CrewFrame = PilotFrame & { gear: VisualGear; loadout: Loadout };
export type WeaponMount = { seat: number; slot: Slot };
type Mounted<T> = T & { mount?: WeaponMount };
export type ExpeditionWorld = Pick<Frame, 'props' | 'actors' | 'resident' | 'warnings' | 'phase' | 'charge' | 'gateTravel'
  | 'time' | 'missionTime' | 'missionKills' | 'groundArms' | 'bullets' | 'bolts' | 'rings'
  | 'supportFields' | 'fieldShots' | 'devices' | 'flares'> & Partial<Pick<Frame, 'impacts' | 'spentMetal'>> & {
  mapStations: number[]; caches: number[]; crew: CrewFrame[]; noticeCopy?: SceneMessage;
  traces: Mounted<Frame['traces'][number]>[];
  muzzleLights: Mounted<Frame['muzzleLights'][number]>[];
};
export type ExpeditionFrame = { stage: StartrailStage; opacity: number; revision?: number; comic?: number; world?: ExpeditionWorld; cruiser?: true };
export type CoopSceneLink = {
  host: boolean; role: Role; players: readonly Role[];
  stage: () => StartrailStage; mode: () => StartrailMode; loadouts: () => Loadout[] | undefined; finished: () => boolean; linked: () => boolean;
  receiveInput: (role: Role) => PilotInput | undefined; receiveFrame: () => ExpeditionFrame | undefined;
  sendInput: (value: PilotInput) => boolean; sendFrame: (value: ExpeditionFrame) => void;
  checkpoint: (stage: StartrailStage, mode: StartrailMode, loadouts: Loadout[]) => boolean;
};

export function readExpeditionFrame(value: unknown, size?: number): ExpeditionFrame | undefined {
  if (!value || typeof value !== 'object') return;
  const raw = value as Partial<ExpeditionFrame>;
  if (!startrailStages.some(stage => stage === raw.stage) || typeof raw.opacity !== 'number'
    || !Number.isFinite(raw.opacity) || raw.opacity < 0 || raw.opacity > 1) return;
  if (raw.revision !== undefined && (!Number.isSafeInteger(raw.revision) || raw.revision < 0)) return;
  if (raw.cruiser !== undefined && raw.cruiser !== true) return;
  if (raw.comic !== undefined) {
    if (!Number.isInteger(raw.comic) || raw.comic < 0 || raw.comic > 3 || raw.world !== undefined || raw.cruiser) return;
  } else {
    const world = raw.world;
    if (!world || typeof world !== 'object' || !Number.isFinite(world.time) || !Array.isArray(world.crew) ||
        world.crew.length < 2 || world.crew.length > roomCapacity.startrail || size !== undefined && world.crew.length !== size) return;
    for (const pilot of world.crew) {
      if (!pilot?.player || !Number.isFinite(pilot.player.x) || !Number.isFinite(pilot.player.y) ||
          !Number.isFinite(pilot.player.aim) || !Number.isFinite(pilot.hp) || !Number.isFinite(pilot.actionTime) ||
          (pilot.player.kind !== 'solori' && pilot.player.kind !== 'kommi') || !slots.includes(pilot.selected) ||
          !pilot.guns || !slots.every(slot => weaponIds.includes(pilot.guns[slot]?.weapon)) ||
          !pilot.gear?.charge || !supportKinds.includes(pilot.gear.selected) || !readLoadout(pilot.loadout)) return;
    }
    if (world.noticeCopy !== undefined && (!Array.isArray(world.noticeCopy) || world.noticeCopy.length !== 2
      || !world.noticeCopy.every(line => typeof line === 'string' && line.length <= 140))) return;
    for (const key of ['actors', 'props', 'warnings', 'groundArms', 'traces', 'bullets', 'bolts', 'rings', 'muzzleLights', 'mapStations', 'caches', 'supportFields', 'fieldShots', 'devices', 'flares'] as const) {
      if (!Array.isArray(world[key]) || world[key].length > 160) return;
    }
    const { impacts, spentMetal } = world;
    if (impacts !== undefined && (!Array.isArray(impacts) || impacts.length > 12 || impacts.some(effect =>
      !effect || ![effect.x, effect.y, effect.life, effect.duration, effect.scale].every(Number.isFinite)
      || effect.life <= 0 || effect.life > effect.duration || effect.duration > .5 || effect.scale <= 0 || effect.scale > 1.3
      || (effect.clip !== 'energy' && effect.clip !== 'impact' && effect.clip !== 'ricochet')))) return;
    if (spentMetal !== undefined && (!Array.isArray(spentMetal) || spentMetal.length > 12 || spentMetal.some(piece =>
      !piece || ![piece.x, piece.y, piece.z, piece.age, piece.angle].every(Number.isFinite)
      || piece.age < 0 || piece.age >= 2.4 || (piece.kind !== 'case' && piece.kind !== 'slug')))) return;
    const mountedGun = (mount?: WeaponMount) => mount && Number.isSafeInteger(mount.seat) && slots.includes(mount.slot) ?
      world.crew[mount.seat]?.guns[mount.slot] : undefined;
    // JSON transport breaks object identity. Resolve the emitting gun before drawing a flash or beam.
    const traces = world.traces.map(trace => ({ ...trace, gun: mountedGun(trace?.mount) ?? trace?.gun }));
    if (traces.some(trace => !weaponIds.includes(trace.gun?.weapon))) return;
    const muzzleLights = world.muzzleLights.map(light => ({ ...light, gun: mountedGun(light?.mount) }));
    return { ...raw, world: { ...world, traces, muzzleLights } } as ExpeditionFrame;
  }
  return raw as ExpeditionFrame;
}

export function mergePilotInput(previous: PilotInput | undefined, next: PilotInput) {
  return { ...next, pressed: next.pressed | (previous?.pressed ?? 0), ...((next.deck ?? previous?.deck) ? { deck: next.deck ?? previous?.deck } : {}) };
}
