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
test('raw spaces in stream paths are encoded; tabs, control bytes and backslashes still rejected',()=>{
 const guard=mk(async()=>{throw Error('must not call')});
 assert.equal(guard.urlInfo('https://source.example.org/info/The Matrix-480P').href,'https://source.example.org/info/The%20Matrix-480P');
 assert.equal(guard.urlInfo('https://source.example.org/a%20b').href,'https://source.example.org/a%20b');
 for(const u of ['https:// source.example.org/x','https://source.example.org/a\tb','https://source.example.org/a\nb','https://source.example.org/a\\b','https://source.example.org/a\x00b'])assert.throws(()=>guard.urlInfo(u),u);
 const strict=mk(async()=>{});
 assert.equal(strict.sanitize(spec,{url:'https://source.example.org/info/The Matrix.m3u8'}).url,'https://source.example.org/info/The%20Matrix.m3u8');
 assert.equal(strict.sanitize(spec,{url:'https://unknown.example.net/info/The Matrix.m3u8'}),null);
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
test('credential and device headers stripped, Origin normalized, POST restricted',async()=>{
 let i;const g=mk(async(u,init)=>{i=init;return reply(u);});
 await g.request(spec,'https://source.example.org/api',{headers:{Authorization:'secret',Cookie:'secret','X-Device-ID':'x','X-Forwarded-For':'1','User-Agent':'device','Origin':'https://source.example.org/page?x=1','Referer':'https://source.example.org/page?token=x','Accept':'application/json'}},0,{n:0});
 assert.equal(i.headers.Authorization,undefined);assert.equal(i.headers.Cookie,undefined);assert.equal(i.headers['X-Device-ID'],undefined);
 assert.equal(i.headers.origin,'https://source.example.org');
 assert.equal(i.headers.referer,'https://source.example.org/');
 assert.notEqual(i.headers['User-Agent'],'device');assert.match(i.headers['User-Agent'],/^Mozilla\/5\.0 /);
 let post;const g2=mk(async(u,init)=>{post=init;return reply(u);},{maxPostBody:20});
 await g2.request(spec,'https://source.example.org/api',{method:'POST',body:'{"a":1}',headers:{'Content-Type':'application/json'}},0,{n:0});
 assert.equal(post.method,'POST');assert.equal(post.body,'{"a":1}');
 await assert.rejects(g2.request(spec,'https://source.example.org/api',{method:'POST',body:'x'.repeat(21),headers:{'Content-Type':'application/json'}},0,{n:0}));
 await assert.rejects(g2.request(spec,'https://source.example.org/api',{method:'POST',body:'x',headers:{'Content-Type':'application/xml'}},0,{n:0}));
 await assert.rejects(g.request(spec,'https://source.example.org/api',{method:'DELETE'},0,{n:0}));
});
test('response bounds, HEAD fallback, cross-origin POST and method denial',async()=>{
 const g=mk(async u=>reply(u,200,'a'.repeat(100)),{maxResponse:20});
 await assert.rejects(g.request(spec,'https://source.example.org/a',{},0,{n:0}));
 await assert.rejects(g.request(spec,'https://source.example.org/a',{method:'HEAD'},0,{n:0}));
 const g2=mk(async u=>reply(u,307,'',{'location':'https://cdn.example.org/a'}));
 await assert.rejects(g2.request(spec,'https://source.example.org/a',{method:'POST',body:'data'},0,{n:0}));
 let seen=[];const g3=mk(async (u,i)=>{seen.push([u,i]);return u.endsWith('/a')?reply(u,302,'',{'location':'https://cdn.example.org/b'}):reply(u);});
 await g3.request(spec,'https://source.example.org/a',{method:'POST',body:'data',headers:{'Content-Type':'text/plain'}},0,{n:0});
 assert.equal(seen.length,2);assert.equal(seen[1][1].method,'GET');assert.equal(seen[1][1].body,undefined);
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
 assert.equal(strict.sanitize(spec,{url:'https://source.example.org/page.html'}),null);
 assert.equal(strict.sanitize(spec,{url:'https://127.0.0.1/video.mp4'}),null);
 const coverage=mk(async()=>{},{outputMode:'public-https'});
 const out=coverage.sanitize(spec,{url:'https://unknown.example.net/video.mp4',name:'1080p',headers:{Cookie:'secret',Authorization:'no',Referer:'https://source.example.org/path'},behaviorHints:{clearKeys:{a:'b'}},externalUrl:'https://elsewhere.org'});
 assert.ok(out);assert.equal(out.headers.Cookie,undefined);assert.equal(out.behaviorHints,undefined);assert.equal(out.externalUrl,undefined);
 assert.equal(coverage.sanitize(spec,{url:'https://127.0.0.1/a'}),null);
});
test('media-https output policy: media shape, playback hosts never fetchable',async()=>{
 const m=mk(async()=>{},{outputMode:'media-https'});
 const s2={...spec,playbackHosts:['media.example.net'],playbackHostSuffixes:['cdn.example.org']};
 for(const url of ['https://unknown.example.net/video.mp4','https://unknown.example.net/a.m3u8?t=1','https://unknown.example.net/play?url=https://x/a.m3u8','https://media.example.net/stream/abc','https://x.cdn.example.org/sora/1/abc'])assert.ok(m.sanitize(s2,{url}),url);
 for(const url of ['https://unknown.example.net/page.html','https://www.fzmovies.cms/movie-X.html/season-0/episode-0','https://unknown.example.net/play.php?file=a.m3u8','https://unknown.example.net/extensionless','https://127.0.0.1/a.m3u8','magnet:?xt=1'])assert.equal(m.sanitize(s2,{url}),null,url);
 await assert.rejects(m.request(s2,'https://media.example.net/stream/abc',{},0,{n:0}));
 await assert.rejects(m.request(s2,'https://x.cdn.example.org/sora/1/abc',{},0,{n:0}));
 const out=m.sanitize(s2,{url:'https://unknown.example.net/video.mp4',headers:{Cookie:'secret',Authorization:'no','X-Device':'1',Referer:'https://source.example.org/page?t=1',Origin:'https://source.example.org/path','User-Agent':'device'}});
 assert.ok(out);assert.equal(out.headers.cookie,undefined);assert.equal(out.headers.authorization,undefined);assert.equal(out.headers['x-device'],undefined);
 assert.equal(out.headers.referer,'https://source.example.org/');assert.equal(out.headers.origin,'https://source.example.org');assert.ok(out.headers['user-agent']);
});
test('hostSuffixes are per-provider, GET-only, and never match bare suffix or lookalikes',async()=>{
 const s={...spec,hostSuffixes:['workers.dev']};let seen=[];
 const g=mk(async(u,i)=>{seen.push([u,i]);return reply(u);});
 await g.request(s,'https://a.b.workers.dev/x',{},0,{n:0});
 await assert.rejects(g.request(s,'https://workers.dev/x',{},0,{n:0}));
 await assert.rejects(g.request(s,'https://evil-workers.dev/x',{},0,{n:0}));
 await assert.rejects(g.request(s,'https://a.b.workers.dev/x',{method:'POST',body:'x'},0,{n:0}));
 assert.equal(seen.length,1);assert.equal(seen[0][1].method,'GET');
 await assert.rejects(mk(async()=>reply('x')).request(spec,'https://a.b.workers.dev/x',{},0,{n:0}));
});
test('guard-owned crypto and axios facades; raw network modules denied',async()=>{
 let cjs=null;try{cjs=require('crypto-js');}catch{}
 const native=require('node:crypto');
 const g=createGuard(async u=>reply(u,200,'{"ok":true}'),name=>{if(name==='crypto-js'&&cjs)return cjs;throw Error('module unavailable');},{limits:{}});
 let api;
 await g.run([{spec,factory:(fetch,require,module,exports,global)=>{api=require;return {getStreams:async()=>[]};}}],'962','movie');
 assert.throws(()=>api('fs'));assert.throws(()=>api('https'));assert.throws(()=>api('http'));
 if(cjs){
  const crypto=api('crypto');
  assert.equal(crypto.createHash('sha256').update('abc').digest('hex'),native.createHash('sha256').update('abc').digest('hex'));
  assert.equal(crypto.createHmac('sha256','key').update('abc').digest('hex'),native.createHmac('sha256','key').update('abc').digest('hex'));
  const key=Buffer.from('00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff','hex'),iv=Buffer.from('00112233445566778899aabbccddeeff','hex');
  const encCipher=crypto.createCipheriv('aes-256-cbc',key,iv);const enc=encCipher.update('hello world');const encFinal=encCipher.final();
  const c=native.createCipheriv('aes-256-cbc',key,iv);const expected=Buffer.concat([c.update('hello world'),c.final()]).toString('hex');
  assert.equal(Buffer.concat([enc,encFinal]).toString('hex'),expected);
  const ciphertext=Buffer.concat([enc,encFinal]);
  const decCipher=crypto.createDecipheriv('aes-256-cbc',key,iv);const dec=decCipher.update(ciphertext)+decCipher.final('utf8');
  assert.equal(dec,'hello world');
  const ecbKey=Buffer.from('00112233445566778899aabbccddeeff','hex');
  const ecbCipher=crypto.createCipheriv('aes-128-ecb',ecbKey,null);ecbCipher.setAutoPadding(false);const ecbEnc=ecbCipher.update('0123456789abcdef');const ecbEncFinal=ecbCipher.final();
  const ecbDec=crypto.createDecipheriv('aes-128-ecb',ecbKey,null);ecbDec.setAutoPadding(false);const ecbOut=ecbDec.update(Buffer.concat([ecbEnc,ecbEncFinal]))+ecbDec.final('utf8');
  assert.equal(ecbOut,'0123456789abcdef');
  assert.throws(()=>crypto.createHash('sha3-256'));
  assert.equal(crypto.randomBytes(8).length,8);
 }
 const axios=api('axios');
 await assert.rejects(axios.get('https://source.example.org/a',{auth:{username:'x'}}));
 await assert.rejects(axios.get('https://source.example.org/a',{proxy:{host:'x'}}));
 const res=await axios.get('https://source.example.org/a');assert.equal(res.status,200);assert.deepEqual(res.data,{ok:true});
});
test('movie requests drop episode-marked streams; tv requests and normal movie streams pass',async()=>{
  const g=mk(async u=>reply(u));
  const streams=[
   {name:'ep',url:'https://cdn.example.org/myhls/Rocky/S01E01/index.m3u8'},
   {name:'ep2',title:'Rocky s02 e05',url:'https://cdn.example.org/x/y.mp4'},
   {name:'ok',url:'https://cdn.example.org/movies/I-Play-Rocky-2026.mp4'},
   {name:'ok2',title:'Passes 1080p',url:'https://cdn.example.org/movies/Class-Of-1984-Se7en.mp4'}];
  const factory=()=>({getStreams:async()=>streams});
  const movie=await g.run([{spec,factory}],'962','movie');
  assert.deepEqual(movie.map(x=>x.name).sort(),['ok','ok2']);
  const tv=await g.run([{spec,factory}],'962','tv',1,1);
  assert.equal(tv.length,4);
});
test('links from different providers are mixed and sorted best quality first, deterministically',async()=>{
  const g=mk(async u=>reply(u));
  const slow=ms=>new Promise(r=>setTimeout(r,ms));
  const specA={...spec,id:'a',name:'A',priority:5},specB={...spec,id:'b',name:'B',priority:1};
  const fa=()=>({getStreams:async()=>{await slow(30);return [
    {name:'A 720p',url:'https://cdn.example.org/a720.m3u8',quality:'720p'},
    {name:'A',title:'Movie 2160p HDR',url:'https://cdn.example.org/a2160.m3u8'},
    {name:'A hd',title:'Movie HD',url:'https://cdn.example.org/ahd.m3u8'}];}});
  const fb=()=>({getStreams:async()=>[
    {name:'B',title:'Movie 1080p',url:'https://cdn.example.org/b1080.m3u8'},
    {name:'B',title:'Movie 2160p DV',url:'https://cdn.example.org/b2160.m3u8'},
    {name:'B unknown',title:'Movie',url:'https://cdn.example.org/bunk.m3u8'},
    {name:'B dup',title:'Movie 480p',url:'https://cdn.example.org/a720.m3u8'}]});
  const order=async()=>(await g.run([{spec:specA,factory:fa},{spec:specB,factory:fb}],'962','movie')).map(x=>x.url.split('/').pop());
  const first=await order();
  // 2160 DV (b) beats 2160 HDR (a); then 1080, then 720 (a720 deduped to its 720p copy), HD=720 behind explicit 720, unknown last.
  assert.deepEqual(first,['b2160.m3u8','a2160.m3u8','b1080.m3u8','a720.m3u8','ahd.m3u8','bunk.m3u8']);
  assert.deepEqual(await order(),first);
  // HDR is not HD, and the year/size digits do not count as resolution.
  const r=await g.run([{spec:specA,factory:()=>({getStreams:async()=>[{name:'x',title:'Film 1999 HDR',url:'https://cdn.example.org/x.m3u8'},{name:'y',title:'Film 720p',url:'https://cdn.example.org/y.m3u8'}]})}],'962','movie');
  assert.equal(r[0].url.endsWith('y.m3u8'),true);
});
test('scheduler ranks quality, deduplicates, and exposes no native modules',async()=>{
 const g=mk(async u=>reply(u));
 const factory=(fetch,require,module,exports,global)=>{
  assert.throws(()=>require('fs'));assert.deepEqual(global.SCRAPER_SETTINGS,{});
  return {getStreams:async()=>[{name:'720p',url:'https://cdn.example.org/a.m3u8'},{name:'4K',url:'https://cdn.example.org/b.m3u8'},{name:'4K duplicate',url:'https://cdn.example.org/b.m3u8'},{name:'private',url:'https://localhost/'}]};
 };
 const out=await g.run([{spec,factory}],'962','movie');assert.equal(out.length,2);assert.equal(out[0].name,'4K');
 assert.deepEqual(await g.run([{spec,factory}],'oops<script>','movie'),[]);
});

test('custom x-* and Cookie headers are dropped even when a provider sets them (no per-provider exception)',async()=>{
  const seen=[];const g=createGuard(async(u,i)=>{seen.push(i);return reply(u,200,'{}');},null,{});
  const spec={id:'p',hosts:['api.example.org'],configPaths:[],postHosts:[],deniedHosts:[]};
  await g.request(spec,'https://api.example.org/x',{headers:{'x-player-key':'k','Cookie':'c=1','Accept':'application/json'}},0,{n:0});
  assert.equal(seen[0].headers['x-player-key'],undefined);assert.equal(seen[0].headers.cookie,undefined);assert.equal(seen[0].headers.accept,'application/json');
});
