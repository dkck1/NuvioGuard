/* NuvioGuard security policy and scheduler. SPDX-License-Identifier: AGPL-3.0-only.
 * This is a cooperative capability wrapper, NOT a sandbox for hostile code.
 * No device data, credentials, telemetry, storage, or dynamic code loading.
 */
function createGuard(nativeFetch, hostRequire, options) {
  'use strict';
  options = options || {};
  const now = options.now || Date.now;
  const start = now();
  const limits = Object.assign({budgetMs:45000,maxRequests:48,perSource:24,concurrency:3,perHost:2,maxRedirects:3,maxBody:262144,maxPostBody:32768,maxResponse:2097152,maxStreams:600,outputMode:'strict',qualityPreference:'highest'}, options.limits || {});
  const USER_AGENT='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36';
  const stats={requests:0,blocked:0,cached:0,redirects:0,providers:{},hosts:{},blockedReasons:{}};
  const cache=new Map(), health=new Map(), hostActive=new Map(), waiting=[];
  let active=0, effectiveConcurrency=limits.concurrency, fastSuccesses=0;
  const knownHeaderNames=new Set(['accept','accept-language','content-type','origin','referer','range','user-agent','x-requested-with','cache-control','pragma','expires']);
  const responseHeaderNames=new Set(['content-type','content-length','location','cache-control','retry-after','accept-ranges']);
  const stop=()=>now()-start>=limits.budgetMs;
  function urlInfo(value) {
    if(typeof value!=='string'||value.length>4096) throw Error('unsafe URL syntax');
    // Raw spaces occur in real provider stream paths. Encode them as %20 (as the WHATWG
    // URL parser does); the host cannot contain a space, so host policy is unchanged.
    value=value.replace(/ /g,'%20');
    if(/[\x00-\x1f\x7f\\]/.test(value)) throw Error('unsafe URL syntax');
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
  function hostMatchesSuffixList(list, host){
    return (list||[]).some(s=>typeof s==='string'&&s.includes('.')&&!s.startsWith('.')&&host.endsWith('.'+s));
  }
  function hostMatchesSuffix(spec, host){return hostMatchesSuffixList(spec.hostSuffixes,host);}
  function playbackHostMatchesSuffix(spec, host){return hostMatchesSuffixList(spec.playbackHostSuffixes,host);}
  function permitted(spec, u, output){
    if((spec.deniedHosts||[]).includes(u.host))return false;
    if(output){
      // Strict output remains limited to the provider's reviewed host allowlist.
      // media-https/public-https are explicit opt-ins for playback URLs, which
      // are handed to Nuvio's player (never fetched by the guard). media-https
      // still enforces the media-shape check in sanitize().
      if(limits.outputMode==='public-https'||limits.outputMode==='media-https')return true;
      return (spec.hosts||[]).includes(u.host);
    }
    if((spec.hosts||[]).includes(u.host)){
      if(u.host==='raw.githubusercontent.com')return (spec.configPaths||[]).includes(u.path);
      return true;
    }
    return hostMatchesSuffix(spec,u.host);
  }
  function headerOriginAllowed(spec, origin, target, playback){
    if(origin.host===target.host)return true;
    if((spec.hosts||[]).includes(origin.host))return true;
    if(playback&&(spec.playbackHosts||[]).includes(origin.host))return true;
    return false;
  }
  function safeHeaders(input, spec, target, playback){
    const result={};
    if(!input||typeof input!=='object')return result;
    let sawUA=false;
    // Cookie, Authorization, Host, proxy / forwarding / device ID headers are
    // never accepted. Source-provided secrets and arbitrary x-* are rejected.
    for(const k of Object.keys(input)){
      const lower=k.toLowerCase(); if(!knownHeaderNames.has(lower))continue;
      let val=String(input[k]); if(val.length>1024||/[\r\n\x00]/.test(val))continue;
      if(lower==='user-agent'){sawUA=true;continue;} // use our fixed non-device identifier
      if(lower==='origin'||lower==='referer'){
        try {const origin=urlInfo(val);if(!headerOriginAllowed(spec,origin,target,playback))continue;val=lower==='origin'?origin.origin:origin.origin+'/';}catch(e){continue;}
      }
      if(playback&&!['accept','origin','referer','range'].includes(lower))continue;
      result[lower]=val;
    }
    if(playback&&sawUA)result['user-agent']=USER_AGENT;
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
    const h=snap.headers||{};
    return {ok:snap.ok,status:snap.status,url:snap.url,redirected:!!snap.redirected,statusText:snap.statusText,body:null,bodyUsed:false,type:'basic',
      headers:{get:k=>h[String(k).toLowerCase()]||null,has:k=>h[String(k).toLowerCase()]!=null,forEach:(cb)=>{for(const k of Object.keys(h))cb(h[k],k);},entries:()=>Object.keys(h).map(k=>[k,h[k]])[Symbol.iterator](),keys:()=>Object.keys(h)[Symbol.iterator](),values:()=>Object.values(h)[Symbol.iterator]()},
      text:()=>Promise.resolve(snap.text),json:()=>Promise.resolve().then(()=>JSON.parse(snap.text)),arrayBuffer:()=>Promise.resolve(snap.bytes?snap.bytes.slice(0):new ArrayBuffer(0)),clone:()=>response(snap)};
  }
  async function request(spec, url, init, visited, count) {
    init=init||{}; const u=urlInfo(typeof url==='string'?url:String(url));
    if(!permitted(spec,u,false))return reject('host not approved: '+u.host);
    let method=String(init.method||'GET').toUpperCase();
    if(!['GET','HEAD','POST'].includes(method))return reject('method denied');
    if(method==='POST'&&!((spec.postHosts||[]).includes(u.host)||(spec.hosts||[]).includes(u.host)))return reject('POST capability not approved: '+u.host);
    let body=init.body;
    if(method==='POST'&&body!=null){
      if(typeof body!=='string'){
        if(body instanceof Uint8Array)body=body;
        else if(typeof URLSearchParams!=='undefined'&&body instanceof URLSearchParams)body=body.toString();
        else return reject('unsupported POST body');
      }
      if((typeof body==='string'?body.length:body.byteLength)>limits.maxPostBody)return reject('body limit');
    } else body=undefined;
    const headers=safeHeaders(init.headers,spec,u,false);headers['User-Agent']=USER_AGENT;
    if(method==='POST'){
      const ct=String(headers['content-type']||'').split(';')[0].trim().toLowerCase();
      if(ct&&!['application/json','application/x-www-form-urlencoded','text/plain'].includes(ct))return reject('POST content type not approved');
    }
    const signal=init.signal;
    if(stop()||signal&&signal.aborted)return reject('deadline or cancellation');
    // Native Nuvio fetch accepts redirect:manual. No blind redirects.
    // HEAD is not sent to Nuvio's current Android bridge (it otherwise becomes GET).
    // Let the upstream adapter fail over rather than accidentally download a media body.
    if(method==='HEAD'&&options.nativeHead!==true)return reject('HEAD unsupported safely by this native bridge');
    const sourceCap=Math.min(Number(spec.limits&&spec.limits.perSource)||limits.perSource,64);
    const maxResponse=Math.min(Number(spec.limits&&spec.limits.maxResponse)||limits.maxResponse,6*1024*1024);
    const key=method==='GET'&&u.host==='api.themoviedb.org'?u.href+'|'+JSON.stringify(headers):null;
    if(key&&cache.has(key)){stats.cached++;return response(await cache.get(key));}
    const work=queue(u.host,async()=>{
      if(stop()||stats.requests>=limits.maxRequests||count.n>=sourceCap)return reject('request budget');
      const h=health.get(u.host);
      if(h&&h.failures>=2&&now()<h.until)return reject('host cooldown');
      stats.requests++;count.n++;
      let res; const began=now();
      for(let attempt=0;;attempt++){
        try{res=await nativeFetch(u.href,{method,headers,body,redirect:'manual',signal});break;}
        catch(e){
          // Immediate retries for idempotent GETs absorb transient connection resets.
          if(attempt<2&&method==='GET'&&!stop()&&!(signal&&signal.aborted))continue;
          effectiveConcurrency=Math.max(1,effectiveConcurrency-1);fastSuccesses=0;trace(u.host,0);let n=h?h.failures+1:1;health.set(u.host,{failures:n,until:now()+8000});throw Error('network failure');
        }
      }
      const code=Number(res.status)||0;trace(u.host,code);
      if(code===429||code>=500||code===0||now()-began>3500){effectiveConcurrency=Math.max(1,effectiveConcurrency-1);fastSuccesses=0;}else if(code>=200&&code<400&&now()-began<900){if(++fastSuccesses>=3){effectiveConcurrency=Math.min(limits.concurrency,effectiveConcurrency+1);fastSuccesses=0;}}
      if(code===429||code>=500||code===0){const n=h?h.failures+1:1;health.set(u.host,{failures:n,until:now()+8000});}
      else if(code>=200&&code<400)health.delete(u.host);
      // A native bridge may normalize the same-host URL (trailing slash etc.);
      // reject only if the final host is not the requested approved host.
      if(res.url){const actual=urlInfo(res.url);if(actual.host!==u.host||!permitted(spec,actual,false))return reject('unexpected native redirect: '+actual.host);}
      const outHeaders={};for(const name of responseHeaderNames){const v=res.headers&&res.headers.get&&res.headers.get(name);if(v!=null)outHeaders[name]=String(v).slice(0,4096);}
      if(Number(outHeaders['content-length'])>maxResponse)return reject('response body limit');
      if(code>=300&&code<400)return {ok:false,status:code,url:u.href,headers:outHeaders,text:'',statusText:''};
      const content=String(outHeaders['content-type']||'').toLowerCase();
      if(/^(video|audio)\//.test(content)&&!content.includes('mpegurl'))return reject('media body not fetched during discovery');
      let text='',bytes=null;
      if(content.includes('octet-stream')&&res.arrayBuffer){bytes=await res.arrayBuffer();if(bytes.byteLength>maxResponse)return reject('binary body limit');}
      else {text=await res.text();if(typeof text!=='string')text=String(text);if(text.length>maxResponse)return reject('response body limit');}
      return {ok:!!res.ok,status:code,url:u.href,headers:outHeaders,text,bytes,statusText:res.statusText||''};
    });
    if(key)cache.set(key,work);
    let snap;try{snap=await work;}catch(e){if(key)cache.delete(key);throw e;}
    if(key&&!snap.ok)cache.delete(key);
    if([301,302,303,307,308].includes(snap.status)&&init.redirect!=='manual'){
      const loc=snap.headers.location;if(!loc)return response(snap);
      if(visited>=limits.maxRedirects)return reject('redirect limit');
      const next=resolve(u.href,loc), target=urlInfo(next);
      if(!permitted(spec,target,false))return reject('redirect target not approved: '+target.host);
      // 303 and 301/302 after POST become bodyless GET; only 307/308 would forward a body cross-origin.
      const nextMethod=snap.status===303||([301,302].includes(snap.status)&&method==='POST')?'GET':method;
      if(target.host!==u.host&&method==='POST'&&nextMethod==='POST')return reject('cross-origin POST redirect');
      stats.redirects++;
      return request(spec,next,{method:nextMethod,headers:target.host===u.host?headers:{},body:nextMethod==='POST'?body:undefined,signal,redirect:'follow'},visited+1,count);
    }
    return response(snap);
  }
  function concatBytes(chunks){
    let total=0; for(const c of chunks)total+=c.length;
    const out=new Uint8Array(total); let off=0; for(const c of chunks){out.set(c,off);off+=c.length;} return out;
  }
  const B64='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  function bytesToBase64(bytes){
    let out='';
    for(let i=0;i<bytes.length;i+=3){
      const b0=bytes[i],b1=i+1<bytes.length?bytes[i+1]:0,b2=i+2<bytes.length?bytes[i+2]:0;
      out+=B64[b0>>2]+B64[((b0&3)<<4)|(b1>>4)]+(i+1<bytes.length?B64[((b1&15)<<2)|(b2>>6)]:'=')+(i+2<bytes.length?B64[b2&63]:'=');
    }
    return out;
  }
  function base64ToBytes(value){
    const s=String(value).replace(/[^A-Za-z0-9+/=]/g,'');const out=[];
    for(let i=0;i<s.length;i+=4){
      const a=B64.indexOf(s[i]),b=B64.indexOf(s[i+1]),c=s[i+2]==='='||s[i+2]===undefined?-1:B64.indexOf(s[i+2]),d=s[i+3]==='='||s[i+3]===undefined?-1:B64.indexOf(s[i+3]);
      if(a<0||b<0)break;
      out.push((a<<2)|(b>>4));
      if(c>=0){out.push(((b&15)<<4)|(c>>2));if(d>=0)out.push(((c&3)<<6)|d);}
    }
    return new Uint8Array(out);
  }
  function bufferLike(bytes){
    const b=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes||0);
    try{
      Object.defineProperty(b,'toString',{configurable:true,writable:true,value:function(enc,start,end){
        const view=(start!=null||end!=null)?b.subarray(start||0,end==null?b.length:end):b;
        if(enc==='hex')return Array.from(view).map(x=>x.toString(16).padStart(2,'0')).join('');
        if(enc==='base64')return bytesToBase64(view);
        if(enc==='utf8'||enc==='utf-8'||enc==null)return decodeBytes(view,'utf8');
        if(enc==='latin1'||enc==='binary'||enc==='ascii'){let s='';for(let i=0;i<view.length;i++)s+=String.fromCharCode(view[i]);return s;}
        return decodeBytes(view,'utf8');
      }});
      b.equals=function(other){const o=other instanceof Uint8Array?other:new Uint8Array(other||0);if(o.length!==b.length)return false;for(let i=0;i<b.length;i++)if(b[i]!==o[i])return false;return true;};
      b.compare=function(other){const o=other instanceof Uint8Array?other:new Uint8Array(other||0);const n=Math.min(b.length,o.length);for(let i=0;i<n;i++)if(b[i]!==o[i])return b[i]<o[i]?-1:1;return b.length===o.length?0:b.length<o.length?-1:1;};
      b.copy=function(target,targetStart,start,end){target=target instanceof Uint8Array?target:new Uint8Array(target||0);targetStart=targetStart||0;start=start||0;end=end==null?b.length:end;const slice=b.subarray(start,end);target.set(slice,targetStart);return slice.length;};
    }catch(e){}
    return b;
  }
  function toBytes(value, enc){
    if(value==null)return new Uint8Array(0);
    if(value instanceof Uint8Array)return value;
    if(value instanceof ArrayBuffer)return new Uint8Array(value.slice(0));
    if(typeof ArrayBuffer!=='undefined'&&ArrayBuffer.isView&&ArrayBuffer.isView(value))return new Uint8Array(value.buffer,value.byteOffset||0,value.byteLength).slice();
    if(Array.isArray(value))return Uint8Array.from(value.map(x=>Number(x)&255));
    if(typeof value==='string'){
      if(enc==='base64')return base64ToBytes(value);
      if(enc==='hex'){
        const out=new Uint8Array(Math.floor(value.length/2)); for(let i=0;i<out.length;i++)out[i]=parseInt(value.substr(i*2,2),16)||0; return out;
      }
      if(enc==='latin1'||enc==='binary'||enc==='ascii'){
        const out=new Uint8Array(value.length); for(let i=0;i<value.length;i++)out[i]=value.charCodeAt(i)&255; return out;
      }
      if(typeof TextEncoder!=='undefined')return new TextEncoder().encode(value);
      const encoded=encodeURIComponent(value), out=[];
      for(let i=0;i<encoded.length;i++){if(encoded[i]==='%'){out.push(parseInt(encoded.slice(i+1,i+3),16));i+=2;}else out.push(encoded.charCodeAt(i));}
      return new Uint8Array(out);
    }
    return new Uint8Array(0);
  }
  function decodeBytes(bytes, enc){
    if(!enc)return bytes;
    if(enc==='utf8'||enc==='utf-8'){
      if(typeof TextDecoder!=='undefined')return new TextDecoder().decode(bytes);
      let s=''; for(let i=0;i<bytes.length;i++)s+=String.fromCharCode(bytes[i]); return s;
    }
    if(enc==='hex')return Array.from(bytes).map(b=>b.toString(16).padStart(2,'0')).join('');
    if(enc==='base64')return bytesToBase64(bytes);
    if(enc==='latin1'||enc==='binary'||enc==='ascii'){let s='';for(let i=0;i<bytes.length;i++)s+=String.fromCharCode(bytes[i]);return s;}
    return bytes;
  }
  function makeBufferShim(){
    function toU8(value,enc){
      if(value==null)return new Uint8Array(0);
      if(value instanceof Uint8Array)return new Uint8Array(value);
      if(value instanceof ArrayBuffer)return new Uint8Array(value.slice(0));
      if(typeof ArrayBuffer!=='undefined'&&ArrayBuffer.isView&&ArrayBuffer.isView(value))return new Uint8Array(value.buffer,value.byteOffset||0,value.byteLength).slice();
      if(Array.isArray(value))return Uint8Array.from(value.map(x=>Number(x)&255));
      if(typeof value==='string')return toBytes(value,enc);
      return new Uint8Array(0);
    }
    const B=function(arg,enc){return bufferLike(toU8(arg,enc));};
    B.from=function(value,enc,off,len){
      let b=typeof value==='string'?toBytes(value,enc):toU8(value,enc);
      if(off!=null||len!=null)b=b.subarray(off||0,len==null?b.length:(off||0)+len);
      return bufferLike(new Uint8Array(b));
    };
    B.alloc=function(n,fill,enc){
      const b=new Uint8Array(Math.max(0,Number(n)||0));
      if(fill!=null){
        if(typeof fill==='string'){const f=toBytes(fill,enc);for(let i=0;i<b.length;i++)b[i]=f[i%f.length]||0;}
        else if(typeof fill==='number')b.fill(fill&255);
        else if(fill instanceof Uint8Array&&fill.length){for(let i=0;i<b.length;i++)b[i]=fill[i%fill.length];}
      }
      return bufferLike(b);
    };
    B.allocUnsafe=function(n){return B.alloc(n);};
    B.concat=function(list,total){
      list=Array.isArray(list)?list:[];
      const totalLen=total==null?list.reduce((a,x)=>a+((x&&x.length)||0),0):Number(total)||0;
      const out=new Uint8Array(totalLen);let off=0;
      for(const x of list){if(!x||!x.length)continue;const u=x instanceof Uint8Array?x:toU8(x);const take=Math.min(u.length,totalLen-off);if(take<=0)break;out.set(u.subarray(0,take),off);off+=take;}
      return bufferLike(out);
    };
    B.byteLength=function(value,enc){return typeof value==='string'?toBytes(value,enc).length:((value&&value.byteLength)||0);};
    B.isBuffer=function(x){return x instanceof Uint8Array;};
    return Object.freeze(B);
  }
  const bufferShim=makeBufferShim();
  function getCryptoJs(){
    if(getCryptoJs.cached!==undefined)return getCryptoJs.cached;
    let c=null;
    try{if(typeof hostRequire==='function')c=hostRequire('crypto-js');}catch(e){c=null;}
    if(c&&c.default&&c.default.AES)c=c.default;
    getCryptoJs.cached=(c&&c.AES&&c.enc&&c.lib)?c:null;
    return getCryptoJs.cached;
  }
  function bytesToWordArray(cjs, bytes){
    const words=[]; for(let i=0;i<bytes.length;i++)words[i>>>2]=(words[i>>>2]||0)|(bytes[i]<<(24-(i%4)*8));
    return cjs.lib.WordArray.create(words,bytes.length);
  }
  function wordArrayToBytes(wa){
    const len=Math.max(0,wa&&wa.sigBytes||0);
    const out=new Uint8Array(len);
    for(let i=0;i<out.length;i++)out[i]=(wa.words[i>>>2]>>>(24-(i%4)*8))&255;
    return out;
  }
  function makeHash(alg){
    const cjs=getCryptoJs(); if(!cjs)throw Error('crypto-js unavailable');
    const name=String(alg).toLowerCase().replace('-','');
    const map={sha256:'SHA256',sha1:'SHA1',md5:'MD5',sha512:'SHA512',sha384:'SHA384'};
    const fn=cjs[map[name]]; if(typeof fn!=='function')throw Error('unsupported hash');
    const chunks=[];
    return {update(data,enc){chunks.push(toBytes(data,enc));return this;},digest(enc){const wa=fn(bytesToWordArray(cjs,concatBytes(chunks)));if(!enc)return bufferLike(wordArrayToBytes(wa));if(enc==='hex')return wa.toString(cjs.enc.Hex);if(enc==='base64')return wa.toString(cjs.enc.Base64);return decodeBytes(wordArrayToBytes(wa),enc);}};
  }
  function makeHmac(alg,key){
    const cjs=getCryptoJs(); if(!cjs)throw Error('crypto-js unavailable');
    const name=String(alg).toLowerCase().replace('-','');
    const map={sha256:'HmacSHA256',sha1:'HmacSHA1',md5:'HmacMD5',sha512:'HmacSHA512'};
    const fn=cjs[map[name]]; if(typeof fn!=='function')throw Error('unsupported hmac');
    const keyWA=bytesToWordArray(cjs,toBytes(key)); const chunks=[];
    return {update(data,enc){chunks.push(toBytes(data,enc));return this;},digest(enc){const wa=fn(bytesToWordArray(cjs,concatBytes(chunks)),keyWA);if(!enc)return bufferLike(wordArrayToBytes(wa));if(enc==='hex')return wa.toString(cjs.enc.Hex);if(enc==='base64')return wa.toString(cjs.enc.Base64);return decodeBytes(wordArrayToBytes(wa),enc);}};
  }
  function makeCipher(decrypt,alg,key,iv){
    const m=/^aes-(\d+)-(ecb|cbc|cfb|ofb|ctr)$/i.exec(String(alg));
    if(!m)throw Error('unsupported cipher');
    const cjs=getCryptoJs(); if(!cjs)throw Error('crypto-js unavailable');
    const keyBytes=toBytes(key), ivBytes=iv==null?null:toBytes(iv), chunks=[];
    let autoPad=true;
    function modeName(){const x=m[2].toLowerCase();return cjs.mode[x==='ecb'?'ECB':x==='cbc'?'CBC':x==='cfb'?'CFB':x==='ofb'?'OFB':'CTR'];}
    function transform(){
      const input=concatBytes(chunks), keyWA=bytesToWordArray(cjs,keyBytes);
      const opts={mode:modeName(),padding:autoPad?cjs.pad.Pkcs7:cjs.pad.NoPadding};
      if(m[2].toLowerCase()!=='ecb'){if(!ivBytes||!ivBytes.length)throw Error('IV required');opts.iv=bytesToWordArray(cjs,ivBytes);}
      let result;
      if(decrypt){const params=cjs.lib.CipherParams.create({ciphertext:bytesToWordArray(cjs,input)});result=cjs.AES.decrypt(params,keyWA,opts);}
      else result=cjs.AES.encrypt(bytesToWordArray(cjs,input),keyWA,opts).ciphertext;
      return wordArrayToBytes(result);
    }
    return {update(data, inEnc, outEnc){chunks.push(toBytes(data,inEnc));return outEnc?decodeBytes(new Uint8Array(0),outEnc):new Uint8Array(0);},final(outEnc){const out=transform();return outEnc?decodeBytes(out,outEnc):bufferLike(out);},setAutoPadding(v){autoPad=!!v;return this;}};
  }
  function secureRandomBytes(n){
    n=Math.max(0,Number(n)||0); const out=new Uint8Array(n);
    try{
      const c=typeof globalThis!=='undefined'&&globalThis.crypto;
      if(c&&typeof c.getRandomValues==='function'){for(let i=0;i<n;i+=65536)c.getRandomValues(out.subarray(i,Math.min(n,i+65536)));return out;}
    }catch(e){}
    for(let i=0;i<n;i++)out[i]=Math.floor(Math.random()*256);
    return out;
  }
  function secureRandomUUID(){
    const b=secureRandomBytes(16); b[6]=(b[6]&15)|64; b[8]=(b[8]&63)|128;
    const h=Array.from(b).map(x=>x.toString(16).padStart(2,'0')).join('');
    return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);
  }
  let cryptoCache=null;
  function cryptoFacade(){
    if(cryptoCache)return cryptoCache;
    cryptoCache=Object.freeze({
      createHash:alg=>makeHash(alg),
      createHmac:(alg,key)=>makeHmac(alg,key),
      createCipheriv:(alg,key,iv)=>makeCipher(false,alg,key,iv),
      createDecipheriv:(alg,key,iv)=>makeCipher(true,alg,key,iv),
      randomBytes:n=>bufferLike(secureRandomBytes(n)),
      randomUUID:()=>secureRandomUUID()
    });
    return cryptoCache;
  }
  function axiosFacade(spec,count){
    count=count||{n:0};
    function mergeConfig(a,b){const out=Object.assign({},a||{});for(const k of Object.keys(b||{})){if(k==='headers'&&out.headers&&b.headers)out.headers=Object.assign({},out.headers,b.headers);else out[k]=b[k];}return out;}
    async function doRequest(config){
      config=typeof config==='string'?{url:config}:(config||{});
      for(const k of ['auth','adapter','httpsAgent','httpAgent','maxRedirects','transformRequest','transformResponse','socketPath'])if(config[k]!=null)return reject('axios option denied: '+k);
      if(config.proxy!=null&&config.proxy!==false)return reject('axios option denied: proxy');
      if(config.withCredentials)return reject('axios option denied: withCredentials');
      let full=String(config.url||'');
      if(config.baseURL&&!/^https:\/\//i.test(full))full=String(config.baseURL).replace(/\/+$/,'')+'/'+full.replace(/^\/+/,'');
      if(config.params&&typeof config.params==='object'){
        const parts=[];
        for(const k of Object.keys(config.params)){const v=config.params[k];if(v==null)continue;if(Array.isArray(v)){for(const x of v)parts.push(encodeURIComponent(k)+'='+encodeURIComponent(String(x)));}else parts.push(encodeURIComponent(k)+'='+encodeURIComponent(String(v)));}
        if(parts.length)full+=(full.includes('?')?'&':'?')+parts.join('&');
      }
      let headers=config.headers;if(headers&&typeof headers.toJSON==='function')headers=headers.toJSON();
      headers=headers&&typeof headers==='object'?Object.assign({},headers):{};
      const method=String(config.method||'GET').toUpperCase();let body=config.data;
      if(body!=null&&method!=='GET'&&method!=='HEAD'){
        const ct=String(headers['Content-Type']||headers['content-type']||'').toLowerCase();
        if(typeof body!=='string'&&!(body instanceof Uint8Array)){
          if(typeof body==='object'&&ct.includes('application/x-www-form-urlencoded'))body=typeof URLSearchParams!=='undefined'?new URLSearchParams(body).toString():Object.keys(body).map(k=>encodeURIComponent(k)+'='+encodeURIComponent(String(body[k]))).join('&');
          else if(typeof body==='object'){body=JSON.stringify(body);if(!ct)headers['Content-Type']='application/json';}
          else body=String(body);
        }
      } else body=undefined;
      const res=await request(spec,full,{method,headers,body,signal:config.signal},0,count);
      const text=await res.text();let data=text;
      if(config.responseType==='arraybuffer')data=await res.arrayBuffer();
      else if(config.responseType!=='text'){try{data=JSON.parse(text);}catch(e){data=text;}}
      const flatHeaders={};if(res.headers&&typeof res.headers.forEach==='function')res.headers.forEach((v,k)=>{flatHeaders[k]=v;});
      const out={data,status:res.status,statusText:res.statusText,headers:flatHeaders,config};
      const ok=typeof config.validateStatus==='function'?!!config.validateStatus(res.status):res.ok;
      if(!ok){const err=Error('Request failed with status code '+res.status);err.response=out;err.isAxiosError=true;throw err;}
      return out;
    }
    function make(defaults){
      defaults=defaults||{};
      const instance=function(config){return doRequest(mergeConfig(defaults,typeof config==='string'?{url:config}:config||{}));};
      for(const m of ['get','delete','head','options'])instance[m]=function(url,config){return doRequest(mergeConfig(mergeConfig(defaults,config||{}),{url,method:m.toUpperCase()}));};
      for(const m of ['post','put','patch'])instance[m]=function(url,data,config){return doRequest(mergeConfig(mergeConfig(defaults,config||{}),{url,method:m.toUpperCase(),data}));};
      instance.request=instance;
      instance.create=function(d){return make(mergeConfig(defaults,d||{}));};
      return instance;
    }
    return make({});
  }
  function moduleFor(spec,count){
    const allowed=new Set(['cheerio','cheerio-without-node-native','react-native-cheerio','crypto-js']);
    return name=>{
      name=String(name);
      if(name==='util')return Object.freeze({types:Object.freeze({})});
      if(name==='crypto'||name==='node:crypto')return cryptoFacade();
      if(name==='axios')return axiosFacade(spec,count);
      if(!allowed.has(name)||typeof hostRequire!=='function')return reject('module denied: '+name);
      return hostRequire(name);
    };
  }
  function isMediaOutput(spec,u){
    if(/\.(?:html?|php|aspx?|jsp|cgi)(?:[/?#&]|$)/i.test(u.path)||/\.(?:html?|php|aspx?|jsp)(?:[/?#&]|$)/i.test(u.href))return false;
    if(/\.(?:m3u8|mp4|mkv|webm|mpd|m4v|mov|ts|m4s)(?:$|[?#&])/i.test(u.href))return true;
    if(/(?:^|[?&])(?:url|src|file|stream)=[^&]*\.(?:m3u8|mp4|mkv|webm|mpd)/i.test(u.href))return true;
    if((spec.playbackHosts||[]).includes(u.host))return true;
    if(playbackHostMatchesSuffix(spec,u.host))return true;
    return hostMatchesSuffix(spec,u.host);
  }
  function isSubtitleOutput(u){return /\.(?:vtt|srt|ass|ssa)(?:$|[?#&])/i.test(u.href);}
  function sanitize(spec, data, kind){
    if(!data||typeof data!=='object'||typeof data.url!=='string')return null;
    let u;try{u=urlInfo(data.url);if(!permitted(spec,u,true))return null;}catch{return null;}
    if(limits.outputMode!=='public-https'){
      if(kind==='subtitle'){if(!isSubtitleOutput(u)&&!isMediaOutput(spec,u))return null;}
      else if(!isMediaOutput(spec,u))return null;
    }
    const clean={url:u.href,name:String(data.name||spec.name).slice(0,160),title:String(data.title||data.description||spec.name).slice(0,500)};
    if(typeof data.quality==='string')clean.quality=data.quality.slice(0,40);
    const headers=safeHeaders(data.headers,spec,u,true);if(Object.keys(headers).length)clean.headers=headers;
    // Never honor source-provided proxy, DRM key, magnet, external URL, cookies,
    // credentials, behaviorHints, or arbitrary metadata. Subtitles must use the
    // same URL policy and are limited; playback is handled by Nuvio separately.
    if(Array.isArray(data.subtitles)){const subs=[];for(const item of data.subtitles.slice(0,20)){try{const x=urlInfo(item.url);if(permitted(spec,x,true)&&(limits.outputMode==='public-https'||isSubtitleOutput(x)||isMediaOutput(spec,x)))subs.push({url:x.href,lang:String(item.lang||item.language||'und').slice(0,16),id:String(item.id||subs.length).slice(0,80)});}catch{}}if(subs.length)clean.subtitles=subs;}
    return clean;
  }
  // Heuristic only: for a movie request, a stream whose URL path or title carries a
  // TV-episode marker (S01E01) is a wrong-title match from the source. One regex per stream.
  const EPISODE_MARK=/(?:^|[^a-z0-9])s\d{1,2}[ ._-]?e\d{1,3}(?:[^a-z0-9]|$)/i;
  function wrongKind(type,data){
    if(type!=='movie'||!data||typeof data!=='object')return false;
    let p='';try{p=decodeURIComponent(String(data.url||'').split(/[?#]/)[0]);}catch{p=String(data.url||'').split(/[?#]/)[0];}
    return EPISODE_MARK.test(p)||EPISODE_MARK.test(String(data.title||'')+' '+String(data.name||''));
  }
  // Vertical resolution from explicit tokens: the quality field wins, then title, then name.
  // A bare "HD" counts as 720; "HDR" is not "HD". Unknown is 0.
  function resolutionOf(text){
    const s=String(text||'').slice(0,400);
    let m=s.match(/(?:^|[^0-9])(4320|2160|1440|1080|720|576|480|360|240)\s*[pi](?![a-z])/i);
    if(m)return Number(m[1]);
    if(/\b8k\b/i.test(s))return 4320;
    if(/\b(?:4k|uhd)\b/i.test(s))return 2160;
    if(/\b(?:2k|qhd)\b/i.test(s))return 1440;
    if(/\bfhd\b|full\s?hd/i.test(s))return 1080;
    if(/(?:^|[^a-z0-9])hd(?![a-z0-9])/i.test(s))return 720;
    if(/\bsd\b/i.test(s))return 480;
    return 0;
  }
  function quality(x){
    const r=resolutionOf(x.quality)||resolutionOf(x.title)||resolutionOf(x.name);
    const s=String(x.title||'')+' '+String(x.name||'');
    // Small tie-break inside one resolution: Dolby Vision, HDR, remux/BluRay. Never outranks a higher resolution.
    const bonus=(/dolby\s?vision|(?:^|[^a-z0-9])dv(?![a-z0-9])/i.test(s)?3:0)+(/hdr/i.test(s)?2:0)+(/remux|blu-?ray/i.test(s)?1:0);
    return r*10+bonus;
  }
  async function run(entries,id,type,season,episode){
    id=String(id); if(!/^(?:\d{1,12}|tt\d{5,12})$/.test(id)||!['movie','tv','series','anime'].includes(type))return [];
    const results=[];const chosen=entries.filter(e=>!e.spec.disabled && (!e.spec.types||e.spec.types.includes(type)||type==='series'&&e.spec.types.includes('tv')||type==='anime'&&e.spec.types.includes('tv')));
    const waves=chosen.slice().sort((a,b)=>a.spec.priority-b.spec.priority);
    let index=0;
    async function worker(){
      while(index<waves.length&&!stop()&&stats.requests<limits.maxRequests){
        const myIndex=index,entry=waves[index++],spec=entry.spec,count={n:0},beg=now();
        let result=[];let err=false;let stage='factory';
        try{
          const g={SCRAPER_SETTINGS:Object.freeze({})};
          g.Buffer=bufferShim;
          g.TextEncoder=typeof TextEncoder!=='undefined'?TextEncoder:function SafeTextEncoder(){this.encode=s=>toBytes(String(s));};
          g.TextDecoder=typeof TextDecoder!=='undefined'?TextDecoder:function SafeTextDecoder(enc){this.decode=b=>decodeBytes(b instanceof Uint8Array?b:new Uint8Array(b||0),enc||'utf8');};
          if(typeof setTimeout==='function')g.setTimeout=setTimeout;
          if(typeof clearTimeout==='function')g.clearTimeout=clearTimeout;
          g.AbortController=typeof AbortController!=='undefined'?AbortController:(function(){function C(){this.signal={aborted:false,addEventListener(){},removeEventListener(){},onabort:null};}C.prototype.abort=function(){if(this.signal.aborted)return;this.signal.aborted=true;if(typeof this.signal.onabort==='function')this.signal.onabort();};return C;})();
          if(typeof Reflect!=='undefined')g.Reflect=Reflect;
          const fetch=(url,init)=>request(spec,url,init,0,count);
          const mod={exports:{}};
          const api=entry.factory(fetch,moduleFor(spec),mod,mod.exports,g);
          stage='getStreams';const get=api&&api.getStreams;
          if(typeof get==='function')result=await get(id,type==='series'?'tv':type,season,episode);
        }catch(e){err=true;stage=stage+':'+String(e&&e.name||'Error').slice(0,24);}
        const safe=[]; for(const x of Array.isArray(result)?result.slice(0,limits.maxStreams):[]){if(wrongKind(type,x))continue;const clean=sanitize(spec,x);if(clean)safe.push(clean);}
        stats.providers[spec.id]={attempted:count.n,returned:Array.isArray(result)?result.length:0,accepted:safe.length,elapsedMs:now()-beg,error:err,stage};
        safe.forEach((x,i)=>results.push({stream:x,priority:spec.priority,entryIndex:myIndex,streamIndex:i}));
      }
    }
    await Promise.all(Array.from({length:Math.min(limits.concurrency,waves.length)},()=>worker()));
    const seen=new Set();
    // Highest quality first across every provider in this script. Ties use provider priority,
    // then source order, then position inside the source: deterministic, independent of network timing.
    results.forEach(x=>{x.rank=quality(x.stream);});
    results.sort((a,b)=>b.rank-a.rank||a.priority-b.priority||a.entryIndex-b.entryIndex||a.streamIndex-b.streamIndex);
    return results.map(x=>x.stream).filter(x=>{const key=x.url+'|'+JSON.stringify(x.headers||{});if(seen.has(key))return false;seen.add(key);return true;}).slice(0,limits.maxStreams);
  }
  return {run,request,urlInfo,resolve,sanitize,stats};
}
if(typeof module!=='undefined'&&module.exports)module.exports={createGuard};
