import { chromium, webkit } from 'playwright';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('../', import.meta.url)).replace(/\/$/, '');
const width=Number(process.env.WIDTH||390);
const checks=[];
const check=(condition, label)=>{checks.push({label,passed:!!condition}); if(!condition) console.error('FAIL: '+label);};
const phase=process.env.AUDIT_PHASE||`${process.env.ENGINE||'chromium'}-${width}`;
const dir=`/private/tmp/kontext-mobile-${phase}`;
await fs.mkdir(dir,{recursive:true});
const server=http.createServer(async(req,res)=>{
 let file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
 if(!file.startsWith(root+'/')) file=path.join(root,'index.html');
 try {if((await fs.stat(file)).isDirectory())file=path.join(file,'index.html');
 const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.ttf':'font/ttf','.mp4':'video/mp4'};
 res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});res.end(await fs.readFile(file));
 }catch{res.writeHead(404);res.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await (process.env.ENGINE==='webkit'?webkit:chromium).launch({headless:true});
const pages=process.env.PAGES?process.env.PAGES.split(','):['index.html','kontext.html','kontext.dsgn.html','kontext.film.html','kontext.stage.html','dsgn/peak/','dsgn/plaksa/','stage/plug/'];
const results=[];
try{
 for(const route of pages){
  const label=route.replaceAll('/','-').replace('.html','');
  const context=await browser.newContext({viewport:{width,height:844},isMobile:width<=900,hasTouch:width<=900,deviceScaleFactor:2});
  await context.route('https://**/*',async route=>{
   const u=route.request().url();
   if(u.includes('lenis')&&u.endsWith('.js'))return route.fulfill({contentType:'application/javascript',body:await fs.readFile(root+'/assets/js/lenis.min.js','utf8')});
   return route.fulfill({status:200,contentType:u.includes('.js')?'application/javascript':'text/css',body:''});
  });
  await context.addInitScript(()=>{window.__longTasks=[];try{new PerformanceObserver(list=>window.__longTasks.push(...list.getEntries().map(e=>({start:e.startTime,duration:e.duration})))).observe({type:'longtask',buffered:true});}catch{}});
  const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  let cdp;if(process.env.ENGINE!=='webkit'){cdp=await context.newCDPSession(page);await cdp.send('Performance.enable');await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});}
  await page.goto(`http://127.0.0.1:${server.address().port}/`+route,{waitUntil:'load'});
  await page.waitForTimeout(6000);
  await page.screenshot({path:`${dir}/${label}-top.png`});
  const start=cdp?await cdp.send('Performance.getMetrics'):null;
  const perf=await page.evaluate(async()=>{
   const frames=[];let prev=performance.now(),begin=prev;const max=Math.max(0,document.documentElement.scrollHeight-innerHeight);
   await new Promise(resolve=>{let i=0;function tick(now){frames.push(now-prev);prev=now;window.scrollTo(0,Math.min(max,max*(i/140)));if(++i<140)requestAnimationFrame(tick);else resolve();}requestAnimationFrame(tick);});
   const sorted=frames.slice(4).sort((a,b)=>a-b);
   return{duration:performance.now()-begin,p95:sorted[Math.floor(sorted.length*.95)],over50:sorted.filter(v=>v>50).length,max:sorted.at(-1),scrollHeight:document.documentElement.scrollHeight};
  });
  const end=cdp?await cdp.send('Performance.getMetrics'):null;
  const metrics={};if(start)for(const name of ['ScriptDuration','LayoutDuration','RecalcStyleDuration','TaskDuration','LayoutCount','RecalcStyleCount'])metrics[name]=(end.metrics.find(m=>m.name===name)?.value||0)-(start.metrics.find(m=>m.name===name)?.value||0);
  await page.screenshot({path:`${dir}/${label}-bottom.png`});
  const overflow=await page.evaluate(()=>({viewport:innerWidth,width:document.documentElement.scrollWidth,elements:[...document.querySelectorAll('body *')].filter(e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect();return s.position!=='fixed'&&s.display!=='none'&&r.width>0&&(r.right>innerWidth+2||r.left< -2)}).slice(0,18).map(e=>({tag:e.tagName,class:e.className,x:e.getBoundingClientRect().x,width:e.getBoundingClientRect().width}))}));
  await page.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight*.4));await page.waitForTimeout(300);
  const preResize=await page.evaluate(()=>({y:scrollY,height:document.documentElement.scrollHeight,canvases:[...document.querySelectorAll('canvas')].map(c=>[c.width,c.height]),videos:document.querySelectorAll('video').length}));
  await page.setViewportSize({width,height:780});await page.waitForTimeout(450);
  const postResize=await page.evaluate(()=>({y:scrollY,height:document.documentElement.scrollHeight}));
  await page.screenshot({path:`${dir}/${label}-middle.png`});
  const result={route,errors,perf,metrics,overflow,preResize,postResize};results.push(result);console.log(route, 'width='+overflow.width, 'errors='+errors.length, 'resizeDelta='+(postResize.y-preResize.y));
  check(!errors.length, route+' no JavaScript errors');
  check(overflow.viewport <= width+1 && overflow.width <= width+1, route+' fits viewport');
  if(width<=900) check(Math.abs(preResize.y-postResize.y)<=2 && preResize.height===postResize.height, route+' stable address-bar resize');
  // Browser interactions run on the representative phone width.
  if(width===390) {
    try {
      if(route==='stage/plug/') {
        await page.locator('#modeBtn').click();
        check(await page.locator('#modeBtn').getAttribute('data-m')==='Bypass', route+' mode');
        await page.locator('#rows .rw__h').first().click();
        check(await page.locator('#rows .rw__h').first().getAttribute('aria-expanded')==='false',route+' accordion closes');
        await page.locator('#rows .rw__h').nth(1).click();
        check(await page.locator('#rows .rw__h').nth(1).getAttribute('aria-expanded')==='true',route+' accordion opens');
        check(await page.evaluate(()=>{
          const text=document.querySelector('.also__text').getBoundingClientRect();
          return [...document.querySelectorAll('.card')].filter(c=>+getComputedStyle(c).opacity>0).every(c=>c.getBoundingClientRect().top>=text.bottom);
        }),route+' stack does not overlap copy');
        check(await page.evaluate(()=>document.querySelector('#stNum').getBoundingClientRect().top>=document.querySelector('.st__top').getBoundingClientRect().bottom),route+' status number does not overlap copy');
        const before=await page.locator('#stackNum').textContent();
        await page.locator('#stackNext').click(); await page.waitForTimeout(1200);
        check(await page.locator('#stackNum').textContent()!==before,route+' stack');
        await page.locator('#bnThumbs button').nth(1).click();
        check(await page.locator('#bnThumbs button').nth(1).getAttribute('aria-selected')==='true',route+' manual slide');
        check(await page.locator('[data-plugin-download]').count()>=3,route+' download links');
      }
      if(route==='dsgn/peak/') {
        await page.locator('#menuOpen').click();
        check(await page.locator('#menu').getAttribute('aria-hidden')==='false',route+' menu opens');
        await page.locator('#menuClose').click();
        check(await page.locator('#menu').getAttribute('aria-hidden')==='true',route+' menu closes');
      }
      if(route==='kontext.film.html') {
        await page.locator('.mob-btn').nth(1).click();
        check((await page.locator('.mob-btn').nth(1).getAttribute('class')).includes('on'),route+' project selection');
      }
      if(route==='dsgn/plaksa/') {
        check(await page.locator('#wall video').count()===0,route+' mobile video previews');
        const tile=await page.locator('#wall .tile__btn').evaluateAll(es=>es.findIndex(e=>{const r=e.getBoundingClientRect();return r.left>10&&r.right<innerWidth-10&&r.top>120&&r.bottom<innerHeight-50;}));
        if(tile>=0) {
          await page.locator('#wall .tile__btn').nth(tile).click();
          check(await page.locator('#lb').getAttribute('aria-hidden')==='false',route+' lightbox opens');
          await page.locator('#lbClose').click();
          check(await page.locator('#lbVid').evaluate(v=>v.paused),route+' lightbox stops video');
        } else check(false,route+' visible wall tile');
        for(const hash of ['sound','identity','experience','booking']) {
          await page.evaluate(hash=>location.hash=hash,hash); await page.waitForTimeout(900);
          check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),route+' '+hash+' fits');
          for(const fraction of [0,.35,.7,1]) {
            await page.evaluate(f=>scrollTo({top:(document.documentElement.scrollHeight-innerHeight)*f,behavior:'instant'}),fraction);
            await page.waitForTimeout(200);
            await page.screenshot({path:`${dir}/${label}-${hash}-${fraction}.png`});
          }
        }
      }
      if(['index.html','kontext.dsgn.html','kontext.stage.html'].includes(route)) {
        await page.locator('#lang-toggle').click(); await page.waitForTimeout(5500);
        check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),route+' Russian fits');
        await page.screenshot({path:`${dir}/${label}-ru.png`});
      }
      if(cdp && route!=='dsgn/plaksa/') {
        await page.evaluate(()=>scrollTo({top:0,behavior:'instant'})); await page.waitForTimeout(300);
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:180,y:650}]});
        for(let i=1;i<=12;i++) { await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:180,y:650-i*35}]}); await page.waitForTimeout(20); }
        await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}); await page.waitForTimeout(300);
        check(await page.evaluate(()=>scrollY)>100,route+' actual touch swipe scrolls');
      }
    } catch(error) { check(false,route+' interaction: '+error.message); }
  }
  // Screenshots down the entire page catch clipped text hidden by overflow clipping.
  if(width===390 || width===1440) {
    const height=await page.evaluate(()=>document.documentElement.scrollHeight);
    for(let y=0;y<height;y+=620) {
      await page.evaluate(y=>scrollTo({top:y,behavior:'instant'}),y); await page.waitForTimeout(250);
      await page.screenshot({path:`${dir}/${label}-scroll-${y}.png`});
    }
  }
  await fs.writeFile(dir+'/checks.json',JSON.stringify(checks,null,2));
  await context.close();
 }
}finally{await fs.writeFile(dir+'/results.json',JSON.stringify(results,null,2));await browser.close();await new Promise(r=>server.close(r));}

if(checks.some(c=>!c.passed))process.exitCode=1;
