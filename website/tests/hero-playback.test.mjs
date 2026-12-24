// Execute the actual canonical inline script against a deterministic media/DOM fixture.
// A fixture does not prove browser playback or a deployment.
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
const source=html.match(/<script>([\s\S]*?)<\/script>/)[1];
class Element {
  constructor(){this.attrs=new Map();this.events=new Map();const classes=new Set(),styles=new Map();this.classList={add:n=>classes.add(n),remove:n=>classes.delete(n),toggle:(n,force)=>{const use=force??!classes.has(n);if(use)classes.add(n);else classes.delete(n);return use},contains:n=>classes.has(n)};this.style={setProperty:(k,v)=>styles.set(k,v),getPropertyValue:k=>styles.get(k)||''};this.hidden=false;this.textContent='';this.open=false}
  addEventListener(name,cb){this.events.set(name,cb)}
  dispatch(name,event={}){return this.events.get(name)?.(event)}
  setAttribute(k,v){this.attrs.set(k,String(v))}
  getAttribute(k){return this.attrs.get(k)??null}
  hasAttribute(k){return this.attrs.has(k)}
  removeAttribute(k){this.attrs.delete(k)}
  querySelectorAll(){return []}
  showModal(){this.open=true}
  close(){this.open=false}
}
function fixture({reduced=false,rejectPlayback=false,deferPlayback=false,frameCallbacks=true,manualFrame=false,readyState=2,hash='',smokeSupported=true}={}){
  const ids=['year','menuBtn','mobileNav','bookingButton','bookingDialog','modalClose','modalDone','heroVideo','heroPoster','heroMotion','heroMedia','smokeTintA','smokeTintB','smokeColor','smokePause','smokeStatus'];
  const elements=Object.fromEntries(ids.map(id=>[id,new Element()]));
  const {heroVideo:video,heroPoster:poster,heroMotion:motion}=elements;
  video.hidden=true;motion.hidden=true;video.dataset={src:'assets/hero-v10.mp4'};video.paused=true;video.ended=false;video.currentTime=0;video.playCalls=0;video.readyState=readyState;
  Object.defineProperty(video,'src',{get:()=>video.getAttribute('src'),set:v=>video.setAttribute('src',v)});
  let resolvePlay,rejectPlay;
  video.play=()=>{video.playCalls++;
    if(rejectPlayback)return Promise.reject(Error('autoplay denied'));
    if(deferPlayback)return new Promise((resolve,reject)=>{resolvePlay=()=>{video.paused=false;video.ended=false;resolve()};rejectPlay=()=>reject(Error('autoplay denied'))});
    video.paused=false;video.ended=false;return Promise.resolve();};
  video.pause=()=>{video.paused=true};video.load=()=>{};
  let nextId=0;const frames=new Map(),timers=new Map(),intervals=new Map();
  if(frameCallbacks){
    video.requestVideoFrameCallback=cb=>{const id=++nextId;frames.set(id,cb);if(!manualFrame)setImmediate(()=>{const f=frames.get(id);frames.delete(id);f?.()});return id};
    video.cancelVideoFrameCallback=id=>frames.delete(id);
  }
  const frame=()=>{for(const [id,cb] of [...frames]){frames.delete(id);cb()}};
  const fallback=()=>{for(const [id,cb] of [...timers]){timers.delete(id);cb()}};
  const timing={requestAnimationFrame:cb=>setImmediate(cb),cancelAnimationFrame:id=>clearImmediate(id),setTimeout:cb=>{const id=++nextId;timers.set(id,cb);return id},clearTimeout:id=>timers.delete(id),setInterval:(cb,ms)=>{const id=++nextId;intervals.set(id,{cb,ms});return id},clearInterval:id=>intervals.delete(id)};
  const preference={matches:reduced,addEventListener(_,cb){this.change=cb}};
  const document={getElementById:id=>elements[id],querySelectorAll:()=>[],documentElement:{classList:{add(){}}}};
  const location={hash}, listeners=new Map();
  vm.runInNewContext(source,{document,window:{matchMedia:()=>preference,CSS:{supports:()=>smokeSupported},location,addEventListener:(name,cb)=>listeners.set(name,cb),...timing},Date});
  const navigate=hash=>{location.hash=hash;listeners.get('hashchange')?.()};
  const smokeTick=()=>{for(const i of [...intervals.values()])i.cb()};
  const smokeTone=()=>[elements.smokeTintA,elements.smokeTintB].find(layer=>layer.classList.contains('active'))?.style.getPropertyValue('--smoke-tone')||null;
  return {video,poster,motion,preference,elements,navigate,smokeTick,smokeTone,intervals,resolvePlay:()=>resolvePlay?.(),rejectPlay:()=>rejectPlay?.(),frame,fallback};
}
const tick=async()=>{await new Promise(resolve=>setImmediate(resolve));await new Promise(resolve=>setImmediate(resolve));};

test('normal motion attempts exact muted media, pause, resume and final-frame hold',async()=>{
  const f=fixture();await tick();
  assert.equal(f.video.src,'assets/hero-v10.mp4');
  assert.equal(f.video.muted,true);assert.equal(f.video.hidden,false);
  assert.equal(f.poster.hidden,true);assert.equal(f.video.playCalls,1);
  f.motion.dispatch('click');assert.equal(f.video.paused,true);assert.equal(f.motion.textContent,'Resume animation');
  f.motion.dispatch('click');await tick();assert.equal(f.video.playCalls,2);assert.equal(f.video.paused,false);
  f.video.ended=true;f.video.paused=true;f.video.currentTime=13;f.video.dispatch('ended');
  assert.equal(f.motion.textContent,'Replay animation');assert.equal(f.video.currentTime,13);assert.equal(f.video.hidden,false);
  f.motion.dispatch('click');await tick();assert.equal(f.video.currentTime,0);assert.equal(f.video.playCalls,3);
});

test('reduced motion defaults to exact poster and does not load a video source',async()=>{
  const f=fixture({reduced:true});await tick();
  assert.equal(f.video.getAttribute('src'),null);assert.equal(f.video.playCalls,0);
  assert.equal(f.video.hidden,true);assert.equal(f.poster.hidden,false);assert.equal(f.motion.hidden,true);
  f.preference.matches=false;f.preference.change();await tick();assert.equal(f.video.playCalls,1);
  f.preference.matches=true;f.preference.change();await tick();assert.equal(f.video.paused,true);
  assert.equal(f.video.getAttribute('src'),null);assert.equal(f.poster.hidden,false);
});

test('playback rejection restores the actual still; booking remains information only',async()=>{
  const f=fixture({rejectPlayback:true});await tick();
  assert.equal(f.video.hidden,true);assert.equal(f.poster.hidden,false);assert.equal(f.motion.textContent,'Play animation');
  f.elements.bookingButton.dispatch('click');assert.equal(f.elements.bookingDialog.open,true);
  f.elements.modalDone.dispatch('click');assert.equal(f.elements.bookingDialog.open,false);
  f.elements.menuBtn.dispatch('click');assert.equal(f.elements.menuBtn.getAttribute('aria-expanded'),'true');
});

test('cold playback does not hide the approved poster while play is pending',async()=>{
  const f=fixture({deferPlayback:true});await tick();
  assert.equal(f.video.playCalls,1);
  assert.equal(f.video.hidden,false,'video can load behind the poster');
  assert.equal(f.poster.hidden,false,'poster remains visible during pending play');
  f.rejectPlay();await tick();
  assert.equal(f.poster.hidden,false,'poster persists when playback is denied');
});

test('resolved play retains poster until first presented frame, then reveals actual video',async()=>{
  const f=fixture({deferPlayback:true,manualFrame:true});await tick();
  assert.equal(f.poster.hidden,false);f.resolvePlay();await tick();
  assert.equal(f.poster.hidden,false,'play resolves before first frame');
  f.frame();assert.equal(f.poster.hidden,true);assert.equal(f.motion.textContent,'Pause animation');
  assert.equal(f.video.playCalls,1);
});

test('older browser fallback waits for decoded current data and paint',async()=>{
  const f=fixture({frameCallbacks:false,readyState:1});await tick();
  assert.equal(f.poster.hidden,false);
  f.video.readyState=2;f.video.dispatch('loadeddata');await tick();
  assert.equal(f.poster.hidden,true);assert.equal(f.video.playCalls,1);
});

test('throttled frame callback falls back only with decoded current data',async()=>{
  const f=fixture({manualFrame:true,readyState:1});await tick();
  f.fallback();await tick();assert.equal(f.poster.hidden,false);
  f.video.readyState=2;f.video.dispatch('canplay');await tick();assert.equal(f.poster.hidden,true);
});

test('canceling pending start prevents duplicate attempts and stale frame reveal',async()=>{
  const f=fixture({deferPlayback:true,manualFrame:true});await tick();
  f.motion.dispatch('click');assert.equal(f.video.playCalls,1);assert.equal(f.poster.hidden,false);
  f.resolvePlay();await tick();f.frame();assert.equal(f.poster.hidden,false);
  assert.equal(f.motion.textContent,'Play animation');
});

test('switching to reduced motion during first-frame wait prevents stale reveal',async()=>{
  const f=fixture({manualFrame:true});await tick();assert.equal(f.poster.hidden,false);
  f.preference.matches=true;f.preference.change();f.frame();f.fallback();await tick();
  assert.equal(f.poster.hidden,false);assert.equal(f.video.getAttribute('src'),null);assert.equal(f.motion.hidden,true);
});

test('deep links do not autoplay hidden hero; normal navigation returns to home and unloads media when leaving',async()=>{
  const f=fixture({hash:'#reviews'});await tick();
  assert.equal(f.video.getAttribute('src'),null);
  assert.equal(f.video.playCalls,0);
  f.navigate('#top');await tick();
  assert.equal(f.video.playCalls,1);
  assert.equal(f.poster.hidden,true);
  f.navigate('#about');await tick();
  assert.equal(f.video.paused,true);
  assert.equal(f.video.getAttribute('src'),null);
  assert.equal(f.poster.hidden,false);
  f.navigate('#top');await tick();
  assert.equal(f.video.playCalls,2);
});
test('back/forward between studio views cannot expose stale hero frames',async()=>{
  const f=fixture({deferPlayback:true,manualFrame:true});await tick();
  f.navigate('#baskets');
  f.resolvePlay();await tick();f.frame();
  assert.equal(f.poster.hidden,false);
  assert.equal(f.video.getAttribute('src'),null);
});

const endClip=f=>{f.video.ended=true;f.video.paused=true;f.video.currentTime=13;f.video.dispatch('ended')};

test('original clip plays once without automatic tint, then smoky palette cycles on one clock',async()=>{
  const f=fixture();await tick();
  assert.equal(f.smokeTone(),null);assert.equal(f.intervals.size,0);
  assert.equal(f.video.playCalls,1);
  endClip(f);assert.equal(f.video.currentTime,13);
  assert.equal(f.smokeTone(),'#9d52f0');assert.equal(f.intervals.size,1);
  assert.equal([...f.intervals.values()][0].ms,6000);
  f.smokeTick();assert.equal(f.smokeTone(),'#38d9ee');
  f.smokeTick();assert.equal(f.smokeTone(),'#16cb88');
  f.smokeTick();assert.equal(f.smokeTone(),'#f2a641');
  f.smokeTick();assert.equal(f.smokeTone(),'#ea4cba');
  f.smokeTick();assert.equal(f.smokeTone(),'#9d52f0');
  assert.equal(f.video.playCalls,1);assert.equal(f.video.currentTime,13);
});
test('each artwork tap or accessible color button selects next color, without playing another clip',async()=>{
  const f=fixture();await tick();
  f.elements.heroMedia.dispatch('click');assert.equal(f.smokeTone(),'#9d52f0');
  f.elements.heroMedia.dispatch('click');assert.equal(f.smokeTone(),'#38d9ee');
  f.elements.smokeColor.dispatch('click');assert.equal(f.smokeTone(),'#16cb88');
  assert.equal(f.elements.smokeStatus.textContent,'Smoke color: Emerald');
  f.elements.menuBtn.dispatch('click');assert.equal(f.smokeTone(),'#16cb88');
  assert.equal(f.intervals.size,0);assert.equal(f.video.playCalls,1);
});
test('smoke pause stops clock and transitions, resume uses one timer; replay resets original clip',async()=>{
  const f=fixture();await tick();endClip(f);
  f.elements.smokePause.dispatch('click');assert.equal(f.intervals.size,0);
  assert.equal(f.elements.heroMedia.classList.contains('smoke-static'),true);
  f.smokeTick();assert.equal(f.smokeTone(),'#9d52f0');
  f.elements.smokeColor.dispatch('click');assert.equal(f.smokeTone(),'#38d9ee');
  f.elements.smokePause.dispatch('click');assert.equal(f.intervals.size,1);
  f.smokeTick();assert.equal(f.smokeTone(),'#16cb88');
  f.motion.dispatch('click');await tick();assert.equal(f.intervals.size,0);
  assert.equal(f.smokeTone(),null);assert.equal(f.video.currentTime,0);assert.equal(f.video.playCalls,2);
});
test('reduced motion starts exact still, no video or smoke clock; explicit color stays static',async()=>{
  const f=fixture({reduced:true});await tick();
  assert.equal(f.smokeTone(),null);assert.equal(f.video.getAttribute('src'),null);
  assert.equal(f.intervals.size,0);assert.equal(f.elements.smokePause.hidden,true);
  f.elements.heroMedia.dispatch('click');assert.equal(f.smokeTone(),'#9d52f0');
  assert.equal(f.elements.heroMedia.classList.contains('smoke-static'),true);
  f.smokeTick();assert.equal(f.smokeTone(),'#9d52f0');assert.equal(f.video.playCalls,0);
});
test('navigating away or changing to reduced motion clears automatic smoke and prevents background playback',async()=>{
  const f=fixture();await tick();endClip(f);
  f.navigate('#artists');assert.equal(f.intervals.size,0);assert.equal(f.smokeTone(),null);
  assert.equal(f.video.getAttribute('src'),null);
  f.elements.heroMedia.dispatch('click');assert.equal(f.smokeTone(),null);
  f.navigate('#top');await tick();endClip(f);
  assert.equal(f.intervals.size,1);
  f.preference.matches=true;f.preference.change();f.smokeTick();
  assert.equal(f.intervals.size,0);assert.equal(f.smokeTone(),null);
  assert.equal(f.video.getAttribute('src'),null);
});
test('unsupported blend mode exposes no pretend control and does not alter original hero',async()=>{
  const f=fixture({smokeSupported:false});await tick();endClip(f);
  assert.equal(f.elements.smokeColor.hidden,true);assert.equal(f.elements.smokePause.hidden,true);
  assert.equal(f.intervals.size,0);f.elements.heroMedia.dispatch('click');assert.equal(f.smokeTone(),null);
});

test('original smoke texture drifts only on final hold; pause freezes and replay/reduced/navigation clear it',async()=>{
  const f=fixture();await tick();
  const art=f.elements.heroMedia.classList;
  assert.equal(art.contains('smoke-flow'),false);
  f.elements.heroMedia.dispatch('click');assert.equal(art.contains('smoke-flow'),false);
  endClip(f);assert.equal(art.contains('smoke-flow'),true);
  f.elements.smokePause.dispatch('click');assert.equal(art.contains('smoke-flow'),true);assert.equal(art.contains('smoke-static'),true);
  f.elements.smokePause.dispatch('click');assert.equal(art.contains('smoke-static'),false);
  f.motion.dispatch('click');await tick();assert.equal(art.contains('smoke-flow'),false);
  endClip(f);assert.equal(art.contains('smoke-flow'),true);
  f.preference.matches=true;f.preference.change();assert.equal(art.contains('smoke-flow'),false);
  f.preference.matches=false;f.preference.change();await tick();endClip(f);
  f.navigate('#about');assert.equal(art.contains('smoke-flow'),false);
});
