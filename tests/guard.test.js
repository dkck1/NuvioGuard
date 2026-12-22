const test=require('node:test'),assert=require('node:assert/strict');
const {createGuard}=require('../src/guard');
const spec={id:'test',name:'Synthetic',hosts:['source.example.org','api.themoviedb.org','raw.githubusercontent.com','cdn.example.org'],configPaths:['/owner/repo/main/domains.json'],postHosts:['source.example.org'],deniedHosts:[],types:['movie','tv'],priority:1};
function reply(url,status=200,body='{}',h={}){return {url,status,ok:status>=200&&status<300,headers:{get:k=>h[k.toLowerCase()]||null},text:async()=>body,arrayBuffer:async()=>new ArrayBuffer(0)};}
function mk(fn,over){return createGuard(fn,null,{limits:over||{}});}
test('strict URL syntax blocks SSRF literals, alternate schemes, userinfo and wildcard suffixes',()=>{
 const guard=mk(async()=>{throw Error('must not call')});
 for(const u of ['http://source.example.org','https://127.0.0.1','https://[::1]','https://169.254.169.254','https://2130706433','https://0x7f000001','https://localhost','https://x.local','https://192.168.0.1.nip.io','https://source.example.org@evil.org','https://source.example.org:8443','https://source.example.org\\@evil.org','file:///etc/passwd','data:text/plain,x','https://source.example.org.','https://0177.0.0.1'])assert.throws(()=>guard.urlInfo(u),u);
 assert.equal(guard.urlInfo('https://SOURCE.example.org/path?q=1').host,'source.example.org');
});
test('host allowlist and exact config paths fail closed',async()=>{
 let n=0;let g=mk(async u=>{n++;return reply(u)});
 await assert.rejects(g.request(spec,'https://source.example.org.evil.org',{},0,{n:0}));
 await assert.rejects(g.request(spec,'https://raw.githubusercontent.com/owner/repo/main/provider.js',{},0,{n:0}));
 await g.request(spec,'https://raw.githubusercontent.com/owner/repo/main/domains.json',{},0,{n:0});
 assert.equal(n,1);
});
test('manual redirect is validated before the next request',async()=>{
 let trace=[];const g=mk(async (u,init)=>{trace.push([u,init.redirect]);return reply(u,302,'',{'location':'https://127.0.0.1/admin'});});
 await assert.rejects(g.request(spec,'https://source.example.org/start',{},0,{n:0}));
 assert.deepEqual(trace,[['https://source.example.org/start','manual']]);
});
test('approved relative redirect follows without credentials',async()=>{
 let trace=[];const g=mk(async(u,i)=>{trace.push(u);return u.endsWith('/start')?reply(u,302,'',{'location':'/next'}):reply(u);});
 await g.request(spec,'https://source.example.org/start',{},0,{n:0});
 assert.deepEqual(trace,['https://source.example.org/start','https://source.example.org/next']);
});
test('blind native redirects rejected',async()=>{
 const g=mk(async()=>reply('https://evil.org/'));
 await assert.rejects(g.request(spec,'https://source.example.org/start',{},0,{n:0}));
});
test('credential and device headers stripped, POST restricted',async()=>{
 let i;const g=mk(async(u,init)=>{i=init;return reply(u);});
 await g.request(spec,'https://source.example.org/api',{headers:{Authorization:'secret',Cookie:'secret','X-Device-ID':'x','X-Forwarded-For':'1','User-Agent':'device','Referer':'https://source.example.org/page?token=x','Accept':'application/json'}},0,{n:0});
 assert.equal(i.headers.Authorization,undefined);assert.equal(i.headers.Cookie,undefined);assert.equal(i.headers['X-Device-ID'],undefined);
 assert.equal(i.headers.referer,'https://source.example.org/');assert.equal(i.headers['User-Agent'],'NuvioGuard/1.0');
 await assert.rejects(g.request(spec,'https://cdn.example.org/api',{method:'POST',body:'x'},0,{n:0}));
 await assert.rejects(g.request(spec,'https://source.example.org/api',{method:'DELETE'},0,{n:0}));
});
test('response bounds, HEAD fallback, cross-origin POST and method denial',async()=>{
 const g=mk(async u=>reply(u,200,'a'.repeat(100)),{maxResponse:20});
 await assert.rejects(g.request(spec,'https://source.example.org/a',{},0,{n:0}));
 await assert.rejects(g.request(spec,'https://source.example.org/a',{method:'HEAD'},0,{n:0}));
 const g2=mk(async u=>reply(u,307,'',{'location':'https://cdn.example.org/a'}));
 await assert.rejects(g2.request(spec,'https://source.example.org/a',{method:'POST',body:'data'},0,{n:0}));
});
test('metadata single-flight cache and global limits',async()=>{
 let n=0;const g=mk(async u=>{n++;return reply(u);},{maxRequests:2});
 const id='https://api.themoviedb.org/3/movie/1';
 await Promise.all([g.request(spec,id,{},0,{n:0}),g.request(spec,id,{},0,{n:0})]);
 assert.equal(n,1);assert.equal(g.stats.cached,1);
 await g.request(spec,'https://source.example.org/one',{},0,{n:0});
 await assert.rejects(g.request(spec,'https://source.example.org/two',{},0,{n:0}));
 assert.equal(n,2);
});
test('per-source cap and cooldown',async()=>{
 let n=0;const g=mk(async u=>{n++;return reply(u,503);},{perSource:5});
 const count={n:0};await g.request(spec,'https://source.example.org/a',{},0,count);await g.request(spec,'https://source.example.org/b',{},0,count);
 await assert.rejects(g.request(spec,'https://source.example.org/c',{},0,count));
 assert.equal(n,2);
});
test('global concurrency limit',async()=>{
 let active=0,max=0;
 const g=mk(async u=>{active++;max=Math.max(max,active);await new Promise(r=>setTimeout(r,5));active--;return reply(u);},{concurrency:2,perHost:1});
 await Promise.all([1,2,3,4].map(i=>g.request(spec,'https://source.example.org/'+i,{},0,{n:0})));
 assert.equal(max,1);
});
test('output sanitization, no DRM/magnets or private host, strict versus explicit coverage',()=>{
 const strict=mk(async()=>{});
 assert.equal(strict.sanitize(spec,{url:'magnet:?xt=abc'}),null);
 assert.equal(strict.sanitize(spec,{url:'https://unknown.example.net/video.mp4'}),null);
 assert.equal(strict.sanitize(spec,{url:'https://127.0.0.1/video.mp4'}),null);
 const coverage=mk(async()=>{},{outputMode:'public-https'});
 const out=coverage.sanitize(spec,{url:'https://unknown.example.net/video.mp4',name:'1080p',headers:{Cookie:'secret',Authorization:'no',Referer:'https://source.example.org/path'},behaviorHints:{clearKeys:{a:'b'}},externalUrl:'https://elsewhere.org'});
 assert.ok(out);assert.equal(out.headers.Cookie,undefined);assert.equal(out.behaviorHints,undefined);assert.equal(out.externalUrl,undefined);
 assert.equal(coverage.sanitize(spec,{url:'https://127.0.0.1/a'}),null);
});
test('scheduler ranks quality, deduplicates, and exposes no native modules',async()=>{
 const g=mk(async u=>reply(u));
 const factory=(fetch,require,module,exports,global)=>{
  assert.throws(()=>require('fs'));assert.deepEqual(global.SCRAPER_SETTINGS,{});
  return {getStreams:async()=>[{name:'720p',url:'https://cdn.example.org/a'},{name:'4K',url:'https://cdn.example.org/b'},{name:'4K duplicate',url:'https://cdn.example.org/b'},{name:'private',url:'https://localhost/'}]};
 };
 const out=await g.run([{spec,factory}],'962','movie');assert.equal(out.length,2);assert.equal(out[0].name,'4K');
 assert.deepEqual(await g.run([{spec,factory}],'oops<script>','movie'),[]);
});
