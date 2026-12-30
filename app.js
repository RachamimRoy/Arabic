/* UI_EFFECTS_START */
/* Small, local UI effects. Independent from vocabulary recordings and cloud progress. */
(() => {
  const key='qawaem-effects-muted';
  let muted=false,context=null,run=0;
  try { muted=localStorage.getItem(key)==='1'; } catch {}
  const buffers=new Map(),loading=new Map(),playing=new Set();
  const files={positive:'tone',negative:'tone',rise:'tone',fall:'tone',steady:'tone',complete:'complete',level:'level'};
  const patterns={positive:{notes:[0,4],gap:0.13,duration:0.2,volume:0.28},negative:{notes:[5,-1],gap:0.14,duration:0.2,volume:0.24},rise:{notes:[0,4],gap:0.09,duration:0.15,volume:0.19},fall:{notes:[5,-1],gap:0.1,duration:0.16,volume:0.17},steady:{notes:[0],gap:0,duration:0.09,volume:0.13}};
  function stop(){run++;for(const source of playing){try{source.stop()}catch{}}playing.clear()}
  function prepare(){
    if(muted||document.hidden)return;
    try{
      const Context=window.AudioContext||window.webkitAudioContext;
      if(!Context)return;
      context ||= new Context();
      if(context.state==='suspended')context.resume().catch(()=>{});
      for(const name of Object.keys(files))load(name);
    }catch{}
  }
  function load(name){
    const asset=files[name];
    if(buffers.has(asset))return Promise.resolve(buffers.get(asset));
    if(!context||!asset)return Promise.resolve(null);
    if(!loading.has(asset))loading.set(asset,fetch('./sounds/'+asset+'.mp3')
      .then(response=>{if(!response.ok)throw Error('unavailable');return response.arrayBuffer()})
      .then(bytes=>context.decodeAudioData(bytes))
      .then(buffer=>{buffers.set(asset,buffer);return buffer})
      .catch(()=>null).finally(()=>loading.delete(asset)));
    return loading.get(asset);
  }
  async function play(name){
    if(muted||document.hidden||!files[name])return;
    prepare();if(!context)return;
    stop();const token=run,started=performance.now(),buffer=await load(name);
    if(!buffer||muted||document.hidden||token!==run||performance.now()-started>350||context.state!=='running')return;
    try{
      const pattern=patterns[name]||{notes:[0],gap:0,duration:buffer.duration,volume:name==='level'?0.4:0.3};
      pattern.notes.forEach((semitones,i)=>{
        const source=context.createBufferSource(),gain=context.createGain(),at=context.currentTime+i*pattern.gap;
        source.buffer=buffer;source.playbackRate.value=2**(semitones/12);
        gain.gain.setValueAtTime(0.0001,at);gain.gain.exponentialRampToValueAtTime(pattern.volume,at+0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001,at+pattern.duration);
        source.connect(gain);gain.connect(context.destination);playing.add(source);
        source.onended=()=>{playing.delete(source);source.disconnect();gain.disconnect()};
        source.start(at);source.stop(at+pattern.duration+0.015);
      });
    }catch{}
  }
  function updateControl(){
    document.documentElement.dataset.soundEffects=muted?'muted':'enabled';
    const control=document.getElementById('soundEffectsToggle');
    if(control){control.classList.toggle('active',!muted);control.setAttribute('aria-checked',String(!muted))}
  }
  function setMuted(value){muted=Boolean(value);if(muted)stop();else prepare();try{localStorage.setItem(key,muted?'1':'0')}catch{}updateControl()}
  window.QawaemSounds={play,stop,setMuted,get muted(){return muted}};
  document.getElementById('soundEffectsToggle')?.addEventListener('click',()=>setMuted(!muted));
  updateControl();
  document.addEventListener('pointerdown',prepare,{passive:true});
  document.addEventListener('keydown',prepare);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
  window.addEventListener('pagehide',stop);
})();

/* UI_EFFECTS_END */
const API_URL=location.hostname==="arabic-test-5t1.pages.dev"?'https://arabic-staging-api.roy-rachamim.workers.dev':'https://arabicapptest.roy-rachamim.workers.dev';
const GOOGLE_CLIENT_ID='174097869132-96j8tu8po9hot556h35d92267gb52mc2.apps.googleusercontent.com';
const STORAGE_KEY='shway-shway-session-progress-v1';
const USER_CODE_KEY='arabic-app-user-code-v1';
const GOOGLE_SESSION_KEY='arabic-app-google-session-v1';
const GOOGLE_PROFILE_KEY='arabic-app-google-profile-v1';
const VOCABULARY_CACHE_KEY='shway-shway-vocabulary-v2';
const LEGACY_KEYS=['shway-shway-progress-v2','shway-shway-progress-v1'];
let lessons=[],items=[],order=[],index=0,furthestIndex=0,sessionNumber=0,completedSetIds=[],sessionId='',sessionDirections={},sessionResults={},progress={},favorites=new Set(),dailySet=null,sessionDailyDate='',sessionStartKnown=0,sessionStartStats=null,autoPlayOn=true,transitioning=false,activeView='home',listReturnView='home',featuredIndex=null,featuredTransitioning=false,featurePointerStart=null,wordPointerStart=null,drawerPointerStart=null,selectedLesson='all',sessionLesson='all',activeListType='all',sessionFilter='all',pageTransitioning=false,drawerCloseTimer=null,menuScrollY=0;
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
function restoreAudioIcon(button){if(button)button.innerHTML=AUDIO_ICON}
function showPauseIcon(button){if(button)button.innerHTML=PAUSE_ICON}

function itemKey(q){return q.id||q.w}
function stopAudio(){audioRun++;if(audioPauseTimer){clearTimeout(audioPauseTimer);audioPauseTimer=null}if(activeAudio){activeAudio.pause();activeAudio.currentTime=0}if(activeAudioButton){activeAudioButton.classList.remove('is-playing');restoreAudioIcon(activeAudioButton)}activeAudio=null;activeAudioButton=null}
function audioPath(q,type){return 'audio/'+encodeURIComponent(itemKey(q))+'-'+type+'.mp3'}
function playOneFile(q,type,run){return new Promise((resolve,reject)=>{if(run!==audioRun)return reject(new Error('stopped'));const audio=new Audio(audioPath(q,type));activeAudio=audio;audio.addEventListener('ended',()=>resolve(),{once:true});audio.addEventListener('error',()=>reject(new Error('missing '+type)),{once:true});audio.play().catch(reject)})}
async function playWordAndSentence(q,button){if(!q||!button||button.hidden||button.disabled)return;if(activeAudioButton===button){stopAudio();return}stopAudio();globalThis.QawaemSounds?.stop();const run=audioRun;activeAudioButton=button;button.classList.remove('is-error');button.classList.add('is-playing');showPauseIcon(button);try{const recordings=await availableRecordings(q);if(run!==audioRun)return;if(recordings.word){await playOneFile(q,'word',run);if(run!==audioRun)return;if(q.s&&recordings.sentence){await new Promise(resolve=>{audioPauseTimer=setTimeout(resolve,300)});audioPauseTimer=null;}}if(run!==audioRun)return;if(q.s&&recordings.sentence)await playOneFile(q,'sentence',run);if(run===audioRun)stopAudio()}catch(error){if(run!==audioRun)return;stopAudio();button.classList.add('is-error');button.title='חסר קובץ אודיו למילה או למשפט';setTimeout(()=>{button.classList.remove('is-error');restoreAudioIcon(button);button.title='השמעת המילה והמשפט'},1800)}}
const audioAvailability = new Map();

async function checkRecording(url) {
  // A failed request is unknown, not evidence that a recording is missing.
  for (let attempt=0;attempt<2;attempt++) {
    try {
      let response=await fetch(url,{method:'HEAD',cache:'no-store'});
      if(response.status===405||response.status===501)
        response=await fetch(url,{headers:{Range:'bytes=0-0'},cache:'no-store'});
      const mime=(response.headers.get('content-type')||'').split(';')[0].trim();
      if(response.ok&&/^(audio\/|application\/octet-stream$)/i.test(mime))return true;
      if(response.status===404||(response.ok&&mime==='text/html'))return false;
    } catch {}
  }
  return null;
}

function availableRecordings(word) {
  const id=itemKey(word),cached=audioAvailability.get(id);
  if(cached&&cached.expires>Date.now())return cached.promise;
  const entry={expires:Infinity,promise:null};
  entry.promise=Promise.all([checkRecording(audioPath(word,'word')),checkRecording(audioPath(word,'sentence'))])
    .then(([wordAudio,sentenceAudio])=>{
      if(wordAudio===null||sentenceAudio===null){
        if(audioAvailability.get(id)===entry)audioAvailability.delete(id);
      }else entry.expires=Date.now()+((wordAudio&&sentenceAudio)?300000:30000);
      return {word:wordAudio===true,sentence:sentenceAudio===true};
    });
  audioAvailability.set(id,entry);
  return entry.promise;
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
const JOURNEY_STAR_ICON='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11.04 1.24 Q12 .02 12.96 1.24 L16.28 6.02 Q16.65 6.56 17.29 6.76 L22.64 8.32 Q24.02 8.72 23.15 9.93 L19.78 14.55 Q19.48 14.97 19.48 15.56 L19.48 21.54 Q19.48 23.05 18.04 22.61 L12.48 20.89 Q12 20.73 11.52 20.89 L5.96 22.61 Q4.52 23.05 4.52 21.54 L4.52 15.56 Q4.52 14.97 4.22 14.55 L.85 9.93 Q-.02 8.72 1.36 8.32 L6.71 6.76 Q7.35 6.56 7.72 6.02 Z"/></svg>';
function setFavoriteButton(button,q){if(!button)return;const selected=Boolean(q&&favorites.has(itemKey(q)));button.innerHTML=STAR_ICON;button.classList.toggle('is-favorite',selected);button.setAttribute('aria-pressed',String(selected));button.setAttribute('aria-label',selected?'הסרה מהמועדפים':'הוספה למועדפים');button.dataset.favoriteId=q?itemKey(q):''}
function toggleFavorite(id){if(!id)return;if(favorites.has(id))favorites.delete(id);else favorites.add(id);saveState();updateCounts();setFavoriteButton(by('featuredFavorite'),items.find(q=>itemKey(q)===by('featuredFavorite')?.dataset.favoriteId)||items.find(q=>itemKey(q)===id));setFavoriteButton(by('quizFavorite'),order[index]);setFavoriteButton(by('flipFavorite'),order[index]);if(activeView==='list')showList(activeListType)}
const typeLabels = {
  verb:'פועל', imperative:'פועל', imperfect:'פועל', perfect:'פועל', infinitive:'פועל', imperfective:'פועל', perfective:'פועל',
  noun:'שם עצם', 'proper noun':'שם עצם', masdar:'שם עצם', 'verbal noun':'שם עצם',
  adj:'שם תואר', adjective:'שם תואר',
  adv:'תואר הפועל', adverb:'תואר הפועל',
  expression:'ביטוי', phrase:'ביטוי', idiom:'ביטוי',
  participle:'בינוני', 'active participle':'בינוני', 'passive participle':'בינוני',
  quadriliteral:'מרובעים', 'מרובע':'מרובעים', 'מרובעים':'מרובעים',
  prep:'מילות תפקוד', preposition:'מילות תפקוד', particle:'מילות תפקוד',
  quantifier:'מילות תפקוד', conjunction:'מילות תפקוד', pronoun:'מילות תפקוד',
  'פועל':'פועל', 'ציווי':'פועל', 'שם עצם':'שם עצם', 'שם פרטי':'שם עצם', 'מצדר':'שם עצם',
  'שם תואר':'שם תואר', 'תואר':'שם תואר', 'תואר הפועל':'תואר הפועל',
  'ביטוי':'ביטוי', 'צירוף':'ביטוי',
  'בינוני':'בינוני', 'בינוני פועל':'בינוני', 'בינוני פעול':'בינוני',
  'מילת יחס':'מילות תפקוד', 'מילת קישור':'מילות תפקוד', 'מילת כמות':'מילות תפקוד',
  'מילת תפקוד':'מילות תפקוד', 'מילות תפקוד':'מילות תפקוד'
};
function translateMeta(value) {
  const text = String(value || '').trim().replace(/[_-]+/g,' ').replace(/\s+/g,' ');
  if (/^בניין\s+\d/.test(text)) return text;
  const key = text.toLowerCase();
  if (typeLabels[key]) return typeLabels[key];
  if (/participle/.test(key)) return 'בינוני';
  if (/\b(verb|imperative|imperfect|perfect)\b/.test(key)) return 'פועל';
  return '';
}
function matchesTag(value,tag) {
  const tags = metaValues(value);
  return metaValues(tag).some(requested => tags.includes(requested));
}
function metaValues(value) {
  const text = String(value || '').replace(/(בניין\s+\d+)\s+מרובע(?:ים)?(?=\s*(?:[·/]|$))/g,'$1 · מרובעים');
  return [...new Set(text.split(/[·/]/).map(translateMeta).filter(Boolean))];
}
function escapeHtml(value){return String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]))}
function wordLevelHtml(word) {
  const record = progress[itemKey(word)];
  const state = wordProgressColor(word);
  const count = Math.min(3,Math.max(0,Number(record?.successes)||0));
  const level = state === 'known' ? 5 : state === 'unseen' ? 1 : count+1;
  const descriptions = ['עוד לא תרגלתי','הצלחה אחת ברצף','שתי הצלחות ברצף','שלוש הצלחות ברצף'];
  const description = state === 'known' ? 'מילה ידועה'
    : state === 'needs-review' ? 'לחזרה — הרצף התאפס' : descriptions[count];
  const label = 'רמה '+level+' · '+description;
  return '<span class="word-level-corner" data-level-state="'+state+'">'
    + '<button class="word-level" type="button" aria-expanded="false" aria-label="'+escapeHtml(label)+'">'+level+'</button>'
    + '<span class="word-level-help" role="status" hidden>'+escapeHtml(label)+'</span></span>';
}
function renderWordLevel(container,word) {
  container.querySelectorAll('[data-word-level]').forEach(slot=>{slot.innerHTML=wordLevelHtml(word)});
}
function renderMetaTags(element,value,word){element.innerHTML=metaValues(value).map(v=>'<button class="meta-tag" type="button" data-tag="'+escapeHtml(v)+'" aria-label="הצגת כל המילים עם הטאג '+escapeHtml(v)+'">'+escapeHtml(v)+'</button>').join('')}
function metaTagsHtml(value, word){return '<div class="meta-tags">'+metaValues(value).map(v=>'<button class="meta-tag" type="button" data-tag="'+escapeHtml(v)+'" aria-label="הצגת כל המילים עם הטאג '+escapeHtml(v)+'">'+escapeHtml(v)+'</button>').join('')+'</div>'}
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
function grammar(type,binyan) {
  const tags = metaValues(type);
  const rawBinyan = String(binyan || '').trim();
  const quadriliteral = tags.includes('מרובעים') || /מרובע(?:ים)?|quadriliteral/i.test(rawBinyan);
  const b = rawBinyan.replace(/מרובע(?:ים)?|quadriliteral/gi,'').trim();
  return [...tags.filter(tag => tag !== 'מרובעים'),...(b ? ['בניין '+b] : []),...(quadriliteral ? ['מרובעים'] : [])].join(' · ');
}
function parseCsv(text){const rows=[];let row=[],cell='',quoted=false;for(let i=0;i<text.length;i++){const c=text[i],n=text[i+1];if(c==='"'&&quoted&&n==='"'){cell+='"';i++}else if(c==='"')quoted=!quoted;else if(c===','&&!quoted){row.push(cell);cell=''}else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&n==='\n')i++;row.push(cell);if(row.some(v=>v!==''))rows.push(row);row=[];cell=''}else cell+=c}row.push(cell);if(row.some(v=>v!==''))rows.push(row);return rows}
function fixVocabularyItem(item){item.tr=normalizeTransliteration(item.tr);item.f=metaValues(item.f).join(' · ');return item}
function rowsToItems(rows,lesson){if(rows.length<2)return[];const h=rows[0].map(v=>v.trim().toLowerCase()),col=n=>h.indexOf(n.toLowerCase());return rows.slice(1).map((r,i)=>{const active=col('Active')<0?'TRUE':String(r[col('Active')]||'').trim().toUpperCase();return fixVocabularyItem({id:r[col('ID')]||lesson.sheet+'_'+(i+1),lesson:lesson.sheet,w:(r[col('Arabic')]||'').trim(),m:(r[col('Hebrew')]||'').split(/\s*\/\s*/).filter(Boolean),tr:(r[col('Transliteration')]||'').trim(),f:grammar(r[col('Type')],r[col('Binyan')]),s:col('Example')<0?'':(r[col('Example')]||'').trim(),t:col('Example Hebrew')<0?'':(r[col('Example Hebrew')]||'').trim(),active:!['FALSE','0','NO'].includes(active)})}).filter(q=>q.w&&q.m.length&&q.active)}
function rowsToLessons(rows){if(rows.length<2)return[];const h=rows[0].map(v=>v.trim().toLowerCase()),col=n=>h.indexOf(n.toLowerCase());return rows.slice(1).map(r=>({sheet:String(r[col('Sheet')]||'').trim(),title:String(r[col('Title')]||'').trim(),source:String(r[col('Source')]||'').trim(),active:!['FALSE','0','NO'].includes(String(r[col('Active')]||'').trim().toUpperCase()),order:Number(r[col('Order')])||999})).filter(l=>l.sheet&&l.title&&l.active).sort((a,b)=>a.order-b.order)}
function loadCachedVocabulary(){try{const cached=JSON.parse(localStorage.getItem(VOCABULARY_CACHE_KEY)||'null');if(!cached?.lessons?.length||!cached?.items?.length)return false;lessons=cached.lessons;items=cached.items.map(fixVocabularyItem);return true}catch{return false}}
function finishBoot(){initializeAppNavigation();document.body.classList.remove('app-booting');by('homeLoading').hidden=true;if(!appBootReady){appBootReady=true;if(reconnectSyncRequested){reconnectSyncRequested=false;loadState()}}}
async function loadVocabulary(){try{const lessonResponse=await fetch(`${API_URL}?action=lessons`,{cache:'no-store'});if(!lessonResponse.ok)throw new Error('Lessons API '+lessonResponse.status);lessons=rowsToLessons(parseCsv(await lessonResponse.text()));const groups=await Promise.all(lessons.map(async lesson=>{const response=await fetch(`${API_URL}?action=vocabulary&sheet=${encodeURIComponent(lesson.sheet)}`,{cache:'no-store'});if(!response.ok)throw new Error('Vocabulary API '+response.status);return rowsToItems(parseCsv(await response.text()),lesson)}));items=groups.flat();if(!lessons.length||!items.length)throw new Error('לא נמצאו שיעורים פעילים');localStorage.setItem(VOCABULARY_CACHE_KEY,JSON.stringify({lessons,items,savedAt:new Date().toISOString()}));return{cached:false}}catch(error){let cached=null;try{cached=JSON.parse(localStorage.getItem(VOCABULARY_CACHE_KEY)||'null')}catch{}if(!cached?.lessons?.length||!cached?.items?.length)throw error;lessons=cached.lessons;items=cached.items.map(fixVocabularyItem);return{cached:true}}}
async function api(body){const response=await fetch(API_URL,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const data=await response.json();if(!response.ok){const error=new Error(data.error||'שגיאה בחיבור ל-AI');error.status=response.status;error.retryAfter=response.headers.get('Retry-After');throw error}return data}

function makeUserCode(){const bytes=new Uint8Array(16);crypto.getRandomValues(bytes);return [...bytes].map(value=>value.toString(16).padStart(2,'0')).join('')}
function getUserCode(){let code=(localStorage.getItem(USER_CODE_KEY)||'').trim().toLowerCase();if(!/^[a-f0-9]{32}$/.test(code)){code=makeUserCode();localStorage.setItem(USER_CODE_KEY,code)}return code}
function setCloudStatus(text,error=false){const el=by('cloudStatus');if(!el)return;el.textContent=text;el.classList.toggle('error',error)}
addEventListener('offline',()=>{clearTimeout(cloudSaveTimer);setCloudStatus('אין חיבור לאינטרנט; ההתקדמות נשמרת במכשיר הזה ותסונכרן כשיחזור החיבור',true)});
addEventListener('online',()=>{setCloudStatus('החיבור חזר; מסנכרן את ההתקדמות…');if(appBootReady)loadState();else reconnectSyncRequested=true});
function statePayload(){return{version:10,sessionNumber,completedSetIds,progress,favorites:[...favorites],dailySet,current:{sessionId,directions:sessionDirections,ids:order.map(itemKey),index,furthestIndex,results:sessionResults,lesson:sessionLesson,filter:sessionFilter,dailyDate:sessionDailyDate,startKnown:sessionStartKnown,startStats:sessionStartStats},selectedLesson,autoPlayOn,savedAt:new Date().toISOString()}}
function applySavedState(saved){if(!saved||typeof saved!=='object')return;sessionNumber=saved.sessionNumber||0;completedSetIds=mergeCompletedSets(saved.completedSetIds);sessionId=typeof saved.current?.sessionId==='string'?saved.current.sessionId:crypto.randomUUID();sessionDirections=saved.current?.directions||{};progress=saved.progress||{};favorites=new Set(Array.isArray(saved.favorites)?saved.favorites.filter(id=>typeof id==='string'&&id.length<=160):[]);dailySet=saved.dailySet&&/^\d{4}-\d{2}-\d{2}$/.test(saved.dailySet.date)&&Array.isArray(saved.dailySet.ids)?saved.dailySet:null;sessionDailyDate=saved.current?.dailyDate||'';autoPlayOn=saved.autoPlayOn!==false;selectedLesson=saved.selectedLesson||'all';sessionLesson=saved.current?.lesson||'all';sessionFilter=saved.current?.filter||'all';sessionStartKnown=Number.isFinite(saved.current?.startKnown)?saved.current.startKnown:Object.values(progress).filter(p=>p?.status==='known').length;sessionStartStats=saved.current?.startStats||null;const ids=saved.current?.ids||[];order=ids.map(id=>items.find(q=>itemKey(q)===id)).filter(Boolean);index=Math.min(saved.current?.index||0,Math.max(0,order.length-1));furthestIndex=Math.min(Math.max(index,saved.current?.furthestIndex??index),Math.max(0,order.length-1));sessionResults=saved.current?.results||{}}
function loadLocalState(){try{const local=JSON.parse(localStorage.getItem(STORAGE_KEY)||'null');if(!local)return false;applySavedState(local);return true}catch(error){console.error(error);return false}}
function mergeWordProgress(first,second){if(!first)return second;if(!second)return first;const a=Date.parse(first.updatedAt||'')||0,b=Date.parse(second.updatedAt||'')||0;if(a||b)return b>a?second:first;if(first.status==='retry'||second.status==='retry'){const retries=[first,second].filter(value=>value.status==='retry');return retries.sort((x,y)=>(x.successes||0)-(y.successes||0))[0]}return first.status==='known'?first:second}
function mergeProgressStates(first,second){if(!first)return second;if(!second)return first;const a=Date.parse(first.savedAt||'')||0,b=Date.parse(second.savedAt||'')||0,newer=b>a?second:first,merged=JSON.parse(JSON.stringify(newer));merged.progress={};const ids=new Set([...Object.keys(first.progress||{}),...Object.keys(second.progress||{})]);for(const id of ids)merged.progress[id]=mergeWordProgress(first.progress?.[id],second.progress?.[id]);merged.sessionNumber=Math.max(first.sessionNumber||0,second.sessionNumber||0);merged.completedSetIds=mergeCompletedSets(first.completedSetIds,second.completedSetIds);merged.favorites=[...new Set([...(first.favorites||[]),...(second.favorites||[])].filter(id=>typeof id==='string'&&id.length<=160))];merged.dailySet=newer.dailySet||first.dailySet||second.dailySet||null;merged.savedAt=new Date(Math.max(a,b,Date.now())).toISOString();return merged}
async function pushCloudState(payload=statePayload()){cloudSavePending=true;try{const result=await api({action:'save-progress',userId:userCode,sessionToken:googleSession,state:payload});if(result?.state?.progress){completedSetIds=mergeCompletedSets(completedSetIds,result.state.completedSetIds);for(const [id,remoteWord] of Object.entries(result.state.progress))progress[id]=mergeWordProgress(progress[id],remoteWord);const mergedLocal=statePayload();localStorage.setItem(STORAGE_KEY,JSON.stringify(mergedLocal));if(items.length)updateCounts()}cloudSavePending=false;setCloudStatus('ההתקדמות נשמרה בענן · '+Object.keys(progress).length+' מילים עם התקדמות');return result}catch(error){cloudSavePending=false;console.error(error);setCloudStatus('ההתקדמות נשמרה במכשיר הזה, אך לא ניתן לסנכרן כרגע',true);return null}}
function scheduleCloudSave(payload){clearTimeout(cloudSaveTimer);if(!navigator.onLine){setCloudStatus('ההתקדמות נשמרה במכשיר הזה ותסונכרן כשיחזור החיבור',true);return}setCloudStatus('נשמר במכשיר הזה; מסנכרן לענן…');cloudSaveTimer=setTimeout(()=>pushCloudState(payload),450)}
function saveState(){const payload=statePayload();localStorage.setItem(STORAGE_KEY,JSON.stringify(payload));if(!localStorage.getItem(STORAGE_KEY))throw new Error('הדפדפן לא שמר את ההתקדמות');scheduleCloudSave(payload)}
function migrateLegacy(){for(const key of LEGACY_KEYS){try{const old=JSON.parse(localStorage.getItem(key)||'null');if(!old)continue;for(const ref of old.known||[]){const id=typeof ref==='string'?ref:ref.id;if(id)progress[id]={status:'known',successes:3,dueSet:null}}for(const ref of old.retry||[]){const id=typeof ref==='string'?ref:ref.id;if(id)progress[id]={status:'retry',successes:0,dueSet:2}}return}catch{}}}
function applySyncedState(saved) {
  // Background sync may merge progress, but must not swap the visible set.
  if(activeView==='quiz'||activeView==='summary'){
    const visible=statePayload();
    saved=mergeProgressStates(saved,visible);
    saved.current=visible.current;
    saved.selectedLesson=visible.selectedLesson;
    saved.autoPlayOn=visible.autoPlayOn;
  }
  applySavedState(saved);
  return saved;
}
async function loadState(){let local=null;try{local=JSON.parse(localStorage.getItem(STORAGE_KEY)||'null')}catch(error){console.error(error)}try{const cloud=await api({action:'progress-read',...(googleSession?{sessionToken:googleSession}:{userId:userCode})});let remote=cloud.found?cloud.state:null;if(googleSession){let merged=mergeProgressStates(remote,local);if(merged){merged=applySyncedState(merged);localStorage.setItem(STORAGE_KEY,JSON.stringify(merged));await pushCloudState(merged);setCloudStatus((remote?'ההתקדמות סונכרנה מהענן':'ההתקדמות הועלתה לענן')+' · '+Object.keys(progress).length+' מילים עם התקדמות');return}migrateLegacy();if(Object.keys(progress).length)saveState();else setCloudStatus('השמירה בענן מוכנה · אין עדיין התקדמות');return}if(remote&&(!local||String(remote.savedAt||'')>=String(local.savedAt||''))){remote=applySyncedState(remote);localStorage.setItem(STORAGE_KEY,JSON.stringify(remote));setCloudStatus('ההתקדמות נטענה מהענן · '+Object.keys(progress).length+' מילים עם התקדמות');return}if(local){local=applySyncedState(local);await pushCloudState(local);return}migrateLegacy();if(Object.keys(progress).length)saveState();else setCloudStatus('השמירה בענן מוכנה · אין עדיין התקדמות')}catch(error){console.error(error);if(local)local=applySyncedState(local);else migrateLegacy();setCloudStatus(navigator.onLine?'הענן לא זמין; ההתקדמות נשמרה במכשיר הזה':'אין חיבור לאינטרנט; ההתקדמות נשמרת במכשיר הזה',true)}}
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
function renderFeatured(){stopAudio();const pool=lessonItems();if(!pool.length)return;if(featuredIndex===null||featuredIndex>=pool.length)featuredIndex=Math.floor(Math.random()*pool.length);const q=pool[featuredIndex];by('featuredCard').dataset.wordProgress=wordProgressColor(q);renderWordLevel(by('featuredCard'),q);setFavoriteButton(by('featuredFavorite'),q);by('featuredWord').textContent=q.w;by('featuredTranslit').textContent='('+q.tr+')';by('featuredMeaning').textContent=q.m.join(' / ');renderMetaTags(by('featuredMeta'), q.f, q);by('featuredSentence').innerHTML=q.s?highlightWord(q):'למילה הזאת עדיין לא נוסף משפט לדוגמה בגיליון.';setAudioButton(q,'featured')}
function renderHome(){renderLessonList();renderHomeTags();updateCounts();renderHomeJourney();renderHomeSearch()}
function renderHomeTags(){const tags=[...new Set(items.flatMap(q=>metaValues(q.f)))].sort((a,b)=>a.localeCompare(b,'he'));by('homeTagRows').innerHTML=tags.map(tag=>'<button class="meta-tag" type="button" data-tag="'+escapeHtml(tag)+'" aria-label="הצגת כל המילים עם התג '+escapeHtml(tag)+'">'+escapeHtml(tag)+'</button>').join('')}
function changeFeatured(delta){const pool=lessonItems();if(activeView!=='lesson'||featuredTransitioning||pool.length<2)return;featuredTransitioning=true;const card=by('featuredCard'),outClass=delta>0?'swipe-out-next':'swipe-out-previous',inClass=delta>0?'swipe-in-next':'swipe-in-previous';card.classList.add(outClass);setTimeout(()=>{card.classList.remove(outClass);featuredIndex=(featuredIndex+delta+pool.length)%pool.length;renderFeatured();card.classList.add(inClass);setTimeout(()=>{card.classList.remove(inClass);featuredTransitioning=false},300)},280)}
function cancelPageBackAnimation(){
  clearTimeout(animatePageBack.outTimer);clearTimeout(animatePageBack.inTimer);
  document.querySelector('.wrap').classList.remove('page-back-out','page-back-in');pageTransitioning=false;
}
function animatePageBack(navigate){
  cancelPageBackAnimation();
  if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){navigate();return}
  pageTransitioning=true;
  const wrap=document.querySelector('.wrap');wrap.classList.add('page-back-out');
  animatePageBack.outTimer=setTimeout(()=>{
    wrap.classList.remove('page-back-out');navigate();wrap.classList.add('page-back-in');
    animatePageBack.inTimer=setTimeout(()=>{wrap.classList.remove('page-back-in');pageTransitioning=false},167);
  },133);
}
function resetFeaturedCard(card){card.classList.remove('dragging','drag-dismiss');card.style.transition='';card.style.transform='';card.style.opacity=''}
function finishFeaturedDrag(dx){const card=by('featuredCard'),pool=lessonItems();if(!pool.length){resetFeaturedCard(card);featuredTransitioning=false;return}featuredTransitioning=true;card.classList.remove('dragging');card.classList.add('drag-dismiss');card.style.transition='transform .22s ease-in,opacity .22s ease-in';card.style.transform=`translateX(${dx<0?'-125%':'125%'}) rotate(${dx<0?-5:5}deg)`;card.style.opacity='0';setTimeout(()=>{featuredIndex=(featuredIndex+(dx<0?1:-1)+pool.length)%pool.length;renderFeatured();card.style.transition='none';card.style.transform=`translateX(${dx<0?'75px':'-75px'})`;card.style.opacity='0';requestAnimationFrame(()=>requestAnimationFrame(()=>{card.style.transition='transform .28s ease-out,opacity .28s ease-out';card.style.transform='translateX(0)';card.style.opacity='1';setTimeout(()=>{resetFeaturedCard(card);featuredTransitioning=false},290)}))},220)}
function cancelFeaturedDrag(){const card=by('featuredCard');card.classList.remove('dragging');card.style.transition='transform .22s ease-out,opacity .22s ease-out';card.style.transform='translateX(0) rotate(0)';card.style.opacity='1';setTimeout(()=>resetFeaturedCard(card),230)}
function hidePages(){by('homeJourney').hidden=true;if(activeView!=='summary')cancelSummaryReveal();if(activeView!=='list')restorePageHeader();by('settingsButton').hidden=true;by('listBack').hidden=true;by('homePage').hidden=true;by('lessonPage').hidden=true;by('quizPage').hidden=true;by('summaryPage').hidden=true;by('listPage').hidden=true}
function showHome(){closeAllDrawers();activeView='home';by('headerHomeButton').hidden=true;hidePages();by('settingsButton').hidden=false;by('homePage').hidden=false;renderHome()}
function showLesson(key=selectedLesson){closeAllDrawers();selectedLesson=key;featuredIndex=null;activeView='lesson';by('headerHomeButton').hidden=false;by('settingsButton').hidden=true;hidePages();by('lessonPage').hidden=false;by('lessonTitle').textContent=lessonTitle();by('practiceButton').textContent=selectedLesson==='all'?'תרגול מכל המילים':'תרגול השיעור';updateCounts();renderFeatured();saveState()}
function localDateKey(date=new Date()){const y=date.getFullYear(),m=String(date.getMonth()+1).padStart(2,'0'),d=String(date.getDate()).padStart(2,'0');return y+'-'+m+'-'+d}
function hasOpenMixedSession(lesson) {
  return order.length > 0 && sessionLesson === lesson && sessionFilter === 'all'
    && order.some(word => !sessionResults[itemKey(word)]);
}

function continueLearning() {
  selectedLesson = 'all';
  if (hasOpenMixedSession('all')) { showQuiz(); draw(); return; }
  buildSession('all');
}

function mergeCompletedSets(...lists) {
  return [...new Set(lists.flatMap(list => Array.isArray(list) ? list : [])
    .filter(id => typeof id === 'string' && id.length <= 160))];
}

function isReviewDue(record, completed = completedSetIds.length) {
  return record?.status === 'retry'
    && (!Number.isFinite(record.dueAfterSets) || record.dueAfterSets <= completed);
}

function learningDirection(word) {
  const id = itemKey(word);
  if (['ar-he','he-ar'].includes(sessionDirections[id])) return sessionDirections[id];
  const result = sessionResults[id];
  const before = result && Object.hasOwn(result,'progressBefore') ? result.progressBefore : progress[id];
  const reverse = before?.status !== 'known' && (before?.successes || 0) >= 2;
  const direction = reverse ? 'he-ar' : 'ar-he';
  sessionDirections[id] = direction;
  return direction;
}

function preparePracticeSession(words) {
  sessionId = crypto.randomUUID();
  sessionDirections = {};
  order = words;
  for (const word of words) learningDirection(word);
}

function completePracticeSession() {
  if (!sessionId || !order.length || order.some(word => !sessionResults[itemKey(word)])) return;
  completedSetIds = mergeCompletedSets(completedSetIds,[sessionId]);
}

function chooseMixedWords(pool) {
  const record = word => progress[itemKey(word)];
  const due = shuffled(pool.filter(word => isReviewDue(record(word))))
    .sort((a,b) => (record(a).dueAfterSets || 0) - (record(b).dueAfterSets || 0));
  const fresh = shuffled(pool.filter(word => stateOf(word) === 'unseen'));
  const known = shuffled(pool.filter(word => stateOf(word) === 'known'));
  // Every third completed-set cycle reserves one new-word slot for retention.
  const retention = (completedSetIds.length + 1) % 3 === 0 && known.length > 0;
  const selected = [], selectedIds = new Set();
  const take = (words, count) => {
    for (const word of words) {
      if (!count || selected.length === 10) break;
      const id = itemKey(word);
      if (selectedIds.has(id)) continue;
      selected.push(word); selectedIds.add(id); count--;
    }
  };
  take(fresh, retention ? 3 : 4);
  for (const [successes, count] of [[0,2],[1,2],[2,1],[3,1]]) {
    take(due.filter(word => (record(word).successes || 0) === successes), count);
  }
  if (retention) take(known,1);
  // Missing quotas go to due reviews first, then new words, then known words.
  take(due,10); take(fresh,10); take(known,10);
  return selected;
}

function buildSession(filter = sessionFilter) {
  const tag = filter.startsWith('tag:') ? filter.slice(4) : '';
  const fullPool = tag || filter === 'favorites' ? items : lessonItems(selectedLesson);
  const pool = tag ? fullPool.filter(q=>matchesTag(q.f,tag))
    : filter === 'favorites' ? fullPool.filter(q=>favorites.has(itemKey(q)))
    : filter === 'all' ? fullPool : fullPool.filter(q=>matchesLearningFilter(q,filter));
  const words = filter === 'all' ? chooseMixedWords(pool)
    : shuffled(pool.filter(word=>stateOf(word)!=='retry'||isReviewDue(progress[itemKey(word)]))).slice(0,10);
  if (!words.length) {
    alert(pool.length ? 'המילים הבאות לחזרה יחכו לך במועד שלהן.' : 'אין כרגע מילים ברשימה הזאת לתרגול.');
    return;
  }
  sessionNumber++;
  sessionResults = {};
  index = furthestIndex = 0;
  sessionLesson = selectedLesson;
  sessionFilter = filter;
  sessionDailyDate = '';
  dailySet = null;
  sessionStartStats = getStats();
  sessionStartKnown = sessionStartStats.known;
  preparePracticeSession(filter === 'all' ? shuffled(words) : words);
  saveState();
  showQuiz();
  draw();
}
let pendingMistakeReview=null;
function buildMistakeReview(){
  if(activeView!=='summary')return;
  const mistakes=pendingMistakeReview||order.filter(q=>sessionResults[itemKey(q)]?.status!=='correct');
  if(!mistakes.length)return;
  pendingMistakeReview=null;
  stopAudio();sessionNumber++;sessionResults={};index=furthestIndex=0;
  sessionStartStats=getStats();sessionStartKnown=sessionStartStats.known;
  preparePracticeSession(shuffled(mistakes));saveState();showQuiz();draw();
}

function currentResult(){return sessionResults[itemKey(order[index])]}
function stripExampleMarkers(value) {
  return String(value || '').replace(/\*/g, '');
}
function exampleMarkupStatus(value) {
  const text = String(value || '');
  const parts = text.split('*');
  const marked = parts.length > 1;
  const valid = !marked || (parts.length % 2 === 1 && parts.every((part, i) => i % 2 === 0 || (part.trim().length > 0 && !/[\r\n]/.test(part))));
  return { valid, marked: marked && valid };
}
function renderMarkedExample(value) {
  const text = String(value || '');
  const status = exampleMarkupStatus(text);
  if (!status.valid || !status.marked) return escapeHtml(stripExampleMarkers(text));
  return text.split('*').map((part, i) => i % 2 ? '<span class="target">' + escapeHtml(part) + '</span>' : escapeHtml(part)).join('');
}
function highlightWord(q) { return renderMarkedExample(q.s); }
function highlightHebrew(q) { return renderMarkedExample(q.t); }

function renderSessionProgress(){const progressEl=by('sessionProgress'),segments=order.map((q,i)=>{const r=sessionResults[itemKey(q)],classes=[];if(r?.status)classes.push(r.status);if(i===furthestIndex&&!r)classes.push('frontier');if(i===index)classes.push('current');return '<span class="progress-item">'+(i===index?'<b id="counter" class="progress-counter">'+(index+1)+'/'+order.length+'</b>':'')+'<i class="progress-segment '+classes.join(' ')+'"></i></span>'}).join('');progressEl.innerHTML=segments}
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
function draw(){stopAudio();const q=order[index];if(!q)return;by('wordCard').dataset.wordProgress=wordProgressColor(q);renderWordLevel(by('wordCard'),q);const reverse=!swipeMode&&learningDirection(q)==='he-ar';renderSwipeCard(q);by('quizPage').classList.toggle('reverse-direction',reverse);const audioReady=setAudioButton(q,'quiz',swipeMode||!reverse);setFavoriteButton(by('quizFavorite'),q);const result=currentResult();renderSessionProgress();by('arabicWord').textContent=reverse?q.m.join(' / '):q.w;by('wordTranslit').hidden=reverse;by('wordTranslit').textContent=reverse?'':'('+q.tr+')';renderMetaTags(by('meta'), q.f, q);by('arabicSentence').innerHTML=reverse?(q.t?highlightHebrew(q):'למשפט הזה עדיין לא נוסף תרגום בגיליון.'):(q.s?highlightWord(q):'למילה הזאת עדיין לא נוסף משפט לדוגמה בגיליון.');by('word').placeholder=reverse?'כתבו את המילה בערבית':'תרגום המילה';by('word').setAttribute('aria-label',reverse?'המילה בערבית':'תרגום המילה');by('previousButton').disabled=index===0;by('word').value=result?.answer||'';if(swipeMode){form.hidden=true;feedback.hidden=true}else if(result){form.hidden=true;renderFeedback(q,result)}else{const button=by('checkButton');form.hidden=false;feedback.hidden=true;button.disabled=false;button.classList.remove('is-loading');button.removeAttribute('aria-busy');button.textContent='בדיקה'}by('nextButton').textContent=result?(index===order.length-1?'סיום הסט':'מילה הבאה'):(index===order.length-1?'דילוג וסיום':'דילוג');updateCounts();if(!reverse)autoPlayCard(q,audioReady)}
function renderFeedback(q,result){const ok=result.status==='correct',reverse=learningDirection(q)==='he-ar';feedback.hidden=false;const hasAnswer=!ok&&Boolean(String(result.answer||'').trim());by('wrongAnswerBox').hidden=!hasAnswer;if(hasAnswer)by('mine').textContent=result.answer;by('correct').textContent=reverse?q.w:(ok?q.m.join(' / '):(result.correction||q.m.join(' / ')));by('correctSentence').innerHTML=reverse?(q.s?highlightWord(q):'למילה הזאת עדיין לא נוסף משפט לדוגמה בגיליון.'):(q.t?highlightHebrew(q):'למשפט הזה עדיין לא נוסף תרגום בגיליון.');by('retryNotice').hidden=ok}
function applyOutcome(q, status, answer, details = {}, redraw = true) {
  const id = itemKey(q);
  const previous = sessionResults[id];
  const direction = learningDirection(q);
  let before = previous && Object.hasOwn(previous,'progressBefore') ? previous.progressBefore : progress[id] || null;
  if (previous && !Object.hasOwn(previous,'progressBefore') && previous.successesBefore != null) {
    before = {...before,status:previous.wasRetry?'retry':'unseen',successes:previous.successesBefore};
  }
  const attemptSetCount = previous?.attemptSetCount ?? completedSetIds.length;
  const next = {...before,updatedAt:new Date().toISOString()};
  for (const key of ['reviewDate','retryDay','lastMissDay','dueSet']) delete next[key];
  const eligible = !Number.isFinite(before?.dueAfterSets) || before.dueAfterSets <= attemptSetCount;
  if (status === 'correct') {
    if (before?.status !== 'known' && eligible) {
      const successes = Math.min(4,(before?.successes || 0)+1);
      next.status = successes === 4 ? 'known' : 'retry';
      next.successes = successes;
      next.dueAfterSets = successes === 4 ? null : attemptSetCount + [0,1,3,5][successes] + 1;
    }
  } else {
    next.status = 'retry';
    next.successes = 0;
    next.dueAfterSets = attemptSetCount + 1;
  }
  progress[id] = next;
  sessionResults[id] = {
    status,answer:answer || '',correction:details.correction || q.m.join(' / '),
    wasRetry:previous?.wasRetry ?? (before?.status === 'retry'),
    progressBefore:before,attemptSetCount,direction
  };
  saveState();
  if (redraw) { draw(); if(status==='correct'||status==='wrong')globalThis.QawaemSounds?.play(status==='correct'?'positive':'negative'); }
}

function celebrateAndAdvance(){if(transitioning)return;transitioning=true;const card=by('wordCard'),pop=by('successPop');card.classList.add('transitioning');pop.hidden=false;setTimeout(()=>card.classList.add('swipe-out'),520);setTimeout(()=>{pop.hidden=true;card.classList.remove('swipe-out');if(index===order.length-1){card.classList.remove('transitioning');transitioning=false;showSummary();return}index++;furthestIndex=Math.max(furthestIndex,index);saveState();draw();card.classList.add('swipe-in');requestAnimationFrame(()=>setTimeout(()=>{card.classList.remove('swipe-in','transitioning');transitioning=false},350))},900)}

async function checkAnswer(e){e?.preventDefault();e.preventDefault();const q=order[index],answer=by('word').value.trim(),button=by('checkButton'),reverse=learningDirection(q)==='he-ar',correction=reverse?q.w:q.m.join(' / ');button.disabled=true;button.classList.add('is-loading');button.setAttribute('aria-busy','true');button.innerHTML='בודק<span class="loading-dots" aria-hidden="true"><i></i><i></i><i></i></span>';if(!answer){applyOutcome(q,'wrong','',{correction});return}if(reverse){if(matchesArabic(answer,q.w)){applyOutcome(q,'correct',answer);celebrateAndAdvance()}else applyOutcome(q,'wrong',answer,{correction});return}if(matchesLocally(answer,q.m)){applyOutcome(q,'correct',answer);celebrateAndAdvance();return}try{const result=await api({action:'evaluate',word:q.w,acceptedMeanings:q.m,answer});applyOutcome(q,result.correct?'correct':'wrong',answer,result);if(result.correct)celebrateAndAdvance()}catch(error){console.error(error);button.disabled=false;button.classList.remove('is-loading');button.removeAttribute('aria-busy');button.textContent='בדיקה';feedback.hidden=false;by('wrongAnswerBox').hidden=true;by('correct').textContent=error.status===429?'הגענו למגבלת הבדיקות הזמנית':'לא הצלחנו לבדוק כרגע';by('correctSentence').textContent=error.status===429?'נסה שוב בעוד '+(error.retryAfter||'כמה')+' שניות. התשובה לא סומנה כטעות.':'נסה שוב בעוד רגע. התשובה לא סומנה כטעות.';by('retryNotice').hidden=true}}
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
// Summary animation reads learning results; it never advances learning itself.
let summaryRevealRun=0,summaryRevealModel=null,summaryRevealIndex=0;
const completedSummaryReveals=new Set();
function summaryRecordState(record) {
  const count=Math.min(3,Math.max(0,Number(record?.successes)||0));
  const state=record?.status==='known'?'known':!record||record.status==='unseen'?'unseen':count>0?'learning':'needs-review';
  return {level:state==='known'?5:state==='unseen'?1:count+1,state};
}
function summarySessionModel(words,results,records) {
  const entries=words.map(word=>{
    const id=itemKey(word),result=results[id]||{status:'skipped'};
    const after=summaryRecordState(records[id]);
    const hasBefore=Object.hasOwn(result,'progressBefore');
    // Older saved sessions without a snapshot cannot prove an increase.
    const before=hasBefore?summaryRecordState(result.progressBefore):after;
    const failed=result.status!=='correct';
    return {word,id,before,after,failed,advanced:!failed&&hasBefore&&after.level>before.level,
      newKnown:!failed&&hasBefore&&before.level<5&&after.level===5};
  });
  return {entries,queue:entries,
    advanced:entries.filter(e=>e.advanced).length,newKnown:entries.filter(e=>e.newKnown).length,
    mistakes:entries.filter(e=>e.failed).length,correct:entries.filter(e=>!e.failed).length};
}
// Derived from current vocabulary progress; replaying a summary never earns points.
function learningPointTotal(words,records) {
  return [...new Set(words.map(itemKey))].reduce((sum,id)=>sum+summaryRecordState(records[id]).level-1,0);
}
function summaryJourneyModel(entries,words,records) {
  const end=learningPointTotal(words,records);
  const delta=entries.reduce((sum,e)=>sum+e.after.level-e.before.level,0);
  return {start:Math.max(0,end-delta),end};
}
function journeyFrame(points) {
  const total=Math.max(0,Math.floor(Number(points)||0));
  return {total,segment:Math.floor(total/20),filled:total%20};
}
function renderHomeJourney() {
  const frame=journeyFrame(learningPointTotal(items,progress)),bar=by('homeJourney'),star=by('homeJourneyStar');
  if(!bar)return;bar.hidden=activeView!=='home';
  if(!star.querySelector('svg'))star.insertAdjacentHTML('afterbegin',JOURNEY_STAR_ICON);
  by('homeJourneyLevel').textContent=frame.segment+1;
  by('homeJourneyFill').style.clipPath='inset(0 '+(100-frame.filled*5)+'% 0 0 round 10px)';
  bar.setAttribute('aria-valuenow',frame.filled);
  bar.setAttribute('aria-valuetext',frame.total+' צעדי למידה, לבל '+(frame.segment+1)+', '+frame.filled+' מתוך 20');
}
let summaryJourneyPoints=0,summaryJourneyColors=Array(20).fill('var(--blue)');
function renderSummaryJourney(points,{reset=false,settled=false,frame=null}={}) {
  frame=frame||journeyFrame(points);
  if(reset||settled)summaryJourneyColors=Array(20).fill('var(--blue)');
  summaryJourneyPoints=frame.total;
  by('summaryJourneySegment').textContent=frame.segment+1;
  const bar=by('summaryJourney'),fill=by('summaryJourneyFill'),losses=by('summaryJourneyLosses');
  bar.setAttribute('aria-valuenow',frame.filled);
  bar.setAttribute('aria-valuetext',frame.total+' צעדי למידה, לבל '+(frame.segment+1)+', '+frame.filled+' מתוך 20');
  fill.style.clipPath='inset(0 '+(100-frame.filled*5)+'% 0 0 round 10px)';
  fill.style.background='linear-gradient(to right,'+summaryJourneyColors.map((color,i)=>color+' '+i*5+'% '+(i+1)*5+'%').join(',')+')';
  losses.style.background='none';
}
async function animateSummaryJourney(entry,current) {
  const delta=entry.after.level-entry.before.level;
  if(!current())return;
  globalThis.QawaemSounds?.play(delta>0?'rise':delta<0?'fall':'steady');
  if(!delta){
    if(entry.failed){by('summaryJourney').classList.remove('is-error');by('summaryJourney').getBoundingClientRect();by('summaryJourney').classList.add('is-error')}
    return;
  }
  const direction=Math.sign(delta),bar=by('summaryJourney'),star=by('summaryJourneyStar');
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  for(let step=0;step<Math.abs(delta);step++){
    if(!current())return;
    const before=journeyFrame(summaryJourneyPoints),after=journeyFrame(summaryJourneyPoints+direction);
    if(direction>0&&after.segment>before.segment){
      summaryJourneyColors[19]=entry.newKnown?'var(--green)':'var(--yellow)';
      renderSummaryJourney(after.total,{frame:{...after,segment:before.segment,filled:20}});
      await wait(230);if(!current())return;
      await showSummaryLevelUp(before.segment+1,after.segment+1,current);if(!current())return;
      bar.dataset.crossing='forward';
      await wait(120);if(!current())return;
      renderSummaryJourney(after.total,{reset:true});
      bar.dataset.crossing='arriving';star.classList.remove('is-celebrating');
      await wait(140);if(!current())return;
      delete bar.dataset.crossing;
    }else if(direction<0){
      let lossFrame=before;
      if(after.segment<before.segment){
        bar.dataset.crossing='back';
        await wait(120);if(!current())return;
        summaryJourneyColors=Array(20).fill('var(--blue)');
        lossFrame={...before,segment:after.segment,filled:20};
        renderSummaryJourney(before.total,{frame:lossFrame});
        bar.dataset.crossing='arriving';
        await wait(140);if(!current())return;
        delete bar.dataset.crossing;
      }
      // Flash only the point being removed, then actually empty that area.
      summaryJourneyColors[lossFrame.filled-1]='var(--red)';
      renderSummaryJourney(before.total,{frame:lossFrame});
      await wait(90);if(!current())return;
      renderSummaryJourney(after.total);
      await wait(180);if(!current())return;
      summaryJourneyColors[lossFrame.filled-1]='var(--blue)';
      renderSummaryJourney(after.total);

    }else{
      summaryJourneyColors[direction>0?after.filled-1:before.filled-1]=direction<0?'var(--red)':entry.newKnown?'var(--green)':'var(--yellow)';
      renderSummaryJourney(after.total);
      await wait(direction<0?90:180);if(!current())return;
    }
  }
}

function hideSummaryLevelUp() {
  const overlay=by('summaryLevelUp');if(!overlay)return;
  overlay.hidden=true;overlay.classList.remove('is-entered','is-closing','has-arrived');by('summaryLevelStar').classList.remove('is-swapping');
  by('summaryLevelBurst').replaceChildren();by('summaryLevelBurst').classList.remove('is-bursting');
}
async function showSummaryLevelUp(before,after,current) {
  if(!current())return;
  const overlay=by('summaryLevelUp'),star=by('summaryLevelStar'),source=by('summaryJourneyStar').getBoundingClientRect();
  star.innerHTML=JOURNEY_STAR_ICON+'<strong>'+before+'</strong>';
  star.style.setProperty('--level-origin-x',source.left+source.width/2-window.innerWidth/2+'px');star.style.setProperty('--level-origin-y',source.top+source.height/2-window.innerHeight/2+'px');
  overlay.hidden=false;overlay.getBoundingClientRect();overlay.classList.add('is-entered');star.getBoundingClientRect();
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  await wait(400);if(!current())return;
  overlay.classList.add('has-arrived');
  star.querySelector('strong').textContent=after;
  star.classList.add('is-swapping');
  by('summaryJourneySegment').textContent=after;
  await wait(180);if(!current())return;
  globalThis.QawaemSounds?.play('level');
  const burst=by('summaryLevelBurst');
  for(let i=0;i<52;i++){
    const dot=document.createElement('i'),angle=i/52*Math.PI*2,radius=170+Math.random()*125;
    dot.style.setProperty('--burst-x',Math.cos(angle)*radius+'px');dot.style.setProperty('--burst-y',Math.sin(angle)*radius+'px');
    dot.style.background=['var(--yellow)','var(--blue)','var(--green)'][i%3];dot.style.width=dot.style.height=(8+Math.random()*6)+'px';
    dot.style.setProperty('--burst-delay',Math.random()*90+'ms');burst.append(dot);
  }
  burst.getBoundingClientRect();burst.classList.add('is-bursting');
  await wait(1200);if(!current())return;
  overlay.classList.add('is-closing');
  await wait(220);if(!current())return;
  star.classList.remove('is-swapping');hideSummaryLevelUp();
}
async function flySummaryCharge(front,entry,current) {
  if(!current()||entry.after.level===entry.before.level)return;
  const source=front.querySelector('.summary-mini-level').getBoundingClientRect();
  const track=by('summaryJourneyFill').getBoundingClientRect();
  const layer=by('summaryChargeLayer'),base=layer.getBoundingClientRect();
  const filled=journeyFrame(summaryJourneyPoints).filled;
  const particle=document.createElement('span');particle.className='summary-charge';
  particle.style.background=entry.failed?'var(--red)':entry.newKnown?'var(--green)':'var(--yellow)';
  particle.style.left=source.left+source.width/2-base.left+'px';particle.style.top=source.top+source.height/2-base.top+'px';
  particle.style.setProperty('--charge-x',track.left+track.width*Math.min(1,(filled+(entry.failed?0:1))/20)-(source.left+source.width/2)+'px');
  particle.style.setProperty('--charge-y',track.top+track.height/2-(source.top+source.height/2)+'px');
  layer.append(particle);
  await new Promise(resolve=>setTimeout(resolve,170));particle.remove();
}
function summaryMiniCard(entry,next=false) {
  return '<article class="summary-mini '+(next?'is-next':'is-front')+'" data-word-progress="'+entry.before.state+'"'
    +(next?' aria-hidden="true"':' aria-label="'+escapeHtml(entry.word.w+' — '+entry.word.m.join(' / ')+', רמה '+entry.before.level)+'"')+'>'
    +'<span class="summary-mini-level"><span>'+entry.before.level+'</span></span>'
    +'<h3 class="summary-mini-ar" lang="ar" dir="rtl">'+escapeHtml(entry.word.w)+'</h3>'
    +'<div class="summary-mini-he" dir="rtl">'+entry.word.m.map(escapeHtml).join(' / ')+'</div><span class="summary-mini-result" hidden></span></article>';
}
function renderSummaryDeck(model,index) {
  by('summaryCardCount').hidden=false;by('summaryCardCount').textContent=(index+1)+'/'+model.queue.length;
  by('summaryDeck').innerHTML=model.queue.slice(index,index+3).map((entry,slot)=>
    summaryMiniCard(entry,slot>0).replace('class="summary-mini ', 'data-summary-slot="'+slot+'" class="summary-mini ')).reverse().join('');
}
function advanceSummaryDeck(model,index,front) {
  const deck=by('summaryDeck'),cards=[...deck.querySelectorAll('.summary-mini')];
  const incoming=model.queue[index+3];
  if(incoming){
    deck.insertAdjacentHTML('afterbegin',summaryMiniCard(incoming,true).replace('class="summary-mini ', 'data-summary-slot="3" class="summary-mini '));
    deck.firstElementChild.getBoundingClientRect();
    deck.firstElementChild.dataset.summarySlot='2';
  }
  for(const card of cards){
    if(card===front)continue;
    const slot=Number(card.dataset.summarySlot)-1;
    card.dataset.summarySlot=String(slot);
    card.classList.toggle('is-front',slot===0);card.classList.toggle('is-next',slot>0);
    if(slot===0)card.removeAttribute('aria-hidden');
  }
  front.classList.add('is-departing');
}
function summaryMetric(value,label,color) {
  return '<div class="summary-gain is-'+color+'"><strong class="summary-gain-card">'+value+'</strong><span>'+label+'</span></div>';
}
function renderSummaryGains(model) {
  let metrics=model.advanced?summaryMetric(model.advanced,'התקדמו','learning'):
    model.correct?summaryMetric(model.correct,'תשובות נכונות','correct'):'';
  if(model.newKnown)metrics+=summaryMetric(model.newKnown,'ידועות חדשות','known');
  if(model.mistakes)metrics+=summaryMetric(model.mistakes,'לחזרה','retry');
  by('summaryGains').innerHTML=metrics;
}
function cancelSummaryReveal() {
  summaryRevealRun++;hideSummaryLevelUp();
  by('summaryConfetti')?.replaceChildren();
  if(by('summaryJourney'))delete by('summaryJourney').dataset.crossing;
  by('summaryJourneyStar')?.classList.remove('is-celebrating');by('summaryJourneyConfetti')?.replaceChildren();
  by('summaryChargeLayer')?.replaceChildren();by('summaryJourney')?.classList.remove('is-error');by('summaryDeck')?.classList.remove('is-preparing');
}
function showSummaryDetails() {
  by('summaryPage').dataset.summaryStage='details';
  by('summaryAnimation').hidden=true;by('summaryAnimation').classList.remove('is-exiting');
  by('summaryDetails').hidden=false;
  window.scrollTo({top:0,behavior:'instant'});
}
function openSummaryDetails() {
  by('summaryDetailsButton').disabled=true;
  if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){showSummaryDetails();return}
  const run=summaryRevealRun;
  by('summaryAnimation').classList.add('is-exiting');
  setTimeout(()=>{if(run===summaryRevealRun&&activeView==='summary')showSummaryDetails()},260);
}
const soundedSummaries=new Set();
function finishSummaryReveal(immediate=false) {
  if(activeView==='summary'&&!document.hidden&&sessionId&&!soundedSummaries.has(sessionId)){
    soundedSummaries.add(sessionId);globalThis.QawaemSounds?.play('complete');
  }
  cancelSummaryReveal();
  by('summaryDeck').replaceChildren();
  if(summaryRevealModel?.journey)renderSummaryJourney(summaryRevealModel.journey.end,{settled:true});
  by('summaryCardCount').hidden=true;by('summaryCardCount').style.visibility='';
  by('summaryReveal').classList.add('is-finished');
  by('summaryGainsPanel').hidden=false;by('summaryGainsPanel').setAttribute('aria-hidden','false');
  by('summaryDetails').hidden=true;
  by('summarySkip').hidden=true;
  by('summaryReplay').hidden=!summaryRevealModel?.queue.length;
  if(sessionId)completedSummaryReveals.add(sessionId);
  by('summaryDetailsButton').hidden=false;by('summaryDetailsButton').disabled=false;
  if(immediate)showSummaryDetails();
  if(summaryRevealModel)by('summaryLive').textContent=summaryRevealModel.advanced+' מילים התקדמו, '
    +summaryRevealModel.newKnown+' ידועות חדשות, '+summaryRevealModel.mistakes+' לחזרה.';
}
function summaryCelebration(layerId='summaryConfetti') {
  if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
  const layer=by(layerId);layer.replaceChildren();
  for(let i=0;i<65;i++){
    const particle=document.createElement('i');particle.className='summary-confetti-piece';
    particle.style.left=(7+Math.random()*86)+'%';particle.style.top=(10+Math.random()*25)+'%';
    particle.style.background=['var(--green)','var(--blue)','#ffb800','#89e9be','var(--orange)'][i%5];
    particle.style.width=(i%3?6:9)+'px';particle.style.height=(i%4?11:7)+'px';
    particle.style.setProperty('--dx',(Math.random()-.5)*210+'px');
    particle.style.setProperty('--dy',150+Math.random()*170+'px');
    particle.style.setProperty('--spin',(Math.random()-.5)*1000+'deg');
    particle.style.setProperty('--duration',(1300+Math.random()*450)/1.35+'ms');
    particle.style.setProperty('--delay',Math.random()*200/1.35+'ms');layer.append(particle);
  }
}
async function runSummaryReveal(model=summaryRevealModel,replay=false) {
  cancelSummaryReveal();
  if(!model)return;
  summaryRevealModel=model;summaryRevealIndex=0;
  by('summaryPage').dataset.summaryStage='animation';by('summaryDetailsButton').hidden=true;by('summaryDetailsButton').disabled=false;
  by('summaryAnimation').hidden=false;by('summaryAnimation').classList.remove('is-exiting');
  by('summaryDetails').hidden=true;window.scrollTo({top:0,behavior:'instant'});
  model.journey=summaryJourneyModel(model.entries,items,progress);
  by('summaryGainsPanel').hidden=true;
  by('summaryReveal').classList.remove('is-finished','is-uncovering');
  by('summaryJourneyStar').querySelector('svg')?.remove();by('summaryJourneyStar').insertAdjacentHTML('afterbegin',JOURNEY_STAR_ICON);
  renderSummaryGains(model);
  renderSummaryJourney(model.journey.start,{reset:true});
  if(!model.queue.length||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches||(!replay&&completedSummaryReveals.has(sessionId))){finishSummaryReveal(true);return}
  const run=summaryRevealRun;
  const wait=duration=>new Promise(resolve=>setTimeout(resolve,duration));
  const current=()=>run===summaryRevealRun&&activeView==='summary';
  by('summaryReveal').classList.remove('is-finished','is-uncovering');
  by('summaryGainsPanel').hidden=true;by('summaryGainsPanel').setAttribute('aria-hidden','true');
  by('summaryDetails').hidden=true;by('summarySkip').hidden=false;by('summaryReplay').hidden=true;
  by('summaryLive').textContent='';renderSummaryDeck(model,0);
  by('summaryDeck').classList.add('is-preparing');by('summaryCardCount').style.visibility='hidden';
  await wait(500);if(!current())return;
  by('summaryDeck').classList.remove('is-preparing');by('summaryCardCount').style.visibility='';
  await wait(800);if(!current())return;
  while(summaryRevealIndex<model.queue.length){
    const entry=model.queue[summaryRevealIndex],front=by('summaryDeck').querySelector('.is-front');
    await wait(120);if(!current())return;
    front.dataset.wordProgress=entry.after.state;
    const resultIcon=front.querySelector('.summary-mini-result');
    resultIcon.innerHTML='<span class="result-icon '+(entry.failed?'is-wrong':'is-correct')+'" role="img" aria-label="'+(entry.failed?'תשובה שגויה או דילוג':'תשובה נכונה')+'">'+(entry.failed?CROSS_ICON:CHECK_ICON)+'</span>';
    resultIcon.hidden=false;
    front.querySelector('.summary-mini-level span').textContent=entry.after.level;
    front.querySelector('.summary-mini-level').classList.add('is-changing');
    front.setAttribute('aria-label',entry.word.w+' — '+entry.word.m.join(' / ')+', רמה '+entry.after.level);
    by('summaryLive').textContent=entry.word.m.join(' / ')+(entry.failed?' — לחזרה, רמה '+entry.after.level:entry.advanced?' — עלתה לרמה '+entry.after.level:' — נשארה ברמה '+entry.after.level);
    if(entry.newKnown)summaryCelebration();
    await flySummaryCharge(front,entry,current);if(!current())return;
    await Promise.all([wait(entry.newKnown?450:370),animateSummaryJourney(entry,current)]);if(!current())return;
    // Promote the next DOM card explicitly; don't retain hidden animation layers on mobile.
    if(summaryRevealIndex===model.queue.length-1){by('summaryGainsPanel').hidden=false;by('summaryGainsPanel').setAttribute('aria-hidden','false');by('summaryReveal').classList.add('is-uncovering')}
    front.getBoundingClientRect();advanceSummaryDeck(model,summaryRevealIndex,front);front.classList.add(entry.failed?'leaving-right':'leaving-left');
    await wait(280);if(!current())return;
    front.remove();summaryRevealIndex++;
    if(summaryRevealIndex<model.queue.length)by('summaryCardCount').textContent=(summaryRevealIndex+1)+'/'+model.queue.length;
  }
  if(current())finishSummaryReveal();
}

function showSummary(){cancelSummaryReveal();stopAudio();completePracticeSession();saveState();pendingMistakeReview=order.filter(q=>sessionResults[itemKey(q)]?.status!=='correct');activeView='summary';by('headerHomeButton').hidden=false;hidePages();by('summaryPage').hidden=false;const results=order.map(q=>sessionResults[itemKey(q)]||{status:'skipped'}),correct=results.filter(r=>r.status==='correct').length,mistakes=results.filter(r=>r.status!=='correct').length,copy=summaryCopy(correct,order.length);by('summaryTitle').textContent=copy.title;by('summaryStats').textContent=correct+' תשובות נכונות מתוך '+order.length;by('summaryList').innerHTML=order.map(q=>{const r=sessionResults[itemKey(q)]||{status:'skipped'},ok=r.status==='correct',icon=ok?CHECK_ICON:CROSS_ICON,key=escapeHtml(itemKey(q)),favorite=favorites.has(itemKey(q)),arabic=q.s?'<div class="list-sentence">'+highlightWord(q)+'</div>':'',hebrew=q.t?'<div class="muted list-translation">'+highlightHebrew(q)+'</div>':'',examples=arabic||hebrew?'<div class="list-row-examples">'+arabic+hebrew+'</div>':'';return '<div class="summary-row" data-word-progress="'+wordProgressColor(q)+'">'+wordLevelHtml(q)+'<div class="list-row-head"><div class="word-action-group card-action-group"><button class="favorite-toggle'+(favorite?' is-favorite':'')+'" type="button" data-favorite-id="'+key+'" aria-pressed="'+favorite+'" aria-label="'+(favorite?'הסרה מהמועדפים':'הוספה למועדפים')+'">'+STAR_ICON+'</button><button class="audio-button list-audio" type="button" hidden data-audio-id="'+key+'" title="השמעת המילה והמשפט" aria-label="השמעת המילה ואז המשפט"></button></div><div class="list-row-top-content"><div class="list-line"><span class="list-word">'+escapeHtml(q.w)+'</span><span class="muted">('+escapeHtml(q.tr)+') — '+q.m.map(escapeHtml).join(' / ')+'</span></div>'+metaTagsHtml(q.f, q)+'</div></div>'+examples+'<div class="summary-row-result"><span class="result-icon '+(ok?'is-correct':'is-wrong')+'" role="img" aria-label="'+(ok?'תשובה נכונה':'תשובה שגויה או דילוג')+'">'+icon+'</span></div></div>'}).join('');loadListAudio(by('summaryList'),order);by('retryMistakesButton').textContent='חזרה על הטעויות ('+mistakes+')';by('summaryActions').hidden=false;by('retryMistakesButton').hidden=mistakes===0;runSummaryReveal(summarySessionModel(order,sessionResults,progress))}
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


// Search all active vocabulary locally; never change learning progress.
function normalizeVocabularySearch(value) {
  return String(value||'').normalize('NFKD').replace(/\p{M}/gu,'')
    .replace(/[\u0640\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,'')
    .replace(/ى/g,'ي').replace(/[*'׳’‘ʼ]/g,'').replace(/[\p{P}\p{S}]/gu,' ')
    .toLowerCase().replace(/\s+/g,' ').trim();
}
function transliteratedArabicQuery(value) {
  let text=String(value||'').normalize('NFKD').replace(/\p{M}/gu,'');
  if(!/[א-ת]/.test(text))return '';
  const digraphs={"ג":"ج","ח":"خ","כ":"خ","ע":"غ","צ":"ض","ד":"ذ","ת":"ث","ט":"ظ","ז":"ظ"};
  text=text.replace(/([גחכעצדתטז])['׳’‘ʼ]/g,(_,letter)=>digraphs[letter]);
  const letters={'א':'ا','ב':'ب','ג':'ج','ד':'د','ה':'ه','ו':'و','ז':'ز','ח':'ح','ט':'ط','י':'ي','כ':'ك','ך':'ك','ל':'ل','מ':'م','ם':'م','נ':'ن','ן':'ن','ס':'س','ע':'ع','פ':'ف','ף':'ف','צ':'ص','ץ':'ص','ק':'ق','ר':'ر','ש':'ش','ת':'ت'};
  text=text.replace(/[א-ת]/g,letter=>letters[letter]||letter);
  return normalizeVocabularySearch(text);
}
function searchVocabulary(pool,query) {
  const text=normalizeVocabularySearch(query);if(!text)return [];
  const queries=[...new Set([text,transliteratedArabicQuery(query)].filter(Boolean))],seen=new Set();
  return pool.flatMap((word,index)=>{
    const id=itemKey(word);if(word.active===false||seen.has(id))return [];
    seen.add(id);
    const heads=[word.w,word.tr,...(word.m||[])].map(normalizeVocabularySearch);
    const examples=[word.s,word.t].map(normalizeVocabularySearch);
    const searchable=[...heads,...examples].join(' ');
    const ranks=queries.flatMap(candidate=>{
      const terms=candidate.split(' ');
      if(!terms.every(term=>searchable.includes(term)))return [];
      return [heads.includes(candidate)?0:heads.some(h=>h.startsWith(candidate))?1:
        heads.some(h=>terms.every(term=>h.includes(term)))?2:3];
    });
    if(!ranks.length)return [];
    const rank=Math.min(...ranks);
    return [{word,rank,index}];
  }).sort((a,b)=>a.rank-b.rank||a.index-b.index).map(match=>match.word);
}

function searchHighlightRanges(value,query) {
  const text=String(value||''),starts=[],ends=[];let normalized='',offset=0;
  for(const char of text){
    const end=offset+char.length;
    const piece=char.normalize('NFKD').replace(/\p{M}/gu,'')
      .replace(/[\u0640\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,'')
      .replace(/ى/g,'ي').replace(/[*'׳’‘ʼ]/g,'').replace(/[\p{P}\p{S}\s]/gu,' ').toLowerCase();
    if(!piece&&ends.length)ends[ends.length-1]=end;
    for(const letter of piece){
      if(letter===' '&&(!normalized||normalized.endsWith(' '))){if(ends.length)ends[ends.length-1]=end;continue}
      normalized+=letter;starts.push(offset);ends.push(end);
    }
    offset=end;
  }
  const terms=[...new Set([normalizeVocabularySearch(query),transliteratedArabicQuery(query)].flatMap(q=>q.split(' ')).filter(Boolean))];
  const ranges=[];
  for(const term of terms){
    let from=0,at;
    while((at=normalized.indexOf(term,from))!==-1){ranges.push([starts[at],ends[at+term.length-1]]);from=at+term.length}
  }
  ranges.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  return ranges.reduce((merged,range)=>{
    const last=merged[merged.length-1];if(last&&range[0]<=last[1])last[1]=Math.max(last[1],range[1]);else merged.push(range);
    return merged;
  },[]);
}
function highlightSearchCard(card,query) {
  for(const region of card.querySelectorAll('.list-line,.list-row-examples')){
    const walker=document.createTreeWalker(region,NodeFilter.SHOW_TEXT),nodes=[];let node,offset=0;
    while((node=walker.nextNode())){nodes.push({node,start:offset});offset+=node.data.length}
    const ranges=searchHighlightRanges(region.textContent,query);
    for(const {node,start} of nodes){
      const local=ranges.map(([a,b])=>[Math.max(0,a-start),Math.min(node.data.length,b-start)]).filter(([a,b])=>b>a);
      if(!local.length)continue;
      const fragment=document.createDocumentFragment();let cursor=0;
      for(const [a,b] of local){
        fragment.append(document.createTextNode(node.data.slice(cursor,a)));
        const mark=document.createElement('mark');mark.className='search-match';mark.textContent=node.data.slice(a,b);fragment.append(mark);cursor=b;
      }
      fragment.append(document.createTextNode(node.data.slice(cursor)));node.replaceWith(fragment);
    }
  }
}
let searchHighlightObserver;
function highlightSearchMatches(container,query) {
  const cards=container.querySelectorAll('.word-row');
  if(!('IntersectionObserver' in window)){cards.forEach(card=>highlightSearchCard(card,query));return}
  searchHighlightObserver=new IntersectionObserver((entries,observer)=>{
    for(const {target,isIntersecting} of entries)if(isIntersecting){observer.unobserve(target);if(target.isConnected)highlightSearchCard(target,query)}
  },{rootMargin:'160px'});
  cards.forEach(card=>searchHighlightObserver.observe(card));
}
let homeSearchMode=false,lastSearchScroll=0,searchHeaderOffset=0;
function setHomeSearchMode(active) {
  by('homePage').classList.toggle('search-active',active);
  by('homePractice').hidden=active;
  if(homeSearchMode===active)return;
  homeSearchMode=active;
  lastSearchScroll=listScrollPosition();searchHeaderOffset=0;
  by('homeSearch').style.removeProperty('top');
}
function updateHomeSearchScroll() {
  if(!homeSearchMode||activeView!=='home'||document.body.classList.contains('menu-open'))return;
  const scroll=listScrollPosition(),delta=scroll-lastSearchScroll;
  lastSearchScroll=scroll;
  const search=by('homeSearch');
  searchHeaderOffset=scroll?Math.max(-search.offsetHeight-12,Math.min(0,searchHeaderOffset-delta)):0;
  search.style.top=searchHeaderOffset+'px';
}
window.addEventListener('scroll',updateHomeSearchScroll,{passive:true});
window.addEventListener('resize',updateHomeSearchScroll);
function updateHomeSearchClear() {
  const input=by('homeSearchInput');
  const active=Boolean(input.value||document.activeElement===input);
  by('homeSearchClear').hidden=!active;by('homeSearchGlyph').hidden=active;
  setHomeSearchMode(active);
}
function renderHomeSearch() {
  const input=by('homeSearchInput'),active=Boolean(normalizeVocabularySearch(input.value));
  by('homeBrowse').hidden=active;by('homeSearchResults').hidden=!active;
  updateHomeSearchClear();searchHighlightObserver?.disconnect();
  if(!active){by('homeSearchList').replaceChildren();by('homeSearchStatus').textContent='';listAudioObserver?.disconnect();return}
  const matches=searchVocabulary(items,input.value);
  by('homeSearchStatus').textContent=matches.length?matches.length+' תוצאות':
    (!items.length&&!by('homeLoading').hidden?'טוען את המילים…':'לא נמצאו תוצאות');
  by('homeSearchList').innerHTML=matches.map(vocabularyCardHtml).join('');
  highlightSearchMatches(by('homeSearchList'),input.value);
  loadListAudio(by('homeSearchList'),matches);
}
function closeHomeSearch() {
  const input=by('homeSearchInput');input.value='';input.blur();renderHomeSearch();
}
function vocabularyCardHtml(q) {
  const key=escapeHtml(itemKey(q)),isFavorite=favorites.has(itemKey(q));return '<div class="word-row" data-word-progress="'+wordProgressColor(q)+'">'+wordLevelHtml(q)+'<div class="list-row-head"><div class="word-action-group list-row-actions"><button class="favorite-toggle'+(isFavorite?' is-favorite':'')+'" type="button" data-favorite-id="'+key+'" aria-pressed="'+isFavorite+'" aria-label="'+(isFavorite?'הסרה מהמועדפים':'הוספה למועדפים')+'">'+STAR_ICON+'</button><button class="audio-button list-audio" type="button" hidden data-audio-id="'+key+'" title="השמעת המילה והמשפט" aria-label="השמעת המילה ואז המשפט"></button></div><div class="list-row-top-content"><div class="list-line"><span class="list-word">'+escapeHtml(q.w)+'</span><span class="muted">('+escapeHtml(q.tr)+') — '+q.m.map(escapeHtml).join(' / ')+'</span></div>'+metaTagsHtml(q.f, q)+'</div></div>'+(q.s||q.t?'<div class="list-row-examples">'+(q.s?'<div class="list-sentence">'+highlightWord(q)+'</div>':'')+(q.t?'<div class="muted list-translation">'+highlightHebrew(q)+'</div>':'')+'</div>':'')+'</div>'
}
function showList(type){listReturnView=activeView==='list'?listReturnView:activeView;activeView='list';activeListType=type;closeMenu();by('headerHomeButton').hidden=true;const tag=type.startsWith('tag:')?type.slice(4):'',pool=tag||type==='favorites'?items:lessonItems(),list=sortVocabularyList(tag?pool.filter(q=>matchesTag(q.f,tag)):type==='favorites'?pool.filter(q=>favorites.has(itemKey(q))):type==='all'?pool:pool.filter(q=>matchesLearningFilter(q,type))),titles={all:'כל המילים',known:'מילים ידועות',unseen:'עוד לא תרגלתי',learning:'בתהליך למידה','needs-review':'מילים לחזרה',retry:'מילים לחזרה',favorites:'מועדפים'};const listLabel=(tag||titles[type])+' ('+list.length+')';const hasLesson=selectedLesson!=='all'&&!tag&&type!=='favorites';by('listTitle').textContent=hasLesson?lessonTitle():listLabel;const subtitle=by('listSubtitle');subtitle.hidden=!hasLesson;subtitle.textContent=hasLesson?listLabel:'';by('listPractice').hidden=!list.length;by('listPractice').textContent=type==='retry'?'תרגול המילים לחזרה':'תרגול הרשימה';by('wordList').innerHTML=list.length?list.map(vocabularyCardHtml).join(''):'<div class="empty">הרשימה עדיין ריקה</div>';loadListAudio(by('wordList'),list);hidePages();by('listBack').hidden=false;by('listPage').hidden=false;mountListHeader()}
async function resetAll(){if(!confirm('למחוק את כל ההתקדמות מהמכשיר ומהענן? המילים עצמן לא יימחקו.'))return;clearTimeout(cloudSaveTimer);progress={};favorites=new Set();sessionResults={};order=[];index=0;furthestIndex=0;sessionNumber=0;completedSetIds=[];sessionId='';sessionDirections={};dailySet=null;sessionDailyDate='';sessionStartKnown=0;sessionStartStats=null;selectedLesson='all';sessionLesson='all';localStorage.removeItem(STORAGE_KEY);for(const key of LEGACY_KEYS)localStorage.removeItem(key);try{await api({action:'reset-progress',userId:userCode,sessionToken:googleSession});setCloudStatus('ההתקדמות אופסה')}catch(error){console.error(error);setCloudStatus('האיפוס בענן לא הושלם',true)}featuredIndex=null;showHome()}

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
// Keep native Android/browser Back in the app while there are internal screens.
let appNavigationReady = false, applyingAppNavigation = false, changingAppPage = false, appNavigationPending = false, appNavigationDepth = 0;
function appNavigationRoute(overlay = '') {
  return {view:activeView,lesson:selectedLesson,list:activeListType,returnView:listReturnView,
    session:sessionId,featured:featuredIndex,overlay,scroll:window.scrollY};
}
function appNavigationKey(route) {
  return JSON.stringify([route.view,route.view==='home'?'':route.lesson,
    route.view==='list'?route.list:'',
    ['quiz','summary'].includes(route.view)?route.session:'',route.overlay||'']);
}
function rememberAppScroll() {
  const state=history.state;
  if(!appNavigationReady||!state?.qawaemNavigation)return;
  history.replaceState({...state,route:{...state.route,scroll:document.body.classList.contains('menu-open')?menuScrollY:window.scrollY}},'');
}
function recordAppNavigation(overlay = '') {
  if(!appNavigationReady||applyingAppNavigation)return;
  const previous=history.state,route=appNavigationRoute(overlay);
  if(previous?.qawaemNavigation&&appNavigationKey(previous.route)===appNavigationKey(route))return;
  const replace=previous?.route.overlay||(['quiz','summary'].includes(previous?.route.view)&&['quiz','summary'].includes(route.view));
  const depth=(previous?.depth||0)+(replace?0:1);
  history[replace?'replaceState':'pushState']({qawaemNavigation:1,depth,route},'');
  appNavigationDepth=depth;
}
function restoreAppNavigation(state) {
  if(!state?.qawaemNavigation)return;
  applyingAppNavigation=true;
  try {
    // Close overlays synchronously so a second Back cannot race their animation.
    clearTimeout(drawerCloseTimer);
    for(const id of ['drawer','settingsDrawer','drawerOverlay']){by(id).hidden=true;by(id).classList.remove('is-open')}
    clearDrawerDragStyles();unlockPageFromMenu();
    let route=state.route;
    const currentPage=appNavigationKey(appNavigationRoute());
    selectedLesson=lessons.some(l=>l.sheet===route.lesson)?route.lesson:'all';
    listReturnView=route.returnView||'home';
    if(['quiz','summary'].includes(route.view)&&(!order.length||route.session!==sessionId)) {
      route={...route,view:'lesson',overlay:'',scroll:0};
      history.replaceState({...state,route},'');
    }
    if(currentPage!==appNavigationKey({...route,overlay:''})) {
    if(route.view==='lesson'){showLesson();if(Number.isInteger(route.featured)){featuredIndex=route.featured;renderFeatured()}}
    else if(route.view==='list'){activeView=listReturnView;showList(route.list||'all')}
    else if(route.view==='quiz'){showQuiz();draw()}
    else if(route.view==='summary')showSummary();
    else showHome();
    }
    window.scrollTo(0,route.scroll||0);
    if(activeView==='list')lastListScroll=listScrollPosition();
    if(route.overlay==='menu')openMenu();
    else if(route.overlay==='settings')openSettings();
  } finally {applyingAppNavigation=false}
}
function initializeAppNavigation() {
  if(appNavigationReady)return;
  appNavigationReady=true;
  appNavigationDepth=history.state?.qawaemNavigation?history.state.depth:0;
  history.scrollRestoration='manual';
  if(history.state?.qawaemNavigation)restoreAppNavigation(history.state);
  else history.replaceState({qawaemNavigation:1,depth:0,route:appNavigationRoute()},'');
}
function navigateAppBack() {
  if(appNavigationPending)return;
  if(history.state?.qawaemNavigation&&history.state.depth>0){appNavigationPending=true;rememberAppScroll();history.back()}
  else showHome();
}
function installAppNavigation() {
  const home=showHome,lesson=showLesson,list=showList,quiz=showQuiz,summary=showSummary;
  const page=render=>function(...args){
    if(!applyingAppNavigation)rememberAppScroll();
    const previous=changingAppPage;changingAppPage=true;
    try{return render(...args)}finally{changingAppPage=previous;recordAppNavigation()}
  };
  showHome=function(...args){
    if(appNavigationReady&&!applyingAppNavigation&&history.state?.depth>0){if(!appNavigationPending){appNavigationPending=true;rememberAppScroll();history.go(-history.state.depth)}return}
    return page(home)(...args);
  };
  showLesson=page(lesson);showList=page(list);showQuiz=page(quiz);showSummary=function(...args){if(!applyingAppNavigation&&!['quiz','summary'].includes(activeView))return;return page(summary)(...args)};
  const menuOpen=openMenu,settingsOpen=openSettings,menuClose=closeMenu,settingsClose=closeSettings;
  openMenu=function(){rememberAppScroll();menuOpen();recordAppNavigation('menu')};
  openSettings=function(){rememberAppScroll();settingsOpen();recordAppNavigation('settings')};
  const close=(name,render)=>function(){
    if(appNavigationReady&&!applyingAppNavigation&&!changingAppPage&&history.state?.route.overlay===name){navigateAppBack();return}
    render();
  };
  closeMenu=close('menu',menuClose);closeSettings=close('settings',settingsClose);
  window.addEventListener('popstate',event=>{
    appNavigationPending=false;
    if(!appNavigationReady)return;
    const state=event.state;
    const isBack=state?.qawaemNavigation&&state.depth<appNavigationDepth;
    appNavigationDepth=state?.depth||0;
    const changesPage=state?.qawaemNavigation&&appNavigationKey({...state.route,overlay:''})!==appNavigationKey(appNavigationRoute());
    if(isBack&&changesPage&&!event.hasUAVisualTransition)animatePageBack(()=>restoreAppNavigation(state));
    else{cancelPageBackAnimation();restoreAppNavigation(state)}
  });
  window.addEventListener('pagehide',()=>{rememberAppScroll();cancelSummaryReveal()});
}
installAppNavigation();
document.addEventListener('visibilitychange',()=>{if(document.hidden&&activeView==='summary'&&summaryRevealModel)finishSummaryReveal(true)});

by('retryMistakesButton').addEventListener('click',buildMistakeReview);
by('summarySkip').addEventListener('click',()=>finishSummaryReveal(true));
by('summaryDetailsButton').addEventListener('click',openSummaryDetails);
by('summaryReplay').addEventListener('click',()=>runSummaryReveal(summaryRevealModel,true));
by('checkButton').addEventListener('pointerdown',e=>{e.preventDefault();if(!by('checkButton').disabled)checkAnswer(e)});by('checkButton').addEventListener('click',e=>{if(!by('checkButton').disabled)checkAnswer(e)});by('word').addEventListener('keydown',e=>{if(e.key==='Enter'&&!by('checkButton').disabled){e.preventDefault();checkAnswer(e)}});by('nextButton').addEventListener('click',nextWord);by('previousButton').addEventListener('click',previousWord);by('continueButton').addEventListener('click',()=>buildSession(sessionFilter));by('continueBottomButton').addEventListener('click',()=>buildSession(sessionFilter));by('practiceButton').addEventListener('click',()=>{if(order.length&&sessionLesson===selectedLesson&&sessionFilter==='all'&&Object.keys(sessionResults).length<order.length){showQuiz();draw()}else buildSession('all')});by('listPractice').addEventListener('click',()=>buildSession(activeListType));by('allLessonsButton').addEventListener('click',()=>showLesson('all'));by('homeButton').addEventListener('click',showHome);by('menuButton').addEventListener('click',openMenu);by('closeMenu').addEventListener('pointerdown',e=>{e.stopPropagation();closeMenu()});by('closeMenu').addEventListener('click',closeMenu);by('drawerOverlay').addEventListener('click',closeMenu);by('resetProgress').addEventListener('click',resetAll);by('listBack').addEventListener('click',navigateAppBack);document.querySelectorAll('[data-list]').forEach(b=>b.addEventListener('click',()=>{selectedLesson='all';showList(b.dataset.list)}));document.querySelectorAll('[data-home-list]').forEach(b=>b.addEventListener('click',()=>showList(b.dataset.homeList)));by('autoPlayButton').addEventListener('click',()=>setAutoPlay(!autoPlayOn));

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
by('headerHomeButton').addEventListener('click',showHome);
by('copyUserCode').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(userCode);setCloudStatus('קוד השחזור הועתק')}catch{prompt('העתק את קוד השחזור:',userCode)}});
by('restoreUserCode').addEventListener('click',()=>{const code=(prompt('הדבק את קוד השחזור שלך:')||'').trim().toLowerCase();if(!code)return;if(!/^[a-f0-9]{32}$/.test(code)){alert('קוד השחזור אינו תקין');return}if(code===userCode)return;if(!confirm('לטעון את ההתקדמות המשויכת לקוד הזה?'))return;localStorage.setItem(USER_CODE_KEY,code);localStorage.removeItem(STORAGE_KEY);location.reload()});
by('googleSignOut').addEventListener('click',signOutGoogle);

by('homeSearchInput').addEventListener('input',()=>{stopAudio();renderHomeSearch()});
by('homeSearchInput').addEventListener('focus',updateHomeSearchClear);
by('homeSearchInput').addEventListener('blur',updateHomeSearchClear);
by('homeSearchInput').addEventListener('keydown',event=>{
  if(event.key==='Escape'){event.preventDefault();closeHomeSearch()}
  if(event.key==='Enter'){event.preventDefault();event.currentTarget.blur()}
});
by('homeSearchClear').addEventListener('pointerdown',event=>event.preventDefault());
by('homeSearchClear').addEventListener('click',()=>{stopAudio();closeHomeSearch()});
by('homeSearchList').addEventListener('click',event=>{
  const favorite=event.target.closest('[data-favorite-id]');
  if(favorite){toggleFavorite(favorite.dataset.favoriteId);const word=items.find(q=>itemKey(q)===favorite.dataset.favoriteId);setFavoriteButton(favorite,word);return}
  const audio=event.target.closest('[data-audio-id]');
  if(audio){const word=items.find(q=>itemKey(q)===audio.dataset.audioId);if(word)playWordAndSentence(word,audio);return}
  const tag=event.target.closest('[data-tag]');
  if(tag){event.preventDefault();selectedLesson='all';showList('tag:'+tag.dataset.tag)}
});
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

document.addEventListener('click', event => {
  const button = event.target.closest('.word-level');
  document.querySelectorAll('.word-level[aria-expanded="true"]').forEach(open => {
    if (open === button) return;
    open.setAttribute('aria-expanded','false');
    open.nextElementSibling.hidden = true;
  });
  if (!button) return;
  event.preventDefault();
  const expanded = button.getAttribute('aria-expanded') !== 'true';
  button.setAttribute('aria-expanded',String(expanded));
  button.nextElementSibling.hidden = !expanded;
});
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  document.querySelectorAll('.word-level[aria-expanded="true"]').forEach(button => {
    button.setAttribute('aria-expanded','false');
    button.nextElementSibling.hidden = true;
  });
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
  flipPracticeCard(swipeMode && learningDirection(word) === 'he-ar');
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
  stopAudio();
  globalThis.QawaemSounds?.play(status==='correct'?'positive':'negative');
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
(async()=>{try{userCode=getUserCode();loadGoogleAccount();by('userCode').textContent=userCode;initGoogleSignIn();const hasCachedVocabulary=loadCachedVocabulary();if(hasCachedVocabulary){loadLocalState();updateAutoPlayControl();showHome();finishBoot()}const vocabularyLoad=await loadVocabulary();await loadState();if(vocabularyLoad.cached)setCloudStatus('אין חיבור כרגע. ההתקדמות נשמרת במכשיר ותסונכרן כשהחיבור יחזור.',true);updateAutoPlayControl();if(activeView==='home')renderHome();else if(activeView==='list')showList(activeListType);finishBoot()}catch(error){console.error(error);finishBoot();by('featuredSentence').textContent='לא הצלחנו לטעון את אוצר המילים: '+error.message}})();

