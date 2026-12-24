import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { randomUUID } from 'node:crypto';

const appSource = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');

function extractFunction(name) {
  const start = appSource.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `function ${name} exists in app.js`);
  const bodyStart = appSource.indexOf('){', start) + 1;
  assert.ok(bodyStart > 0, `function ${name} has a body`);
  let depth = 0;
  for (let i = bodyStart; i < appSource.length; i++) {
    if (appSource[i] === '{') depth++;
    else if (appSource[i] === '}' && --depth === 0) return appSource.slice(start, i + 1);
  }
  assert.fail(`function ${name} has a closing brace`);
}

function runFunction(name, context) {
  context.crypto = {randomUUID};
  vm.runInNewContext(`${extractFunction('mergeCompletedSets')}\n${extractFunction(name)}; this.fn = ${name};`, context);
  return context.fn;
}

test('merging progress keeps the latest update for each word from either device', () => {
  const first = {
    savedAt: '2026-12-01T10:00:00.000Z', sessionNumber: 4,
    selectedLesson: 'lesson-one', current: { ids: ['first-device'] },
    progress: {
      a: { status: 'retry', successes: 1, updatedAt: '2026-12-01T10:00:00.000Z' },
      b: { status: 'known', successes: 3, updatedAt: '2026-12-01T10:00:00.000Z' },
      c: { status: 'retry', successes: 0, updatedAt: '2026-12-01T10:00:00.000Z' },
    },
  };
  const second = {
    savedAt: '2026-12-02T10:00:00.000Z', sessionNumber: 2,
    selectedLesson: 'lesson-two', current: { ids: ['second-device'] },
    progress: {
      a: { status: 'known', successes: 3, updatedAt: '2026-12-02T10:00:00.000Z' },
      b: { status: 'retry', successes: 2, updatedAt: '2026-12-03T10:00:00.000Z' },
    },
  };
  const context = {};
  runFunction('mergeWordProgress', context);
  context.mergeWordProgress = context.fn;
  const merge = runFunction('mergeProgressStates', context);
  const result = merge(first, second);

  assert.equal(result.progress.a.status, 'known');
  assert.equal(result.progress.b.status, 'retry');
  assert.equal(result.progress.c, first.progress.c);
  assert.equal(result.sessionNumber, 4);
  assert.equal(result.selectedLesson, 'lesson-two');
  assert.deepEqual([...result.current.ids], ['second-device']);
});

test('word merge keeps the more recent device update', () => {
  const mergeWordProgress = runFunction('mergeWordProgress', {});
  const local = { status: 'retry', successes: 2, updatedAt: '2026-12-01T10:00:00.000Z' };
  const cloud = { status: 'known', successes: 3, updatedAt: '2026-12-02T10:00:00.000Z' };

  assert.equal(mergeWordProgress(local, cloud), cloud);
  assert.equal(mergeWordProgress(cloud, local), cloud);
});

test('restoring progress drops missing vocabulary IDs and clamps the saved position', () => {
  const context = {
    items: [{ id: 'word-a' }, { id: 'word-b' }],
    itemKey: q => q.id || q.w,
    sessionNumber: 0, progress: {}, shuffleOn: true, autoPlayOn: true,
    practiceDirection: 'ar-he', selectedLesson: 'all', sessionLesson: 'all',
    sessionFilter: 'all', sessionStartKnown: 0, sessionStartStats: null,
    order: [], index: 0, furthestIndex: 0, sessionResults: {},
  };
  const applySavedState = runFunction('applySavedState', context);

  applySavedState({
    sessionNumber: 7,
    progress: { 'word-a': { status: 'retry', successes: 1 } },
    shuffleOn: false,
    autoPlayOn: false,
    practiceDirection: 'he-ar',
    selectedLesson: 'lesson-two',
    current: {
      ids: ['word-a', 'deleted-word', 'word-b'],
      index: 9,
      furthestIndex: 9,
      results: { 'word-a': { status: 'correct' } },
    },
  });

  assert.equal(context.sessionNumber, 7);
  assert.equal(context.progress['word-a'].successes, 1);
  assert.deepEqual(context.order.map(q => q.id), ['word-a', 'word-b']);
  assert.equal(context.index, 1);
  assert.equal(context.furthestIndex, 1);
  assert.equal(context.autoPlayOn, false);

  assert.equal(context.selectedLesson, 'lesson-two');
});

