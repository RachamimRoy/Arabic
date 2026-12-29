/* Small, local UI effects. Independent from vocabulary recordings and cloud progress. */
(() => {
  const key='qawaem-effects-muted';
  let muted=false,context=null,run=0;
  try { muted=localStorage.getItem(key)==='1'; } catch {}
  const buffers=new Map(),loading=new Map(),playing=new Set();
  const files={positive:'positive',negative:'negative',complete:'complete',level:'level'};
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
    if(buffers.has(name))return Promise.resolve(buffers.get(name));
    if(!context||!files[name])return Promise.resolve(null);
    if(!loading.has(name))loading.set(name,fetch('./sounds/'+files[name]+'.mp3')
      .then(response=>{if(!response.ok)throw Error('unavailable');return response.arrayBuffer()})
      .then(bytes=>context.decodeAudioData(bytes))
      .then(buffer=>{buffers.set(name,buffer);return buffer})
      .catch(()=>null).finally(()=>loading.delete(name)));
    return loading.get(name);
  }
  async function play(name){
    if(muted||document.hidden||!files[name])return;
    prepare();if(!context)return;
    stop();const token=run,started=performance.now(),buffer=await load(name);
    if(!buffer||muted||document.hidden||token!==run||performance.now()-started>350||context.state!=='running')return;
    try{
      const source=context.createBufferSource(),gain=context.createGain();
      source.buffer=buffer;gain.gain.value=name==='level'?0.4:0.3;
      source.connect(gain);gain.connect(context.destination);playing.add(source);
      source.onended=()=>{playing.delete(source);source.disconnect();gain.disconnect()};
      source.start();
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
