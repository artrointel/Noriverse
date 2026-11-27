import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchSettingsForLanguage } from '../apps/web/src/games/match-settings.ts';
import { commitStartrailStage, createStartrailRound } from '../apps/web/src/games/startrail/round.ts';
import { mergePilotInput, pilotKeys, readExpeditionFrame, readPilotInput } from '../apps/web/src/games/startrail/coop.ts';
import { blankMatch, lobbyMatch, mockSeatsFor, onlineMatchReport, readMatchSnapshot, roundSeats } from '../apps/web/src/network/room-match.ts';
import { awardRoomPoints } from '../apps/web/src/network/room-scoring.ts';

test('Startrail starts with exactly two real seats, validates its checkpoints, and reports one shared result', () => {
  const game = 'startrail';
  assert.equal(roundSeats(game, [], [], undefined), undefined);
  assert.equal(roundSeats(game, ['guest', 'guest2'], [], undefined), undefined);
  assert.deepEqual(mockSeatsFor(game, [], 1), []);
  const login = matchSettingsForLanguage('ko');
  const lobby = lobbyMatch(game, { ...login, startrail: { explorer: 'kommi', companion: true } });
  assert.deepEqual(lobby.startrailConfig, { explorer: 'kommi', companion: false });
  const initial = createStartrailRound(roundSeats(game, ['guest'], [], undefined)!)!;
  const live = { ...lobby, startedAt: 1_000, beginsAt: 4_000, startrail: initial };
  const received = readMatchSnapshot({ type: 'snapshot', ...live }, blankMatch, 4_010)!;
  assert.equal(received.startrail?.stage, '1-1');
  assert.equal(commitStartrailStage(initial, '1-3'), undefined);
  assert.equal(readMatchSnapshot({ type: 'snapshot', ...live, finishedAt: 5_000,
    startrail: { ...initial, result: 'cleared' } }, received, 5_000), undefined);
  const moved = commitStartrailStage(initial, '1-2')!;
  const active = readMatchSnapshot({ type: 'snapshot', ...live, startrail: moved }, received, 6_000)!;
  assert.equal(active.startrail?.stage, '1-2');
  assert.equal(readMatchSnapshot({ type: 'snapshot', ...live }, active, 6_000), undefined);
  const loss = readMatchSnapshot({ type: 'snapshot', ...live, finishedAt: 8_000,
    startrail: { ...moved, result: 'defeated' } }, active, 8_000)!;
  for (const role of ['host', 'guest'] as const) {
    assert.equal(onlineMatchReport(loss, role)?.outcome, 'loss');
    assert.equal(awardRoomPoints(loss, role, 'loss').points, 18);
  }
  assert.equal(onlineMatchReport(loss, 'guest2'), undefined);
  const win = readMatchSnapshot({ type: 'snapshot', ...live, finishedAt: 20_000,
    startrail: { ...moved, stage: '1-4', result: 'cleared' } }, active, 20_010)!;
  assert.equal(onlineMatchReport(win, 'host')?.outcome, 'win');
  assert.equal(onlineMatchReport(win, 'guest')?.outcome, 'win');
});

test('co-op input carries short presses forward without allowing invalid movement or aim', () => {
  const down = readPilotInput({ x: 1, y: -1, aim: { x: 868, y: 388 }, held: pilotKeys.primary, pressed: pilotKeys.primary })!;
  const up = readPilotInput({ ...down, held: 0, pressed: pilotKeys.reload })!;
  assert.deepEqual(mergePilotInput(down, up), { ...up, pressed: pilotKeys.primary | pilotKeys.reload });
  assert.equal(readPilotInput({ ...down, x: 2 }), undefined);
  assert.equal(readPilotInput({ ...down, aim: { x: NaN, y: 0 } }), undefined);
  assert.equal(readPilotInput({ ...down, pressed: 2048 }), undefined);
  assert(readExpeditionFrame({ stage: '1-2', opacity: .5, comic: 2 }));
  assert.equal(readExpeditionFrame({ stage: '1-5', opacity: .5, comic: 2 }), undefined);
  assert.equal(readExpeditionFrame({ stage: '1-2', opacity: .5, comic: 4 }), undefined);
  assert.equal(readExpeditionFrame({ stage: '1-2', opacity: .5, world: {} }), undefined);
});
