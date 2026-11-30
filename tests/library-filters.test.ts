import assert from 'node:assert/strict';
import { test } from 'node:test';
import { catalogGameIds, gameIds, supportsPlayerCount } from '../packages/protocol/games.ts';
import { isRoomGame } from '../packages/protocol/rooms.ts';

test('the player-count filter respects solo support and both room limits', () => {
  assert(gameIds.filter(game => supportsPlayerCount(game, 1)).includes('sketch'));
  assert(!supportsPlayerCount('liar', 1));
  assert(!supportsPlayerCount('liar', 2));
  assert(supportsPlayerCount('liar', 3));
  assert.deepEqual(gameIds.filter(game => supportsPlayerCount(game, 4)), ['physics', 'sichuan', 'memory', 'sketch', 'liar', 'slime', 'mole', 'burger', 'startrail']);
  assert(!supportsPlayerCount('sketch', 5));
  assert(!supportsPlayerCount('sketch', 2.5));
});

test('Startrail is offered in the development catalog while retaining its room capacity', () => {
  assert.deepEqual(catalogGameIds(false), gameIds.filter(id => id !== 'startrail'));
  assert.deepEqual(catalogGameIds(true), gameIds);
  assert(supportsPlayerCount('startrail', 1));
  assert(supportsPlayerCount('startrail', 2));
  assert(supportsPlayerCount('startrail', 3));
  assert(supportsPlayerCount('startrail', 4));
  assert(!supportsPlayerCount('startrail', 5));
  assert(isRoomGame('startrail'));
});
