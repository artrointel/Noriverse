import { isRoomRole } from '../../../../../packages/protocol/rooms.ts';
import type { Role } from '../../../../../packages/protocol/rooms.ts';
import type { ExplorerKind } from './outpost.ts';

export const startrailStages = ['1-1', '1-2', '1-3', '1-4'] as const;
export const startrailViewport = { width: 480, height: 270 };
export const startrailMaxFps = 60;
export const startrailPixels = { initial: 2, max: 5 } as const;
export type StartrailStage = typeof startrailStages[number];
export type StartrailSettings = { explorer: ExplorerKind; companion: boolean };
export const defaultStartrailSettings: StartrailSettings = { explorer: 'solori', companion: false };
export type StartrailResult = 'cleared' | 'defeated';
export type StartrailRound = { players: [Role, Role]; stage: StartrailStage; result?: StartrailResult };

export function readStartrailSettings(raw: unknown): StartrailSettings | undefined {
  if (!raw || typeof raw !== 'object' || !('explorer' in raw) || !('companion' in raw)
    || (raw.explorer !== 'solori' && raw.explorer !== 'kommi') || typeof raw.companion !== 'boolean') return;
  return { explorer: raw.explorer, companion: raw.companion };
}

export const alternateExplorer = (kind: ExplorerKind): ExplorerKind => kind === 'solori' ? 'kommi' : 'solori';

export function createStartrailRound(players: readonly Role[]): StartrailRound | undefined {
  if (players.length !== 2 || players[0] !== 'host' || players[1] === 'host') return;
  return { players: ['host', players[1]], stage: startrailStages[0] };
}

export function readStartrailRound(raw: unknown): StartrailRound | undefined {
  if (!raw || typeof raw !== 'object' || !('players' in raw) || !Array.isArray(raw.players)
    || !raw.players.every(isRoomRole) || !('stage' in raw)) return;
  const round = createStartrailRound(raw.players);
  const stage = startrailStages.find(stage => stage === raw.stage);
  const result = 'result' in raw ? raw.result : undefined;
  if (!round || !stage || (result !== undefined && result !== 'defeated' && (result !== 'cleared' || stage !== '1-4'))) return;
  return { ...round, stage, result };
}

export function commitStartrailStage(round: StartrailRound, stage: StartrailStage) {
  const index = startrailStages.indexOf(round.stage);
  if (!round.result && startrailStages[index + 1] === stage) return { ...round, stage };
}

export function startrailOutcome(round: StartrailRound, role: Role) {
  return round.result && round.players.includes(role) ? round.result === 'cleared' ? 'win' as const : 'loss' as const : undefined;
}
