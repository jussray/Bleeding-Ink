import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve, relative } from 'node:path';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright';

const website=resolve(import.meta.dirname,'../..');
const out=resolve(process.env.PROOF_DIR||'browser-proof-output');
const receipt={head:process.env.PROOF_HEAD||'local-unbound',base:process.env.PROOF_BASE||null,scope:'localhost-only source preview; not deployed or founder visual approval',browser:null,assets:{},checks:[],failures:[]};
await mkdir(out,{recursive:true});
const assets={
  '/assets/hero-v10.mp4': ['video/mp4','11f5cf3d980fa7c9f052a693a479b08148b729e91be1a36a0d74592143cac42c'],
  '/assets/hero-v11.mp4': ['video/mp4','3880581d2ca76efe9d6360e2bed06199086f6edd5e94d364bbfb690d8c04fa0c'],
  '/assets/hero-v10-poster.png': ['image/png','f32f6d04d13cce99d84cf24b12d84db3bfe3745aaebf0f2737ba6b0a8351dfd3'],
  '/assets/sign-detail.webp':['image/webp'],
};
const files=new Map();
for(const [path,[mime,hash]] of Object.entries(assets)){
  const bytes=await readFile(website+path);
  receipt.assets[path]=createHash('sha256').update(bytes).digest('hex');
  if(hash)assert.equal(receipt.assets[path],hash);
  files.set(path,{mime,bytes});
}
files.set('/',{mime:'text/html; charset=utf-8',bytes:await readFile(website+'/index.html')});
if(process.env.BASELINE_HTML)files.set('/before',{mime:'text/html; charset=utf-8',bytes:await readFile(process.env.BASELINE_HTML)});
const server=createServer((req,res)=>{
  const entry=files.get(new URL(req.url,'http://localhost').pathname);
  if(!entry||!['GET','HEAD'].includes(req.method)){res.writeHead(404).end();return;}
  const {mime,bytes}=entry;
  const headers={'Content-Type':mime,'Accept-Ranges':'bytes','Cache-Control':'no-store'};
  const range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
  if(range){
    const start=Number(range[1]),end=Math.min(range[2]?Number(range[2]):bytes.length-1,bytes.length-1);
    if(start>end||start>=bytes.length){res.writeHead(416,{'Content-Range':'bytes */'+bytes.length}).end();return;}
    res.writeHead(206,{...headers,'Content-Range':'bytes '+start+'-'+end+'/'+bytes.length,'Content-Length':end-start+1});
    res.end(req.method==='HEAD'?undefined:bytes.subarray(start,end+1));return;
  }
  res.writeHead(200,{...headers,'Content-Length':bytes.length});
  res.end(req.method==='HEAD'?undefined:bytes);
});
await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok)});
const origin='http://127.0.0.1:'+server.address().port;
let browser;
const layouts=[{name:'desktop',viewport:{width:1363,height:936}},{name:'phone',viewport:{width:390,height:844},isMobile:true,hasTouch:true}];
const palette=page=>page.evaluate(()=>document.querySelector('.smoke-tint.active')?.style.getPropertyValue('--smoke-tone')||null);
const frameInfo=page=>page.evaluate(()=>{const v=document.getElementById('heroVideo');return {time:v.currentTime,duration:v.duration,ended:v.ended,paused:v.paused,muted:v.muted,decoded:v.readyState,videoHidden:v.hidden,posterHidden:document.getElementById('heroPoster').hidden}});
const screen=async(page,tag)=>{await page.screenshot({path:resolve(out,tag+'.png')});receipt.checks.push({image:tag+'.png',frame:await frameInfo(page)})};
const options=({name,...config})=>({...config,deviceScaleFactor:1});
const newPage=async(layout,motion='no-preference',record=false)=>{
  const context=await browser.newContext({...options(layout),reducedMotion:motion,...(record?{recordVideo:{dir:resolve(out,'motion-'+layout.name),size:layout.viewport}}:{})});
  await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
  const page=await context.newPage();return {context,page};
};
const waitTime=(page,t)=>page.waitForFunction(x=>{const v=document.querySelector('#heroVideo');return v.currentTime>=x&&v.readyState>=2&&!v.hidden&&document.querySelector('#heroPoster').hidden},t,{timeout:20000});
async function runMotion(layout,path,label,checkGeometry){
  const {context,page}=await newPage(layout,'no-preference',checkGeometry);
  const recording=page.video();
  const drift=()=>page.evaluate(()=>{const n=document.querySelector('.smoke-drift');if(!n)return null;const st=getComputedStyle(n),a=getComputedStyle(n,'::before');return {opacity:st.opacity,display:st.display,mask:st.maskImage,transform:a.transform,state:a.animationPlayState,name:a.animationName}});
  try{
    await page.goto(origin+path,{waitUntil:'domcontentloaded'});
    await waitTime(page,.2);
    const geometry=await page.evaluate(()=>{
      const hero=document.querySelector('.hero'),media=document.querySelector('#heroMedia'),h=hero.getBoundingClientRect(),m=media.getBoundingClientRect(),s=getComputedStyle(media);
      const glass=(selector,pseudo=null)=>{const n=document.querySelector(selector),st=getComputedStyle(n,pseudo);return {backdrop:st.backdropFilter,mask:st.maskImage,bg:st.backgroundColor,border:st.borderWidth}};
      return {headerGlass:glass('.header','::before'),toolbarGlass:glass('.hero-toolbar','::before'),headerSurface:glass('.header'),toolbarControl:glass('#heroMotion'),width:innerWidth,height:innerHeight,hero:{x:h.x,y:h.y,width:h.width,height:h.height},art:{x:m.x,y:m.y,width:m.width,height:m.height},border:s.borderWidth,shadow:s.boxShadow,mask:s.maskImage,scrollWidth:document.documentElement.scrollWidth};
    });
    receipt.checks.push({label,geometry});
    if(checkGeometry)assert.equal((await drift()).opacity,'0','no duplicate smoke before approved film ends');
    if(checkGeometry){
      assert.ok(Math.abs(geometry.hero.width-geometry.width)<2&&Math.abs(geometry.hero.height-geometry.height)<2&&Math.abs(geometry.hero.y)<2,'full viewport stage');
      assert.ok(Math.abs(geometry.art.width/geometry.art.height-1024/1462)<.02,'art aspect preserved');
      assert.ok(geometry.art.x>=-1&&geometry.art.y>=-1&&geometry.art.x+geometry.art.width<=geometry.width+1&&geometry.art.y+geometry.art.height<=geometry.height+1,'all original art fits');
      assert.equal(geometry.border,'0px');assert.equal(geometry.shadow,'none');assert.notEqual(geometry.mask,'none');
      assert.equal(geometry.scrollWidth,geometry.width);
      assert.match(geometry.headerGlass.backdrop,/blur\(9px\)/);assert.notEqual(geometry.headerGlass.mask,'none');
      assert.match(geometry.toolbarGlass.backdrop,/blur\(8px\)/);assert.notEqual(geometry.toolbarGlass.mask,'none');
      assert.equal(geometry.headerSurface.border,'0px');assert.equal(geometry.toolbarControl.border,'0px');
      assert.equal(geometry.headerSurface.bg,'rgba(0, 0, 0, 0)');assert.equal(geometry.toolbarControl.bg,'rgba(0, 0, 0, 0)');
    }
    for(const [t,stage] of [[.2,'first'],[4,'trickle'],[7,'mid-impact-window'],[10,'late-impact-window'],[12.7,'final-untinted']]){
      await waitTime(page,t);await screen(page,label+'-'+stage);
    }
    await page.waitForFunction(()=>document.querySelector('#heroVideo').ended,null,{timeout:10000});
    const held=await frameInfo(page);assert.equal(held.ended,true);assert.equal(held.videoHidden,false);assert.equal(held.muted,true);assert.ok(Math.abs(held.duration-held.time)<.1);
    assert.equal(await palette(page),'#9d52f0');
    await page.waitForTimeout(2600);await screen(page,label+'-final-violet');
    if(checkGeometry){const a=await drift();assert.equal(a.name,'smoke-wisp-drift');assert.equal(a.state,'running');assert.notEqual(a.mask,'none');assert.notEqual(a.opacity,'0');await page.waitForTimeout(500);const b=await drift();assert.notEqual(a.transform,b.transform,'real drifting texture changes with time');receipt.checks.push({label,driftStart:a,driftNext:b});}
    await page.waitForFunction(()=>document.querySelector('.smoke-tint.active')?.style.getPropertyValue('--smoke-tone')==='#38d9ee',null,{timeout:8000});
    await page.waitForTimeout(2450);await screen(page,label+'-auto-aurora');
    assert.equal((await frameInfo(page)).time,held.time,'original movie held');
    await page.locator('#smokePause').click();
    const paused=await palette(page);
    // CSS animation pause commits on a render frame. Use the actual WAAPI
    // ready promise and next paint before measuring, then demand exact equality
    // for the entire later 6.5s hold. Do not tolerate cumulative movement.
    if(checkGeometry)await page.evaluate(async()=>{
      await new Promise(resolve=>requestAnimationFrame(resolve));
      const animations=document.getAnimations().filter(a=>a.animationName==='smoke-wisp-drift');
      if(animations.length!==1)throw new Error('expected exactly one physical smoke animation');
      await animations[0].ready;
      if(animations[0].playState!=='paused')throw new Error('smoke pause did not commit');
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    });
    const pausedDrift=checkGeometry?await drift():null;if(checkGeometry)assert.equal(pausedDrift.state,'paused');
    await page.locator('#heroMedia').click();
    const manual=await palette(page);assert.notEqual(manual,paused);
    await screen(page,label+'-tap-next');
    await page.waitForTimeout(6500);assert.equal(await palette(page),manual,'pause freezes automatic smoke');
    assert.equal((await frameInfo(page)).time,held.time);
    if(checkGeometry){assert.equal((await drift()).transform,pausedDrift.transform,'paused real drift remains stationary');receipt.checks.push({label,pausedDrift});}
    if(layout.isMobile)await page.locator('#menuBtn').click();
    await page.locator(layout.isMobile?'#mobileNav a[href="#about"]':'.desktop-nav a[href="#about"]').click();
    await page.waitForFunction(()=>!document.querySelector('#heroVideo').hasAttribute('src'));
    assert.equal(await page.locator('.hero').isVisible(),false);assert.equal(await page.locator('#about').isVisible(),true);
    receipt.checks.push({label,normalMotion:'pass',autoPalette:'pass',tap:'pass',pause:'pass',navigation:'pass'});
  }finally{await context.close();if(recording)receipt.checks.push({label,recording:relative(out,await recording.path()),scope:'actual browser recording, muted original media'})}
}
async function runReduced(layout){
  const {context,page}=await newPage(layout,'reduce');
  let requests=0;page.on('request',req=>{if(/\.mp4(?:$|\?)/.test(req.url()))requests++});
  try{
    await page.goto(origin+'/',{waitUntil:'networkidle'});
    const v=await frameInfo(page);assert.equal(v.videoHidden,true);assert.equal(v.posterHidden,false);assert.equal(requests,0);assert.equal(await page.locator('.smoke-drift').isVisible(),false);
    await page.locator('#smokeColor').click();assert.equal(await palette(page),'#9d52f0');
    await screen(page,layout.name+'-reduced-manual');
    await page.waitForTimeout(6500);assert.equal(await palette(page),'#9d52f0');assert.equal(requests,0);
    receipt.checks.push({layout:layout.name,reducedMotion:'pass',videoRequests:requests});
  }finally{await context.close()}
}
try{
  browser=await chromium.launch({headless:true,channel:'chromium'});
  receipt.browser=browser.version();
  for(const layout of layouts){
    for(const [path,label,check] of files.has('/before')?[['/before','before-'+layout.name,false],['/','candidate-'+layout.name,true]]:[['/','candidate-'+layout.name,true]]){
      try{await runMotion(layout,path,label,check)}catch(error){receipt.failures.push({label,error:String(error)});}
    }
    try{await runReduced(layout)}catch(error){receipt.failures.push({label:layout.name+'-reduced',error:String(error)});}
  }
}catch(error){receipt.failures.push({label:'browser-start',error:String(error)});}
finally{
  await browser?.close();
  await new Promise(ok=>server.close(ok));
  await writeFile(resolve(out,'receipt.json'),JSON.stringify(receipt,null,2)+'\n');
}
assert.deepEqual(receipt.failures,[],'real browser preview proof failed (see artifact receipt.json)');
