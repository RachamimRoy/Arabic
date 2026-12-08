import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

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

function evaluateFunction(name, context) {
  vm.runInNewContext(`${extractFunction(name)}; this.fn = ${name};`, context);
  return context.fn;
}

test('answer field stays above a mobile keyboard using the visible viewport height', () => {
  const input = {};
  const spacer = { style: { height: '' }, scrollIntoView(options) { this.options = options; } };
  const context = {
    window: { innerWidth: 390, innerHeight: 844, visualViewport: { height: 500, offsetTop: 0 } },
    document: { activeElement: input },
    by: id => id === 'word' ? input : spacer,
    requestAnimationFrame: callback => callback(),
  };
  evaluateFunction('keepAnswerInputVisible', context)();

  assert.equal(spacer.style.height, '360px');
  assert.deepEqual({ ...spacer.options }, { behavior: 'smooth', block: 'end' });
});

test('answer visibility adjustment does nothing on desktop or when the field is not focused', () => {
  const input = {};
  const spacer = { style: { height: '' }, scrollIntoView() { assert.fail('should not scroll'); } };
  const context = {
    window: { innerWidth: 900, innerHeight: 844, visualViewport: { height: 500, offsetTop: 0 } },
    document: { activeElement: {} },
    by: id => id === 'word' ? input : spacer,
    requestAnimationFrame: callback => callback(),
  };
  evaluateFunction('keepAnswerInputVisible', context)();
  assert.equal(spacer.style.height, '');
});

test('offline changes stay saved locally and wait for a connection before syncing', () => {
  const statuses = [];
  let scheduled = false;
  let pushed = false;
  const context = {
    cloudSaveTimer: null,
    navigator: { onLine: false },
    clearTimeout() {},
    setTimeout() { scheduled = true; return 1; },
    setCloudStatus(text, error) { statuses.push({ text, error }); },
    pushCloudState() { pushed = true; },
  };
  evaluateFunction('scheduleCloudSave', context)({ progress: { word: { status: 'known' } } });

  assert.equal(scheduled, false);
  assert.equal(pushed, false);
  assert.match(statuses.at(-1).text, /????? ??????/);
  assert.equal(statuses.at(-1).error, true);
});

test('offline startup tells the learner progress is saved on this device', () => {
  assert.ok(appSource.includes('??? ????? ????. ???????? ????? ?????? ???????? ???????? ?????.'));
});

 test('online saves explain that the device copy is safe while cloud sync runs', () => {
  const statuses = [];
  let callback;
  let pushed;
  const context = {
    cloudSaveTimer: null,
    navigator: { onLine: true },
    clearTimeout() {},
    setTimeout(fn) { callback = fn; return 1; },
    setCloudStatus(text, error) { statuses.push({ text, error }); },
    pushCloudState(payload) { pushed = payload; },
  };
  const payload = { progress: { word: { status: 'known' } } };
  evaluateFunction('scheduleCloudSave', context)(payload);
  assert.match(statuses.at(-1).text, /?????.*?????? ????/);
  assert.equal(statuses.at(-1).error, undefined);
  callback();
  assert.equal(pushed, payload);
});

