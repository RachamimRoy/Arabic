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

test('aliases in English and Hebrew map to the canonical grammatical categories',()=>{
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

test('quadriliteral roots keep part of speech, numbered binyan, and root class as separate tags',()=>{
  assert.equal(context.grammar('verb · quadriliteral','2'),'פועל · בניין 2 · מרובעים');
  assert.equal(context.grammar('verb · quadriliteral','5'),'פועל · בניין 5 · מרובעים');
  assert.equal(context.grammar('participle · quadriliteral','2'),'בינוני · בניין 2 · מרובעים');
  assert.equal(context.grammar('noun',''),'שם עצם');
});
test('legacy combined binyan values and cached tags normalize without losing the number',()=>{
  assert.equal(context.grammar('verb','5 מרובע'),'פועל · בניין 5 · מרובעים');
  assert.equal(context.grammar('verb','מרובע'),'פועל · מרובעים');
  assert.deepEqual([...context.metaValues('פועל · בניין 5 מרובע')],['פועל','בניין 5','מרובעים']);
  assert.deepEqual([...context.metaValues('verb · quadriliteral · מרובע · מרובעים')],['פועל','מרובעים']);
});
test('root and binyan filters select the same word independently and exclude ordinary roots',()=>{
  const mixed=context.grammar('verb · quadriliteral','5');
  for(const tag of ['מרובעים','מרובע','quadriliteral','בניין 5','פועל'])
    assert.equal(context.matchesTag(mixed,tag),true,tag);
  assert.equal(context.matchesTag(context.grammar('verb','5'),'מרובעים'),false);
  assert.equal(context.matchesTag(mixed,'בניין 2'),false);
});
test('sheet loading preserves word identity and renders three distinct clickable badges',()=>{
  const normalize=source.match(/function normalizeTransliteration\(value\)\{[\s\S]*?\n\}/)[0];
  const fix=source.match(/^function fixVocabularyItem.*$/m)[0];
  const rows=source.match(/^function rowsToItems.*$/m)[0];
  const html=source.match(/^function metaTagsHtml.*$/m)[0];
  vm.runInContext(normalize+'\n'+fix+'\n'+rows+'\n'+html,context);
  const items=context.rowsToItems([
    ['ID','Arabic','Hebrew','Transliteration','Binyan','Type','Active','Example','Example Hebrew'],
    ['quad_test','تخربط','התבלבל','תחרבט','5','verb · quadriliteral','TRUE','تلخبط','התבלבל']
  ],{sheet:'lesson'});
  assert.equal(items[0].id,'quad_test');
  assert.equal(items[0].w,'تخربط');
  assert.equal(items[0].f,'פועל · בניין 5 · מרובעים');
  const badges=context.metaTagsHtml(items[0].f,items[0]);
  assert.equal((badges.match(/class="meta-tag"/g)||[]).length,3);
  assert.ok(badges.includes('data-tag="מרובעים"'));
  assert.ok(badges.includes('data-tag="בניין 5"'));
});
