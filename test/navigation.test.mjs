import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
const navigation=source.slice(source.indexOf('// Keep native Android/'),source.indexOf('installAppNavigation();')+'installAppNavigation();'.length);
function app(initial) {
  const listeners={},elements={};let pos=0;const entries=[initial||null];
  const classes=()=>({add(){},remove(){},contains(){return false}});
  const s={animations:0,animatePageBack(fn){s.animations++;fn()},cancelPageBackAnimation(){},activeView:'home',selectedLesson:'all',activeListType:'all',listReturnView:'home',sessionId:'set1',order:[{}],featuredIndex:0,
    lessons:[{sheet:'ran'}],menuScrollY:0,drawerCloseTimer:0,lastListScroll:0,
    document:{body:{classList:classes()}},clearTimeout(){},clearDrawerDragStyles(){},unlockPageFromMenu(){},renderFeatured(){},draw(){},listScrollPosition(){return s.window.scrollY},
    by(id){return elements[id]||=( {hidden:true,classList:classes()} )},
    showHome(){s.activeView='home'},showLesson(key=s.selectedLesson){s.selectedLesson=key;s.activeView='lesson'},showList(type){s.listReturnView=s.activeView==='list'?s.listReturnView:s.activeView;s.activeView='list';s.activeListType=type},showQuiz(){s.activeView='quiz'},showSummary(){s.activeView='summary'},
    openMenu(){elements.drawer={hidden:false,classList:classes()}},closeMenu(){s.by('drawer').hidden=true},openSettings(){elements.settingsDrawer={hidden:false,classList:classes()}},closeSettings(){s.by('settingsDrawer').hidden=true}
  };
  s.window={scrollY:0,scrollTo(x,y){this.scrollY=y},addEventListener(k,fn){listeners[k]=fn}};
  s.history={get state(){return entries[pos]},replaceState(v){entries[pos]=structuredClone(v)},pushState(v){entries.splice(++pos);entries[pos]=structuredClone(v)},back(){this.go(-1)},go(n){const next=pos+n;if(next<0||next>=entries.length)return;pos=next;queueMicrotask(()=>listeners.popstate({state:entries[pos]}))}};
  vm.createContext(s);vm.runInContext(navigation,s);s.initializeAppNavigation();return {s,entries,get pos(){return pos}};
}
const tick=()=>new Promise(resolve=>queueMicrotask(resolve));
test('native Back restores list → lesson → home; rerenders add no entries',async()=>{
 const a=app(),s=a.s;s.showLesson('ran');s.window.scrollY=321;s.showList('unseen');s.showList('unseen');assert.equal(a.entries.length,3);
 s.history.back();await tick();assert.equal(s.activeView,'lesson');assert.equal(s.animations,1);assert.equal(s.selectedLesson,'ran');assert.equal(s.window.scrollY,321);
 s.history.back();await tick();assert.equal(s.activeView,'home');assert.equal(a.pos,0);
});
test('Back closes overlays first; repeated close events consume only one entry',async()=>{
 const a=app(),s=a.s;s.showLesson('ran');s.openMenu();s.closeMenu();s.closeMenu();await tick();assert.equal(s.activeView,'lesson');assert.equal(a.pos,1);assert.equal(s.by('drawer').hidden,true);assert.equal(s.animations,0);
 s.showHome();await tick();s.openSettings();s.history.back();await tick();assert.equal(s.activeView,'home');assert.equal(s.by('settingsDrawer').hidden,true);
});
test('quiz answers do not add entries and summary replaces the finished quiz',async()=>{
 const a=app(),s=a.s;s.showLesson('ran');s.showQuiz();s.showQuiz();s.showSummary();assert.equal(a.entries.length,3);
 s.history.back();await tick();assert.equal(s.activeView,'lesson');s.showSummary();assert.equal(s.activeView,'lesson','late completion cannot reopen a departed quiz');
});
test('UI home collapses internal history; menu navigation replaces overlay',async()=>{
 const a=app(),s=a.s;s.showLesson('ran');s.showList('all');s.openMenu();s.showList('favorites');assert.equal(a.entries.length,4);assert.equal(s.history.state.route.overlay,'');
 s.showHome();await tick();assert.equal(a.pos,0);assert.equal(s.activeView,'home');
});
test('reload restores a saved list and stale practice history falls back safely',()=>{
 const saved={qawaemNavigation:1,depth:2,route:{view:'list',lesson:'ran',list:'known',returnView:'lesson',scroll:91}};
 const {s}=app(saved);assert.equal(s.activeView,'list');assert.equal(s.activeListType,'known');assert.equal(s.window.scrollY,91);
 s.restoreAppNavigation({...saved,route:{...saved.route,view:'quiz',session:'old'}});assert.equal(s.activeView,'lesson');
});
test('swipe animation uses existing classes, cancels stale Back and respects reduced motion',()=>{
 const code=source.slice(source.indexOf('function cancelPageBackAnimation('),source.indexOf('\nfunction ',source.indexOf('function animatePageBack(')+1));
 const jobs=new Map(),classes=new Set();let next=0,navigated='';const durations=[];
 const s={pageTransitioning:false,window:{matchMedia:()=>({matches:false})},document:{querySelector:()=>({classList:{add:x=>classes.add(x),remove:(...xs)=>xs.forEach(x=>classes.delete(x))}})},setTimeout:(fn,delay)=>{durations.push(delay);jobs.set(++next,fn);return next},clearTimeout:id=>jobs.delete(id)};
 vm.createContext(s);vm.runInContext(code,s);
 s.animatePageBack(()=>navigated='first');assert(classes.has('page-back-out'));assert.equal(navigated,'');
 s.animatePageBack(()=>navigated='latest');assert.equal(jobs.size,1);
 const [id,fn]=jobs.entries().next().value;jobs.delete(id);fn();assert.equal(navigated,'latest');assert(classes.has('page-back-in'));assert.deepEqual(durations,[133,133,167]);
 s.window.matchMedia=()=>({matches:true});s.animatePageBack(()=>navigated='instant');assert.equal(navigated,'instant');assert.equal(classes.size,0);assert.equal(jobs.size,0);
});
