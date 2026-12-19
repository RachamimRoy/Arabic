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

function learning(context, name) {
  const helpers = ['localDateKey','dateAfter','isReviewDue','chooseMixedWords']
    .filter(helper => helper !== 'localDateKey').map(extractFunction);
  context.today = '2026-12-20';
  context.localDateKey = date => date ? date.toISOString().slice(0,10) : context.today;
  vm.runInNewContext([...helpers, extractFunction(name), 'this.fn = '+name].join('\n'),context);
  return context.fn;
}

test('same-day practice does not count and three dates spaced across the schedule make a word known', () => {
  const context = createContext();
  const apply = learning(context,'applyOutcome');
  const word = {id:'word',m:['hello']};
  const answer = (day, status='correct') => {
    context.today = day;
    context.sessionResults = {};
    apply(word,status,'');
    return context.progress.word;
  };
  assert.equal(answer('2026-12-20').reviewDate,'2026-12-21');
  assert.equal(answer('2026-12-20').successes,1);
  assert.equal(answer('2026-12-21').reviewDate,'2026-12-24');
  assert.equal(answer('2026-12-23').successes,2);
  assert.equal(answer('2026-12-24').status,'known');
  assert.equal(answer('2026-12-24','wrong').reviewDate,'2026-12-25');
  assert.equal(context.progress.word.retryDay,'2026-12-24');
  assert.equal(answer('2026-12-24').successes,0);
  assert.equal(context.progress.word.retryDay,null);
  assert.equal(answer('2026-12-25').successes,1);
});

test('correcting a card uses its progress before the set', () => {
  const context = createContext({progress:{word:{status:'retry',successes:2,reviewDate:'2026-12-20'}}});
  const apply = learning(context,'applyOutcome');
  const word = {id:'word',m:['hello']};
  apply(word,'correct','');
  assert.equal(context.progress.word.status,'known');
  apply(word,'wrong','');
  assert.equal(context.progress.word.successes,0);
  apply(word,'correct','');
  assert.equal(context.progress.word.successes,3);
});

test('a mixed set includes older reviews and same-day misses alongside fresh words', () => {
  const make = (prefix,n) => Array.from({length:n},(_,i)=>({id:prefix+i,m:['word']}));
  const unseen=make('new',12),due=make('due',5),recent=make('miss',4);
  const waiting={id:'waiting',m:['wait']};
  const progress=Object.fromEntries([
    ...due.map(q=>[q.id,{status:'retry',successes:1,reviewDate:'2026-12-19'}]),
    ...recent.map(q=>[q.id,{status:'retry',successes:0,reviewDate:'2026-12-21',retryDay:'2026-12-20'}]),
    ['waiting',{status:'retry',successes:2,reviewDate:'2026-12-23'}],
  ]);
  const context=createContext({progress,items:[...unseen,...due,...recent,waiting]});
  learning(context,'buildSession')();
  const ids=context.order.map(q=>q.id);
  assert.equal(ids.length,10);
  assert.equal(ids.filter(x=>x.startsWith('due')).length,2);
  assert.equal(ids.filter(x=>x.startsWith('miss')).length,2);
  assert.equal(ids.filter(x=>x.startsWith('new')).length,6);
  assert.equal(ids.includes('waiting'),false);
});

test('pending legacy review records remain eligible', () => {
  const word={id:'word',m:['hello']};
  const context=createContext({items:[word],progress:{word:{status:'retry',successes:1,dueSet:10}}});
  learning(context,'buildSession')();
  assert.equal(context.order[0].id,'word');
});
