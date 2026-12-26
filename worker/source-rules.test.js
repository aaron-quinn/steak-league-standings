// Mistakes that have shipped before and that no other test would notice,
// looked for in the source itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

// Every source file under a folder of the project, with its comments blanked
// out so that line numbers still match
const sources = (folder, extensions) =>
  readdirSync(`${root}/${folder}`, { recursive: true })
    .filter((name) => extensions.test(name) && !/\.test\.\w+$/.test(name))
    .map((name) => ({
      file: `${folder}/${name}`,
      text: withoutComments(readFileSync(`${root}/${folder}/${name}`, 'utf8')),
    }));

const withoutComments = (text) =>
  text
    .replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, ' '))
    .replace(/(^|\s)\/\/.*$/gm, '$1');

// "file:line" for each place the pattern matches
const places = (files, pattern) =>
  files.flatMap(({ file, text }) =>
    [...text.matchAll(pattern)].map(
      ({ index }) => `${file}:${text.slice(0, index).split('\n').length}`,
    ),
  );

const worker = sources('worker', /\.js$/);

test('only mfl-weeks.js decides how to read an MFL list', () => {
  const others = worker.filter(({ file }) => !file.endsWith('/mfl-weeks.js'));
  assert.deepEqual(
    places(others, /\b(?:const|let|function)\s+asList\b/g),
    [],
    'Import asList from worker/utils/mfl-weeks.js instead',
  );
  // `matchup` straight from MFL is a bare object when there is only one
  assert.deepEqual(
    places(others, /(?<!asList\([\w.?]*)\.matchup\b/g),
    [],
    'Read a week with matchupsOf or teamsOf from worker/utils/mfl-weeks.js, or wrap it in asList()',
  );
});
