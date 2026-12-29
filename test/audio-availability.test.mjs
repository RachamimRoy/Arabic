import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const app=await readFile(new URL('../app.js',import.meta.url),'utf8');
function fixture(fetch){
 const context=vm.createContext({fetch,Date});
 vm.runInContext("const audioAvailability=new Map();function itemKey(q){return q.id}function audioPath(q,type){return q.id+'-'+type}"+app.slice(app.indexOf('async function checkRecording'),app.indexOf('async function configureAudioButton')),context);
 return q=>context.availableRecordings(q);
}
const response=(status,type='audio/mp3')=>({status,ok:status>=200&&status<300,headers:{get:()=>type}});
test('temporary server errors are retried and do not poison later availability',async()=>{
 let available=false,calls=0;
 const get=fixture(async()=>{calls++;return response(available?200:503)});
 assert.equal((await get({id:'word'})).word,false);
 assert.equal(calls,4);
 available=true;
 assert.equal((await get({id:'word'})).word,true);
 assert.equal(calls,6);
 await get({id:'word'});assert.equal(calls,6);
});
test('a network exception can recover within the same card request',async()=>{
 let calls=0;
 const get=fixture(async()=>{if(++calls<=2)throw Error('offline');return response(200)});
 assert.equal((await get({id:'word'})).word,true);
});
test('HEAD unsupported uses range GET and missing HTML is not playable',async()=>{
 const methods=[];
 const get=fixture(async(url,options)=>{methods.push(options);return options.method==='HEAD'?response(405):response(206)});
 assert.equal((await get({id:'word'})).sentence,true);
 assert.ok(methods.some(x=>x.headers?.Range==='bytes=0-0'));
 assert.ok(methods.every(x=>x.cache==='no-store'));
 const missing=fixture(async()=>response(200,'text/html'));
 assert.equal((await missing({id:'missing'})).word,false);
});
