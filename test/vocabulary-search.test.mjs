import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const code=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
function extract(name){const start=code.indexOf('function '+name+'('),signature=/\)\s*\{/.exec(code.slice(start));let depth=0;for(let i=start+signature.index+signature[0].length-1;i<code.length;i++){if(code[i]==='{')depth++;if(code[i]==='}'&&--depth===0)return code.slice(start,i+1)}throw Error(name)}
function scope(extra={}){const s={itemKey:w=>w.id,setHomeSearchMode(){},searchHighlightObserver:null,highlightSearchMatches(){},...extra};vm.createContext(s);vm.runInContext(['normalizeVocabularySearch','transliteratedArabicQuery','searchHighlightRanges','searchVocabulary','updateHomeSearchClear','renderHomeSearch','closeHomeSearch'].map(extract).join('\n'),s);return s}
const words=[
 {id:'example',w:'سَكَن',m:['מגורים'],s:'البيت *قريب* من هون',t:'*המגורים* ליד הבית'},
 {id:'direct',w:'بَيْت',m:['בַּיִת'],s:'هَاد *بَيْت* كْبِير',t:'זה *בית* גדול'},
 {id:'other',w:'مَدْرَسَة',m:['בית ספר'],s:'المدرسة بعيدة',t:'בית הספר רחוק'},
];
test('finds Arabic and Hebrew without vowels, including marked examples on other cards',()=>{
 const s=scope();assert.deepEqual(Array.from(s.searchVocabulary(words,'بيت'),w=>w.id),['direct','example']);
 assert.deepEqual(Array.from(s.searchVocabulary(words,'בָּיִת'),w=>w.id),['direct','other','example']);
 assert.equal(s.normalizeVocabularySearch('إِسْــم'),s.normalizeVocabularySearch('اسم'));
 assert.equal(s.normalizeVocabularySearch('ب*بيت*'), 'ببيت');
});
test('example translations are searchable and literal matches outrank example-only matches',()=>{
 const s=scope();assert.equal(s.searchVocabulary(words,'רחוק')[0].id,'other');
 assert.equal(s.searchVocabulary(words,'قريب')[0].id,'example');
 assert.equal(s.searchVocabulary(words,'בית גדול')[0].id,'direct');
 assert.equal(s.searchVocabulary(words,'לא קיים').length,0);
});
test('empty and punctuation-only queries show no cards; duplicate IDs and inactive rows are excluded',()=>{
 const s=scope(),pool=[...words,words[1],{...words[1],id:'inactive',active:false}];
 assert.equal(s.searchVocabulary(pool,'בית').length,3);
 for(const q of ['','   ','***','?!'])assert.equal(s.searchVocabulary(pool,q).length,0);
});
test('close clears query, dismisses keyboard focus and restores home browse',()=>{
 const elements={homeSearchInput:{value:'בית',blur(){document.activeElement=null}},homeBrowse:{},homeSearchResults:{},homeSearchClear:{},homeSearchGlyph:{},homeSearchStatus:{},homeSearchList:{replaceChildren(){this.innerHTML=''}}};
 const document={activeElement:elements.homeSearchInput};let disconnected=0;
 const s=scope({document,by:id=>elements[id],items:words,listAudioObserver:{disconnect(){disconnected++}}});
 s.closeHomeSearch();assert.equal(elements.homeSearchInput.value,'');assert.equal(document.activeElement,null);
 assert.equal(elements.homeBrowse.hidden,false);assert.equal(elements.homeSearchResults.hidden,true);assert.equal(elements.homeSearchClear.hidden,true);assert.equal(disconnected,1);
});
test('typing renders full cards immediately, and clear appears even when the focused field is empty',()=>{
 const input={value:'بيت'},elements={homeSearchInput:input,homeSearchClear:{},homeSearchGlyph:{},homeBrowse:{},homeSearchResults:{},homeSearchStatus:{},homeSearchList:{},homeLoading:{hidden:true}};
 let configured=[];const s=scope({document:{activeElement:input},items:words,by:id=>elements[id],vocabularyCardHtml:q=>'<article>'+q.id+'</article>',loadListAudio:(container,matches)=>configured=matches});
 s.renderHomeSearch();assert.equal(elements.homeBrowse.hidden,true);assert.equal(elements.homeSearchResults.hidden,false);assert.equal(configured.length,2);assert.ok(elements.homeSearchList.innerHTML.includes('direct'));
 input.value='';s.updateHomeSearchClear();assert.equal(elements.homeSearchClear.hidden,false);
});

test('Hebrew transliteration finds its Arabic headword without vowel marks',()=>{
 const s=scope();const pool=[{id:'think',w:'فَكَّر',m:['חשב'],tr:'פַכַּר',s:'هو بفكّر بالموضوع',t:'הוא חושב על הנושא'}];
 assert.equal(s.searchVocabulary(pool,'פכר')[0].w,'فَكَّر');
 assert.equal(s.searchVocabulary(pool,'פַכַּר')[0].id,'think');
 assert.equal(s.searchVocabulary(pool,'فكر')[0].id,'think');
});

test('Hebrew transliteration also finds Arabic-only occurrences in other example sentences',()=>{
 const s=scope(),pool=[{id:'idea',w:'فِكْرَة',m:['רעיון'],tr:'פִכְּרַה',s:'هو *بفكّر* بالموضوع',t:'הוא חושב על הנושא'}];
 assert.equal(s.searchVocabulary(pool,'פכר')[0].id,'idea');
 assert.equal(s.transliteratedArabicQuery('פכר'),'فكر');
 assert.equal(s.transliteratedArabicQuery("ח׳בז"),'خبز');
});

test('search match ranges retain Arabic/Hebrew vowels and support phonetic queries',()=>{
 const s=scope();
 for(const [value,query,expected] of [['هو بِفَكِّر بالموضوع','פכר','فكر'],['הַבַּיִת שלנו','בית','בית'],['بيت — בַּיִת','בית','بيت']]){
  const ranges=s.searchHighlightRanges(value,query);assert.ok(ranges.length>0);
  const selected=Array.from(ranges,([a,b])=>s.normalizeVocabularySearch(value.slice(a,b)));
  assert.ok(selected.includes(expected));
 }
});
test('repeated matches are separate and duplicate query alternatives do not nest marks',()=>{
 const s=scope(),text='فَكَّر وبفكّر';const ranges=s.searchHighlightRanges(text,'فكر');
 assert.equal(ranges.length,2);assert.ok(ranges[0][1]<=ranges[1][0]);
 assert.equal(s.searchHighlightRanges('בית','בית بيت').length,1);
 assert.equal(s.searchHighlightRanges('<script>','[').length,0);
});

test('transliteration apostrophes stay within a single search term and never match scattered letters',()=>{
 const s=scope(),pool=[
  {id:'work',w:'شَغَل',tr:'שַעְ׳ל',m:['עבודה'],s:'هو شغل المحرك'},
  {id:'divorce',w:'طَلَّق',tr:'טַלַّק',m:['גירש'],t:'הוא גירש את אשתו בשנה שעברה'}
 ];
 for(const quote of ["'",'׳','’','‘','ʼ']){
  const query='שע'+quote+'ל';
  assert.deepEqual(Array.from(s.searchVocabulary(pool,query),w=>w.id),['work']);
  assert.equal(s.searchHighlightRanges('הוא גירש את אשתו בשנה שעברה (טלק)',query).length,0);
  assert.equal(s.searchHighlightRanges('שַעְ'+quote+'ל',query).length,1);
  assert.equal(s.searchHighlightRanges('شَغَل',query).length,1);
 }
});

test('search mode hides practice and the original field follows upward scrolling',()=>{
 const toggles=[],top={},els={homePage:{classList:{toggle:(name,on)=>toggles.push([name,on])}},homePractice:{hidden:false},homeSearch:{offsetHeight:68,style:{removeProperty:k=>delete top[k],set top(v){top.top=v}}}};
 let scroll=0;const s={by:id=>els[id],listScrollPosition:()=>scroll,activeView:'home',document:{body:{classList:{contains:()=>false}}}};
 vm.createContext(s);vm.runInContext('let homeSearchMode=false,lastSearchScroll=0,searchHeaderOffset=0;'+['setHomeSearchMode','updateHomeSearchScroll'].map(extract).join('\n'),s);
 s.setHomeSearchMode(true);assert.equal(els.homePractice.hidden,true);
 scroll=300;s.updateHomeSearchScroll();assert.equal(top.top,'-80px');
 scroll=260;s.updateHomeSearchScroll();assert.equal(top.top,'-40px');
 scroll=210;s.updateHomeSearchScroll();assert.equal(top.top,'0px');
 scroll=0;s.updateHomeSearchScroll();assert.equal(top.top,'0px');
 s.setHomeSearchMode(false);assert.equal(els.homePractice.hidden,false);assert.equal(top.top,undefined);
 assert.deepEqual(toggles,[['search-active',true],['search-active',false]]);
});
