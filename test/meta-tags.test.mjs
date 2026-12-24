import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
const context={};
vm.createContext(context);
const types=source.slice(source.indexOf('const typeLabels ='),source.indexOf('function wordLevelHtml'));
const grammar=source.match(/function grammar\(type,binyan\) \{[\s\S]*?\n\}/)[0];
vm.runInContext(types+'\n'+grammar,context);

test('aliases in English and Hebrew map to the same seven categories',()=>{
  const groups={
    'פועל':['verb','imperative','imperfect','verb imperfect','imperfective'],
    'שם עצם':['noun','proper noun','masdar','מצדר'],
    'שם תואר':['adj','adjective','תואר'],
    'תואר הפועל':['adv','adverb'],
    'ביטוי':['expression','phrase','צירוף'],
    'בינוני':['participle','active participle','passive_participle'],
    'מילות תפקוד':['prep','preposition','particle','quantifier','מילת יחס','מילת כמות']
  };
  for(const [category,aliases] of Object.entries(groups))
    for(const value of aliases)
      assert.deepEqual([...context.metaValues(value)],[category],value);
});
test('compound categories split, deduplicate, and survive cached-data normalization',()=>{
  const values=[
    ['noun/adj',['שם עצם','שם תואר']],
    ['שם עצם / תואר הפועל',['שם עצם','תואר הפועל']],
    ['prep/adj',['מילות תפקוד','שם תואר']],
    ['noun · noun · בניין 2',['שם עצם','בניין 2']]
  ];
  for(const [value,expected] of values){
    const result=[...context.metaValues(value)];
    assert.deepEqual(result,expected);
    assert.deepEqual([...context.metaValues(result.join(' · '))],expected);
  }
});
test('grammar retains binyan tags without exposing unknown English labels',()=>{
  assert.equal(context.grammar('imperative','2'),'פועל · בניין 2');
  assert.equal(context.grammar('masdar','5'),'שם עצם · בניין 5');
  assert.equal(context.grammar('active participle',''),'בינוני');
  assert.deepEqual([...context.metaValues('unknown label')],[]);
});
