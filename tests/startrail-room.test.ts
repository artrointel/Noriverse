import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchSettingsForLanguage } from '../apps/web/src/games/match-settings.ts';
import { commitStartrailStage, createStartrailRound, readStartrailRound, setStartrailScene } from '../apps/web/src/games/startrail/round.ts';
import { mergePilotInput, pilotKeys, readExpeditionFrame, readPilotInput } from '../apps/web/src/games/startrail/coop.ts';
import { blankMatch, lobbyMatch, mockSeatsFor, onlineMatchReport, readMatchSnapshot, roundSeats } from '../apps/web/src/network/room-match.ts';
import { defaultLoadout } from '../apps/web/src/games/startrail/loadout.ts';
import { makeGun } from '../apps/web/src/games/startrail/gear.ts';
import { awardRoomPoints } from '../apps/web/src/network/room-scoring.ts';

test('Startrail accepts two to four real seats, validates its checkpoints, and reports one shared result', () => {
  const game = 'startrail';
  assert.equal(roundSeats(game, [], [], undefined), undefined);
  assert.deepEqual(roundSeats(game, ['guest', 'guest2'], [], undefined), ['host', 'guest', 'guest2']);
  assert.deepEqual(roundSeats(game, ['guest', 'guest2', 'guest3'], [], undefined), ['host', 'guest', 'guest2', 'guest3']);
  assert.equal(createStartrailRound(['host', 'guest', 'guest', 'guest3']), undefined);
  assert.equal(createStartrailRound(['host', 'guest', 'guest2', 'guest3', 'guest4']), undefined);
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

test('cruiser dispatch keeps every loadout and advances the snapshot revision through a replay', () => {
  const room = createStartrailRound(['host', 'guest', 'guest2', 'guest3'])!;
  const scouts = [{ primary: 'axe', sidearm: 'sniper', support: 'armor' },
    { primary: 'orb', sidearm: 'shotgun', support: 'life' },
    { primary: 'eagle', sidearm: 'pulse', support: 'turret' },
    { primary: 'medical', sidearm: 'bounce', support: 'flare' }] as const;
  assert.equal(setStartrailScene(room, '1-3', 'field', [{ ...scouts[0] }, { ...scouts[1] }]), undefined);
  const saved = setStartrailScene(room, '1-3', 'field', scouts.map(kit => ({ ...kit })))!;
  assert.equal(saved.revision, 1);
  assert.deepEqual(readStartrailRound(JSON.parse(JSON.stringify(saved)))?.loadouts, scouts);
  assert.equal(setStartrailScene(saved, '1-2', 'cruiser'), undefined);
  const returned = setStartrailScene(saved, '1-4', 'cruiser')!;
  const replayed = setStartrailScene(returned, '1-1', 'field')!;
  assert.equal(replayed.revision, 3);
  assert.equal(replayed.stage, '1-1');
  assert.deepEqual(replayed.loadouts, scouts);
  assert.equal(readStartrailRound({ ...replayed, loadouts: [scouts[0], { ...scouts[1], support: 'other' }] }), undefined);
});


test('weapon effects in a replicated cruiser or field follow the actual equipped gun', () => {
  const pilot = () => ({
    player: { x: 25, y: 76, aim: 0, kind: 'solori' }, hp: 100, selected: 'primary', actionTime: 1,
    guns: { primary: makeGun('pulse'), sidearm: makeGun('scout') }, loadout: defaultLoadout,
    gear: { selected: 'turret', charge: { turret: 1, drone: 1 } },
  });
  const mount = { seat: 1, slot: 'primary' };
  const point = { x: 25, y: 76 };
  const impact = { ...point, life: .1, duration: .3, scale: 1, clip: 'impact' };
  const casing = { ...point, z: 8, age: .12, angle: .4, kind: 'case' };
  const world = {
    time: 1, crew: [pilot(), pilot()], actors: [], props: [], warnings: [], groundArms: [], bullets: [],
    bolts: [], rings: [], mapStations: [], caches: [], supportFields: [], fieldShots: [], devices: [], flares: [],
    traces: [{ from: point, to: point, life: .1, hit: false, color: '#ffffff', lift: 10, gun: makeGun('pulse'), blocked: false, mount }],
    muzzleLights: [{ point, origin: point, emitter: point, heading: 0, life: .1, duration: .1, strength: .5, color: '255,255,255', mount }],
    impacts: [impact], spentMetal: [casing],
  };
  for (const cruiser of [undefined, true]) {
    const frame = readExpeditionFrame(JSON.parse(JSON.stringify({ stage: '1-1', opacity: 0, cruiser, world })), 2)!;
    const remote = frame.world!;
    assert.equal(remote.traces[0].gun, remote.crew[1].guns.primary);
    assert.equal(remote.muzzleLights[0].gun, remote.crew[1].guns.primary);
    assert.notEqual(remote.traces[0].gun, remote.crew[0].guns.primary);
    assert.deepEqual(remote.impacts, [impact]);
    assert.deepEqual(remote.spentMetal, [casing]);
  }
  assert.equal(readExpeditionFrame({ stage: '1-1', opacity: 0, world: { ...world, impacts: [{ ...impact, clip: 'unknown' }] } }), undefined);
  assert.equal(readExpeditionFrame({ stage: '1-1', opacity: 0, world: { ...world, spentMetal: Array(13).fill(casing) } }), undefined);
  assert.ok(readExpeditionFrame({ stage: '1-1', opacity: 0, world: { ...world, impacts: undefined, spentMetal: undefined } }, 2));
});
