import type { Frame } from './render.ts';
import type { StartrailStage } from './round.ts';
import { startrailStages } from './round.ts';
import type { Point } from './outpost.ts';
import type { SceneMessage } from './labels.ts';

export const pilotKeys = { primary: 1, sidearm: 2, reload: 4, interact: 8, roll: 16, knife: 32, light: 64,
  support: 128, turret: 256, drone: 512, flare: 1024 } as const;
const keyMask = 2047;

export type PilotInput = { x: -1 | 0 | 1; y: -1 | 0 | 1; aim: Point; held: number; pressed: number };
const axis = (n: unknown): n is -1 | 0 | 1 => n === -1 || n === 0 || n === 1;
const keys = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 && n <= keyMask;

export function readPilotInput(raw: unknown): PilotInput | undefined {
  if (!raw || typeof raw !== 'object') return;
  const { x, y, held, pressed, aim } = raw as Partial<PilotInput>;
  if (!axis(x) || !axis(y) || !keys(held) || !keys(pressed) || !aim || typeof aim !== 'object'
    || !Number.isFinite(aim.x) || !Number.isFinite(aim.y) || Math.abs(aim.x) > 4096 || Math.abs(aim.y) > 4096) return;
  return { x, y, held, pressed, aim: { x: aim.x, y: aim.y } };
}

type PilotFields = 'player' | 'hp' | 'selected' | 'guns' | 'reload' | 'flashlightOn' | 'actionTime'
  | 'roll' | 'walkFrame' | 'knifeEquipped' | 'swapping' | 'slash' | 'showHealth' | 'selection' | 'medicalBeam';
export type PilotFrame = Pick<Frame, PilotFields>;
export type VisualGear = Pick<Frame['support'], 'selected' | 'stock' | 'turretAmmo' | 'turret' | 'drone' | 'flares'> & {
  charge: { turret: number; drone: number };
};
export type ExpeditionWorld = Pick<Frame, 'props' | 'actors' | 'resident' | 'warnings' | 'phase' | 'charge' | 'gateTravel'
  | 'time' | 'missionTime' | 'missionKills' | 'groundArms' | 'traces' | 'bullets' | 'bolts' | 'rings' | 'muzzleLights'> & {
  mapStations: number[]; caches: number[]; gear: VisualGear; host: PilotFrame; guest: PilotFrame; noticeCopy?: SceneMessage;
};
export type ExpeditionFrame = { stage: StartrailStage; opacity: number; comic?: number; world?: ExpeditionWorld };
export type CoopSceneLink = {
  host: boolean; stage: () => StartrailStage; finished: () => boolean; linked: () => boolean;
  receiveInput: () => PilotInput | undefined; receiveFrame: () => ExpeditionFrame | undefined;
  sendInput: (value: PilotInput) => boolean; sendFrame: (value: ExpeditionFrame) => void;
  checkpoint: (stage: StartrailStage) => boolean;
};

export function readExpeditionFrame(value: unknown): ExpeditionFrame | undefined {
  if (!value || typeof value !== 'object') return;
  const raw = value as Partial<ExpeditionFrame>;
  if (!startrailStages.some(stage => stage === raw.stage) || typeof raw.opacity !== 'number'
    || !Number.isFinite(raw.opacity) || raw.opacity < 0 || raw.opacity > 1) return;
  if (raw.comic !== undefined) {
    if (!Number.isInteger(raw.comic) || raw.comic < 0 || raw.comic > 3 || raw.world !== undefined) return;
  } else {
    const world = raw.world;
    if (!world || typeof world !== 'object' || !world.host?.player || !world.guest?.player
      || !world.host.guns || !world.guest.guns || !world.gear?.charge || !Array.isArray(world.gear.flares)
      || !Number.isFinite(world.time)) return;
    if (world.noticeCopy !== undefined && (!Array.isArray(world.noticeCopy) || world.noticeCopy.length !== 2
      || !world.noticeCopy.every(line => typeof line === 'string' && line.length <= 140))) return;
    for (const key of ['actors', 'props', 'warnings', 'groundArms', 'traces', 'bullets', 'bolts', 'rings', 'muzzleLights', 'mapStations', 'caches'] as const) {
      if (!Array.isArray(world[key]) || world[key].length > 160) return;
    }
  }
  return raw as ExpeditionFrame;
}

export function mergePilotInput(previous: PilotInput | undefined, next: PilotInput) {
  return { ...next, pressed: next.pressed | (previous?.pressed ?? 0) };
}
