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

// The text from an opening bracket to the one that closes it
function bracketed(text, start) {
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    if ('([{'.includes(text[i])) depth++;
    if (')]}'.includes(text[i]) && --depth === 0) return text.slice(start, i + 1);
  }
  return text.slice(start);
}

test('no route reads the query string, which the API cache ignores', () => {
  assert.deepEqual(
    places(worker, /\breq\.quer(?:y|ies)\b|\.searchParams\.get/g),
    [],
    'Every value would get the first one cached. Put it in the path, as /games/:year/:day does',
  );
});

test('every request to another site has a time limit', () => {
  const unlimited = worker.flatMap(({ file, text }) =>
    [...text.matchAll(/(?<!ASSETS\.)\bfetch(?:er)?(\()/gd)]
      .filter(({ indices }) => {
        const call = bracketed(text, indices[1][0]);
        return !/\bsignal\s*:/.test(call);
      })
      .map(({ index }) => `${file}:${text.slice(0, index).split('\n').length}`),
  );
  assert.deepEqual(
    unlimited,
    [],
    'Use worker/api/fetch-json.js, or pass signal: AbortSignal.timeout(…)',
  );
});

test('dates are formatted with one shared formatter per file', () => {
  // Making a formatter for each date used most of the free plan's 10 ms of CPU
  assert.deepEqual(
    places(worker, /\.toLocale(?:Date|Time)?String\b/g),
    [],
    'This makes a formatter on every call. Use a top-level Intl.DateTimeFormat',
  );
  assert.deepEqual(
    places(worker, /^(?!(?:export )?const ).*\bnew Intl\./gm),
    [],
    'Make the formatter once, at the top level of the file',
  );
});

test('a strip that scrolls sideways says what it does up and down', () => {
  const styles = sources('src', /\.css$/).flatMap(({ file, text }) =>
    [...text.matchAll(/\{[^{}]*\boverflow-x:\s*(?:auto|scroll)[^{}]*\}/g)]
      .filter(([rule]) => !/\boverflow-y:/.test(rule))
      .map(({ index }) => `${file}:${text.slice(0, index).split('\n').length}`),
  );
  const classes = sources('src', /\.tsx?$/).flatMap(({ file, text }) =>
    [...text.matchAll(/(["'`])(?:(?!\1).)*\1/g)]
      .filter(
        ([names]) =>
          /\boverflow-x-(?:auto|scroll)\b/.test(names) &&
          !/\boverflow-y-/.test(names),
      )
      .map(({ index }) => `${file}:${text.slice(0, index).split('\n').length}`),
  );
  assert.deepEqual(
    [...styles, ...classes],
    [],
    'Left out, overflow-y becomes auto, so it also scrolls by any pixel that pokes out. Set it to hidden',
  );
});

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
