import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import worker from '../worker.mjs';

const origin = 'https://kontext-site.kntxt-comm.workers.dev';
const read = name => readFileSync(new URL('../'+name,import.meta.url),'utf8');
const routes = JSON.parse(read('seo/routes.json'));
const urls = new Set(routes.map(r=>r.path));
const env = {ASSETS:{fetch:()=>new Response('page')}};

test('robots, sitemap and internal links use final routes',()=>{
  assert.ok(read('robots.txt').includes('Sitemap: '+origin+'/sitemap.xml'));
  const locs = [...read('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]);
  assert.deepEqual(locs,routes.map(r=>origin+r.path));
  assert.equal(urls.size,routes.length);
  for(const r of routes){
    const html = read(r.path.slice(1)+(r.path.endsWith('/')?'index.html':'.html'));
    assert.equal(html.match(/rel="canonical"/g)?.length,1);
    assert.ok(html.includes('rel="canonical" href="'+origin+r.path+'"'));
    for(const m of html.matchAll(/<a [^>]*href="(\/[^"#?]*)/g)){
      assert.ok(urls.has(m[1])||m[1]==='/download/plugin',r.path+' -> '+m[1]);
    }
    assert.doesNotMatch(html,/noindex|localhost:8797|127\.0\.0\.1:8797/);
  }
});
test('production stays indexable and preview is blocked',async()=>{
  for(const host of [origin,'https://test-kontext-site.kntxt-comm.workers.dev']){
    const response=await worker.fetch(new Request(host+'/'),env);
    assert.equal(response.headers.has('x-robots-tag'),host!==origin);
  }
});
test('legacy aliases preserve query strings on GET and HEAD',async()=>{
  for(const path of ['/index.html','/kontext','/kontext.html','/kontext.stage.html','/kontext.film.html','/kontext.dsgn.html']){
    for(const method of ['GET','HEAD']){
      const res=await worker.fetch(new Request(origin+path+'?utm_source=qa',{method}),env);
      assert.equal(res.status,301);
      const dest=new URL(res.headers.get('location'));
      assert.ok(urls.has(dest.pathname));
      assert.equal(dest.search,'?utm_source=qa');
    }
  }
});
