const fs=require('fs'),vm=require('vm'),path=require('path');
const file=process.argv[2],libFile=process.argv[3];
const ctx=vm.createContext(Object.create(null),{codeGeneration:{strings:false,wasm:false},microtaskMode:'afterEvaluate'});
const init=`
var module={exports:{}}, exports=module.exports;
var global=globalThis; var window=globalThis; var self=globalThis;
var __traffic=[], __errors=[], __result=[];
var console={log(){},warn(){},error(){},info(){},debug(){}};
var atob=s=>{let a='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/',o='',b=0,n=0;for(let c of s){if(c==='=')break;let v=a.indexOf(c);if(v<0)continue;b=(b<<6)|v;n+=6;if(n>=8){n-=8;o+=String.fromCharCode((b>>n)&255)}}return o};
var btoa=s=>{let a='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/',o='',b=0,n=0;for(let c of s){b=(b<<8)|c.charCodeAt(0);n+=8;while(n>=6){n-=6;o+=a[(b>>n)&63]}}if(n)o+=a[(b<<(6-n))&63];while(o.length%4)o+='=';return o};
var crypto={getRandomValues(a){for(let i=0;i<a.length;i++)a[i]=(i*19+17)&255;return a}};
var URL=class{constructor(u,b){u=String(u);if(b&&!/^https?:/.test(u)){let m=String(b).match(/^(https?:\\/\\/[^/]+)/);u=(m?m[1]:'')+(u.startsWith('/')?'':'/')+u}this.href=u;let m=this.href.match(/^(https?:)\\/\\/([^/]+)([^?#]*)/);this.protocol=m?m[1]:'';this.host=this.hostname=m?m[2]:'';this.origin=this.protocol+'//'+this.host;this.pathname=m?m[3]:'';this.search='';}toString(){return this.href}};
var URLSearchParams=class{constructor(o){this.o=typeof o==='object'?o:{}}append(k,v){this.o[k]=v}set(k,v){this.o[k]=v}toString(){return Object.entries(this.o).map(([k,v])=>encodeURIComponent(k)+'='+encodeURIComponent(v)).join('&')}};
var fetch=async(url,opt={})=>{url=String(url); __traffic.push({host:new URL(url).hostname,method:opt.method,redirect:opt.redirect,headers:Object.keys(opt.headers||{})}); const data={id:962,title:'The Gold Rush',name:'The Gold Rush',original_title:'The Gold Rush',original_name:'The Gold Rush',release_date:'1925-06-26',first_air_date:'1925-06-26',imdb_id:'tt0015864',external_ids:{imdb_id:'tt0015864'},results:[],data:[],sources:[],genres:[],status:'Released'};let fixture=/api\\.themoviedb\\.org/.test(url)?data:{};return {ok:true,status:200,url,headers:{get:k=>k==='content-type'?'application/json':null},text:async()=>JSON.stringify(fixture),json:async()=>fixture,arrayBuffer:async()=>new ArrayBuffer(0)}};
`;
try{
 vm.runInContext(init,ctx,{timeout:1000});
 if(libFile)vm.runInContext(fs.readFileSync(libFile,'utf8'),ctx,{timeout:2000});
 vm.runInContext(`function require(name){if(name==='cheerio'||name==='cheerio-without-node-native'||name==='react-native-cheerio')return typeof __libCheerio!=='undefined'?__libCheerio:{load:()=>()=>({length:0})};if(name==='crypto-js')return typeof __libCrypto!=='undefined'?__libCrypto:{};throw Error('module denied')}`,ctx,{timeout:500});
 vm.runInContext(fs.readFileSync(file,'utf8'),ctx,{timeout:3000});
 vm.runInContext(`(async()=>{for(let t of ['movie','tv']){try{let r=await module.exports.getStreams('962',t,1,1);__result.push({type:t,array:Array.isArray(r),count:r.length,diagnostics:module.exports.getDiagnostics&&module.exports.getDiagnostics()})}catch(e){__errors.push(String(e))}}})()`,ctx,{timeout:5000});
 let result=JSON.parse(vm.runInContext('JSON.stringify({traffic:__traffic,errors:__errors,results:__result})',ctx,{timeout:1000}));
 result.file=path.basename(file);console.log(JSON.stringify(result));
 if(result.errors.length||result.results.length!==2||result.results.some(x=>!x.array)||result.traffic.some(x=>x.redirect!=='manual'||x.headers.some(h=>/authorization|cookie|device-id|forwarded/i.test(h))))process.exitCode=1;
}catch(e){console.log(JSON.stringify({file:path.basename(file),fatal:String(e)}));process.exitCode=1;}
