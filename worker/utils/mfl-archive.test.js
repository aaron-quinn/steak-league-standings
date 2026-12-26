import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import getDefaults, { leaguesFor } from './get-defaults.js';
import { archivePath, seasonExports } from './mfl-archive.js';

const worker = fileURLToPath(new URL('..', import.meta.url));
const publicFolder = fileURLToPath(new URL('../../public', import.meta.url));

const FIRST_SEASON = 2016;
const currentSeason = Number(getDefaults().season);

// Only asked for the week in progress, so a finished season never needs them
const LIVE_ONLY = [
  '/export?TYPE=projectedScores&L=1&W=1&JSON=1',
  '/export?TYPE=nflSchedule&W=1&JSON=1',
];

test('every MFL export the Worker asks for is on the saved list', () => {
  const saved = new Set(seasonExports(2025, ['1']).map(archivePath));
  const missing = [];
  let found = 0;

  readdirSync(worker, { recursive: true })
    .filter((name) => name.endsWith('.js') && !name.endsWith('.test.js'))
    .filter((name) => !name.endsWith('mfl-archive.js'))
    .forEach((name) => {
      const text = readFileSync(`${worker}/${name}`, 'utf8');
      const urls = [...text.matchAll(/`\/\$\{season\}(\/export\?TYPE=[^`]+)`/g)];
      // Written any other way, this test couldn't check it
      assert.equal(
        urls.length,
        text.split('export?TYPE=').length - 1,
        `${name} builds an MFL address other than as \`/\${season}/export?TYPE=…\``,
      );
      found += urls.length;
      urls.forEach(([, template]) => {
        // Any league or week will do to name the file
        const url = template.replace(/\$\{[^}]*\}/g, '1');
        if (LIVE_ONLY.includes(url) || saved.has(archivePath(`/2025${url}`))) {
          return;
        }
        missing.push(`${name}: ${template}`);
      });
    });

  assert.ok(found > 0);
  assert.deepEqual(
    missing,
    [],
    'Finished seasons would ask MFL for these: add them to seasonExports and run scripts/archive-mfl.mjs, or to LIVE_ONLY here',
  );
});

test('every export of a finished season is saved', () => {
  const missing = [];
  for (let season = FIRST_SEASON; season < currentSeason; season++) {
    const ids = leaguesFor(season).map((league) => league.id);
    seasonExports(season, ids)
      .map(archivePath)
      .filter((path) => !existsSync(publicFolder + path))
      .forEach((path) => missing.push(path));
  }
  assert.deepEqual(missing, [], 'Run scripts/archive-mfl.mjs');
});
