import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const code=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
function extract(name){const start=code.indexOf('function '+name+'('),signature=/\)\s*\{/.exec(code.slice(start));let depth=0;for(let i=start+signature.index+signature[0].length-1;i<code.length;i++){if(code[i]==='{')depth++;if(code[i]==='}'&&--depth===0)return (code.slice(Math.max(0,start-6),start)==='async '?'async ':'')+code.slice(start,i+1)}throw Error(name)}
function fixture(){
 const words=Array.from({length:10},(_,i)=>({id:'new'+i,w:'word'+i,m:['meaning'+i]}));
 const old=Array.from({length:5},(_,i)=>({id:'old'+i,w:'old'+i,m:['old']}));
 let resolveRead;const read=new Promise(resolve=>resolveRead=resolve);
 const stored={savedAt:'2026-12-29T10:00:00Z',progress:{},current:{sessionId:'old-set',ids:old.map(w=>w.id),results:{}}};
 const storage=new Map([['state',JSON.stringify(stored)]]),writes=[];
 const s={items:[...words,...old],order:words,index:9,furthestIndex:9,sessionNumber:4,completedSetIds:['finished-set'],sessionId:'finished-set',sessionDirections:{},sessionResults:Object.fromEntries(words.map((w,i)=>[w.id,{status:i%2?'wrong':'correct'}])),progress:{},favorites:new Set(),dailySet:null,sessionDailyDate:'',sessionStartKnown:0,sessionStartStats:{},selectedLesson:'all',autoPlayOn:true,sessionLesson:'all',sessionFilter:'all',activeView:'summary',pendingMistakeReview:null,
  STORAGE_KEY:'state',googleSession:'',userCode:'test',crypto:{randomUUID:()=>Math.random().toString()},itemKey:w=>w.id,shuffled:a=>[...a].reverse(),getStats:()=>({known:0}),showQuiz(){s.activeView='quiz'},draw(){},stopAudio(){},setCloudStatus(){},migrateLegacy(){},console,navigator:{onLine:true},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},api:()=>read,pushCloudState:async payload=>writes.push(payload),saveState(){storage.set('state',JSON.stringify(s.statePayload()))}};
 vm.createContext(s);
 const names=['mergeCompletedSets','learningDirection','preparePracticeSession','buildMistakeReview','statePayload','applySavedState','mergeWordProgress','mergeProgressStates','loadState'];
 for(const optional of ['applySyncedState'])if(code.includes('function '+optional+'('))names.push(optional);
 vm.runInContext(names.map(extract).join('\n'),s);
 return {s,words,resolveRead,writes};
}
test('review contains exactly the five wrong words from the finished ten-word set',()=>{
 const {s}=fixture();s.buildMistakeReview();assert.deepEqual(Array.from(s.order,w=>w.id).sort(),['new1','new3','new5','new7','new9']);assert.equal(s.index,0);assert.equal(Object.keys(s.sessionResults).length,0);
});
test('a late cloud load cannot replace a newly started mistake review with an older five-word set',async()=>{
 const {s,resolveRead,writes}=fixture();const sync=s.loadState();s.buildMistakeReview();const expected=Array.from(s.order,w=>w.id);const session=s.sessionId;
 resolveRead({found:false});await sync;
 assert.deepEqual(Array.from(s.order,w=>w.id),expected);assert.equal(s.sessionId,session);
 assert.deepEqual(Array.from(writes.at(-1).current.ids),expected);
});
test('review uses the displayed summary snapshot and ignores a second tap',()=>{
 const {s}=fixture();s.sessionResults.new3.status='skipped';
 s.pendingMistakeReview=s.order.filter(w=>s.sessionResults[w.id].status!=='correct');
 s.order=s.items.filter(w=>w.id.startsWith('old'));s.sessionResults={};
 s.buildMistakeReview();const expected=Array.from(s.order,w=>w.id);const session=s.sessionId;
 assert.deepEqual([...expected].sort(),['new1','new3','new5','new7','new9']);
 s.buildMistakeReview();assert.equal(s.sessionId,session);assert.deepEqual(Array.from(s.order,w=>w.id),expected);
});
test('signed-in sync still merges remote progress without replacing the current review or answers',async()=>{
 const {s,resolveRead,writes}=fixture();s.googleSession='signed-in';const sync=s.loadState();s.buildMistakeReview();
 const expected=Array.from(s.order,w=>w.id);s.sessionResults[expected[0]]={status:'correct'};const session=s.sessionId;
 resolveRead({found:true,state:{savedAt:'2027-01-01T00:00:00Z',progress:{elsewhere:{status:'known',successes:4,updatedAt:'2027-01-01T00:00:00Z'}},current:{sessionId:'another-device',ids:['old0'],results:{}}}});await sync;
 assert.equal(s.sessionId,session);assert.deepEqual(Array.from(s.order,w=>w.id),expected);
 assert.equal(s.sessionResults[expected[0]].status,'correct');assert.equal(s.progress.elsewhere.successes,4);
 assert.deepEqual(Array.from(writes.at(-1).current.ids),expected);
});
test('an idle home can still restore a remote session normally',()=>{
 const {s}=fixture();s.activeView='home';
 s.applySyncedState({progress:{},current:{sessionId:'restored',ids:['old0','old1'],results:{}}});
 assert.equal(s.sessionId,'restored');assert.deepEqual(Array.from(s.order,w=>w.id),['old0','old1']);
});
