import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
test('fresh and cached vocabulary keep the Sheet meaning for housing',()=>{
 const s={normalizeTransliteration:x=>x,metaValues:x=>[x],grammar:()=> 'שם עצם'};
 vm.createContext(s);
 for(const name of ['fixVocabularyItem','rowsToItems'])vm.runInContext(source.split('\n').find(l=>l.startsWith('function '+name+'(')),s);
 const item=s.rowsToItems([['ID','Arabic','Hebrew','Transliteration','Binyan','Type','Active','Example','Example Hebrew'],['sherif_0009','سَكَن','מגורים','סַכַּן','','noun','TRUE','*السكن* بهالمنطقة غالي','*המגורים* באזור הזה יקרים.']],{sheet:'שריף'})[0];
 assert.equal(item.m[0],'מגורים');assert.equal(s.fixVocabularyItem(structuredClone(item)).m[0],'מגורים');
 assert.equal(s.fixVocabularyItem({...item,m:['דיור']}).m[0],'דיור','later Sheet edits remain authoritative');
});
