// Drives the football routes as the Worker serves them, with MFL stubbed, to
// check that they agree on which week it is.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import getDefaults from '../utils/get-defaults.js';

const { season } = getDefaults();

const { outputFiles } = await build({
  entryPoints: [fileURLToPath(new URL('../routes/index.js', import.meta.url))],
  bundle: true,
  write: false,
  platform: 'node',
  format: 'esm',
  plugins: [
    {
      name: 'cloudflare-stub',
      setup({ onResolve, onLoad }) {
        onResolve({ filter: /^cloudflare:workers$/ }, () => ({
          path: 'workers',
          namespace: 'stub',
        }));
        onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
          contents: 'export const env = {};',
        }));
      },
    },
  ],
});
const folder = mkdtempSync(join(tmpdir(), 'steak-live-week-'));
after(() => rmSync(folder, { recursive: true }));
const bundle = join(folder, 'routes.mjs');
writeFileSync(bundle, outputFiles[0].contents);

const drafted = Object.values(
  JSON.parse(
    readFileSync(new URL('../data/draft/2026.json', import.meta.url), 'utf8'),
  ),
).flatMap((picks) => picks.map((pick) => pick.player));

// Workers' edge cache, always empty
const emptyCache = { match: async () => undefined, put: async () => {} };
globalThis.caches = { default: emptyCache, open: async () => emptyCache };

const team = (id, score) => ({ id, score, players: { player: [] } });
const week = (number, played) => ({
  week: String(number),
  matchup: [
    {
      regularSeason: number <= 14 ? '1' : '0',
      franchise: [
        { id: '0001', result: played ? 'W' : 'T', score: played ? '100' : '' },
        { id: '0002', result: played ? 'L' : 'T', score: played ? '90' : '' },
      ],
    },
  ],
});

// Asks the routes with scores through week `played`, while MFL's live scoring
// serves week `live`. Every call imports a fresh copy, since the Worker keeps
// what it has parsed in memory.
let copies = 0;
async function site({ played, live, resultsDown = false }) {
  const answers = {
    weeklyResults: {
      allWeeklyResults: {
        weeklyResults: Array.from({ length: 18 }, (_, i) =>
          week(i + 1, i < played),
        ),
      },
    },
    liveScoring: live
      ? {
          liveScoring: {
            week: String(live),
            matchup: [{ franchise: [team('0001', '55'), team('0002', '44')] }],
          },
        }
      : { error: { $t: 'No live scoring' } },
    players: { players: { player: [] } },
  };
  globalThis.fetch = async (url) => {
    const params = new URL(url).searchParams;
    const type = params.get('TYPE');
    // Everyone drafted scores 10 a week, 20 so far in the week in progress
    if (type === 'playerScores') {
      const sofar = played * 10 + (live > played ? 20 : 0);
      // MFL answers a week past the last with the last one
      const asked = Math.min(Number(params.get('W')), 18);
      const score =
        params.get('W') === 'YTD' ? sofar : asked <= played ? 10 : 20;
      return Response.json({
        playerScores: {
          playerScore: drafted.map((id) => ({ id, score: String(score) })),
        },
      });
    }
    if (resultsDown && type === 'weeklyResults') {
      return new Response('', { status: 429 });
    }
    return Response.json(answers[type] ?? {});
  };
  const { default: routes } = await import(
    `${pathToFileURL(bundle)}?copy=${++copies}`
  );
  return async (path) => {
    const response = await routes.request(
      `/${path}/${season}`,
      {},
      {},
      { waitUntil() {}, passThroughOnException() {} },
    );
    return { status: response.status, body: await response.json() };
  };
}

const pointsOf = async (ask, id) => (await ask('live-standings')).body[id].points;

test('the week in progress shows, on top of the finished weeks', async () => {
  const ask = await site({ played: 15, live: 16 });
  assert.deepEqual((await ask('week')).body, { week: 16, latestPlayed: 15 });
  const { body } = await ask('live-matchups');
  assert.ok(body.length > 0);
  assert.ok(body.flat().every((entry) => entry.week === 16));
  assert.equal(await pointsOf(ask, 'madison0001'), 15 * 100 + 55);
});

for (const live of [15, 14]) {
  test(`live scores for week ${live} are left out once week 15 is counted`, async () => {
    const ask = await site({ played: 15, live });
    assert.deepEqual((await ask('live-matchups')).body, []);
    assert.equal(await pointsOf(ask, 'madison0001'), 15 * 100);
  });
}

test('the week does not run past the last one of the season', async () => {
  const ask = await site({ played: 18, live: 18 });
  assert.deepEqual((await ask('week')).body, { week: 18, latestPlayed: 18 });
});

for (const [when, played, live] of [
  ['midweek', 15, 16],
  ['once the season is over', 18, 18],
]) {
  test(`draft picks are worth their finished weeks ${when}`, async () => {
    const ask = await site({ played, live });
    const { body } = await ask('draft');
    assert.equal(body.week, played);
    assert.equal(body.leagues[0].picks[0].points, played * 10);
  });
}

test('before the first kickoff it is week 1, with none played', async () => {
  const ask = await site({ played: 0 });
  assert.deepEqual((await ask('week')).body, { week: 1, latestPlayed: 0 });
});

test('when the results cannot be read, the live matchups still show', async (t) => {
  t.mock.method(console, 'error', () => {});
  const ask = await site({ played: 15, live: 16, resultsDown: true });
  assert.notEqual((await ask('week')).status, 200);
  assert.ok((await ask('live-matchups')).body.length > 0);
});
