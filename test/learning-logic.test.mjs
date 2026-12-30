import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { randomUUID } from 'node:crypto';

const source = fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
function extract(name) {
  const start = source.indexOf('function '+name+'(');
  assert(start >= 0,name);
  const signature = /\)\s*\{/.exec(source.slice(start));
  let depth = 0;
  for (let i=start+signature.index+signature[0].length-1;i<source.length;i++) {
    if (source[i]==='{') depth++;
    if (source[i]==='}' && --depth===0) return source.slice(start,i+1);
  }
  throw new Error(name);
}
function app(extra={}) {
  const state = {
    items:[],progress:{},order:[],sessionResults:{},sessionDirections:{},
    completedSetIds:[],sessionId:'',sessionNumber:0,index:0,furthestIndex:0,
    selectedLesson:'all',sessionLesson:'all',sessionFilter:'all',favorites:new Set(),
    autoPlayOn:true,dailySet:null,sessionDailyDate:'',sessionStartStats:null,sessionStartKnown:0,
    crypto:{randomUUID}, escapeHtml:text=>String(text), itemKey:word=>word.id, shuffled:words=>[...words],
    getStats:()=>({known:0}),metaValues:()=>[],
    saveState(){},showQuiz(){},draw(){},alert(){},
    ...extra
  };
  state.stateOf = word=>state.progress[word.id]?.status||'unseen';
  state.lessonItems = ()=>state.items;
  state.matchesLearningFilter=(word,filter)=>state.stateOf(word)===filter;
  const names=['mergeCompletedSets','isReviewDue','learningDirection','preparePracticeSession',
    'completePracticeSession','chooseMixedWords','buildSession','buildMistakeReview',
    'applyOutcome','hasOpenMixedSession','continueLearning','wordLevelHtml','wordProgressColor','matchesLearningFilter','renderWordLevel',
    'statePayload','applySavedState','mergeWordProgress','mergeProgressStates'];
  vm.createContext(state);
  vm.runInContext(names.map(extract).join('\n'),state);
  return state;
}
const word={id:'word',m:['בית'],w:'بيت'};
function start(state,words=[word]) {
  state.sessionNumber++;
  state.sessionResults={};
  state.preparePracticeSession(words);
}
function finish(state) { state.completePracticeSession(); }
function filler(state) {
  const other={id:randomUUID(),m:['אחר']};
  start(state,[other]); state.applyOutcome(other,'correct','',{},false); finish(state);
}

test('four scheduled successes in sets 1, 3, 7, 13 use Arabic, Arabic, Hebrew, Hebrew',()=>{
  const s=app();
  const answer=(expectedDirection,successes,due)=>{
    start(s);
    assert.equal(s.learningDirection(word),expectedDirection);
    s.applyOutcome(word,'correct','',{},false);
    assert.equal(s.learningDirection(word),expectedDirection,'the current face stays frozen');
    assert.equal(s.progress.word.successes,successes);
    assert.equal(s.progress.word.dueAfterSets,due);
    finish(s);
  };
  answer('ar-he',1,2);
  assert.equal(s.isReviewDue(s.progress.word),false);
  filler(s); assert.equal(s.isReviewDue(s.progress.word),true);
  answer('ar-he',2,6);
  for(let i=0;i<3;i++) filler(s);
  answer('he-ar',3,12);
  for(let i=0;i<5;i++) filler(s);
  answer('he-ar',4,null);
  assert.equal(s.progress.word.status,'known');
  assert.equal(s.completedSetIds.length,13);
});

test('opening, resuming, and duplicate summary visits cannot advance spacing',()=>{
  const s=app({items:[word]});
  start(s);
  finish(s); assert.equal(s.completedSetIds.length,0);
  s.applyOutcome(word,'correct','',{},false);
  finish(s); finish(s); assert.equal(s.completedSetIds.length,1);
  s.buildSession(); assert.equal(s.completedSetIds.length,1);
  assert.equal(s.isReviewDue(s.progress.word),false);
});

test('a failure at 3/4 resets to red, returns next set in Arabic, and corrections replace it',()=>{
  const s=app({progress:{word:{status:'retry',successes:3,dueAfterSets:0}}});
  start(s); assert.equal(s.learningDirection(word),'he-ar');
  s.applyOutcome(word,'correct','',{},false);
  assert.equal(s.progress.word.status,'known');
  s.applyOutcome(word,'wrong','',{},false);
  assert.equal(s.progress.word.successes,0);
  assert.equal(s.progress.word.dueAfterSets,1);
  s.applyOutcome(word,'correct','',{},false);
  assert.equal(s.progress.word.successes,4);
  s.applyOutcome(word,'skipped','',{},false);
  assert.equal(s.progress.word.status,'retry');
  finish(s);start(s); assert.equal(s.learningDirection(word),'ar-he');
  assert.equal(s.isReviewDue(s.progress.word),true);
});

test('a resumed set preserves the original direction and can be corrected after reload',()=>{
  const s=app({items:[word],progress:{word:{status:'retry',successes:1,dueAfterSets:0}}});
  start(s);s.applyOutcome(word,'correct','',{},false);
  const saved=JSON.parse(JSON.stringify(s.statePayload()));
  const restored=app({items:[word]});restored.applySavedState(saved);
  assert.equal(restored.sessionId,s.sessionId);
  assert.equal(restored.learningDirection(word),'ar-he');
  restored.applyOutcome(word,'wrong','',{},false);
  assert.equal(restored.progress.word.successes,0);
  restored.applyOutcome(word,'correct','',{},false);
  assert.equal(restored.progress.word.successes,2);
});

test('legacy progress keeps known words green and carries existing streaks forward',()=>{
  const s=app({progress:{
    word:{status:'retry',successes:2,reviewDate:'2099-01-01'},
    known:{status:'known',successes:3}
  }});
  start(s);assert.equal(s.learningDirection(word),'he-ar');
  assert.equal(s.isReviewDue(s.progress.word),true);
  s.applyOutcome(word,'correct','',{},false);
  assert.equal(s.progress.word.successes,3);
  assert.equal(s.progress.word.status,'retry');
  assert.equal(s.progress.word.reviewDate,undefined);
  const known={id:'known',m:['ידוע']};start(s,[known]);
  s.applyOutcome(known,'correct','',{},false);
  assert.equal(s.progress.known.status,'known');
});

test('new, due, and known pools fill practice without selecting words waiting for spacing',()=>{
  const due=Array.from({length:6},(_,i)=>({id:'due'+i,m:['חזרה']}));
  const fresh=Array.from({length:12},(_,i)=>({id:'new'+i,m:['חדש']}));
  const waiting={id:'waiting',m:['המתנה']};
  const progress=Object.fromEntries(due.map(q=>[q.id,{status:'retry',successes:2,dueAfterSets:0}]));
  progress.waiting={status:'retry',successes:1,dueAfterSets:2};
  const s=app({items:[...due,...fresh,waiting],progress});
  s.buildSession();
  assert.equal(s.order.length,10);
  assert.equal(s.order.filter(q=>q.id.startsWith('due')).length,6);
  assert.equal(s.order.filter(q=>q.id.startsWith('new')).length,4);
  assert(!s.order.includes(waiting));
});

test('completed sets merge as a union and never count one set twice',()=>{
  const s=app();
  const result=s.mergeProgressStates(
    {completedSetIds:['a','shared'],progress:{},savedAt:'2026-01-01'},
    {completedSetIds:['b','shared'],progress:{},savedAt:'2026-01-02'}
  );
  assert.deepEqual([...result.completedSetIds].sort(),['a','b','shared']);
});

test('corner levels map all states from 1 through 5 and distinguish unseen from failed',()=>{
  const s=app();
  for(let count=0;count<=4;count++){
    s.progress.word=count===0?undefined:{status:count===4?'known':'retry',successes:count};
    const html=s.wordLevelHtml(word);
    assert(html.includes('>'+Math.min(count+1,5)+'</button>'));
    assert(html.includes('data-level-state="'+(count===0?'unseen':count===4?'known':'learning')+'"'));
    assert(!html.includes('/4'));
  }
  s.progress.word={status:'retry',successes:0};
  assert(s.wordLevelHtml(word).includes('data-level-state="needs-review"'));
  assert(s.wordLevelHtml(word).includes('>1</button>'));
  s.progress.word={status:'known',successes:3};
  assert(s.wordLevelHtml(word).includes('>5</button>'),'legacy known stays at level five');
});


function practiceUI(s,swipeMode) {
  const nodes=new Map();
  const make=()=>{
    const flags=new Set(),attrs={};
    return {hidden:false,disabled:false,textContent:'',innerHTML:'',value:'',
      querySelectorAll(){return []},dataset:{},style:{},classList:{
        toggle(name,value){if(value)flags.add(name);else flags.delete(name)},
        contains(name){return flags.has(name)},add(...names){names.forEach(x=>flags.add(x))},
        remove(...names){names.forEach(x=>flags.delete(x))}
      },
      setAttribute(name,value){attrs[name]=value},
      getAttribute(name){return attrs[name]},removeAttribute(name){delete attrs[name]}
    };
  };
  s.by=id=>{if(!nodes.has(id))nodes.set(id,make());return nodes.get(id)};
  Object.assign(s,{
    swipeMode,swipeCard:s.by('wordCard'),swipeFront:s.by('flipCardFront'),
    swipeBack:s.by('flipCardBack'),swipeFaces:s.by('flipCardFaces'),
    form:s.by('form'),feedback:s.by('feedback'),
    stopAudio(){},wordProgressColor:()=> 'learning',
    setAudioButton(){},setFavoriteButton(){},renderSessionProgress(){},
    renderMetaTags(){},highlightHebrew:q=>q.t||'',highlightWord:q=>q.s||'',
    updateCounts(){},autoPlayCard(){}
  });
  vm.runInContext(['flipPracticeCard','renderSwipeCard','renderFeedback','draw'].map(extract).join('\n'),s);
  s.currentResult=()=>s.sessionResults[s.order[s.index]?.id];
  return s;
}

test('both practice modes show Arabic for stages 0/1 and require Arabic answers for stages 2/3',()=>{
  const q={id:'word',w:'بيت',m:['בית'],tr:'בית',s:'هذا بيت',t:'זה בית'};
  for(const swipeMode of [false,true])for(let successes=0;successes<4;successes++){
    const s=practiceUI(app({progress:{word:{status:'retry',successes}}}),swipeMode);
    start(s,[q]);s.draw();
    if(swipeMode){
      assert.equal(s.by('arabicWord').textContent,'بيت');
      assert.equal(s.by('flipAnswer').textContent,'בית');
      assert.equal(s.swipeFront.inert,successes>=2);
      assert.equal(s.swipeBack.inert,successes<2);
      assert.equal(s.form.hidden,true);
      s.flipPracticeCard(successes<2);
      assert.equal(s.swipeFront.inert,successes<2);
    }else{
      assert.equal(s.by('arabicWord').textContent,successes>=2?'בית':'بيت');
      assert.equal(s.by('word').placeholder,successes>=2?'כתבו את המילה בערבית':'תרגום המילה');
      assert.equal(s.form.hidden,false);
    }
  }
});

test('typing answers are checked in the direction of the word, not a removed setting',async()=>{
  for(const successes of [0,2]){
    const s=practiceUI(app({progress:{word:{status:'retry',successes}}}),false);
    start(s);
    s.by('word').value=successes===2?'بيت':'בית';
    let checkedArabic=false,checkedHebrew=false,celebrated=false;
    Object.assign(s,{
      matchesArabic(answer,expected){checkedArabic=true;return answer===expected},
      matchesLocally(answer,meanings){checkedHebrew=true;return meanings.includes(answer)},
      celebrateAndAdvance(){celebrated=true}
    });
    // Include the async prefix when evaluating the existing answer-check handler.
    vm.runInContext('async '+extract('checkAnswer'),s);
    await s.checkAnswer({preventDefault(){}});
    assert.equal(checkedArabic,successes===2);
    assert.equal(checkedHebrew,successes===0);
    assert.equal(celebrated,true);
    assert.equal(s.progress.word.successes,successes+1);
  }
});

test('server sync retains completed sets and complete word scheduling records',()=>{
  const worker=fs.readFileSync(new URL('../api-worker.js',import.meta.url),'utf8');
  const start=worker.indexOf('function mergeWordProgress(');
  const end=worker.indexOf('async function signInWithGoogle',start);
  const context={structuredClone};
  vm.runInNewContext(worker.slice(start,end),context);
  const record={status:'retry',successes:3,dueAfterSets:12,updatedAt:'2026-12-24'};
  const result=context.mergeProgressStates(
    {progress:{word:record},completedSetIds:['a','shared'],savedAt:'2026-12-24'},
    {progress:{},completedSetIds:['b','shared'],savedAt:'2026-12-25'}
  );
  assert.deepEqual([...result.completedSetIds].sort(),['a','b','shared']);
  assert.equal(result.progress.word.dueAfterSets,12);
  assert.equal(result.progress.word.successes,3);
});

test('removing direction settings preserves automatic audio settings',()=>{
  const button={classList:{toggle(){}},setAttribute(){}};
  const context={autoPlayOn:true,by:()=>button,stopAudio(){},saveState(){}};
  vm.createContext(context);
  vm.runInContext(['updateAutoPlayControl','setAutoPlay'].map(extract).join('\n'),context);
  context.setAutoPlay(false);
  assert.equal(context.autoPlayOn,false);
  context.setAutoPlay(true);
  assert.equal(context.autoPlayOn,true);
});


function mixedFixture(completed=0) {
 const items=[],progress={};
 for(const [prefix,successes,status] of [['new',0,'unseen'],['red',0,'retry'],['two',1,'retry'],['three',2,'retry'],['four',3,'retry'],['known',4,'known']]){
  for(let i=0;i<12;i++){
   const id=prefix+i;items.push({id,m:[id]});
   if(status!=='unseen')progress[id]={status,successes,dueAfterSets:0};
  }
 }
 return app({items,progress,completedSetIds:Array.from({length:completed},(_,i)=>'set'+i)});
}
function mixCounts(s){return Object.fromEntries(['new','red','two','three','four','known'].map(prefix=>[prefix,s.order.filter(w=>w.id.startsWith(prefix)).length]));}
test('mixed practice reserves places for all learning stages',()=>{
 const s=mixedFixture();s.buildSession();
 assert.deepEqual(mixCounts(s),{new:4,red:2,two:2,three:1,four:1,known:0});
 assert.equal(new Set(s.order.map(w=>w.id)).size,10);
});
test('every third set substitutes retention for a new word without removing advanced reviews',()=>{
 for(const completed of [2,5,8]){
  const s=mixedFixture(completed);s.buildSession();
  assert.deepEqual(mixCounts(s),{new:3,red:2,two:2,three:1,four:1,known:1});
  const snapshot=s.order.map(w=>w.id);s.continueLearning();
  assert.deepEqual(s.order.map(w=>w.id),snapshot);
 }
});
test('unavailable quotas fill from due reviews first and never bypass spacing',()=>{
 const s=mixedFixture(2);
 s.items=s.items.filter(w=>!w.id.startsWith('known'));
 for(const w of s.items.filter(w=>w.id.startsWith('four')))s.progress[w.id].dueAfterSets=100;
 s.buildSession();
 assert.equal(s.order.length,10);assert.equal(mixCounts(s).new,4);
 assert.equal(mixCounts(s).four,0);assert.equal(mixCounts(s).known,0);
 assert.equal(mixCounts(s).red,3);
});
test('small and all-known pools still build unique sets',()=>{
 const s=mixedFixture();s.items=s.items.filter(w=>w.id.startsWith('known')).slice(0,3);s.buildSession();
 assert.equal(s.order.length,3);assert.equal(new Set(s.order.map(w=>w.id)).size,3);
});
