import { minimumRoomPlayers, roomCapacity } from '../../../../../packages/protocol/games.ts';
import { isRoomRole } from '../../../../../packages/protocol/rooms.ts';
import type { Role } from '../../../../../packages/protocol/rooms.ts';
import type { ExplorerKind } from './outpost.ts';
import { readLoadout } from './loadout.ts';
import type { Loadout } from './loadout.ts';

export const startrailStages = ['1-1', '1-2', '1-3', '1-4'] as const;
export const startrailViewport = { width: 480, height: 270 };
export const startrailMaxFps = 60;
export const startrailPixels = { initial: 2, max: 5 } as const;
export type StartrailStage = typeof startrailStages[number];
export type StartrailSettings = { explorer: ExplorerKind; companion: boolean };
export const defaultStartrailSettings: StartrailSettings = { explorer: 'solori', companion: false };
export type StartrailResult = 'cleared' | 'defeated';
export type StartrailMode = 'cruiser' | 'field';
export type StartrailRound = {
  players: Role[]; stage: StartrailStage; mode?: StartrailMode; revision?: number; result?: StartrailResult;
  loadouts?: Loadout[];
};

export function readStartrailSettings(raw: unknown): StartrailSettings | undefined {
  if (!raw || typeof raw !== 'object' || !('explorer' in raw) || !('companion' in raw)
    || (raw.explorer !== 'solori' && raw.explorer !== 'kommi') || typeof raw.companion !== 'boolean') return;
  return { explorer: raw.explorer, companion: raw.companion };
}

export const alternateExplorer = (kind: ExplorerKind): ExplorerKind => kind === 'solori' ? 'kommi' : 'solori';

export function createStartrailRound(players: readonly Role[]): StartrailRound | undefined {
  if (players.length < minimumRoomPlayers('startrail') || players.length > roomCapacity.startrail
      || players[0] !== 'host' || new Set(players).size !== players.length || !players.every(isRoomRole)) return;
  return { players: [...players], stage: startrailStages[0] };
}

export function readStartrailRound(raw: unknown): StartrailRound | undefined {
  if (!raw || typeof raw !== 'object' || !('players' in raw) || !Array.isArray(raw.players)
    || !raw.players.every(isRoomRole) || !('stage' in raw)) return;
  const round = createStartrailRound(raw.players);
  const stage = startrailStages.find(stage => stage === raw.stage);
  const result = 'result' in raw ? raw.result : undefined;
  if (!round || !stage || (result !== undefined && result !== 'defeated' && (result !== 'cleared' || stage !== '1-4'))) return;
  const mode = 'mode' in raw ? raw.mode : undefined;
  const revision = 'revision' in raw ? raw.revision : undefined;
  if (mode !== undefined && mode !== 'cruiser' && mode !== 'field') return;
  if (revision !== undefined && (typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0)) return;
  let loadouts: StartrailRound['loadouts'];
  if ('loadouts' in raw && raw.loadouts !== undefined) {
    if (!Array.isArray(raw.loadouts) || raw.loadouts.length !== round.players.length) return;
    const saved = raw.loadouts.map(readLoadout);
    if (saved.some(kit => kit === undefined)) return;
    loadouts = saved as Loadout[];
  }
  return { ...round, stage, result, mode, revision, loadouts };
}

export function commitStartrailStage(round: StartrailRound, stage: StartrailStage) {
  const index = startrailStages.indexOf(round.stage);
  if (!round.result && startrailStages[index + 1] === stage) return { ...round, stage };
}

export function setStartrailScene(round: StartrailRound, stage: StartrailStage, mode: StartrailMode, loadouts?: Loadout[]) {
  if (round.result || mode === (round.mode ?? 'cruiser') || loadouts && loadouts.length !== round.players.length) return;
  if (mode === 'cruiser' && !commitStartrailStage(round, stage)) return;
  const revision = (round.revision ?? startrailStages.indexOf(round.stage)) + 1;
  const gear: StartrailRound['loadouts'] = loadouts ? loadouts.map(loadout => ({ ...loadout })) : round.loadouts;
  return { ...round, stage, mode, loadouts: gear, revision };
}

export function startrailOutcome(round: StartrailRound, role: Role) {
  return round.result && round.players.includes(role) ? round.result === 'cleared' ? 'win' as const : 'loss' as const : undefined;
}
