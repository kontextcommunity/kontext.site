const {chromium}=require('playwright');
const routes=require('../seo/routes.json');
const assert=require('node:assert/strict');
const base='http://127.0.0.1:8797';
const origin='https://kontext-site.kntxt-comm.workers.dev';
(async()=>{
const browser=await chromium.launch();
let errors=0;
try {
for(const [width,js] of [[390,false],[1440,true],[390,true],[1440,false]]) {
 const ctx=await browser.newContext({viewport:{width,height:844},javaScriptEnabled:js,reducedMotion:width===390?'reduce':'no-preference'});
 await ctx.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
 const p=await ctx.newPage();
 p.on('pageerror',e=>{console.log('JS',p.url(),e.message.slice(0,80));errors++});
 p.on('response',r=>{if(r.status()>=400){console.log('asset',r.status(),r.url().slice(0,100));errors++}});
 for(const r of routes){
  const res=await p.goto(base+r.path,{waitUntil:'domcontentloaded'});
  try{
   assert.equal(res.status(),200);
   assert.match(res.headers()['x-robots-tag'],/noindex/);
   assert.equal(await p.locator('html').getAttribute('lang'),r.lang);
   assert.equal(await p.title(),r.title);
   assert.equal(await p.locator('link[rel=canonical]').getAttribute('href'),origin+r.path);
   assert.equal(await p.locator('h1').count(),1,'h1');
   JSON.parse(await p.locator('script[type="application/ld+json"]').first().textContent());
   const peer=routes.find(a=>a.group===r.group&&a!==r);
   if(peer){
    assert.equal(await p.locator('#lang-toggle').getAttribute('href'),peer.path);
    for(const a of [r,peer])assert.equal(await p.locator('link[hreflang='+a.lang+']').getAttribute('href'),origin+a.path);
   }
   if(r.group==='film'&&js){
    assert.equal(await p.locator('.pview').count(),6);
    await p.locator('.kx-open').click({timeout:1800});
    assert.ok(await p.locator('.kx-film').isVisible());
   }
   if(!js&&peer)assert.ok(await p.locator('#lang-toggle').isVisible(),'language switch');
   const overflow=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
   if(overflow>3)console.log('overflow',width,js,r.path,overflow);
  }catch(e){console.log('FAIL',width,js,r.path,e.message.slice(0,128));errors++}
 }
 console.log('checked',width,js,routes.length);
 await ctx.close();
}
}finally{await browser.close()}
assert.equal(errors,0);
})();
