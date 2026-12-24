// Execute the actual canonical inline script against a deterministic media/DOM fixture.
// A fixture does not prove browser playback or a deployment.
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
const source=html.match(/<script>([\s\S]*?)<\/script>/)[1];
class Element {
  constructor(){this.attrs=new Map();this.events=new Map();this.classList={add(){},remove(){},toggle(){}};this.hidden=false;this.textContent='';this.open=false}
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
function fixture({reduced=false,rejectPlayback=false}={}){
  const ids=['year','menuBtn','mobileNav','bookingButton','bookingDialog','modalClose','modalDone','heroVideo','heroPoster','heroMotion'];
  const elements=Object.fromEntries(ids.map(id=>[id,new Element()]));
  const {heroVideo:video,heroPoster:poster,heroMotion:motion}=elements;
  video.hidden=true;motion.hidden=true;video.dataset={src:'assets/hero-v10.mp4'};video.paused=true;video.ended=false;video.currentTime=0;video.playCalls=0;
  Object.defineProperty(video,'src',{get:()=>video.getAttribute('src'),set:v=>video.setAttribute('src',v)});
  video.play=async()=>{video.playCalls++;if(rejectPlayback)throw Error('autoplay denied');video.paused=false;video.ended=false};
  video.pause=()=>{video.paused=true};video.load=()=>{};
  const preference={matches:reduced,addEventListener(_,cb){this.change=cb}};
  const document={getElementById:id=>elements[id],querySelectorAll:()=>[],documentElement:{classList:{add(){}}}};
  vm.runInNewContext(source,{document,window:{matchMedia:()=>preference},Date});
  return {video,poster,motion,preference,elements};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));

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
