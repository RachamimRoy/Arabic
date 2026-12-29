import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
function extract(name){const start=source.indexOf('function '+name+'('),signature=/\)\s*\{/.exec(source.slice(start));let depth=0;for(let i=start+signature.index+signature[0].length-1;i<source.length;i++){if(source[i]==='{')depth++;if(source[i]==='}'&&--depth===0)return source.slice(start,i+1)}throw Error(name)}
function harness(extra={}){const s={itemKey:w=>w.id,escapeHtml:v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),progress:{},sessionResults:{},sessionDirections:{},completedSetIds:['set0','set1','set2'],saveState(){},draw(){},...extra};vm.createContext(s);vm.runInContext(['learningPointTotal','summaryJourneyModel','journeyFrame','summaryRecordState','summarySessionModel','summaryMiniCard','learningDirection','applyOutcome'].map(extract).join('\n'),s);return s}
const word=id=>({id,w:'كلمة',m:[id]});
test('summary counts actual rises, new known words and failures in set order',()=>{
 const s=harness(),words=['new','drop','step','known','waiting','already'].map(word);
 const results={new:{status:'correct',progressBefore:null},drop:{status:'wrong',progressBefore:{status:'retry',successes:2}},step:{status:'correct',progressBefore:{status:'retry',successes:1}},known:{status:'correct',progressBefore:{status:'retry',successes:3}},waiting:{status:'correct',progressBefore:{status:'retry',successes:1}},already:{status:'correct',progressBefore:{status:'known',successes:4}}};
 const records={new:{status:'retry',successes:1},drop:{status:'retry',successes:0},step:{status:'retry',successes:2},known:{status:'known',successes:4},waiting:{status:'retry',successes:1},already:{status:'known',successes:4}};
 const before=JSON.stringify({results,records}),m=s.summarySessionModel(words,results,records);
 assert.equal(m.advanced,3);assert.equal(m.newKnown,1);assert.equal(m.mistakes,1);assert.deepEqual(Array.from(m.queue,e=>e.id),['new','drop','step','known','waiting','already']);assert.equal(m.queue[1].before.level,3);assert.equal(m.queue[1].after.level,1);assert.equal(JSON.stringify({results,records}),before);
});
test('real outcomes and answer corrections compare against the original pre-set level',()=>{
 const q=word('one'),s=harness({progress:{one:{status:'retry',successes:2,dueAfterSets:0}}});
 s.applyOutcome(q,'wrong','',{},false);let m=s.summarySessionModel([q],s.sessionResults,s.progress);assert.equal(m.queue[0].after.level,1);assert.equal(m.queue[0].before.level,3);
 s.applyOutcome(q,'correct','',{},false);m=s.summarySessionModel([q],s.sessionResults,s.progress);assert.equal(m.queue[0].before.level,3);assert.equal(m.queue[0].after.level,4);assert.equal(m.advanced,1);assert.equal(m.mistakes,0);
 s.applyOutcome(q,'wrong','',{},false);m=s.summarySessionModel([q],s.sessionResults,s.progress);assert.equal(m.queue[0].before.level,3);assert.equal(m.queue[0].after.level,1);assert.equal(m.newKnown,0);
});
test('spacing-ineligible correct answers and known-word reviews do not invent advances',()=>{
 const s=harness({progress:{waiting:{status:'retry',successes:1,dueAfterSets:20},known:{status:'known',successes:4}}});const words=['waiting','known'].map(word);for(const w of words)s.applyOutcome(w,'correct','',{},false);const m=s.summarySessionModel(words,s.sessionResults,s.progress);assert.equal(m.correct,2);assert.equal(m.advanced,0);assert.equal(m.newKnown,0);assert.equal(m.queue.length,2);assert.ok(m.queue.every(e=>e.before.level===e.after.level));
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

test('journey counts each active word once across lessons and ignores deleted progress',()=>{
 const s=harness(),words=[word('a'),word('b'),word('a'),word('new')];
 const records={a:{status:'known',successes:4},b:{status:'retry',successes:2},removed:{status:'known',successes:4}};
 assert.equal(s.learningPointTotal(words,records),6);
});
test('journey rewinds actual level losses and retains the same end on replay or reload',()=>{
 const s=harness(),words=['two','five','one','up','other'].map(word);
 const results={two:{status:'wrong',progressBefore:{status:'retry',successes:1}},five:{status:'wrong',progressBefore:{status:'known',successes:4}},one:{status:'wrong',progressBefore:{status:'retry',successes:0}},up:{status:'correct',progressBefore:{status:'retry',successes:2}}};
 const records={two:{status:'retry',successes:0},five:{status:'retry',successes:0},one:{status:'retry',successes:0},up:{status:'retry',successes:3},other:{status:'known',successes:4}};
 const entries=s.summarySessionModel(words.slice(0,4),results,records).entries;
 const before=JSON.stringify(records),journey=s.summaryJourneyModel(entries,words,records);
 assert.equal(journey.start,11);assert.equal(journey.end,7);
 assert.equal(entries[0].after.level-entries[0].before.level,-1);
 assert.equal(entries[1].after.level-entries[1].before.level,-4);
 assert.equal(entries[2].after.level-entries[2].before.level,0);
 assert.equal(s.summaryJourneyModel(entries,words,JSON.parse(before)).end,7);
 assert.equal(s.summaryJourneyModel(entries,words,records).end,7);assert.equal(JSON.stringify(records),before);
});
test('continuous levels roll over at twenty points and support reverse crossings',()=>{
 const s=harness();
 for(const [points,segment,filled] of [[0,0,0],[19,0,19],[20,1,0],[21,1,1],[40,2,0],[41,2,1],[20,1,0],[17,0,17],[-4,0,0]]){
  const f=s.journeyFrame(points);assert.equal(f.segment,segment);assert.equal(f.filled,filled);
 }
});

test('bar colors stay anchored and removed progress leaves no red fill behind',()=>{
 const elements={summaryJourneySegment:{},summaryJourney:{setAttribute(){}},summaryJourneyFill:{style:{}},summaryJourneyLosses:{style:{}}};
 const scope={by:id=>elements[id]};vm.createContext(scope);
 vm.runInContext("let summaryJourneyPoints=0,summaryJourneyColors=Array(20).fill('var(--blue)');"+[extract('journeyFrame'),extract('renderSummaryJourney')].join('\n'),scope);
 scope.renderSummaryJourney(4,{reset:true});
 vm.runInContext("summaryJourneyColors[4]='var(--yellow)'",scope);scope.renderSummaryJourney(5);
 assert(elements.summaryJourneyFill.style.background.includes('var(--yellow) 20% 25%'));
 assert.equal(elements.summaryJourneyFill.style.clipPath,'inset(0 75% 0 0 round 10px)');
 vm.runInContext("summaryJourneyColors[5]='var(--yellow)'",scope);scope.renderSummaryJourney(6);
 assert(elements.summaryJourneyFill.style.background.includes('var(--yellow) 20% 25%'));
 vm.runInContext("summaryJourneyColors[4]='var(--red)';summaryJourneyColors[5]='var(--red)'",scope);scope.renderSummaryJourney(4);
 assert.equal(elements.summaryJourneyLosses.style.background,'none');
 assert.equal(elements.summaryJourneyFill.style.clipPath,'inset(0 80% 0 0 round 10px)');
 scope.renderSummaryJourney(4,{settled:true});assert(!elements.summaryJourneyLosses.style.background.includes('var(--red)'));
});

test('losses flash before shrinking, including crossing into the previous level',async()=>{
 for(const start of [6,20,22]){
  const frames=[],elements={summaryJourney:{dataset:{},classList:{remove(){},add(){}},getBoundingClientRect(){}},summaryJourneyStar:{}};
  const scope={by:id=>elements[id],setTimeout:fn=>{fn();return 0},showSummaryLevelUp:async()=>{throw Error('loss must not celebrate')},QawaemSounds:{play(){}}};vm.createContext(scope);
  vm.runInContext("let summaryJourneyPoints="+start+",summaryJourneyColors=Array(20).fill('var(--blue)');"+extract('journeyFrame')+'async '+extract('animateSummaryJourney'),scope);
  scope.renderSummaryJourney=(points,{frame}={})=>{
   const f=frame||scope.journeyFrame(points);scope.setPoints(points);
   frames.push({points,filled:f.filled,segment:f.segment,red:scope.redIndex()});
  };
  vm.runInContext('function setPoints(n){summaryJourneyPoints=n}function redIndex(){return summaryJourneyColors.indexOf("var(--red)")}',scope);
  await scope.animateSummaryJourney({before:{level:4},after:{level:1},failed:true},()=>true);
  const last=frames.at(-1);assert.equal(last.points,start-3);assert.equal(last.red,-1);
  assert.equal(last.filled,(start-3)%20);assert.equal(last.segment,Math.floor((start-3)/20));
  for(let point=start;point>start-3;point--){
   const flash=frames.findIndex(f=>f.points===point&&f.red>=0);
   assert.ok(flash>=0,'point flashes red before removal');
   assert.ok(frames.slice(flash+1).some(f=>f.points===point-1),'flash is followed by a decrement');
  }
 }
});
