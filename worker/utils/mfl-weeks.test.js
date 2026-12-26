import test from 'node:test';
import assert from 'node:assert/strict';
import {
  byesOf,
  hasBeenPlayed,
  latestPlayedWeek,
  matchupsOf,
  teamsOf,
} from './mfl-weeks.js';

const ids = (teams) => teams.map((team) => team.id);
const game = (...teams) => ({
  franchise: teams.map(([id, score]) => ({ id, score })),
});

test('a team in two games in one week is listed once', () => {
  const week = {
    matchup: [
      game(['0001', '90'], ['0002', '80']),
      game(['0001', '90'], ['0003', '70']),
    ],
    franchise: [{ id: '0004', score: '60' }],
  };
  assert.deepEqual(ids(teamsOf(week)), ['0001', '0002', '0003', '0004']);
  assert.equal(matchupsOf(week).length, 2);
});

test('a lone matchup, team or bye arrives without a list', () => {
  const week = {
    matchup: { regularSeason: '1', franchise: { id: '0001', score: '90' } },
    franchise: { id: '0002', score: '80' },
  };
  assert.deepEqual(matchupsOf(week), [
    { regularSeason: '1', franchise: [{ id: '0001', score: '90' }] },
  ]);
  assert.deepEqual(ids(byesOf(week)), ['0002']);
  assert.deepEqual(ids(teamsOf(week)), ['0001', '0002']);
});

test('a week with no teams has none', () => {
  assert.deepEqual(teamsOf({ week: '18' }), []);
  assert.equal(hasBeenPlayed({ week: '18' }), false);
});

test('a score of zero counts as played, an empty or missing one does not', () => {
  assert.equal(hasBeenPlayed({ franchise: { id: '0001', score: '0' } }), true);
  assert.equal(hasBeenPlayed({ franchise: { id: '0001', score: '' } }), false);
  assert.equal(hasBeenPlayed({ franchise: { id: '0001' } }), false);
});

test('the latest played week is the last with scores, not the last listed', () => {
  const season = Array.from({ length: 18 }, (_, i) => ({
    week: String(i + 1),
    matchup: [
      i < 15
        ? game(['0001', '90'], ['0002', '80'])
        : game(['0001', ''], ['0002', undefined]),
    ],
  }));
  assert.equal(latestPlayedWeek(season), 15);
});

test('no week has been played before the season starts', () => {
  assert.equal(latestPlayedWeek([]), 0);
  assert.equal(
    latestPlayedWeek([{ week: '1', matchup: game(['0001'], ['0002']) }]),
    0,
  );
});
