const API_URL=location.hostname==="arabic-test-5t1.pages.dev"?'https://arabic-staging-api.roy-rachamim.workers.dev':'https://arabicapptest.roy-rachamim.workers.dev';
const GOOGLE_CLIENT_ID='174097869132-96j8tu8po9hot556h35d92267gb52mc2.apps.googleusercontent.com';
const STORAGE_KEY='shway-shway-session-progress-v1';
const USER_CODE_KEY='arabic-app-user-code-v1';
const GOOGLE_SESSION_KEY='arabic-app-google-session-v1';
const GOOGLE_PROFILE_KEY='arabic-app-google-profile-v1';
const VOCABULARY_CACHE_KEY='shway-shway-vocabulary-v2';
const LEGACY_KEYS=['shway-shway-progress-v2','shway-shway-progress-v1'];
let lessons=[],items=[],order=[],index=0,furthestIndex=0,sessionNumber=0,sessionResults={},progress={},favorites=new Set(),dailySet=null,sessionDailyDate='',sessionStartKnown=0,sessionStartStats=null,shuffleOn=true,autoPlayOn=true,practiceDirection='ar-he',transitioning=false,activeView='home',listReturnView='home',featuredIndex=null,featuredTransitioning=false,featurePointerStart=null,wordPointerStart=null,drawerPointerStart=null,selectedLesson='all',sessionLesson='all',activeListType='all',sessionFilter='all',pageTransitioning=false,drawerCloseTimer=null,menuScrollY=0;
let userCode='',cloudSaveTimer=null,cloudSavePending=false,appBootReady=false,reconnectSyncRequested=false,answerViewportHeight=0;
let googleSession='',googleProfile=null;
let activeAudio=null,activeAudioButton=null,audioPauseTimer=null,audioRun=0;
let lastAutoPlayedCard='';
const by=id=>document.getElementById(id);
const form=by('form'),feedback=by('feedback');
const swipeModeKey = 'shway-shway-swipe-practice';
function getSwipeMode() {
  try { return localStorage.getItem(swipeModeKey) !== '0'; }
  catch { return true; }
}
let swipeMode = getSwipeMode();
let cardGesture = null;
const swipeDeadZone = 22;
const swipeTapSlop = 9;
const swipeCard = by('wordCard');
const swipeFaces = by('flipCardFaces');
const swipeFront = by('flipCardFront');
const swipeBack = by('flipCardBack');
const swipeToggle = by('swipeModeToggle');
const AUDIO_ICON='<svg class="audio-glyph" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 8h4l5-4v16l-5-4H3a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M15 8a5.5 5.5 0 0 1 0 8m3-11a9.5 9.5 0 0 1 0 14"/></svg>';
const PAUSE_ICON='<svg class="audio-glyph" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="3" fill="currentColor"/></svg>';
const CHECK_ICON='<svg class="status-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.2 4.2L19 7"/></svg>';
const CROSS_ICON='<svg class="status-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
const SHUFFLE_ICON='<svg class="setting-icon" viewBox="0 0 28 24" aria-hidden="true"><path d="M4 7h4c5 0 6 10 11 10h5M20 13l4 4-4 4M4 17h4c2.5 0 4-2.5 5.5-5M18 7h6M20 3l4 4-4 4"/></svg>';
const SHUFFLE_OFF_ICON='<svg class="setting-icon" viewBox="0 0 28 24" aria-hidden="true"><path d="M4 7h4c5 0 6 10 11 10h5M20 13l4 4-4 4M4 17h4c2.5 0 4-2.5 5.5-5M18 7h6M20 3l4 4-4 4M4 3l20 18"/></svg>';
function restoreAudioIcon(button){if(button)button.innerHTML=AUDIO_ICON}
function showPauseIcon(button){if(button)button.innerHTML=PAUSE_ICON}

function itemKey(q){return q.id||q.w}
function stopAudio(){audioRun++;if(audioPauseTimer){clearTimeout(audioPauseTimer);audioPauseTimer=null}if(activeAudio){activeAudio.pause();activeAudio.currentTime=0}if(activeAudioButton){activeAudioButton.classList.remove('is-playing');restoreAudioIcon(activeAudioButton)}activeAudio=null;activeAudioButton=null}
function audioPath(q,type){return 'audio/'+encodeURIComponent(itemKey(q))+'-'+type+'.mp3'}
function playOneFile(q,type,run){return new Promise((resolve,reject)=>{if(run!==audioRun)return reject(new Error('stopped'));const audio=new Audio(audioPath(q,type));activeAudio=audio;audio.addEventListener('ended',()=>resolve(),{once:true});audio.addEventListener('error',()=>reject(new Error('missing '+type)),{once:true});audio.play().catch(reject)})}
async function playWordAndSentence(q,button){if(!q||!button||button.hidden||button.disabled)return;if(activeAudioButton===button){stopAudio();return}stopAudio();const run=audioRun;activeAudioButton=button;button.classList.remove('is-error');button.classList.add('is-playing');showPauseIcon(button);try{const recordings=await availableRecordings(q);if(run!==audioRun)return;if(recordings.word){await playOneFile(q,'word',run);if(run!==audioRun)return;if(q.s&&recordings.sentence){await new Promise(resolve=>{audioPauseTimer=setTimeout(resolve,300)});audioPauseTimer=null;}}if(run!==audioRun)return;if(q.s&&recordings.sentence)await playOneFile(q,'sentence',run);if(run===audioRun)stopAudio()}catch(error){if(run!==audioRun)return;stopAudio();button.classList.add('is-error');button.title='חסר קובץ אודיו למילה או למשפט';setTimeout(()=>{button.classList.remove('is-error');restoreAudioIcon(button);button.title='השמעת המילה והמשפט'},1800)}}
const audioAvailability = new Map();

function availableRecordings(word) {
  const id = itemKey(word);
  if (!audioAvailability.has(id)) {
    const check = async type => {
      try {
        const response = await fetch(audioPath(word,type),{method:'HEAD'});
        const mime = response.headers.get('content-type') || '';
        return response.ok && /^(audio\/|application\/octet-stream)/i.test(mime);
      } catch {
        audioAvailability.delete(id);
        return false;
      }
    };
    audioAvailability.set(id,Promise.all([check('word'),check('sentence')])
      .then(([wordAudio,sentenceAudio])=>({word:wordAudio,sentence:sentenceAudio})));
  }
  return audioAvailability.get(id);
}

async function configureAudioButton(button,word,allowed=true) {
  const request = {};
  button.audioRequest = request;
  button.hidden = true;
  restoreAudioIcon(button);
  if (!word || !allowed) return;
  const recordings = await availableRecordings(word);
  if (button.audioRequest !== request) return;
  const playable = recordings.word || (word.s && recordings.sentence);
  button.hidden = !playable;
  if (!playable) return;
  const label = recordings.word && word.s && recordings.sentence ? 'השמעת המילה ואז המשפט'
    : recordings.word ? 'השמעת המילה' : 'השמעת המשפט';
  button.title = label;
  button.setAttribute('aria-label',label);
}

function setAudioButton(word,prefix,allowed=true) {
  return configureAudioButton(by(prefix+'Audio'),word,allowed);
}

let listAudioObserver;
function loadListAudio(container,words) {
  listAudioObserver?.disconnect();
  const byId = new Map(words.map(word=>[itemKey(word),word]));
  const rows = container.querySelectorAll('[data-word-progress]');
  const prepare = row => {
    const button = row.querySelector('[data-audio-id]');
    if (button) configureAudioButton(button,byId.get(button.dataset.audioId));
  };
  if (!('IntersectionObserver' in window)) {
    rows.forEach(prepare);
    return;
  }
  listAudioObserver = new IntersectionObserver((entries,observer)=>{
    for (const {target,isIntersecting} of entries) {
      if (!isIntersecting) continue;
      observer.unobserve(target);
      prepare(target);
    }
  },{rootMargin:'160px'});
  rows.forEach(row=>listAudioObserver.observe(row));
}
const STAR_ICON='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.7c.65 0 1.16.39 1.45 1.05l2.22 4.46 4.92.72c.72.1 1.16.57 1.16 1.2 0 .39-.2.77-.54 1.08l-3.56 3.47.84 4.9c.12.72-.2 1.29-.8 1.5-.38.15-.82.08-1.22-.14L12 18.62l-4.47 2.35c-.65.34-1.3.26-1.67-.2-.23-.3-.3-.7-.23-1.1l.85-4.9-3.56-3.47c-.52-.5-.66-1.14-.34-1.66.2-.34.56-.55.98-.61l4.92-.72 2.22-4.46c.29-.66.8-1.05 1.3-1.05Z"/></svg>'
function setFavoriteButton(button,q){if(!button)return;const selected=Boolean(q&&favorites.has(itemKey(q)));button.innerHTML=STAR_ICON;button.classList.toggle('is-favorite',selected);button.setAttribute('aria-pressed',String(selected));button.setAttribute('aria-label',selected?'הסרה מהמועדפים':'הוספה למועדפים');button.dataset.favoriteId=q?itemKey(q):''}
function toggleFavorite(id){if(!id)return;if(favorites.has(id))favorites.delete(id);else favorites.add(id);saveState();updateCounts();setFavoriteButton(by('featuredFavorite'),items.find(q=>itemKey(q)===by('featuredFavorite')?.dataset.favoriteId)||items.find(q=>itemKey(q)===id));setFavoriteButton(by('quizFavorite'),order[index]);setFavoriteButton(by('flipFavorite'),order[index]);if(activeView==='list')showList(activeListType)}
const typeLabels={noun:'שם עצם',verb:'פועל',adj:'שם תואר',adjective:'שם תואר',particle:'מילת תפקוד', 'prep/adj':'מילת יחס / שם תואר',expression:'ביטוי',prep:'מילת יחס',masdar:'מצדר',phrase:'צירוף',participle:'בינוני',adv:'תואר הפועל',quantifier:'מילת כמות','noun/adj':'שם עצם / שם תואר','adj/adv':'שם תואר / תואר הפועל','noun/adv':'שם עצם / תואר הפועל',adverb:'תואר הפועל',preposition:'מילת יחס'};
function translateMeta(value){const t=String(value||'').trim();return typeLabels[t.toLowerCase()]||t}
function metaValues(value){return String(value||'').split('·').map(v=>translateMeta(v.trim())).filter(Boolean)}
function escapeHtml(value){return String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]))}
function reviewStepHtml(word) {
  const record = progress[itemKey(word)];
  const count = record?.status === 'retry' ? record.successes : 0;
  return count === 1 || count === 2
    ? '<span class="review-step" dir="ltr" aria-label="'+count+' הצלחות מתוך 3">'+count+'/3</span>'
    : '';
}
function renderMetaTags(element,value,word){element.innerHTML=metaValues(value).map(v=>'<button class="meta-tag" type="button" data-tag="'+escapeHtml(v)+'" aria-label="הצגת כל המילים עם הטאג '+escapeHtml(v)+'">'+escapeHtml(v)+'</button>').join('')+(word?reviewStepHtml(word):'')}
function metaTagsHtml(value, word){return '<div class="meta-tags">'+metaValues(value).map(v=>'<button class="meta-tag" type="button" data-tag="'+escapeHtml(v)+'" aria-label="הצגת כל המילים עם הטאג '+escapeHtml(v)+'">'+escapeHtml(v)+'</button>').join('')+(word?reviewStepHtml(word):'')+'</div>'}
function shuffled(a){return [...a].sort(()=>Math.random()-.5)}
function normalizeTransliteration(value){
  return String(value||'')
    .normalize('NFC')
    .replace(/\u0651/g,'\u05BC')
}
function normalizeHebrew(value){return String(value||'').normalize('NFKD').replace(/[\u0591-\u05C7]/g,'').replace(/["'׳״.,!?;:()\-]/g,' ').replace(/\s+/g,' ').trim().toLowerCase()}
function matchesLocally(answer,meanings){const normalized=normalizeHebrew(answer);return meanings.some(m=>normalizeHebrew(m)===normalized)}
function normalizeArabic(value){return String(value||'').normalize('NFKD').replace(/[\u064B-\u065F\u0670\u0640]/g,'').replace(/[إأآٱ]/g,'ا').replace(/ى/g,'ي').replace(/["'.,!?;:()\-]/g,' ').replace(/\s+/g,' ').trim()}
function matchesArabic(answer,word){return normalizeArabic(answer)===normalizeArabic(word)}
function grammar(type,binyan){const raw=(type||'').trim(),t=raw.toLowerCase(),b=(binyan||'').trim();return (typeLabels[t]||raw||'ללא סיווג')+((t==='verb'||t==='masdar')&&b?' · בניין '+b:'')}
function parseCsv(text){const rows=[];let row=[],cell='',quoted=false;for(let i=0;i<text.length;i++){const c=text[i],n=text[i+1];if(c==='"'&&quoted&&n==='"'){cell+='"';i++}else if(c==='"')quoted=!quoted;else if(c===','&&!quoted){row.push(cell);cell=''}else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&n==='\n')i++;row.push(cell);if(row.some(v=>v!==''))rows.push(row);row=[];cell=''}else cell+=c}row.push(cell);if(row.some(v=>v!==''))rows.push(row);return rows}
function fixVocabularyItem(item){if(item.id==='sherif_0009')item.m=['גר'];item.tr=normalizeTransliteration(item.tr);item.f=metaValues(item.f).join(' · ');return item}
function rowsToItems(rows,lesson){if(rows.length<2)return[];const h=rows[0].map(v=>v.trim().toLowerCase()),col=n=>h.indexOf(n.toLowerCase());return rows.slice(1).map((r,i)=>{const active=col('Active')<0?'TRUE':String(r[col('Active')]||'').trim().toUpperCase();return fixVocabularyItem({id:r[col('ID')]||lesson.sheet+'_'+(i+1),lesson:lesson.sheet,w:(r[col('Arabic')]||'').trim(),m:(r[col('Hebrew')]||'').split(/\s*\/\s*/).filter(Boolean),tr:(r[col('Transliteration')]||'').trim(),f:grammar(r[col('Type')],r[col('Binyan')]),s:col('Example')<0?'':(r[col('Example')]||'').trim(),t:col('Example Hebrew')<0?'':(r[col('Example Hebrew')]||'').trim(),active:!['FALSE','0','NO'].includes(active)})}).filter(q=>q.w&&q.m.length&&q.active)}
function rowsToLessons(rows){if(rows.length<2)return[];const h=rows[0].map(v=>v.trim().toLowerCase()),col=n=>h.indexOf(n.toLowerCase());return rows.slice(1).map(r=>({sheet:String(r[col('Sheet')]||'').trim(),title:String(r[col('Title')]||'').trim(),source:String(r[col('Source')]||'').trim(),active:!['FALSE','0','NO'].includes(String(r[col('Active')]||'').trim().toUpperCase()),order:Number(r[col('Order')])||999})).filter(l=>l.sheet&&l.title&&l.active).sort((a,b)=>a.order-b.order)}
function loadCachedVocabulary(){try{const cached=JSON.parse(localStorage.getItem(VOCABULARY_CACHE_KEY)||'null');if(!cached?.lessons?.length||!cached?.items?.length)return false;lessons=cached.lessons;items=cached.items.map(fixVocabularyItem);return true}catch{return false}}
function finishBoot(){document.body.classList.remove('app-booting');by('homeLoading').hidden=true;if(!appBootReady){appBootReady=true;if(reconnectSyncRequested){reconnectSyncRequested=false;loadState()}}}
async function loadVocabulary(){try{const lessonResponse=await fetch(`${API_URL}?action=lessons`,{cache:'no-store'});if(!lessonResponse.ok)throw new Error('Lessons API '+lessonResponse.status);lessons=rowsToLessons(parseCsv(await lessonResponse.text()));const groups=await Promise.all(lessons.map(async lesson=>{const response=await fetch(`${API_URL}?action=vocabulary&sheet=${encodeURIComponent(lesson.sheet)}`,{cache:'no-store'});if(!response.ok)throw new Error('Vocabulary API '+response.status);return rowsToItems(parseCsv(await response.text()),lesson)}));items=groups.flat();if(!lessons.length||!items.length)throw new Error('לא נמצאו שיעורים פעילים');localStorage.setItem(VOCABULARY_CACHE_KEY,JSON.stringify({lessons,items,savedAt:new Date().toISOString()}));return{cached:false}}catch(error){let cached=null;try{cached=JSON.parse(localStorage.getItem(VOCABULARY_CACHE_KEY)||'null')}catch{}if(!cached?.lessons?.length||!cached?.items?.length)throw error;lessons=cached.lessons;items=cached.items.map(fixVocabularyItem);return{cached:true}}}
async function api(body){const response=await fetch(API_URL,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const data=await response.json();if(!response.ok){const error=new Error(data.error||'שגיאה בחיבור ל-AI');error.status=response.status;error.retryAfter=response.headers.get('Retry-After');throw error}return data}

function makeUserCode(){const bytes=new Uint8Array(16);crypto.getRandomValues(bytes);return [...bytes].map(value=>value.toString(16).padStart(2,'0')).join('')}
function getUserCode(){let code=(localStorage.getItem(USER_CODE_KEY)||'').trim().toLowerCase();if(!/^[a-f0-9]{32}$/.test(code)){code=makeUserCode();localStorage.setItem(USER_CODE_KEY,code)}return code}
function setCloudStatus(text,error=false){const el=by('cloudStatus');if(!el)return;el.textContent=text;el.classList.toggle('error',error)}
addEventListener('offline',()=>{clearTimeout(cloudSaveTimer);setCloudStatus('אין חיבור לאינטרנט; ההתקדמות נשמרת במכשיר הזה ותסונכרן כשיחזור החיבור',true)});
addEventListener('online',()=>{setCloudStatus('החיבור חזר; מסנכרן את ההתקדמות…');if(appBootReady)loadState();else reconnectSyncRequested=true});
function statePayload(){return{version:9,sessionNumber,progress,favorites:[...favorites],dailySet,current:{ids:order.map(itemKey),index,furthestIndex,results:sessionResults,lesson:sessionLesson,filter:sessionFilter,dailyDate:sessionDailyDate,startKnown:sessionStartKnown,startStats:sessionStartStats},selectedLesson,shuffleOn,autoPlayOn,practiceDirection,savedAt:new Date().toISOString()}}
function applySavedState(saved){if(!saved||typeof saved!=='object')return;sessionNumber=saved.sessionNumber||0;progress=saved.progress||{};favorites=new Set(Array.isArray(saved.favorites)?saved.favorites.filter(id=>typeof id==='string'&&id.length<=160):[]);dailySet=saved.dailySet&&/^\d{4}-\d{2}-\d{2}$/.test(saved.dailySet.date)&&Array.isArray(saved.dailySet.ids)?saved.dailySet:null;sessionDailyDate=saved.current?.dailyDate||'';shuffleOn=saved.shuffleOn!==false;autoPlayOn=saved.autoPlayOn!==false;practiceDirection=saved.practiceDirection==='he-ar'?'he-ar':'ar-he';selectedLesson=saved.selectedLesson||'all';sessionLesson=saved.current?.lesson||'all';sessionFilter=saved.current?.filter||'all';sessionStartKnown=Number.isFinite(saved.current?.startKnown)?saved.current.startKnown:Object.values(progress).filter(p=>p?.status==='known').length;sessionStartStats=saved.current?.startStats||null;const ids=saved.current?.ids||[];order=ids.map(id=>items.find(q=>itemKey(q)===id)).filter(Boolean);index=Math.min(saved.current?.index||0,Math.max(0,order.length-1));furthestIndex=Math.min(Math.max(index,saved.current?.furthestIndex??index),Math.max(0,order.length-1));sessionResults=saved.current?.results||{}}
function loadLocalState(){try{const local=JSON.parse(localStorage.getItem(STORAGE_KEY)||'null');if(!local)return false;applySavedState(local);return true}catch(error){console.error(error);return false}}
function mergeWordProgress(first,second){if(!first)return second;if(!second)return first;const a=Date.parse(first.updatedAt||'')||0,b=Date.parse(second.updatedAt||'')||0;if(a||b)return b>a?second:first;if(first.status==='retry'||second.status==='retry'){const retries=[first,second].filter(value=>value.status==='retry');return retries.sort((x,y)=>(x.successes||0)-(y.successes||0))[0]}return first.status==='known'?first:second}
function mergeProgressStates(first,second){if(!first)return second;if(!second)return first;const a=Date.parse(first.savedAt||'')||0,b=Date.parse(second.savedAt||'')||0,newer=b>a?second:first,merged=JSON.parse(JSON.stringify(newer));merged.progress={};const ids=new Set([...Object.keys(first.progress||{}),...Object.keys(second.progress||{})]);for(const id of ids)merged.progress[id]=mergeWordProgress(first.progress?.[id],second.progress?.[id]);merged.sessionNumber=Math.max(first.sessionNumber||0,second.sessionNumber||0);merged.favorites=[...new Set([...(first.favorites||[]),...(second.favorites||[])].filter(id=>typeof id==='string'&&id.length<=160))];merged.dailySet=newer.dailySet||first.dailySet||second.dailySet||null;merged.savedAt=new Date(Math.max(a,b,Date.now())).toISOString();return merged}
async function pushCloudState(payload=statePayload()){cloudSavePending=true;try{const result=await api({action:'save-progress',userId:userCode,sessionToken:googleSession,state:payload});if(result?.state?.progress){for(const [id,remoteWord] of Object.entries(result.state.progress))progress[id]=mergeWordProgress(progress[id],remoteWord);const mergedLocal=statePayload();localStorage.setItem(STORAGE_KEY,JSON.stringify(mergedLocal));if(items.length)updateCounts()}cloudSavePending=false;setCloudStatus('ההתקדמות נשמרה בענן · '+Object.keys(progress).length+' מילים עם התקדמות');return result}catch(error){cloudSavePending=false;console.error(error);setCloudStatus('ההתקדמות נשמרה במכשיר הזה, אך לא ניתן לסנכרן כרגע',true);return null}}
function scheduleCloudSave(payload){clearTimeout(cloudSaveTimer);if(!navigator.onLine){setCloudStatus('ההתקדמות נשמרה במכשיר הזה ותסונכרן כשיחזור החיבור',true);return}setCloudStatus('נשמר במכשיר הזה; מסנכרן לענן…');cloudSaveTimer=setTimeout(()=>pushCloudState(payload),450)}
function saveState(){const payload=statePayload();localStorage.setItem(STORAGE_KEY,JSON.stringify(payload));if(!localStorage.getItem(STORAGE_KEY))throw new Error('הדפדפן לא שמר את ההתקדמות');scheduleCloudSave(payload)}
function migrateLegacy(){for(const key of LEGACY_KEYS){try{const old=JSON.parse(localStorage.getItem(key)||'null');if(!old)continue;for(const ref of old.known||[]){const id=typeof ref==='string'?ref:ref.id;if(id)progress[id]={status:'known',successes:3,dueSet:null}}for(const ref of old.retry||[]){const id=typeof ref==='string'?ref:ref.id;if(id)progress[id]={status:'retry',successes:0,dueSet:2}}if(typeof old.shuffle==='boolean')shuffleOn=old.shuffle;return}catch{}}}
async function loadState(){let local=null;try{local=JSON.parse(localStorage.getItem(STORAGE_KEY)||'null')}catch(error){console.error(error)}try{const cloud=await api({action:'progress-read',...(googleSession?{sessionToken:googleSession}:{userId:userCode})});const remote=cloud.found?cloud.state:null;if(googleSession){const merged=mergeProgressStates(remote,local);if(merged){applySavedState(merged);localStorage.setItem(STORAGE_KEY,JSON.stringify(merged));await pushCloudState(merged);setCloudStatus((remote?'ההתקדמות סונכרנה מהענן':'ההתקדמות הועלתה לענן')+' · '+Object.keys(progress).length+' מילים עם התקדמות');return}migrateLegacy();if(Object.keys(progress).length)saveState();else setCloudStatus('השמירה בענן מוכנה · אין עדיין התקדמות');return}if(remote&&(!local||String(remote.savedAt||'')>=String(local.savedAt||''))){applySavedState(remote);localStorage.setItem(STORAGE_KEY,JSON.stringify(remote));setCloudStatus('ההתקדמות נטענה מהענן · '+Object.keys(progress).length+' מילים עם התקדמות');return}if(local){applySavedState(local);await pushCloudState(local);return}migrateLegacy();if(Object.keys(progress).length)saveState();else setCloudStatus('השמירה בענן מוכנה · אין עדיין התקדמות')}catch(error){console.error(error);if(local)applySavedState(local);else migrateLegacy();setCloudStatus(navigator.onLine?'הענן לא זמין; ההתקדמות נשמרה במכשיר הזה':'אין חיבור לאינטרנט; ההתקדמות נשמרת במכשיר הזה',true)}}
function stateOf(q){return progress[itemKey(q)]?.status||'unseen'}
function matchesLearningFilter(word, filter) {
  const state = stateOf(word);
  if (filter !== 'learning' && filter !== 'needs-review') return state === filter;
  if (state !== 'retry') return false;
  const hasSuccess = (progress[itemKey(word)]?.successes || 0) > 0;
  return filter === 'learning' ? hasSuccess : !hasSuccess;
}
function getStats(list=items) {
  const count = filter => list.filter(word => matchesLearningFilter(word,filter)).length;
  const known = count('known'), unseen = count('unseen'), red = count('needs-review'), orange = count('learning');
  return {all:list.length,known,unseen,retry:red+orange,red,orange};
}
function setRing(id,count,total,color){const ring=by(id);ring.style.setProperty('--p',total?Math.round(count/total*100):0);ring.style.setProperty('--ring',color)}
function lessonItems(key=selectedLesson){return key==='all'?items:items.filter(q=>q.lesson===key)}
function lessonTitle(key=selectedLesson){return key==='all'?'כל המילים':lessons.find(l=>l.sheet===key)?.title||key}
function updateCounts(){const all=getStats(),scope=getStats(lessonItems());by('totalCount').textContent=all.all;by('knownCount').textContent=all.known;by('unseenCount').textContent=all.unseen;by('retryCount').textContent=all.retry;by('homeAllCount').textContent=scope.all;by('homeUnseenCount').textContent=scope.unseen;by('homeRetryCount').textContent=scope.red;by('lessonKnownCount').textContent=scope.known;by('lessonLearningCount').textContent=scope.orange;by('homeFavoritesStats').innerHTML=lessonStatsHtml(getStats(items.filter(q=>favorites.has(itemKey(q)))));by('allLessonsStats').innerHTML=lessonStatsHtml(all);setRing('knownRing',scope.known,scope.all,'var(--green)');setRing('learningRing',scope.orange,scope.all,'var(--orange)');setRing('unseenRing',scope.unseen,scope.all,'var(--unseen-progress)');setRing('retryRing',scope.red,scope.all,'var(--red)');}

function lessonStatsHtml(stats) {
  return '<span><b class="lesson-count-total">'+stats.all+'</b> מילים</span>'
    + '<span><b class="lesson-count-known">'+stats.known+'</b> ידועות</span>'
    + '<span><b class="lesson-count-learning">'+stats.orange+'</b> בתהליך</span>'
    + '<span><b class="lesson-count-review">'+stats.red+'</b> לחזרה</span>';
}
function wordProgressColor(word) {
  const state = stateOf(word);
  if (state === 'known' || state === 'unseen') return state;
  return matchesLearningFilter(word,'learning') ? 'learning' : 'needs-review';
}
function renderLessonList(){by('lessonList').innerHTML=lessons.map(lesson=>{const list=lessonItems(lesson.sheet),s=getStats(list),pct=count=>s.all?count/s.all*100:0;return '<button class="lesson-card" type="button" data-lesson="'+escapeHtml(lesson.sheet)+'"><span class="lesson-copy"><strong>'+escapeHtml(lesson.title)+'</strong><span class="lesson-progress"><i class="known" style="width:'+pct(s.known)+'%"></i><i style="width:'+pct(s.orange)+'%;background:var(--orange)"></i><i class="retry" style="width:'+pct(s.red)+'%"></i><i class="unseen" style="width:'+pct(s.unseen)+'%"></i></span><span class="lesson-meta">'+lessonStatsHtml(s)+'</span></span><span class="lesson-arrow" aria-hidden="true">›</span></button>'}).join('');by('lessonList').querySelectorAll('[data-lesson]').forEach(button=>button.addEventListener('click',()=>showLesson(button.dataset.lesson)))}
function renderFeatured(){stopAudio();const pool=lessonItems();if(!pool.length)return;if(featuredIndex===null||featuredIndex>=pool.length)featuredIndex=Math.floor(Math.random()*pool.length);const q=pool[featuredIndex];by('featuredCard').dataset.wordProgress=wordProgressColor(q);setFavoriteButton(by('featuredFavorite'),q);by('featuredWord').textContent=q.w;by('featuredTranslit').textContent='('+q.tr+')';by('featuredMeaning').textContent=q.m.join(' / ');renderMetaTags(by('featuredMeta'), q.f, q);by('featuredSentence').innerHTML=q.s?highlightWord(q):'למילה הזאת עדיין לא נוסף משפט לדוגמה בגיליון.';setAudioButton(q,'featured')}
function renderHome(){renderLessonList();renderHomeTags();updateCounts()}
function renderHomeTags(){const tags=[...new Set(items.flatMap(q=>metaValues(q.f)))].sort((a,b)=>a.localeCompare(b,'he'));by('homeTagRows').innerHTML=tags.map(tag=>'<button class="meta-tag" type="button" data-tag="'+escapeHtml(tag)+'" aria-label="הצגת כל המילים עם התג '+escapeHtml(tag)+'">'+escapeHtml(tag)+'</button>').join('')}
function changeFeatured(delta){const pool=lessonItems();if(activeView!=='lesson'||featuredTransitioning||pool.length<2)return;featuredTransitioning=true;const card=by('featuredCard'),outClass=delta>0?'swipe-out-next':'swipe-out-previous',inClass=delta>0?'swipe-in-next':'swipe-in-previous';card.classList.add(outClass);setTimeout(()=>{card.classList.remove(outClass);featuredIndex=(featuredIndex+delta+pool.length)%pool.length;renderFeatured();card.classList.add(inClass);setTimeout(()=>{card.classList.remove(inClass);featuredTransitioning=false},300)},280)}
function animatePageBack(navigate){if(pageTransitioning)return;pageTransitioning=true;const wrap=document.querySelector('.wrap');wrap.classList.add('page-back-out');setTimeout(()=>{wrap.classList.remove('page-back-out');navigate();wrap.classList.add('page-back-in');setTimeout(()=>{wrap.classList.remove('page-back-in');pageTransitioning=false},300)},240)}
function resetFeaturedCard(card){card.classList.remove('dragging','drag-dismiss');card.style.transition='';card.style.transform='';card.style.opacity=''}
function finishFeaturedDrag(dx){const card=by('featuredCard'),pool=lessonItems();if(!pool.length){resetFeaturedCard(card);featuredTransitioning=false;return}featuredTransitioning=true;card.classList.remove('dragging');card.classList.add('drag-dismiss');card.style.transition='transform .22s ease-in,opacity .22s ease-in';card.style.transform=`translateX(${dx<0?'-125%':'125%'}) rotate(${dx<0?-5:5}deg)`;card.style.opacity='0';setTimeout(()=>{featuredIndex=(featuredIndex+(dx<0?1:-1)+pool.length)%pool.length;renderFeatured();card.style.transition='none';card.style.transform=`translateX(${dx<0?'75px':'-75px'})`;card.style.opacity='0';requestAnimationFrame(()=>requestAnimationFrame(()=>{card.style.transition='transform .28s ease-out,opacity .28s ease-out';card.style.transform='translateX(0)';card.style.opacity='1';setTimeout(()=>{resetFeaturedCard(card);featuredTransitioning=false},290)}))},220)}
function cancelFeaturedDrag(){const card=by('featuredCard');card.classList.remove('dragging');card.style.transition='transform .22s ease-out,opacity .22s ease-out';card.style.transform='translateX(0) rotate(0)';card.style.opacity='1';setTimeout(()=>resetFeaturedCard(card),230)}
function hidePages(){if(activeView!=='list')restorePageHeader();by('settingsButton').hidden=true;by('listBack').hidden=true;by('homePage').hidden=true;by('lessonPage').hidden=true;by('quizPage').hidden=true;by('summaryPage').hidden=true;by('listPage').hidden=true}
function showHome(){closeAllDrawers();activeView='home';by('headerHomeButton').hidden=true;hidePages();by('settingsButton').hidden=false;by('homePage').hidden=false;renderHome()}
function showLesson(key=selectedLesson){closeAllDrawers();selectedLesson=key;featuredIndex=null;activeView='lesson';by('headerHomeButton').hidden=false;by('settingsButton').hidden=true;hidePages();by('lessonPage').hidden=false;by('lessonTitle').textContent=lessonTitle();by('practiceButton').textContent=selectedLesson==='all'?'תרגול מכל המילים':'תרגול השיעור';updateCounts();renderFeatured();saveState()}
function localDateKey(date=new Date()){const y=date.getFullYear(),m=String(date.getMonth()+1).padStart(2,'0'),d=String(date.getDate()).padStart(2,'0');return y+'-'+m+'-'+d}
function continueLearning(){selectedLesson='all';const today=localDateKey(),unfinished=order.length&&sessionLesson==='all'&&sessionFilter==='all'&&Object.keys(sessionResults).length<order.length;if(dailySet?.date===today&&dailySet.ids?.length){if(sessionDailyDate===today&&unfinished){showQuiz();draw();return}buildSession('all',{fixedIds:dailySet.ids,dailyDate:today});return}buildSession('all',{dailyDate:today})}

function buildSession(filter=sessionFilter,options={}){sessionNumber++;sessionResults={};index=0;furthestIndex=0;sessionLesson=selectedLesson;sessionFilter=filter||'all';sessionDailyDate=options.dailyDate||'';sessionStartStats=getStats();sessionStartKnown=sessionStartStats.known;const tag=sessionFilter.startsWith('tag:')?sessionFilter.slice(4):'',fullPool=tag||sessionFilter==='favorites'?items:lessonItems(sessionLesson),pool=tag?fullPool.filter(q=>metaValues(q.f).includes(tag)):sessionFilter==='favorites'?fullPool.filter(q=>favorites.has(itemKey(q))):sessionFilter==='all'?fullPool:fullPool.filter(q=>matchesLearningFilter(q,sessionFilter));if(!pool.length){sessionNumber--;sessionDailyDate='';alert('אין כרגע מילים ברשימה הזאת לתרגול.');return}if(options.fixedIds){const byId=new Map(items.map(q=>[itemKey(q),q]));order=options.fixedIds.map(id=>byId.get(id)).filter(q=>q&&pool.includes(q)).slice(0,10)}else if(sessionFilter==='all'){const eligible=pool.filter(q=>{const p=progress[itemKey(q)];return p?.status==='retry'&&(p.dueSet||0)<=sessionNumber}),bySuccess=count=>shuffled(eligible.filter(q=>(progress[itemKey(q)]?.successes||0)===count)),reviewTarget=Math.min(eligible.length,4),reviews=[...bySuccess(2),...bySuccess(1),...bySuccess(0)].slice(0,reviewTarget),used=new Set(reviews.map(itemKey)),unseen=shuffled(pool.filter(q=>stateOf(q)==='unseen'&&!used.has(itemKey(q)))),known=shuffled(pool.filter(q=>stateOf(q)==='known'&&!used.has(itemKey(q)))),waiting=shuffled(pool.filter(q=>stateOf(q)==='retry'&&!used.has(itemKey(q))));order=[...reviews,...unseen,...known,...waiting].slice(0,10)}else order=shuffled(pool).slice(0,10);if(!order.length){sessionNumber--;sessionDailyDate='';alert('אין כרגע מילים ברשימה הזאת לתרגול.');return}if(shuffleOn&&!options.fixedIds)order=shuffled(order);if(options.dailyDate&&dailySet?.date!==options.dailyDate&&dailySet?.ids?.length){const previous=new Set(dailySet.ids),sameSet=order.length===dailySet.ids.length&&order.every(q=>previous.has(itemKey(q)));if(sameSet){const replacement=shuffled(pool.filter(q=>!previous.has(itemKey(q))&&!order.some(current=>itemKey(current)===itemKey(q))))[0];if(replacement)order[order.length-1]=replacement}}if(options.dailyDate)dailySet={date:options.dailyDate,ids:order.map(itemKey)};saveState();showQuiz();draw()}function buildMistakeReview(){const mistakes=order.filter(q=>sessionResults[itemKey(q)]?.status!=='correct');if(!mistakes.length)return;sessionNumber++;sessionResults={};index=0;furthestIndex=0;sessionStartStats=getStats();sessionStartKnown=sessionStartStats.known;order=shuffleOn?shuffled(mistakes):mistakes;saveState();showQuiz();draw()}
function currentResult(){return sessionResults[itemKey(order[index])]}
function highlightWord(q){if(!q.s)return'';const marks='[\\u064B-\\u065F\\u0670]*',escape=c=>c.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+marks,words=q.w.trim().split(/\s+/).map(word=>word.replace(/[\u064B-\u065F\u0670]/g,'')),isVerb=/פועל/.test(q.f||''),parts=words.map((word,i)=>{const ending=isVerb&&i===words.length-1?'(?:وا|ت|نا|تم|ن)?':'';return'(?:[وبفكل]'+marks+')?(?:ا?ل'+marks+')?'+[...word].map(escape).join('')+ending}),token=parts.join('\\s+'),safeSentence=escapeHtml(q.s),boundary='[^\\p{Script=Arabic}\\p{M}]';return safeSentence.replace(new RegExp('(^|'+boundary+')('+token+')(?=$|'+boundary+')','u'),(_,before,match)=>before+'<span class="target">'+match+'</span>')}
function highlightHebrew(q){if(!q.t)return'';let stem=q.m.find(m=>q.t.includes(m))||q.m.map(m=>m.replace(/ים$/,'')).find(m=>q.t.includes(m))||q.m[0];const safe=stem.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),safeTranslation=escapeHtml(q.t);return safeTranslation.replace(new RegExp('[א-ת״׳]*'+safe+'[א-ת״׳]*','u'),m=>'<span class="target">'+m+'</span>')}

function renderSessionProgress(){const progressEl=by('sessionProgress'),segments=order.map((q,i)=>{const r=sessionResults[itemKey(q)],classes=[];if(r?.status)classes.push(r.status);if(i===furthestIndex&&!r)classes.push('frontier');if(i===index)classes.push('current');return '<span class="progress-item">'+(i===index?'<b id="counter" class="progress-counter">'+(index+1)+'/'+order.length+'</b>':'')+'<i class="progress-segment '+classes.join(' ')+'"></i></span>'}).join('');progressEl.innerHTML=segments}
function updateDirectionControls(){const reverse=practiceDirection==='he-ar',button=by('directionToggleButton'),arrow=reverse?'m15 5-7 7 7 7':'m9 5 7 7-7 7';button.innerHTML='<span>ע</span><svg class="setting-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="'+arrow+'"/></svg><span>ع</span>';button.setAttribute('aria-label',reverse?'כיוון התרגול: מעברית לערבית. לחיצה תחליף כיוון':'כיוון התרגול: מערבית לעברית. לחיצה תחליף כיוון')}
function setPracticeDirection(direction){practiceDirection=direction==='he-ar'?'he-ar':'ar-he';updateDirectionControls();saveState();if(activeView==='quiz')draw()}
function updateAutoPlayControl(){const button=by('autoPlayButton');if(!button)return;button.classList.toggle('active',autoPlayOn);button.setAttribute('aria-pressed',String(autoPlayOn));button.setAttribute('aria-label','ניגון אוטומטי: '+(autoPlayOn?'פעיל':'כבוי'))}
function setAutoPlay(enabled){autoPlayOn=Boolean(enabled);updateAutoPlayControl();if(!autoPlayOn)stopAudio();saveState()}
function autoPlayCard(word, audioReady) {
  const key = sessionNumber+':'+index+':'+itemKey(word);
  const button = by('quizAudio');
  if (!autoPlayOn || lastAutoPlayedCard === key || swipeFront.inert) return;
  Promise.resolve(audioReady).then(()=>{
    if (activeView !== 'quiz' || order[index] !== word || !autoPlayOn || button.hidden || swipeFront.inert || lastAutoPlayedCard === key) return;
    lastAutoPlayedCard = key;
    playWordAndSentence(word,button);
  });
}
function draw(){stopAudio();const q=order[index];if(!q)return;by('wordCard').dataset.wordProgress=wordProgressColor(q);const reverse=!swipeMode&&practiceDirection==='he-ar';renderSwipeCard(q);by('quizPage').classList.toggle('reverse-direction',reverse);const audioReady=setAudioButton(q,'quiz',!reverse);setFavoriteButton(by('quizFavorite'),q);const result=currentResult();renderSessionProgress();by('arabicWord').textContent=reverse?q.m.join(' / '):q.w;by('wordTranslit').hidden=reverse;by('wordTranslit').textContent=reverse?'':'('+q.tr+')';renderMetaTags(by('meta'), q.f, q);by('arabicSentence').innerHTML=reverse?(q.t?highlightHebrew(q):'למשפט הזה עדיין לא נוסף תרגום בגיליון.'):(q.s?highlightWord(q):'למילה הזאת עדיין לא נוסף משפט לדוגמה בגיליון.');by('word').placeholder=reverse?'כתבו את המילה בערבית':'תרגום המילה';by('word').setAttribute('aria-label',reverse?'המילה בערבית':'תרגום המילה');by('previousButton').disabled=index===0;by('word').value=result?.answer||'';if(swipeMode){form.hidden=true;feedback.hidden=true}else if(result){form.hidden=true;renderFeedback(q,result)}else{const button=by('checkButton');form.hidden=false;feedback.hidden=true;button.disabled=false;button.classList.remove('is-loading');button.removeAttribute('aria-busy');button.textContent='בדיקה'}by('nextButton').textContent=result?(index===order.length-1?'סיום הסט':'מילה הבאה'):(index===order.length-1?'דילוג וסיום':'דילוג');updateCounts();if(!reverse)autoPlayCard(q,audioReady)}
function renderFeedback(q,result){const ok=result.status==='correct',reverse=practiceDirection==='he-ar';feedback.hidden=false;const hasAnswer=!ok&&Boolean(String(result.answer||'').trim());by('wrongAnswerBox').hidden=!hasAnswer;if(hasAnswer)by('mine').textContent=result.answer;by('correct').textContent=reverse?q.w:(ok?q.m.join(' / '):(result.correction||q.m.join(' / ')));by('correctSentence').innerHTML=reverse?(q.s?highlightWord(q):'למילה הזאת עדיין לא נוסף משפט לדוגמה בגיליון.'):(q.t?highlightHebrew(q):'למשפט הזה עדיין לא נוסף תרגום בגיליון.');by('retryNotice').hidden=ok}
function applyOutcome(q, status, answer, details = {}, redraw = true) {
  const id = itemKey(q);
  const previous = sessionResults[id];
  const current = progress[id];
  // Replacing an answer must start from the streak before this set's answer.
  const successesBefore = previous?.successesBefore ?? Math.max(0,
    (current?.successes || 0) - (previous?.status === 'correct' ? 1 : 0)
  );
  const wasRetry = previous?.wasRetry ?? (current?.status === 'retry');
  const updatedAt = new Date().toISOString();
  const successes = status === 'correct' ? Math.min(3, successesBefore + 1) : 0;
  progress[id] = successes >= 3
    ? {status:'known', successes, dueSet:null, updatedAt}
    : {status:'retry', successes, dueSet:sessionNumber+1, updatedAt};
  sessionResults[id] = {status, answer:answer || '', correction:details.correction || q.m.join(' / '), wasRetry, successesBefore};
  saveState();
  if (redraw) draw();
}

function celebrateAndAdvance(){if(transitioning)return;transitioning=true;const card=by('wordCard'),pop=by('successPop');card.classList.add('transitioning');pop.hidden=false;setTimeout(()=>card.classList.add('swipe-out'),520);setTimeout(()=>{pop.hidden=true;card.classList.remove('swipe-out');if(index===order.length-1){card.classList.remove('transitioning');transitioning=false;showSummary();return}index++;furthestIndex=Math.max(furthestIndex,index);saveState();draw();card.classList.add('swipe-in');requestAnimationFrame(()=>setTimeout(()=>{card.classList.remove('swipe-in','transitioning');transitioning=false},350))},900)}

async function checkAnswer(e){e?.preventDefault();e.preventDefault();const q=order[index],answer=by('word').value.trim(),button=by('checkButton'),reverse=practiceDirection==='he-ar',correction=reverse?q.w:q.m.join(' / ');button.disabled=true;button.classList.add('is-loading');button.setAttribute('aria-busy','true');button.innerHTML='בודק<span class="loading-dots" aria-hidden="true"><i></i><i></i><i></i></span>';if(!answer){applyOutcome(q,'wrong','',{correction});return}if(reverse){if(matchesArabic(answer,q.w)){applyOutcome(q,'correct',answer);celebrateAndAdvance()}else applyOutcome(q,'wrong',answer,{correction});return}if(matchesLocally(answer,q.m)){applyOutcome(q,'correct',answer);celebrateAndAdvance();return}try{const result=await api({action:'evaluate',word:q.w,acceptedMeanings:q.m,answer});applyOutcome(q,result.correct?'correct':'wrong',answer,result);if(result.correct)celebrateAndAdvance()}catch(error){console.error(error);button.disabled=false;button.classList.remove('is-loading');button.removeAttribute('aria-busy');button.textContent='בדיקה';feedback.hidden=false;by('wrongAnswerBox').hidden=true;by('correct').textContent=error.status===429?'הגענו למגבלת הבדיקות הזמנית':'לא הצלחנו לבדוק כרגע';by('correctSentence').textContent=error.status===429?'נסה שוב בעוד '+(error.retryAfter||'כמה')+' שניות. התשובה לא סומנה כטעות.':'נסה שוב בעוד רגע. התשובה לא סומנה כטעות.';by('retryNotice').hidden=true}}
function animateNavigation(direction,changeWord){if(transitioning)return;transitioning=true;const card=by('wordCard'),outClass=direction==='next'?'swipe-out-next':'swipe-out-previous',inClass=direction==='next'?'swipe-in-next':'swipe-in-previous';card.classList.add('transitioning',outClass);setTimeout(()=>{card.classList.remove(outClass);const staysOnQuiz=changeWord();if(staysOnQuiz===false){card.classList.remove('transitioning');transitioning=false;return}draw();card.classList.add(inClass);setTimeout(()=>{card.classList.remove(inClass,'transitioning');transitioning=false},300)},280)}
function advancePracticeCard() {
  if (index === order.length - 1) {
    showSummary();
    return false;
  }
  index++;
  furthestIndex = Math.max(furthestIndex, index);
  saveState();
  return true;
}
function nextWord(){if(transitioning||!order[index])return;const q=order[index];if(!currentResult())applyOutcome(q,'skipped','');animateNavigation('next',advancePracticeCard)}
function previousWord(){if(index===0||transitioning)return;animateNavigation('previous',()=>{index--;saveState();return true})}
function navigateOpened(delta){const target=index+delta;if(transitioning||target<0||target>furthestIndex||target>=order.length)return;animateNavigation(delta>0?'next':'previous',()=>{index=target;saveState();return true})}

function summaryCopy(correct,total){
  const ratio=total?correct/total:0;
  if(ratio===1)return{title:'איזה יופי, הכול נכון!',message:'סט מושלם. המילים האלה כבר יושבות מצוין.'};
  if(ratio>=.8)return{title:'עבודה מעולה!',message:'כמעט הכול במקום — עוד חזרה קטנה וסגרת את זה.'};
  if(ratio>=.5)return{title:'התקדמות יפה!',message:'יש כאן בסיס טוב. הטעויות הן בדיוק המילים שכדאי לחזק עכשיו.'};
  if(correct>0)return{title:'כל תשובה נכונה היא צעד קדימה',message:'זה היה סט מאתגר, וזה בסדר. נעבור שוב על מה שעוד לא התיישב.'};
  return{title:'הסט הזה היה קשוח — ממשיכים מכאן',message:'גם ניסיון הוא חלק מהלמידה. עכשיו כבר ברור בדיוק על מה כדאי לחזור.'};
}
function animateSummaryNumber(element,from,to,duration=950){const start=performance.now(),change=to-from;function frame(now){const t=Math.min(1,(now-start)/duration),ease=1-Math.pow(1-t,3);element.textContent=Math.round(from+change*ease);if(t<1)requestAnimationFrame(frame)}requestAnimationFrame(frame)}
function setSummaryProgress(start,current){const total=Math.max(1,current.all),parts=[['summaryProgressUnseen','unseen'],['summaryProgressRed','red'],['summaryProgressOrange','orange'],['summaryProgressKnown','known']];for(const [id,key] of parts){const segment=by(id),label=segment.querySelector('b'),from=Math.max(0,start[key]||0),to=Math.max(0,current[key]||0);segment.style.flexBasis=(from/total*100)+'%';segment.classList.toggle('is-empty',from===0);label.textContent=from;requestAnimationFrame(()=>requestAnimationFrame(()=>{segment.style.flexBasis=(to/total*100)+'%';segment.classList.toggle('is-empty',to===0);animateSummaryNumber(label,from,to)}))}}
function showSummary(){saveState();activeView='summary';by('headerHomeButton').hidden=false;hidePages();by('summaryPage').hidden=false;const results=order.map(q=>sessionResults[itemKey(q)]||{status:'skipped'}),correct=results.filter(r=>r.status==='correct').length,mistakes=results.filter(r=>r.status!=='correct').length,copy=summaryCopy(correct,order.length),stats=getStats(),fallback={...stats,known:Math.min(sessionStartKnown,stats.known)},start=sessionStartStats||fallback;by('summaryTitle').textContent=copy.title;by('summaryMessage').textContent=copy.message;by('summaryStats').textContent=correct+' תשובות נכונות מתוך '+order.length;setSummaryProgress(start,stats);by('summaryList').innerHTML=order.map(q=>{const r=sessionResults[itemKey(q)]||{status:'skipped'},ok=r.status==='correct',icon=ok?CHECK_ICON:CROSS_ICON,key=escapeHtml(itemKey(q)),favorite=favorites.has(itemKey(q)),arabic=q.s?'<div class="list-sentence">'+highlightWord(q)+'</div>':'',hebrew=q.t?'<div class="muted list-translation">'+highlightHebrew(q)+'</div>':'',examples=arabic||hebrew?'<div class="list-row-examples">'+arabic+hebrew+'</div>':'';return '<div class="summary-row" data-word-progress="'+wordProgressColor(q)+'"><div class="list-row-head"><div class="word-action-group card-action-group"><button class="favorite-toggle'+(favorite?' is-favorite':'')+'" type="button" data-favorite-id="'+key+'" aria-pressed="'+favorite+'" aria-label="'+(favorite?'הסרה מהמועדפים':'הוספה למועדפים')+'">'+STAR_ICON+'</button><button class="audio-button list-audio" type="button" hidden data-audio-id="'+key+'" title="השמעת המילה והמשפט" aria-label="השמעת המילה ואז המשפט"></button></div><div class="list-row-top-content"><div class="list-line"><span class="list-word">'+escapeHtml(q.w)+'</span><span class="muted">('+escapeHtml(q.tr)+') — '+q.m.map(escapeHtml).join(' / ')+'</span></div>'+metaTagsHtml(q.f, q)+'</div></div>'+examples+'<div class="summary-row-result"><span class="result-icon '+(ok?'is-correct':'is-wrong')+'">'+icon+'</span></div></div>'}).join('');loadListAudio(by('summaryList'),order);by('retryMistakesButton').textContent='חזרה על הטעויות ('+mistakes+')';by('summaryActions').classList.toggle('single',mistakes===0)}
function showQuiz(){activeView='quiz';by('headerHomeButton').hidden=false;by('settingsButton').hidden=true;hidePages();by('quizPage').hidden=false}

function clearDrawerDragStyles(){const drawer=by('drawer'),overlay=by('drawerOverlay');drawer.classList.remove('dragging');drawer.style.transition='';drawer.style.transform='';overlay.style.transition='';overlay.style.opacity=''}
function lockPageForMenu(){if(document.body.classList.contains('menu-open'))return;menuScrollY=window.scrollY;document.body.style.top=`-${menuScrollY}px`;document.body.classList.add('menu-open')}
function unlockPageFromMenu(){if(!document.body.classList.contains('menu-open'))return;document.body.classList.remove('menu-open');document.body.style.top='';window.scrollTo(0,menuScrollY);if(activeView==='list')lastListScroll=listScrollPosition()}
function openMenu(){clearTimeout(drawerCloseTimer);clearDrawerDragStyles();updateCounts();const drawer=by('drawer'),overlay=by('drawerOverlay');drawer.scrollTop=0;lockPageForMenu();drawer.hidden=false;overlay.hidden=false;requestAnimationFrame(()=>{drawer.scrollTop=0;drawer.classList.add('is-open');overlay.classList.add('is-open')})}
function closeMenu(){const drawer=by('drawer'),overlay=by('drawerOverlay');if(drawer.hidden)return;clearDrawerDragStyles();drawer.classList.remove('is-open');overlay.classList.remove('is-open');clearTimeout(drawerCloseTimer);drawerCloseTimer=setTimeout(()=>{drawer.hidden=true;overlay.hidden=true;clearDrawerDragStyles();unlockPageFromMenu()},310)}
function openSettings(){clearTimeout(drawerCloseTimer);const drawer=by('settingsDrawer'),overlay=by('drawerOverlay');drawer.scrollTop=0;lockPageForMenu();drawer.hidden=false;overlay.hidden=false;requestAnimationFrame(()=>{drawer.scrollTop=0;drawer.classList.add('is-open');overlay.classList.add('is-open')})}
function closeSettings(){const drawer=by('settingsDrawer'),overlay=by('drawerOverlay');if(drawer.hidden)return;drawer.classList.remove('is-open');overlay.classList.remove('is-open');clearTimeout(drawerCloseTimer);drawerCloseTimer=setTimeout(()=>{drawer.hidden=true;overlay.hidden=true;unlockPageFromMenu()},310)}
function closeAllDrawers(){if(!by('drawer').hidden)closeMenu();else if(!by('settingsDrawer').hidden)closeSettings()}
function cancelDrawerSwipe(){const drawer=by('drawer'),overlay=by('drawerOverlay');drawer.classList.remove('dragging');drawer.style.transition='transform .22s ease-out';drawer.style.transform='translateX(0)';overlay.style.transition='opacity .22s ease-out';overlay.style.opacity='1';setTimeout(clearDrawerDragStyles,230)}
function finishDrawerSwipe(){const drawer=by('drawer'),overlay=by('drawerOverlay');drawer.classList.remove('dragging','is-open');overlay.classList.remove('is-open');drawer.style.transition='transform .24s ease-in';drawer.style.transform='translateX(105%)';overlay.style.transition='opacity .2s ease';overlay.style.opacity='0';clearTimeout(drawerCloseTimer);drawerCloseTimer=setTimeout(()=>{drawer.hidden=true;overlay.hidden=true;clearDrawerDragStyles();unlockPageFromMenu()},250)}
const listProgressOrder = {'needs-review':0, learning:1, unseen:2, known:3};
const listAlphabet = new Intl.Collator('ar',{sensitivity:'base',ignorePunctuation:true});

function sortVocabularyList(words) {
  return [...words].sort((a,b) =>
    listProgressOrder[wordProgressColor(a)] - listProgressOrder[wordProgressColor(b)]
    || listAlphabet.compare(a.w,b.w)
  );
}

function showList(type){listReturnView=activeView==='list'?listReturnView:activeView;activeView='list';activeListType=type;closeMenu();by('headerHomeButton').hidden=true;const tag=type.startsWith('tag:')?type.slice(4):'',pool=tag||type==='favorites'?items:lessonItems(),list=sortVocabularyList(tag?pool.filter(q=>metaValues(q.f).includes(tag)):type==='favorites'?pool.filter(q=>favorites.has(itemKey(q))):type==='all'?pool:pool.filter(q=>matchesLearningFilter(q,type))),titles={all:'כל המילים',known:'מילים ידועות',unseen:'עוד לא תרגלתי',learning:'בתהליך למידה','needs-review':'מילים לחזרה',retry:'מילים לחזרה',favorites:'מועדפים'};const listLabel=(tag||titles[type])+' ('+list.length+')';const hasLesson=selectedLesson!=='all'&&!tag&&type!=='favorites';by('listTitle').textContent=hasLesson?lessonTitle():listLabel;const subtitle=by('listSubtitle');subtitle.hidden=!hasLesson;subtitle.textContent=hasLesson?listLabel:'';by('listPractice').hidden=!list.length;by('listPractice').textContent=type==='retry'?'תרגול המילים לחזרה':'תרגול הרשימה';by('wordList').innerHTML=list.length?list.map(q=>{const key=escapeHtml(itemKey(q)),isFavorite=favorites.has(itemKey(q));return '<div class="word-row" data-word-progress="'+wordProgressColor(q)+'"><div class="list-row-head"><div class="word-action-group list-row-actions"><button class="favorite-toggle'+(isFavorite?' is-favorite':'')+'" type="button" data-favorite-id="'+key+'" aria-pressed="'+isFavorite+'" aria-label="'+(isFavorite?'הסרה מהמועדפים':'הוספה למועדפים')+'">'+STAR_ICON+'</button><button class="audio-button list-audio" type="button" hidden data-audio-id="'+key+'" title="השמעת המילה והמשפט" aria-label="השמעת המילה ואז המשפט"></button></div><div class="list-row-top-content"><div class="list-line"><span class="list-word">'+escapeHtml(q.w)+'</span><span class="muted">('+escapeHtml(q.tr)+') — '+q.m.map(escapeHtml).join(' / ')+'</span></div>'+metaTagsHtml(q.f, q)+'</div></div>'+(q.s?'<div class="list-row-examples"><div class="list-sentence">'+highlightWord(q)+'</div><div class="muted list-translation">'+highlightHebrew(q)+'</div></div>':'')+'</div>'}).join(''):'<div class="empty">הרשימה עדיין ריקה</div>';loadListAudio(by('wordList'),list);hidePages();by('listBack').hidden=false;by('listPage').hidden=false;mountListHeader()}
async function resetAll(){if(!confirm('למחוק את כל ההתקדמות מהמכשיר ומהענן? המילים עצמן לא יימחקו.'))return;clearTimeout(cloudSaveTimer);progress={};favorites=new Set();sessionResults={};order=[];index=0;furthestIndex=0;sessionNumber=0;dailySet=null;sessionDailyDate='';sessionStartKnown=0;sessionStartStats=null;selectedLesson='all';sessionLesson='all';localStorage.removeItem(STORAGE_KEY);for(const key of LEGACY_KEYS)localStorage.removeItem(key);try{await api({action:'reset-progress',userId:userCode,sessionToken:googleSession});setCloudStatus('ההתקדמות אופסה')}catch(error){console.error(error);setCloudStatus('האיפוס בענן לא הושלם',true)}featuredIndex=null;showHome()}

function loadGoogleAccount(){googleSession=localStorage.getItem(GOOGLE_SESSION_KEY)||'';try{googleProfile=JSON.parse(localStorage.getItem(GOOGLE_PROFILE_KEY)||'null')}catch{googleProfile=null}}
function renderGoogleAccount(){const signedIn=Boolean(googleSession&&googleProfile);by('googleProfile').hidden=!signedIn;by('googleSignOut').hidden=!signedIn;by('googleSignIn').hidden=signedIn;if(signedIn){by('googleName').textContent=googleProfile.name||'משתמש Google';by('googleEmail').textContent=googleProfile.email||'';by('googlePicture').src=googleProfile.picture||'';by('googlePicture').hidden=!googleProfile.picture}}
async function handleGoogleCredential(response){if(!response?.credential)return;setCloudStatus('מתחבר לחשבון Google…');try{clearTimeout(cloudSaveTimer);await pushCloudState(statePayload());const result=await api({action:'google-login',credential:response.credential,anonymousUserId:userCode});googleSession=result.sessionToken;googleProfile=result.profile;localStorage.setItem(GOOGLE_SESSION_KEY,googleSession);localStorage.setItem(GOOGLE_PROFILE_KEY,JSON.stringify(googleProfile));setCloudStatus('חשבון Google חובר בהצלחה');location.reload()}catch(error){console.error(error);setCloudStatus('החיבור ל־Google נכשל. אפשר לנסות שוב.',true)}}
function initGoogleSignIn(){renderGoogleAccount();if(googleSession)return;let attempts=0;const ready=setInterval(()=>{attempts++;if(window.google?.accounts?.id){clearInterval(ready);google.accounts.id.initialize({client_id:GOOGLE_CLIENT_ID,callback:handleGoogleCredential});google.accounts.id.renderButton(by('googleSignIn'),{type:'standard',theme:'outline',size:'large',text:'signin_with',shape:'rectangular',width:280,locale:'he'})}else if(attempts>40){clearInterval(ready);setCloudStatus('לא הצלחנו לטעון את כפתור Google',true)}},150)}
async function signOutGoogle(){if(!confirm('להתנתק מחשבון Google במכשיר הזה? ההתקדמות תישאר שמורה בענן.'))return;localStorage.removeItem(GOOGLE_SESSION_KEY);localStorage.removeItem(GOOGLE_PROFILE_KEY);googleSession='';googleProfile=null;if(window.google?.accounts?.id)google.accounts.id.disableAutoSelect();location.reload()}

by('featuredAudio').addEventListener('click',e=>{e.stopPropagation();playWordAndSentence(lessonItems()[featuredIndex],e.currentTarget)});by('quizAudio').addEventListener('click',e=>{e.stopPropagation();playWordAndSentence(order[index],e.currentTarget)});
document.querySelectorAll('.meta-tags').forEach(container=>container.addEventListener('click',e=>{const tagButton=e.target.closest('[data-tag]');if(!tagButton)return;e.preventDefault();e.stopPropagation();tagButton.classList.add('is-pressed');setTimeout(()=>tagButton.classList.remove('is-pressed'),160);showList('tag:'+tagButton.dataset.tag)}));
by('wordList').addEventListener('click',e=>{const favoriteButton=e.target.closest('[data-favorite-id]');if(favoriteButton){toggleFavorite(favoriteButton.dataset.favoriteId);return}const audioButton=e.target.closest('[data-audio-id]');if(audioButton){const q=items.find(item=>itemKey(item)===audioButton.dataset.audioId);if(q)playWordAndSentence(q,audioButton);return}const tagButton=e.target.closest('[data-tag]');if(!tagButton)return;e.preventDefault();tagButton.classList.add('is-pressed');setTimeout(()=>tagButton.classList.remove('is-pressed'),160);showList('tag:'+tagButton.dataset.tag)});by('summaryList').addEventListener('click',e=>{const favoriteButton=e.target.closest('[data-favorite-id]');if(favoriteButton){const id=favoriteButton.dataset.favoriteId;toggleFavorite(id);setFavoriteButton(favoriteButton,items.find(item=>itemKey(item)===id));return}const audioButton=e.target.closest('[data-audio-id]');if(audioButton){const q=items.find(item=>itemKey(item)===audioButton.dataset.audioId);if(q)playWordAndSentence(q,audioButton);return}const tagButton=e.target.closest('[data-tag]');if(tagButton){e.preventDefault();tagButton.classList.add('is-pressed');setTimeout(()=>tagButton.classList.remove('is-pressed'),160);showList('tag:'+tagButton.dataset.tag)}});
by('continueLearningButton').addEventListener('click',continueLearning);
by('featuredFavorite').addEventListener('click',e=>{e.stopPropagation();toggleFavorite(e.currentTarget.dataset.favoriteId)});by('quizFavorite').addEventListener('click',e=>{e.stopPropagation();toggleFavorite(e.currentTarget.dataset.favoriteId)});by('homeTagRows').addEventListener('click',e=>{const button=e.target.closest('[data-tag]');if(button)showList('tag:'+button.dataset.tag)});
by('retryMistakesButton').addEventListener('click',buildMistakeReview);
by('checkButton').addEventListener('pointerdown',e=>{e.preventDefault();if(!by('checkButton').disabled)checkAnswer(e)});by('checkButton').addEventListener('click',e=>{if(!by('checkButton').disabled)checkAnswer(e)});by('word').addEventListener('keydown',e=>{if(e.key==='Enter'&&!by('checkButton').disabled){e.preventDefault();checkAnswer(e)}});by('nextButton').addEventListener('click',nextWord);by('previousButton').addEventListener('click',previousWord);by('continueButton').addEventListener('click',()=>buildSession(sessionFilter));by('practiceButton').addEventListener('click',()=>{if(order.length&&sessionLesson===selectedLesson&&sessionFilter==='all'&&Object.keys(sessionResults).length<order.length){showQuiz();draw()}else buildSession('all')});by('listPractice').addEventListener('click',()=>buildSession(activeListType));by('allLessonsButton').addEventListener('click',()=>showLesson('all'));by('homeButton').addEventListener('click',showHome);by('menuButton').addEventListener('click',openMenu);by('closeMenu').addEventListener('pointerdown',e=>{e.stopPropagation();closeMenu()});by('closeMenu').addEventListener('click',closeMenu);by('drawerOverlay').addEventListener('click',closeMenu);by('resetProgress').addEventListener('click',resetAll);by('listBack').addEventListener('click',()=>animatePageBack(()=>{if(listReturnView==='home')showHome();else if(listReturnView==='lesson')showLesson();else if(listReturnView==='summary')showSummary();else{showQuiz();draw()}}));document.querySelectorAll('[data-list]').forEach(b=>b.addEventListener('click',()=>{selectedLesson='all';showList(b.dataset.list)}));document.querySelectorAll('[data-home-list]').forEach(b=>b.addEventListener('click',()=>showList(b.dataset.homeList)));by('shuffleButton').addEventListener('click',()=>{shuffleOn=!shuffleOn;by('shuffleButton').classList.toggle('active',shuffleOn);by('shuffleButton').querySelector('.menu-icon').innerHTML=shuffleOn?SHUFFLE_ICON:SHUFFLE_OFF_ICON;saveState()});by('autoPlayButton').addEventListener('click',()=>setAutoPlay(!autoPlayOn));by('directionToggleButton').addEventListener('click',()=>setPracticeDirection(practiceDirection==='he-ar'?'ar-he':'he-ar'));

by('drawer').addEventListener('pointerdown',e=>{if(!e.isPrimary||e.target.closest('input,a,button'))return;drawerPointerStart={x:e.clientX,y:e.clientY,dx:0,pointerId:e.pointerId,dragging:false,cancelled:false};try{by('drawer').setPointerCapture(e.pointerId)}catch{}});
by('drawer').addEventListener('pointermove',e=>{const drag=drawerPointerStart;if(!drag||drag.pointerId!==e.pointerId||drag.cancelled)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.dx=Math.max(0,dx);if(!drag.dragging){if(Math.abs(dx)<7&&Math.abs(dy)<7)return;if(Math.abs(dy)>Math.abs(dx)||dx<0){drag.cancelled=true;return}drag.dragging=true;by('drawer').classList.add('dragging')}if(drag.dragging){e.preventDefault();e.stopPropagation();const drawer=by('drawer'),ratio=Math.min(1,drag.dx/drawer.offsetWidth);drawer.style.transform=`translateX(${drag.dx}px)`;by('drawerOverlay').style.opacity=String(1-ratio*.8)}});
by('drawer').addEventListener('pointerup',e=>{const drag=drawerPointerStart;if(!drag||drag.pointerId!==e.pointerId)return;drawerPointerStart=null;try{by('drawer').releasePointerCapture(e.pointerId)}catch{}if(!drag.dragging){clearDrawerDragStyles();return}by('drawer').dataset.suppressClick='1';setTimeout(()=>{delete by('drawer').dataset.suppressClick},350);e.preventDefault();e.stopPropagation();if(drag.dx>Math.min(100,by('drawer').offsetWidth*.24))finishDrawerSwipe();else cancelDrawerSwipe()});
by('drawer').addEventListener('pointercancel',()=>{const wasDragging=drawerPointerStart?.dragging;drawerPointerStart=null;if(wasDragging)cancelDrawerSwipe();else clearDrawerDragStyles()});
by('drawer').addEventListener('click',e=>{if(by('drawer').dataset.suppressClick==='1'){e.preventDefault();e.stopImmediatePropagation();delete by('drawer').dataset.suppressClick}},true);

by('featuredCard').addEventListener('pointerdown',e=>{if(!e.isPrimary||featuredTransitioning||e.target.closest('button'))return;featurePointerStart={x:e.clientX,y:e.clientY,dx:0,pointerId:e.pointerId,dragging:false,cancelled:false};try{by('featuredCard').setPointerCapture(e.pointerId)}catch{}});
by('featuredCard').addEventListener('pointermove',e=>{const drag=featurePointerStart;if(!drag||drag.pointerId!==e.pointerId||drag.cancelled)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.dx=dx;if(!drag.dragging){if(Math.abs(dx)<7&&Math.abs(dy)<7)return;if(Math.abs(dy)>Math.abs(dx)){drag.cancelled=true;return}drag.dragging=true;by('featuredCard').classList.add('dragging')}if(drag.dragging){e.preventDefault();e.stopPropagation();const card=by('featuredCard'),rotation=Math.max(-5,Math.min(5,dx/28));card.style.transform=`translateX(${dx}px) rotate(${rotation}deg)`;card.style.opacity=String(Math.max(.55,1-Math.abs(dx)/(card.offsetWidth*1.8)))}});
by('featuredCard').addEventListener('pointerup',e=>{const drag=featurePointerStart;if(!drag||drag.pointerId!==e.pointerId)return;featurePointerStart=null;try{by('featuredCard').releasePointerCapture(e.pointerId)}catch{}if(!drag.dragging){resetFeaturedCard(by('featuredCard'));return}e.preventDefault();e.stopPropagation();const threshold=Math.min(105,by('featuredCard').offsetWidth*.22);if(Math.abs(drag.dx)>=threshold)finishFeaturedDrag(drag.dx);else cancelFeaturedDrag()});
by('featuredCard').addEventListener('pointercancel',()=>{const wasDragging=featurePointerStart?.dragging;featurePointerStart=null;if(wasDragging)cancelFeaturedDrag();else resetFeaturedCard(by('featuredCard'))});
by('featuredCard').addEventListener('keydown',e=>{if(e.key==='ArrowLeft'){e.preventDefault();changeFeatured(1)}else if(e.key==='ArrowRight'){e.preventDefault();changeFeatured(-1)}});
by('wordCard').addEventListener('pointerdown',e=>{if(swipeMode||!e.isPrimary||e.target.closest('input,button,form'))return;wordPointerStart={x:e.clientX,y:e.clientY}});
by('wordCard').addEventListener('pointerup',e=>{if(swipeMode||!wordPointerStart)return;const dx=e.clientX-wordPointerStart.x,dy=e.clientY-wordPointerStart.y;wordPointerStart=null;if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.25)navigateOpened(dx<0?1:-1)});
by('wordCard').addEventListener('pointercancel',()=>{wordPointerStart=null});
function keepAnswerInputVisible(){if(window.innerWidth>560||document.activeElement!==by('word')||by('form').hidden)return;const viewport=window.visualViewport,currentHeight=viewport?.height??window.innerHeight,scrollPadding=by('keyboardScrollPadding'),keyboardInset=Math.max(0,answerViewportHeight-currentHeight);scrollPadding.style.height=keyboardInset?`${keyboardInset+16}px`:'0px';requestAnimationFrame(()=>{if(document.activeElement!==by('word')||by('form').hidden)return;const visibleBottom=viewport?viewport.offsetTop+viewport.height:window.innerHeight,buttonBottom=by('checkButton').getBoundingClientRect().bottom,scrollBy=Math.max(0,buttonBottom+12-visibleBottom);if(scrollBy>1)window.scrollTo(window.scrollX,window.scrollY+scrollBy)})}
let answerVisibilityTimer=0;
function clearAnswerVisibilityTimer(){if(answerVisibilityTimer){clearTimeout(answerVisibilityTimer);answerVisibilityTimer=0}}
function scheduleAnswerButtonVisibility(delay=120){clearAnswerVisibilityTimer();answerVisibilityTimer=setTimeout(keepAnswerInputVisible,delay)}
window.addEventListener('resize',()=>scheduleAnswerButtonVisibility());
window.visualViewport?.addEventListener('resize',()=>scheduleAnswerButtonVisibility());
by('word').addEventListener('focus',()=>{answerViewportHeight=window.visualViewport?.height??window.innerHeight;scheduleAnswerButtonVisibility(350)});
by('word').addEventListener('blur',()=>{clearAnswerVisibilityTimer();by('keyboardScrollPadding').style.height='0px';answerViewportHeight=0});
by('headerHomeButton').addEventListener('click',()=>animatePageBack(showHome));
by('copyUserCode').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(userCode);setCloudStatus('קוד השחזור הועתק')}catch{prompt('העתק את קוד השחזור:',userCode)}});
by('restoreUserCode').addEventListener('click',()=>{const code=(prompt('הדבק את קוד השחזור שלך:')||'').trim().toLowerCase();if(!code)return;if(!/^[a-f0-9]{32}$/.test(code)){alert('קוד השחזור אינו תקין');return}if(code===userCode)return;if(!confirm('לטעון את ההתקדמות המשויכת לקוד הזה?'))return;localStorage.setItem(USER_CODE_KEY,code);localStorage.removeItem(STORAGE_KEY);location.reload()});
by('googleSignOut').addEventListener('click',signOutGoogle);
by('settingsButton').addEventListener('click',openSettings);
document.querySelectorAll('.settings-drawer .direction-setting').forEach(row=>{
  const control=row.querySelector('.setting-control');
  if(!control)return;
  row.addEventListener('click',event=>{
    if(event.target.closest('.setting-control'))return;
    control.click();
  });
});
by('closeSettings').addEventListener('click',closeSettings);
by('drawerOverlay').addEventListener('click',closeSettings);

const pageHeader = by('pageHeader');
const listIntro = by('listIntro');
let lastListScroll = 0;
let listHeaderOffset = 0;

function listScrollPosition() {
  const root = document.scrollingElement;
  return Math.max(0, Math.min(window.scrollY, root.scrollHeight - root.clientHeight));
}

function mountListHeader() {
  if (pageHeader.parentElement === listIntro) return;
  listIntro.prepend(pageHeader);
  lastListScroll = listScrollPosition();
  listHeaderOffset = lastListScroll ? -listIntro.offsetHeight : 0;
  listIntro.style.top = listHeaderOffset + 'px';
}

function restorePageHeader() {
  if (pageHeader.parentElement !== listIntro) return;
  by('homePage').before(pageHeader);
  listIntro.style.removeProperty('top');
}

function updateListHeader() {
  if (activeView !== 'list' || document.body.classList.contains('menu-open')) return;
  const scroll = listScrollPosition();
  const delta = scroll - lastListScroll;
  lastListScroll = scroll;
  // Sticky positioning returns the same block to its natural place at the top.
  listHeaderOffset = scroll ? Math.max(-listIntro.offsetHeight, Math.min(0, listHeaderOffset - delta)) : 0;
  listIntro.style.top = listHeaderOffset + 'px';
}

window.addEventListener('scroll', updateListHeader, { passive: true });
window.addEventListener('resize', updateListHeader);
listIntro.addEventListener('focusin', () => {
  if (!listIntro.matches(':has(:focus-visible)')) return;
  listHeaderOffset = 0;
  listIntro.style.top = '0px';
});

function flipPracticeCard(showHebrew) {
  swipeFaces.classList.toggle('is-flipped', showHebrew);
  swipeFront.inert = showHebrew;
  swipeBack.inert = !showHebrew;
  swipeFront.setAttribute('aria-hidden', String(showHebrew));
  swipeBack.setAttribute('aria-hidden', String(!showHebrew));
}

function renderSwipeCard(word) {
  swipeCard.classList.toggle('swipe-practice', swipeMode);
  swipeBack.hidden = !swipeMode;
  swipeCard.tabIndex = swipeMode ? 0 : -1;
  if (swipeMode) {
    swipeCard.setAttribute('aria-label', 'כרטיס תרגול. לחיצה הופכת את הכרטיס, חץ שמאלה מסמן ידעתי וחץ ימינה מסמן לא ידעתי.');
    by('flipAnswer').textContent = word.m.join(' / ');
    by('flipSentence').innerHTML = word.t ? highlightHebrew(word) : 'למשפט הזה עדיין לא נוסף תרגום.';
    renderMetaTags(by('flipMeta'), word.f, word);
    setFavoriteButton(by('flipFavorite'), word);
  } else {
    swipeCard.removeAttribute('aria-label');
  }
  flipPracticeCard(swipeMode && practiceDirection === 'he-ar');
}

function flipVisiblePracticeCard() {
  const showHebrew = !swipeFaces.classList.contains('is-flipped');
  flipPracticeCard(showHebrew);
  if (showHebrew) stopAudio();
}

function movePracticeCard(x, y, rotation) {
  swipeCard.style.transform = `translate(${x}px, ${y}px) rotate(${rotation}deg)`;
  swipeCard.classList.toggle('swipe-right', x > 0);
  swipeCard.classList.toggle('swipe-left', x < 0);
}

function resetPracticeDrag() {
  swipeCard.classList.remove('swipe-dragging', 'swipe-right', 'swipe-left');
  swipeCard.style.removeProperty('transform');
}

function throwPracticeCard(direction) {
  const word = order[index];
  if (!word || transitioning || activeView !== 'quiz') {
    resetPracticeDrag();
    return;
  }
  transitioning = true;
  const startIndex = index;
  const startSession = sessionNumber;
  const status = direction < 0 ? 'correct' : 'wrong';
  if (currentResult()?.status !== status) applyOutcome(word, status, '', {}, false);
  swipeCard.classList.remove('swipe-dragging');
  swipeCard.classList.add('swipe-leaving', 'transitioning');
  movePracticeCard(direction * (window.innerWidth + swipeCard.offsetWidth / 2), 24, direction * 22);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  setTimeout(() => {
    resetPracticeDrag();
    swipeCard.classList.remove('swipe-leaving', 'transitioning');
    transitioning = false;
    if (activeView !== 'quiz' || index !== startIndex || sessionNumber !== startSession || order[index] !== word) return;
    if (!advancePracticeCard()) return;
    draw();
    if (!reducedMotion) swipeCard.animate(
      [{ opacity: 0, transform: 'translateY(12px) scale(.96)' }, { opacity: 1, transform: 'none' }],
      { duration: 220, easing: 'ease-out' }
    );
  }, reducedMotion ? 0 : 250);
}

by('flipFavorite').addEventListener('click', event => toggleFavorite(event.currentTarget.dataset.favoriteId));
by('flipMeta').addEventListener('click', event => {
  const tag = event.target.closest('[data-tag]');
  if (tag) showList('tag:' + tag.dataset.tag);
});

function updateSwipeModeControl() {
  swipeToggle.setAttribute('aria-checked', String(swipeMode));
  swipeToggle.classList.toggle('active', swipeMode);
}

updateSwipeModeControl();
swipeToggle.addEventListener('click', () => {
  if (transitioning || (activeView === 'quiz' && by('checkButton').getAttribute('aria-busy') === 'true' && !currentResult())) return;
  swipeMode = !swipeMode;
  try { localStorage.setItem(swipeModeKey, swipeMode ? '1' : '0'); } catch {}
  updateSwipeModeControl();
  if (activeView === 'quiz') draw();
});

swipeCard.addEventListener('pointerdown', event => {
  if (!swipeMode || transitioning || !event.isPrimary || event.button !== 0 || event.target.closest('button')) return;
  cardGesture = { id: event.pointerId, x: event.clientX, y: event.clientY, axis: null };
  swipeCard.setPointerCapture(event.pointerId);
});
swipeCard.addEventListener('pointermove', event => {
  const gesture = cardGesture;
  if (!gesture || event.pointerId !== gesture.id) return;
  const x = event.clientX - gesture.x;
  const y = event.clientY - gesture.y;
  if (!gesture.axis && Math.max(Math.abs(x), Math.abs(y)) > swipeDeadZone) {
    gesture.axis = Math.abs(x) > Math.abs(y) ? 'x' : 'y';
  }
  if (gesture.axis !== 'x') return;
  const travel = Math.sign(x) * Math.max(0, Math.abs(x) - swipeDeadZone);
  swipeCard.classList.add('swipe-dragging');
  movePracticeCard(travel, travel ? y / 4 : 0, Math.max(-14, Math.min(14, travel / 10)));
});
swipeCard.addEventListener('pointerup', event => {
  const gesture = cardGesture;
  if (!gesture || event.pointerId !== gesture.id) return;
  cardGesture = null;
  const x = event.clientX - gesture.x;
  const y = event.clientY - gesture.y;
  if (gesture.axis === 'x' && Math.abs(x) >= swipeDeadZone + Math.min(96, swipeCard.offsetWidth * .22)) {
    throwPracticeCard(Math.sign(x));
    return;
  }
  resetPracticeDrag();
  if (!gesture.axis && Math.max(Math.abs(x), Math.abs(y)) <= swipeTapSlop) {
    flipVisiblePracticeCard();
  }
});
function cancelPracticeDrag(event) {
  if (cardGesture?.id !== event.pointerId) return;
  cardGesture = null;
  resetPracticeDrag();
}
swipeCard.addEventListener('pointercancel', cancelPracticeDrag);
swipeCard.addEventListener('lostpointercapture', cancelPracticeDrag);
swipeCard.addEventListener('keydown', event => {
  if (!swipeMode || transitioning || event.repeat || event.target !== swipeCard) return;
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    flipVisiblePracticeCard();
  } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    throwPracticeCard(event.key === 'ArrowRight' ? 1 : -1);
  }
});

if('serviceWorker' in navigator)window.addEventListener('load',()=>{navigator.serviceWorker.register('./service-worker.js').then(registration=>registration.update()).catch(error=>console.warn('Service worker registration failed',error))});
(async()=>{try{userCode=getUserCode();loadGoogleAccount();by('userCode').textContent=userCode;initGoogleSignIn();const hasCachedVocabulary=loadCachedVocabulary();if(hasCachedVocabulary){loadLocalState();by('shuffleButton').classList.toggle('active',shuffleOn);by('shuffleButton').querySelector('.menu-icon').innerHTML=shuffleOn?SHUFFLE_ICON:SHUFFLE_OFF_ICON;updateAutoPlayControl();updateDirectionControls();showHome();finishBoot()}const vocabularyLoad=await loadVocabulary();await loadState();if(vocabularyLoad.cached)setCloudStatus('אין חיבור כרגע. ההתקדמות נשמרת במכשיר ותסונכרן כשהחיבור יחזור.',true);by('shuffleButton').classList.toggle('active',shuffleOn);by('shuffleButton').querySelector('.menu-icon').innerHTML=shuffleOn?SHUFFLE_ICON:SHUFFLE_OFF_ICON;updateAutoPlayControl();updateDirectionControls();if(activeView==='home')renderHome();else if(activeView==='list')showList(activeListType);finishBoot()}catch(error){console.error(error);finishBoot();by('featuredSentence').textContent='לא הצלחנו לטעון את אוצר המילים: '+error.message}})();
