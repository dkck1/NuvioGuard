/* NuvioGuard security policy and scheduler. SPDX-License-Identifier: AGPL-3.0-only.
 * This is a cooperative capability wrapper, NOT a sandbox for hostile code.
 * No device data, credentials, telemetry, storage, or dynamic code loading.
 */
function createGuard(nativeFetch, hostRequire, options) {
  'use strict';
  options = options || {};
  const now = options.now || Date.now;
  const start = now();
  const limits = Object.assign({budgetMs:45000,maxRequests:48,perSource:12,concurrency:3,perHost:2,maxRedirects:3,maxBody:262144,maxResponse:2097152,maxStreams:600,outputMode:'strict',qualityPreference:'highest'}, options.limits || {});
  const stats={requests:0,blocked:0,cached:0,redirects:0,providers:{},hosts:{},blockedReasons:{}};
  const cache=new Map(), health=new Map(), hostActive=new Map(), waiting=[];
  let active=0, effectiveConcurrency=limits.concurrency, fastSuccesses=0;
  const knownHeaderNames=new Set(['accept','accept-language','content-type','origin','referer','range','user-agent','x-requested-with','cache-control','pragma','expires']);
  const responseHeaderNames=new Set(['content-type','content-length','location','cache-control','retry-after','accept-ranges']);
  const stop=()=>now()-start>=limits.budgetMs;
  function urlInfo(value) {
    if(typeof value!=='string'||value.length>4096||/[\x00-\x20\x7f\\]/.test(value)) throw Error('unsafe URL syntax');
    // Exact lowercase DNS names only. No userinfo, explicit ports, literal IPs,
    // non-HTTPS, IDN tricks, or potentially ambiguous numeric hosts.
    const m=/^https:\/\/([a-zA-Z0-9.-]+)(?::(443))?([/?#][^\x00-\x20]*)?$/i.exec(value);
    if(!m)throw Error('HTTPS DNS host required');
    const host=m[1].toLowerCase();
    if(host.length>253||!host.includes('.')||host.endsWith('.')||host.split('.').some(x=>!x||x.length>63||! /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(x))||!/[a-z]/.test(host.split('.').pop())||/(?:^|\.)(?:localhost|local|lan|internal|home|test|invalid|onion|localdomain|nip\.io|sslip\.io|xip\.io)$/.test(host))throw Error('non-public hostname');
    const tail=m[3]||'/'; const path=tail.split(/[?#]/)[0]||'/';
    return {host,origin:'https://'+host,path,href:'https://'+host+tail.split('#')[0]};
  }
  function resolve(base, loc){
    if(typeof loc!=='string'||/[\x00-\x20\x7f\\]/.test(loc))throw Error('bad redirect');
    if(/^https:\/\//i.test(loc))return urlInfo(loc).href;
    if(loc.startsWith('//'))return urlInfo('https:'+loc).href;
    if(/^[a-z][a-z0-9+.-]*:/i.test(loc))throw Error('redirect scheme');
    const b=urlInfo(base);
    if(loc.startsWith('?'))return urlInfo(b.origin+b.path+loc).href;
    if(loc.startsWith('#'))return b.href;
    const raw=loc.startsWith('/')?loc:b.path.slice(0,b.path.lastIndexOf('/')+1)+loc;
    const q=raw.indexOf('?'), path=q<0?raw:raw.slice(0,q), query=q<0?'':raw.slice(q);
    const parts=[]; for(const part of path.split('/')){if(part==='..')parts.pop();else if(part&&part!=='.')parts.push(part);}
    return urlInfo(b.origin+'/'+parts.join('/')+query).href;
  }
  function permitted(spec, u, output){
    if(output && limits.outputMode==='public-https' && !spec.deniedHosts.includes(u.host))return true;
    if(!spec.hosts.includes(u.host)||spec.deniedHosts.includes(u.host))return false;
    if(u.host==='raw.githubusercontent.com')return (spec.configPaths||[]).includes(u.path);
    return true;
  }
  function safeHeaders(input, spec, target, playback){
    const result={};
    if(!input||typeof input!=='object')return result;
    // Cookie, Authorization, Host, proxy / forwarding / device ID headers are
    // never accepted. Source-provided secrets and arbitrary x-* are rejected.
    for(const k of Object.keys(input)){
      const lower=k.toLowerCase(); if(!knownHeaderNames.has(lower))continue;
      let val=String(input[k]); if(val.length>1024||/[\r\n\x00]/.test(val))continue;
      if(lower==='user-agent')continue; // use our fixed non-device identifier
      if(lower==='origin'||lower==='referer'){
        try {const origin=urlInfo(val);if(!permitted(spec,origin,false))continue;val=origin.origin+'/';}catch(e){continue;}
      }
      if(playback&&!['accept','origin','referer','range'].includes(lower))continue;
      result[lower]=val;
    }
    return result;
  }
  function trace(host,code){const item=stats.hosts[host]||(stats.hosts[host]={requests:0,success:0,error:0});item.requests++;if(code>=200&&code<400)item.success++;else item.error++;}
  function drain(){
    for(let i=0;i<waiting.length&&active<effectiveConcurrency;){
      const w=waiting[i];
      if((hostActive.get(w.host)||0)>=limits.perHost){i++;continue;}
      waiting.splice(i,1);active++;hostActive.set(w.host,(hostActive.get(w.host)||0)+1);
      Promise.resolve().then(w.fn).then(w.resolve,w.reject).then(()=>{active--;hostActive.set(w.host,hostActive.get(w.host)-1);drain();});
    }
  }
  function queue(host,fn){return new Promise((resolve,reject)=>{waiting.push({host,fn,resolve,reject});drain();});}
  function reject(reason){stats.blocked++;stats.blockedReasons[reason]=(stats.blockedReasons[reason]||0)+1;throw Error('NuvioGuard: '+reason);}
  function response(snap){
    return {ok:snap.ok,status:snap.status,url:snap.url,statusText:snap.statusText,headers:{get:k=>snap.headers[String(k).toLowerCase()]||null},text:()=>Promise.resolve(snap.text),json:()=>Promise.resolve().then(()=>JSON.parse(snap.text)),arrayBuffer:()=>Promise.resolve(snap.bytes?snap.bytes.slice(0):new ArrayBuffer(0)),clone:()=>response(snap)};
  }
  async function request(spec, url, init, visited, count) {
    init=init||{}; const u=urlInfo(typeof url==='string'?url:String(url));
    if(!permitted(spec,u,false))return reject('host not approved: '+u.host);
    let method=String(init.method||'GET').toUpperCase();
    if(!['GET','HEAD','POST'].includes(method))return reject('method denied');
    if(method==='POST'&&!(spec.postHosts||[]).includes(u.host))return reject('POST capability not approved');
    let body=init.body;
    if(method==='POST'&&body!=null){
      if(typeof body!=='string'){if(body instanceof Uint8Array)body=body;else return reject('unsupported POST body');}
      if((body.length||body.byteLength||0)>limits.maxBody)return reject('body limit');
    } else body=undefined;
    const headers=safeHeaders(init.headers,spec,u,false);headers['User-Agent']='NuvioGuard/1.0';
    const signal=init.signal;
    if(stop()||signal&&signal.aborted)return reject('deadline or cancellation');
    // Native Nuvio fetch accepts redirect:manual. No blind redirects.
    // HEAD is not sent to Nuvio's current Android bridge (it otherwise becomes GET).
    // Let the upstream adapter fail over rather than accidentally download a media body.
    if(method==='HEAD'&&options.nativeHead!==true)return reject('HEAD unsupported safely by this native bridge');
    const key=method==='GET'&&u.host==='api.themoviedb.org'?u.href+'|'+JSON.stringify(headers):null;
    if(key&&cache.has(key)){stats.cached++;return response(await cache.get(key));}
    const work=queue(u.host,async()=>{
      if(stop()||stats.requests>=limits.maxRequests||count.n>=limits.perSource)return reject('request budget');
      const h=health.get(u.host);
      if(h&&h.failures>=2&&now()<h.until)return reject('host cooldown');
      stats.requests++;count.n++;
      let res; const began=now();
      try{res=await nativeFetch(u.href,{method,headers,body,redirect:'manual',signal});}
      catch(e){effectiveConcurrency=Math.max(1,effectiveConcurrency-1);fastSuccesses=0;trace(u.host,0);let n=h?h.failures+1:1;health.set(u.host,{failures:n,until:now()+8000});throw Error('network failure');}
      const code=Number(res.status)||0;trace(u.host,code);
      if(code===429||code>=500||code===0||now()-began>3500){effectiveConcurrency=Math.max(1,effectiveConcurrency-1);fastSuccesses=0;}else if(code>=200&&code<400&&now()-began<900){if(++fastSuccesses>=3){effectiveConcurrency=Math.min(limits.concurrency,effectiveConcurrency+1);fastSuccesses=0;}}
      if(code===429||code>=500||code===0){const n=h?h.failures+1:1;health.set(u.host,{failures:n,until:now()+8000});}
      else if(code>=200&&code<400)health.delete(u.host);
      if(res.url){const actual=urlInfo(res.url);if(actual.host!==u.host||actual.href!==u.href)return reject('unexpected native redirect');}
      const outHeaders={};for(const name of responseHeaderNames){const v=res.headers&&res.headers.get&&res.headers.get(name);if(v!=null)outHeaders[name]=String(v).slice(0,4096);}
      if(Number(outHeaders['content-length'])>limits.maxResponse)return reject('response body limit');
      if(code>=300&&code<400)return {ok:false,status:code,url:u.href,headers:outHeaders,text:'',statusText:''};
      const content=String(outHeaders['content-type']||'').toLowerCase();
      if(/^(video|audio)\//.test(content)&&!content.includes('mpegurl'))return reject('media body not fetched during discovery');
      let text='',bytes=null;
      if(content.includes('octet-stream')&&res.arrayBuffer){bytes=await res.arrayBuffer();if(bytes.byteLength>limits.maxResponse)return reject('binary body limit');}
      else {text=await res.text();if(typeof text!=='string')text=String(text);if(text.length>limits.maxResponse)return reject('response body limit');}
      return {ok:!!res.ok,status:code,url:u.href,headers:outHeaders,text,bytes,statusText:res.statusText||''};
    });
    if(key)cache.set(key,work);
    let snap;try{snap=await work;}catch(e){if(key)cache.delete(key);throw e;}
    if(key&&!snap.ok)cache.delete(key);
    if([301,302,303,307,308].includes(snap.status)&&init.redirect!=='manual'){
      const loc=snap.headers.location;if(!loc)return response(snap);
      if(visited>=limits.maxRedirects)return reject('redirect limit');
      const next=resolve(u.href,loc), target=urlInfo(next);
      if(!permitted(spec,target,false))return reject('redirect target not approved');
      // Never forward a POST body across origins.
      if(target.host!==u.host&&method==='POST')return reject('cross-origin POST redirect');
      const nextMethod=snap.status===303||([301,302].includes(snap.status)&&method==='POST')?'GET':method;
      stats.redirects++;
      return request(spec,next,{method:nextMethod,headers:target.host===u.host?headers:{},body:nextMethod==='POST'?body:undefined,signal,redirect:'follow'},visited+1,count);
    }
    return response(snap);
  }
  function moduleFor(spec){
    const allowed=new Set(['cheerio','cheerio-without-node-native','react-native-cheerio','crypto-js']);
    return name=>{if(String(name)==='util')return Object.freeze({types:Object.freeze({})});if(!allowed.has(String(name))||typeof hostRequire!=='function')return reject('module denied');return hostRequire(String(name));};
  }
  function sanitize(spec, data){
    if(!data||typeof data!=='object'||typeof data.url!=='string')return null;
    let u;try{u=urlInfo(data.url);if(!permitted(spec,u,true))return null;}catch{return null;}
    const clean={url:u.href,name:String(data.name||spec.name).slice(0,160),title:String(data.title||data.description||spec.name).slice(0,500)};
    if(typeof data.quality==='string')clean.quality=data.quality.slice(0,40);
    const headers=safeHeaders(data.headers,spec,u,true);if(Object.keys(headers).length)clean.headers=headers;
    // Never honor source-provided proxy, DRM key, magnet, external URL, cookies,
    // credentials, behaviorHints, or arbitrary metadata. Subtitles must use the
    // same URL policy and are limited; playback is handled by Nuvio separately.
    if(Array.isArray(data.subtitles)){const subs=[];for(const item of data.subtitles.slice(0,20)){try{const x=urlInfo(item.url);if(permitted(spec,x,true))subs.push({url:x.href,lang:String(item.lang||item.language||'und').slice(0,16),id:String(item.id||subs.length).slice(0,80)});}catch{}}if(subs.length)clean.subtitles=subs;}
    return clean;
  }
  function quality(x){const s=x.name+' '+x.title+' '+(x.quality||'');return /2160|4k|uhd/i.test(s)?4:/1080|fhd/i.test(s)?3:/720|\bhd\b/i.test(s)?2:/480/i.test(s)?1:0;}
  async function run(entries,id,type,season,episode){
    id=String(id); if(!/^(?:\d{1,12}|tt\d{5,12})$/.test(id)||!['movie','tv','series','anime'].includes(type))return [];
    const results=[];const chosen=entries.filter(e=>!e.spec.disabled && (!e.spec.types||e.spec.types.includes(type)||type==='series'&&e.spec.types.includes('tv')||type==='anime'&&e.spec.types.includes('tv')));
    const waves=chosen.slice().sort((a,b)=>a.spec.priority-b.spec.priority);
    let index=0;
    async function worker(){
      while(index<waves.length&&!stop()&&stats.requests<limits.maxRequests){
        const entry=waves[index++],spec=entry.spec,count={n:0},beg=now();
        let result=[];let err=false;let stage='factory';
        try{
          const g={SCRAPER_SETTINGS:Object.freeze({})};
          const fetch=(url,init)=>request(spec,url,init,0,count);
          const mod={exports:{}};
          const api=entry.factory(fetch,moduleFor(spec),mod,mod.exports,g);
          stage='getStreams';const get=api&&api.getStreams;
          if(typeof get==='function')result=await get(id,type==='series'?'tv':type,season,episode);
        }catch(e){err=true;stage=stage+':'+String(e&&e.name||'Error').slice(0,24);}
        const safe=[]; for(const x of Array.isArray(result)?result.slice(0,limits.maxStreams):[]){const clean=sanitize(spec,x);if(clean)safe.push(clean);}
        stats.providers[spec.id]={attempted:count.n,returned:Array.isArray(result)?result.length:0,accepted:safe.length,elapsedMs:now()-beg,error:err,stage};
        for(const x of safe)results.push({stream:x,elapsed:now()-beg,priority:spec.priority});
      }
    }
    await Promise.all(Array.from({length:Math.min(limits.concurrency,waves.length)},()=>worker()));
    const seen=new Set();
    const target=({ '1080p':3,'720p':2,'4k':4 })[limits.qualityPreference];
    const score=x=>target?-(Math.abs(quality(x)-target)):quality(x);
    results.sort((a,b)=>score(b.stream)-score(a.stream)||a.elapsed-b.elapsed||a.priority-b.priority);
    return results.map(x=>x.stream).filter(x=>{const key=x.url+'|'+JSON.stringify(x.headers||{});if(seen.has(key))return false;seen.add(key);return true;}).slice(0,limits.maxStreams);
  }
  return {run,request,urlInfo,resolve,sanitize,stats};
}
if(typeof module!=='undefined'&&module.exports)module.exports={createGuard};
