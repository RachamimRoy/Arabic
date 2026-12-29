import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const code=await readFile(new URL('../ui-sounds.js',import.meta.url),'utf8');
function fixture(saved='0'){
 const events={},storage=new Map([['qawaem-effects-muted',saved]]);let starts=0,stops=0;
 class Context{
  state='running';destination={};
  resume(){return Promise.resolve()}
  decodeAudioData(){return Promise.resolve({})}
  createGain(){return {gain:{},connect(){},disconnect(){}}}
  createBufferSource(){return {connect(){},disconnect(){},start(){starts++},stop(){stops++}}}
 }
 const document={hidden:false,documentElement:{dataset:{}},getElementById:()=>null,addEventListener:(n,fn)=>events[n]=fn};
 const window={AudioContext:Context,addEventListener(){}};
 vm.runInNewContext(code,{window,document,performance:{now:()=>0},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},fetch:async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(1)})});
 return {sound:window.QawaemSounds,document,events,storage,counts:()=>({starts,stops})};
}
test('mute is remembered and stops effects immediately without affecting recordings',async()=>{
 const f=fixture();await f.sound.play('positive');assert.equal(f.counts().starts,1);
 f.sound.setMuted(true);assert.equal(f.counts().stops,1);assert.equal(f.storage.get('qawaem-effects-muted'),'1');
 await f.sound.play('negative');assert.equal(f.counts().starts,1);
 assert.equal(fixture('1').sound.muted,true);
});
test('effects never overlap and background pages are silent',async()=>{
 const f=fixture();await f.sound.play('positive');await f.sound.play('negative');
 assert.deepEqual(f.counts(),{starts:2,stops:1});
 f.document.hidden=true;f.events.visibilitychange();await f.sound.play('complete');
 assert.deepEqual(f.counts(),{starts:2,stops:2});
});
