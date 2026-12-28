import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
function extract(name){const start=source.indexOf('function '+name+'('),signature=/\)\s*\{/.exec(source.slice(start));let depth=0;for(let i=start+signature.index+signature[0].length-1;i<source.length;i++){if(source[i]==='{')depth++;if(source[i]==='}'&&--depth===0)return source.slice(start,i+1)}throw Error(name)}
function harness(extra={}){const s={itemKey:w=>w.id,escapeHtml:v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),progress:{},sessionResults:{},sessionDirections:{},completedSetIds:['set0','set1','set2'],saveState(){},draw(){},...extra};vm.createContext(s);vm.runInContext(['summaryRecordState','summarySessionModel','summaryMiniCard','learningDirection','applyOutcome'].map(extract).join('\n'),s);return s}
const word=id=>({id,w:'كلمة',m:[id]});
test('summary counts actual rises, new known words and failures in set order',()=>{
 const s=harness(),words=['new','drop','step','known','waiting','already'].map(word);
 const results={new:{status:'correct',progressBefore:null},drop:{status:'wrong',progressBefore:{status:'retry',successes:2}},step:{status:'correct',progressBefore:{status:'retry',successes:1}},known:{status:'correct',progressBefore:{status:'retry',successes:3}},waiting:{status:'correct',progressBefore:{status:'retry',successes:1}},already:{status:'correct',progressBefore:{status:'known',successes:4}}};
 const records={new:{status:'retry',successes:1},drop:{status:'retry',successes:0},step:{status:'retry',successes:2},known:{status:'known',successes:4},waiting:{status:'retry',successes:1},already:{status:'known',successes:4}};
 const before=JSON.stringify({results,records}),m=s.summarySessionModel(words,results,records);
 assert.equal(m.advanced,3);assert.equal(m.newKnown,1);assert.equal(m.mistakes,1);assert.deepEqual(Array.from(m.queue,e=>e.id),['new','drop','step','known']);assert.equal(m.queue[1].before.level,3);assert.equal(m.queue[1].after.level,1);assert.equal(JSON.stringify({results,records}),before);
});
test('real outcomes and answer corrections compare against the original pre-set level',()=>{
 const q=word('one'),s=harness({progress:{one:{status:'retry',successes:2,dueAfterSets:0}}});
 s.applyOutcome(q,'wrong','',{},false);let m=s.summarySessionModel([q],s.sessionResults,s.progress);assert.equal(m.queue[0].after.level,1);assert.equal(m.queue[0].before.level,3);
 s.applyOutcome(q,'correct','',{},false);m=s.summarySessionModel([q],s.sessionResults,s.progress);assert.equal(m.queue[0].before.level,3);assert.equal(m.queue[0].after.level,4);assert.equal(m.advanced,1);assert.equal(m.mistakes,0);
 s.applyOutcome(q,'wrong','',{},false);m=s.summarySessionModel([q],s.sessionResults,s.progress);assert.equal(m.queue[0].before.level,3);assert.equal(m.queue[0].after.level,1);assert.equal(m.newKnown,0);
});
test('spacing-ineligible correct answers and known-word reviews do not invent advances',()=>{
 const s=harness({progress:{waiting:{status:'retry',successes:1,dueAfterSets:20},known:{status:'known',successes:4}}});const words=['waiting','known'].map(word);for(const w of words)s.applyOutcome(w,'correct','',{},false);const m=s.summarySessionModel(words,s.sessionResults,s.progress);assert.equal(m.correct,2);assert.equal(m.advanced,0);assert.equal(m.newKnown,0);assert.equal(m.queue.length,0);
});
test('saved results retain their before snapshot; old results without it are conservative',()=>{
 const s=harness(),q=word('one'),after={one:{status:'known',successes:4}};
 const saved=JSON.parse(JSON.stringify({one:{status:'correct',progressBefore:{status:'retry',successes:3}}}));assert.equal(s.summarySessionModel([q],saved,after).newKnown,1);
 assert.equal(s.summarySessionModel([q],{one:{status:'correct'}},after).newKnown,0);
 const failed=s.summarySessionModel([q],{one:{status:'skipped',progressBefore:null}},{one:{status:'retry',successes:0}});assert.equal(failed.queue.length,1);assert.equal(failed.queue[0].before.state,'unseen');assert.equal(failed.queue[0].after.state,'needs-review');
});
test('compact cards escape both languages and contain no sentence, tags or actions',()=>{
 const s=harness(),html=s.summaryMiniCard({word:{w:'<img src=x>',m:['<script>bad</script>'],s:'sentence',f:'tag'},before:{state:'learning',level:3}});
 assert(html.includes('&lt;img src=x&gt;'));assert(html.includes('&lt;script&gt;'));assert(!html.includes('<img'));assert(!html.includes('sentence'));assert(!html.includes('meta-tag'));assert(!html.includes('favorite-toggle'));
});
