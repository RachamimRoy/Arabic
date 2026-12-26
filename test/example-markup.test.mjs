import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
const context=vm.createContext({});
const escape=source.match(/^function escapeHtml\(.*$/m)[0];
const helpers=source.slice(source.indexOf('function stripExampleMarkers('),source.indexOf('\nfunction renderSessionProgress('));
vm.runInContext(escape+'\n'+helpers,context);
test('Arabic inflections highlight only marked text, with no guessed fallback',()=>{
 assert.equal(context.highlightWord({w:'اِسْتَحْمَل',s:'شي ما *بستحمله* العقل البشري'}),'شي ما <span class="target">بستحمله</span> العقل البشري');
 assert.equal(context.highlightWord({w:'احتاج',s:'احتاج وقت أكتر'}),'احتاج وقت أكتر');
});
test('Hebrew phrases and multiple spans preserve remaining text',()=>{
 assert.equal(context.highlightHebrew({t:'*מאז ש*למדתי *אני* מתרגל'}),'<span class="target">מאז ש</span>למדתי <span class="target">אני</span> מתרגל');
 assert.equal(context.renderMarkedExample('*היה צריך* עוד זמן'),'<span class="target">היה צריך</span> עוד זמן');
});
test('all HTML stays escaped, including inside marked text',()=>{
 assert.equal(context.renderMarkedExample('<img src=x> *<script>x</script>*'),'&lt;img src=x&gt; <span class="target">&lt;script&gt;x&lt;/script&gt;</span>');
});
test('malformed, empty and double markers create no misleading highlight or audible stars',()=>{
 for(const s of ['מילה *חסרה','מילה **כפולה**','* *','*מילה\nנוספת*']) {
  assert.equal(context.exampleMarkupStatus(s).valid,false);
  assert.ok(!context.renderMarkedExample(s).includes('class="target"'));
  assert.ok(!context.stripExampleMarkers(s).includes('*'));
 }
 assert.equal(context.renderMarkedExample(''),'');
});
test('worker strips markers before constructing audio input',()=>{
 const worker=fs.readFileSync(new URL('../api-worker.js',import.meta.url),'utf8');
 const clean=worker.match(/function clean\([^]*?\n\}/)[0];
 const strip=worker.match(/function stripExampleMarkers\([^]*?\n\}/)[0];
 const row=worker.match(/function sheetRowById\([^]*?\n\}/)[0];
 const c=vm.createContext({});vm.runInContext(clean+'\n'+strip+'\n'+row,c);
 const r=c.sheetRowById([['ID','Arabic','Active','Example'],['x','احتاج','TRUE','*بستحمله* بصعوبة']], 'x');
 assert.equal(r.sentence,'بستحمله بصعوبة');assert.equal(r.word,'احتاج');
 assert.equal(c.stripExampleMarkers('*missing'),'missing');
});
