import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const appSource = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');

function extractFunction(name) {
  const start = appSource.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `function ${name} exists in app.js`);
  const signatureEnd = /\)\s*\{/.exec(appSource.slice(start));
  const bodyStart = signatureEnd ? start + signatureEnd.index + signatureEnd[0].length - 1 : 0;
  assert.ok(bodyStart > 0, `function ${name} has a body`);
  let depth = 0;
  for (let i = bodyStart; i < appSource.length; i++) {
    if (appSource[i] === '{') depth++;
    else if (appSource[i] === '}' && --depth === 0) return appSource.slice(start, i + 1);
  }
  assert.fail(`function ${name} has a closing brace`);
}

function createContext(overrides = {}) {
  let context;
  context = {
    items: [], order: [], progress: {}, sessionResults: {},
    sessionNumber: 0, index: 0, furthestIndex: 0,
    selectedLesson: 'all', sessionLesson: 'all', sessionFilter: 'all',
    sessionStartStats: null, sessionStartKnown: 0,
    shuffleOn: false,
    itemKey: q => q.id || q.w,
    getStats: () => ({ known: 0 }),
    lessonItems(key) { return key === 'all' ? context.items : context.items.filter(q => q.lesson === key); },
    metaValues: value => String(value || '').split('|').map(v => v.trim()).filter(Boolean),
    stateOf(q) { return context.progress[context.itemKey(q)]?.status || 'unseen'; },
    shuffled: values => [...values],
    saveState() {}, showQuiz() {}, draw() {}, alert() {},
    ...overrides,
  };
  return context;
}

function runFunction(context, name) {
  vm.runInNewContext(`${extractFunction(name)}; this.fn = ${name};`, context);
  return context.fn;
}

test('a wrong or skipped answer resets the streak and schedules review for next session', () => {
  const context = createContext({ sessionNumber: 4, progress: { word: { status: 'retry', successes: 2 } } });
  const applyOutcome = runFunction(context, 'applyOutcome');
  const word = { id: 'word', m: ['hello'] };

  applyOutcome(word, 'wrong', 'bye');
  assert.deepEqual({ ...context.progress.word }, { status: 'retry', successes: 0, dueSet: 5, updatedAt: context.progress.word.updatedAt });
  assert.equal(context.sessionResults.word.status, 'wrong');
  assert.equal(context.sessionResults.word.answer, 'bye');
});

test('three correct answers move a review word to known and stop scheduling it', () => {
  const context = createContext({ sessionNumber: 3, progress: { word: { status: 'retry', successes: 1 } } });
  const applyOutcome = runFunction(context, 'applyOutcome');
  const word = { id: 'word', m: ['hello'] };

  applyOutcome(word, 'correct', 'hello');
  assert.equal(context.progress.word.successes, 2);
  assert.equal(context.progress.word.status, 'retry');
  assert.equal(context.progress.word.dueSet, 4);

  applyOutcome(word, 'wrong', '');
  assert.equal(context.progress.word.successes, 0);
  applyOutcome(word, 'correct', '');
  assert.equal(context.progress.word.successes, 2);

  context.sessionNumber = 4;
  context.sessionResults = {};
  applyOutcome(word, 'correct', 'hello');
  assert.equal(context.progress.word.successes, 3);
  assert.equal(context.progress.word.status, 'known');
  assert.equal(context.progress.word.dueSet, null);
});

test('a session includes at most four due review words and fills the rest with unseen words', () => {
  const unseen = Array.from({ length: 12 }, (_, i) => ({ id: `new-${i}`, m: ['new'] }));
  const due = Array.from({ length: 5 }, (_, i) => ({ id: `due-${i}`, m: ['review'] }));
  const notDue = { id: 'not-due', m: ['later'] };
  const progress = Object.fromEntries(due.map((q, i) => [q.id, {
    status: 'retry', successes: i % 3, dueSet: 1,
  }]));
  progress[notDue.id] = { status: 'retry', successes: 0, dueSet: 9 };
  const context = createContext({ items: [...unseen, ...due, notDue], progress });
  runFunction(context, 'buildSession')();

  assert.equal(context.order.length, 10);
  assert.equal(context.order.filter(q => due.some(d => d.id === q.id)).length, 4);
  assert.equal(context.order.filter(q => unseen.some(n => n.id === q.id)).length, 6);
  assert.equal(context.order.some(q => q.id === notDue.id), false);
});

test('a due review word appears in the next all-words session after a correct answer', () => {
  const word = { id: 'word', m: ['hello'] };
  const context = createContext({ items: [word], progress: { word: { status: 'retry', successes: 0, dueSet: 1 } } });
  runFunction(context, 'buildSession')();
  assert.equal(context.order[0].id, 'word');
});

