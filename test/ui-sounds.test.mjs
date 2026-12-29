import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const app=await readFile(new URL('../app.js',import.meta.url),'utf8');
const code=app.split('/* UI_EFFECTS_START */')[1].split('/* UI_EFFECTS_END */')[0];
function fixture(saved='0'){
 const events={},storage=new Map([['qawaem-effects-muted',saved]]);let starts=0,stops=0;const rates=[];
 class Context{
  state='running';currentTime=0;destination={};
  resume(){return Promise.resolve()}
  decodeAudioData(){return Promise.resolve({duration:0.3})}
  createGain(){return {gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){}}}
  createBufferSource(){const node={playbackRate:{value:1},connect(){},disconnect(){},start(){starts++;rates.push(node.playbackRate.value)},stop(time){if(time===undefined)stops++}};return node;}
 }
 const attributes={},controlEvents={};
 const control={classList:{toggle(){}},setAttribute:(k,v)=>attributes[k]=v,addEventListener:(k,v)=>controlEvents[k]=v};
 const document={hidden:false,documentElement:{dataset:{}},getElementById:()=>control,addEventListener:(n,fn)=>events[n]=fn};
 const window={AudioContext:Context,addEventListener(){}};
 vm.runInNewContext(code,{window,document,performance:{now:()=>0},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},fetch:async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(1)})});
 return {rates,sound:window.QawaemSounds,document,events,storage,attributes,controlEvents,counts:()=>({starts,stops})};
}
test('mute is remembered and stops effects immediately without affecting recordings',async()=>{
 const f=fixture();await f.sound.play('positive');assert.equal(f.counts().starts,2);
 f.sound.setMuted(true);assert.equal(f.counts().stops,2);assert.equal(f.storage.get('qawaem-effects-muted'),'1');
 await f.sound.play('negative');assert.equal(f.counts().starts,2);
 assert.equal(fixture('1').sound.muted,true);
});
test('effects never overlap and background pages are silent',async()=>{
 const f=fixture();await f.sound.play('positive');await f.sound.play('negative');
 assert.deepEqual(f.counts(),{starts:4,stops:2});
 f.document.hidden=true;f.events.visibilitychange();await f.sound.play('complete');
 assert.deepEqual(f.counts(),{starts:4,stops:4});
});

test('settings control updates visible switch state and remembers the choice',()=>{
 const f=fixture();assert.equal(f.attributes['aria-checked'],'true');
 f.controlEvents.click();assert.equal(f.attributes['aria-checked'],'false');
 assert.equal(f.document.documentElement.dataset.soundEffects,'muted');
 assert.equal(fixture(f.storage.get('qawaem-effects-muted')).attributes['aria-checked'],'false');
 f.controlEvents.click();assert.equal(f.attributes['aria-checked'],'true');
});

test('success is a rising major third and failure a descending tritone',async()=>{
 const f=fixture();await f.sound.play('positive');
 assert.ok(Math.abs(f.rates[1]/f.rates[0]-2**(4/12))<1e-9);
 await f.sound.play('negative');assert.ok(Math.abs(f.rates[3]/f.rates[2]-2**(-6/12))<1e-9);
 assert.ok(Math.abs(f.rates[2]-2**(5/12))<1e-9);
 assert.ok(Math.abs(f.rates[3]-2**(-1/12))<1e-9);
 await f.sound.play('steady');assert.equal(f.rates.length,5);
});
