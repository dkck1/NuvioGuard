#!/usr/bin/env python3
"""Offline deterministic builder. Never fetch or execute upstream code at build time."""
from pathlib import Path
import re,json,hashlib,urllib.parse,sys
ROOT=Path(__file__).resolve().parents[1]
UP=ROOT/'upstream'
REPOS=[
 ('yoru','nuvio-providers-main','https://github.com/yoruix/nuvio-providers','ed38d1aee0024f56479369c9423fefb278e0b62a','GPL-3.0'),
 ('streamline','Streamline-main','https://github.com/itsmeadarsh2008/Streamline','27c2cb2c864a056003241c48a26ede5a7cff037a','AGPL-3.0'),
 ('gowaru','gowaru-nuvio-providers-main','https://github.com/Gowaru/gowaru-nuvio-providers','923e587748910a9f8e077783338ea4da7b2c4686','GPL-3.0'),
 ('cb','cb-providers-main','https://github.com/SA7ANI/cb-providers','0d196491036f51c5246185c37fc1a0c76bb1c9e1','GPL-3.0'),
 ('phisherfork','phisher-nuvio-providers-main','https://github.com/TechEnthusiast47/phisher-nuvio-providers','38d2173c339307253c0c193d27ad4972326f84fb','GPL-3.0'),
 ('onrc','onrc-providers-main','https://github.com/onrcvndev/nuvio-providers','6d5e129ad4fcfeefeb328b728a3989cfe0e919f5','GPL-3.0'),
 ('ray','nuvio-plugins-main','https://github.com/hihihihihiiray/nuvio-plugins','94e77bd476a0cb08f6fef38df6561a3f549b7328','GPL-3.0'),
 ('bebokurd','bebokurd-nuvio-plugins-main','https://github.com/bebokurd/nuvio-plugins','5a2f8a1c0b9b890ef00dba548cee4335a99baa2c','GPL-3.0'),
 ('onrctr','onrcvndev-nuvio-plugin-tr-main','https://github.com/onrcvndev/nuvio-plugin-tr','3cccc1d570c1d97169fbd90ad4d4e2a01579366d','GPL-3.0'),
 ('chriskey','Chriskey23-nuvio-german-selected-main','https://github.com/Chriskey23/nuvio-german-selected','d664339f8003b56aca9fafabf5118f1250b155c2','GPL-3.0'),
 ('mkv9903','mkv9903-NuvioProviders-main','https://github.com/mkv9903/NuvioProviders','ad31f59123ef1cf4ad74757b03f729828342262e','GPL-3.0'),
]
if (UP/'aio-local/manifest.json').exists() and (ROOT/'src/aio-local-policy.json').exists():
 REPOS.append(('aio-local','aio-local','https://github.com/NuvioPlugin/All-in-One-Nuvio','user-authorized-local','LOCAL ONLY; NOT REDISTRIBUTABLE'))
sys.path.insert(0,str(Path(__file__).resolve().parent))
import domain_policy
_EVIDENCE=domain_policy.load_evidence()
BLOCKED=domain_policy.blocked_domains(_EVIDENCE)
_APPROVED_EVIDENCE={r['domain'].lower() for r in _EVIDENCE['domains'] if r['status']=='approved'}
APPROVED_HOSTS=json.loads((ROOT/'src/approved-hosts.json').read_text()) if (ROOT/'src/approved-hosts.json').exists() else {}
for _k,_v in APPROVED_HOSTS.items():
 if _k.startswith('_'):continue
 for _h in _v:
  if _h.lower() not in _APPROVED_EVIDENCE:raise SystemExit('approved-hosts entry lacks approved evidence: '+_h)
POLICY_DROPPED=0
GUARD=(ROOT/'src/guard.js').read_text()
BUILD_CONFIG=load_config = json.loads((ROOT/'src/build-config.json').read_text()) if (ROOT/'src/build-config.json').exists() else {}
def load(p):return json.loads(p.read_text())
def write(p,x):p.write_bytes((json.dumps(x,indent=2,ensure_ascii=False)+'\n').encode('utf-8'))
def valid(h):return bool(re.fullmatch(r'[a-z0-9.-]+\.[a-z][a-z0-9-]*',h)) and not re.search(r'(?:^|\.)(?:localhost|local|lan|internal|home|test|invalid|onion|localdomain|nip\.io|sslip\.io|xip\.io)$',h)
def candidates(s):
 urls=re.findall(r'https://[a-zA-Z0-9.-]+(?:/[^\s"\x27`<>\\,;)\]}]*)?',s)
 hosts=set(); paths=set()
 for u in urls:
  try:
   z=urllib.parse.urlsplit(u);h=z.hostname or ''
   if valid(h) and h not in ('example.com','www.example.com','example.org','example.net'):
    hosts.add(h)
    if h=='raw.githubusercontent.com' and re.fullmatch(r'/[a-zA-Z0-9_./-]+\.json',z.path):paths.add(z.path)
  except ValueError:pass
 return hosts,paths
# Prior static/dynamic audit allowlist candidates. This file is a pinned reviewed
# snapshot, not an online policy source. New hosts require explicit review.
audit=load(ROOT/'src/audit-hosts.json') if (ROOT/'src/audit-hosts.json').exists() else {}
overrides=load(ROOT/'src/overrides.json') if (ROOT/'src/overrides.json').exists() else {}
if (ROOT/'src/aio-local-policy.json').exists():overrides.update(load(ROOT/'src/aio-local-policy.json'))
quarantine=load(ROOT/'src/quarantine.json') if (ROOT/'src/quarantine.json').exists() else {}
catalog=[]; skipped=[]; selected=set()
prefer=['castle','4khdhub','kurage'] # Core = yoru providers with confirmed-live links in the 2026-12-22 sweep (dead cinemacity, vixsrc, dvdplay, anizone, cinevibe, streamflix removed)
def clean_id(x):return re.sub(r'[^a-z0-9-]','-',x.lower().removeprefix('nuvio-'))
for repo,directory,homepage,commit,license in REPOS:
 root=UP/directory
 if not root.exists():continue
 for p in load(root/'manifest.json')['scrapers']:
  pid=clean_id(p['id'])
  if pid in selected:skipped.append({'id':pid,'repo':repo,'reason':'duplicate; earlier licensed adapter preferred'});continue
  if pid in ('torrents','torrentio'):skipped.append({'id':pid,'repo':repo,'reason':'P2P/magnet disabled by design'});continue
  file=(root/p['filename']).resolve()
  if root.resolve() not in file.parents or not file.is_file():skipped.append({'id':pid,'repo':repo,'reason':'missing or unsafe source path'});continue
  original=file.read_text(errors='strict')
  if re.search(r'\b_0x[a-fA-F\d]{4,}\b',original):skipped.append({'id':pid,'repo':repo,'reason':'opaque obfuscation requires manual review'});continue
  # Replace common lodash global fallback only, so the library sees our restricted
  # object rather than the native global. Any remaining direct dynamic code is blocked.
  s=re.sub(r'\bFunction\(\s*([\x27"])return this\1\s*\)\s*\(\s*\)','globalThis',original)
  if re.search(r'\b(?:__native_fetch|__get_tmdb_api_key|__get_scraper_settings)\b|\b(?:new\s+)?Function\s*\(',s):
   skipped.append({'id':pid,'repo':repo,'reason':'direct native bridge or dynamic function reference'});continue
  # Known strings from packer detection are not eval invocations. Actual executable
  # eval call AST validation also runs in tests/preflight.js.
  hosts,paths=candidates(s)
  q=audit.get(repo+':'+pid,{})
  hosts.update(h for h in q.get('hosts',[]) if valid(h))
  paths.update(q.get('paths',[]))
  override=overrides.get(repo+':'+pid,{})
  if override.get('manualOnly'):
   hosts=set(override.get('hosts',[]));paths=set(override.get('configPaths',[]))
  else:
   hosts.update(override.get('hosts',[]));paths.update(override.get('configPaths',[]))
  hosts.update(h for h in APPROVED_HOSTS.get(repo+':'+pid,[]) if valid(h))
  playback_hosts={h for h in override.get('playbackHosts',[]) if valid(h)}
  playback_suffixes={h for h in override.get('playbackHostSuffixes',[]) if valid(h)}
  host_suffixes={h for h in override.get('hostSuffixes',[]) if valid(h)}
  # POST capability limited to source-specific audited hosts; newly researched
  # providers only get approved public metadata APIs and explicit source APIs.
  post=set(q.get('postHosts',[]))&hosts
  post.update(override.get('postHosts',[]))
  if repo not in ('yoru','aio-local'):
   post.update(h for h in hosts if h in ['graphql.anilist.co','enc-dec.app'])
  # Low-risk baseline does not enable fallback clusters or remote decrypt APIs.
  deny=set(override.get('denyHosts',[]))
  if repo=='yoru' and pid=='netmirror':
   deny.update(h for h in hosts if re.search('mob[i|ile]*detect',h) and h not in ['mobiledetects.com','mobiledetect.app'])
  if 'raw.githubusercontent.com' in hosts and not paths:hosts.remove('raw.githubusercontent.com')
  # Never allow hostnames resolving arbitrary IP literals via a public suffix.
  hosts={h for h in hosts if valid(h) and h not in deny}
  playback_hosts={h for h in playback_hosts if h not in deny}
  playback_suffixes={h for h in playback_suffixes if h not in deny}
  host_suffixes={h for h in host_suffixes if h not in deny}
  # Evidence policy (data/domain-evidence.json): hold/deny/trial domains are never granted.
  def _ok(h,suffix=False):return not any(domain_policy.matches(h,b) or (suffix and domain_policy.matches(b,h)) for b in BLOCKED)
  _before=len(hosts)+len(playback_hosts)+len(playback_suffixes)+len(host_suffixes)
  hosts={h for h in hosts if _ok(h)}
  playback_hosts={h for h in playback_hosts if _ok(h)}
  playback_suffixes={h for h in playback_suffixes if _ok(h,True)}
  host_suffixes={h for h in host_suffixes if _ok(h,True)}
  post={h for h in post if _ok(h)}
  POLICY_DROPPED+=_before-len(hosts)-len(playback_hosts)-len(playback_suffixes)-len(host_suffixes)
  name=p.get('name',pid)
  spec={'id':pid,'name':name,'repo':repo,'types':p.get('supportedTypes',['movie','tv']),'hosts':sorted(hosts),'configPaths':sorted(paths),'postHosts':sorted(post&hosts),'deniedHosts':sorted(deny),'priority':prefer.index(pid) if pid in prefer else 10,'disabled':False}
  if playback_hosts:spec['playbackHosts']=sorted(playback_hosts)
  if playback_suffixes:spec['playbackHostSuffixes']=sorted(playback_suffixes)
  if host_suffixes:spec['hostSuffixes']=sorted(host_suffixes)
  lim=override.get('limits')
  if isinstance(lim,dict):
   clean_lim={k:int(v) for k,v in lim.items() if k in ('perSource','maxResponse') and isinstance(v,(int,float)) and v>0}
   if clean_lim:spec['limits']=clean_lim
  if not hosts:skipped.append({'id':pid,'repo':repo,'reason':'no explicit HTTPS hosts identified'});continue
  # Preserve source-aligned language/format info, omit upstream logos (tracking requests).
  item={'testStatus':quarantine.get(pid,'synthetic requests observed' if (ROOT/'docs/smoke-results.json').exists() and repo!='aio-local' else 'not yet verified'),'spec':spec,'source':file.relative_to(ROOT).as_posix(),'upstream':homepage,'commit':commit,'license':license,'sha256':hashlib.sha256(original.encode()).hexdigest(),'patchedSha256':hashlib.sha256(s.encode()).hexdigest(),'formats':p.get('formats',[]),'languages':p.get('contentLanguage',[]),'sourceCode':s}
  catalog.append(item);selected.add(pid)

# Individual scripts are also grouped into independent, small packs to bound
# QuickJS memory. Do not enable the individual manifest and packs simultaneously.
# Strict output mode blocks new CDN hosts. Coverage mode is a conscious opt-in:
# permits public-looking HTTPS playback URLs, but retains discovery host allowlist.
prefix="""/* Generated by tools/build.py. See upstream sources and licenses. */
(function() {
'use strict';
const nativeFetch = fetch;
const nativeRequire = typeof require==='function' ? require : null;
const hostModule=module;
"""
# Guard's CommonJS export must stay inside its own closure, not clobber host exports.
guard="const createGuard = (function(){var module={exports:{}};\n"+GUARD+"\nreturn module.exports.createGuard;})();\n"
factory_start="""function(fetch, require, module, exports, restricted) {
'use strict';
restricted.fetch=fetch; restricted.Object=Object; restricted.Array=Array; restricted.Math=Math; restricted.JSON=JSON; restricted.Promise=Promise; restricted.Date=Date; restricted.String=String; restricted.Number=Number; restricted.Function=function DisabledFunction(){throw Error('dynamic functions denied');}; restricted.Function.prototype=Object.freeze({toString:Object.getPrototypeOf(function(){}).toString}); restricted.RegExp=RegExp; restricted.Error=Error; restricted.TypeError=TypeError; restricted.SyntaxError=SyntaxError; restricted.Map=Map; restricted.Set=Set; restricted.WeakMap=WeakMap; restricted.WeakSet=WeakSet; restricted.Symbol=Symbol; restricted.Uint8Array=Uint8Array; restricted.Int8Array=typeof Int8Array!=='undefined'?Int8Array:undefined; restricted.Uint8ClampedArray=typeof Uint8ClampedArray!=='undefined'?Uint8ClampedArray:undefined; restricted.Int16Array=typeof Int16Array!=='undefined'?Int16Array:undefined; restricted.Uint16Array=typeof Uint16Array!=='undefined'?Uint16Array:undefined; restricted.Int32Array=typeof Int32Array!=='undefined'?Int32Array:undefined; restricted.Uint32Array=typeof Uint32Array!=='undefined'?Uint32Array:undefined; restricted.Float32Array=typeof Float32Array!=='undefined'?Float32Array:undefined; restricted.Float64Array=typeof Float64Array!=='undefined'?Float64Array:undefined; restricted.ArrayBuffer=ArrayBuffer; restricted.DataView=DataView; restricted.parseInt=parseInt; restricted.parseFloat=parseFloat; restricted.isNaN=isNaN; restricted.isFinite=isFinite; restricted.encodeURIComponent=encodeURIComponent; restricted.decodeURIComponent=decodeURIComponent; restricted.URL=typeof URL!=='undefined'?URL:undefined; restricted.URLSearchParams=typeof URLSearchParams!=='undefined'?URLSearchParams:undefined; restricted.atob=typeof atob!=='undefined'?atob:undefined; restricted.btoa=typeof btoa!=='undefined'?btoa:undefined;
const globalThis=restricted, global=restricted, window=restricted, self=restricted;
const Buffer=restricted.Buffer, TextEncoder=restricted.TextEncoder, TextDecoder=restricted.TextDecoder, setTimeout=restricted.setTimeout, clearTimeout=restricted.clearTimeout, AbortController=restricted.AbortController, Reflect=restricted.Reflect;
const process=Object.freeze({env:Object.freeze({}),platform:'unknown'});
const navigator=Object.freeze({userAgent:'NuvioGuard/1.0'});
const console=Object.freeze({log(){},warn(){},error(){},info(){},debug(){}});
const Function=undefined, XMLHttpRequest=undefined, WebSocket=undefined, EventSource=undefined, localStorage=undefined, sessionStorage=undefined, indexedDB=undefined, document=undefined, Android=undefined;
const __native_fetch=undefined, __get_tmdb_api_key=undefined, __get_scraper_settings=undefined, __get_call_args=undefined;
const __cheerio_load=undefined, __cheerio_select=undefined, __cheerio_find=undefined, __parse_url=undefined, __cheerio_attr=undefined, __cheerio_html=undefined, __cheerio_inner_html=undefined, __cheerio_next=undefined, __cheerio_prev=undefined, __cheerio_text=undefined, __get_scraper_id=undefined, __capture_result=undefined;
return (function() {
'use strict';
"""
factory_end="""
return module.exports && typeof module.exports.getStreams==='function' ? module.exports :
  (typeof getStreams==='function' ? {getStreams:getStreams} :
  (typeof restricted.getStreams==='function' ? {getStreams:restricted.getStreams} : {}));
}).call(undefined);
}"""
def emit(name,entries,mode,concurrency=None,max_requests=None):
 packed=[]
 for p in entries:packed.append('{spec:'+json.dumps(p['spec'],ensure_ascii=False)+',factory:'+factory_start+'\n'+p['sourceCode']+'\n'+factory_end+'}')
 # Recreate policy state per invocation: no cross-title tracking or shared
 # credentials. In-run limits/cache/health shared across all sources in pack.
 body=prefix+guard+'const entries=['+',\n'.join(packed)+'];\n'
 if concurrency is None:concurrency=2 if len(entries)>4 else 3
 if mode=='media-https':limits={'outputMode':mode,'concurrency':concurrency,'maxRequests':max_requests or 64,'perSource':24,'budgetMs':45000,'qualityPreference':BUILD_CONFIG.get('qualityPreference','highest')}
 else:limits={'outputMode':mode,'concurrency':concurrency,'maxRequests':min(96,max(12,len(entries)*12)),'perSource':12,'budgetMs':45000,'qualityPreference':BUILD_CONFIG.get('qualityPreference','highest')}
 body+='let lastDiagnostics={}; hostModule.exports={getDiagnostics:function(){return lastDiagnostics;},getStreams:function(tmdbId,mediaType,season,episode){const guard=createGuard(nativeFetch,nativeRequire,{limits:'+json.dumps(limits)+'});return guard.run(entries,tmdbId,mediaType,season,episode).then(function(streams){lastDiagnostics=guard.stats;return streams;});}};\n})();\n'
 path=ROOT/'providers'/name;path.write_bytes(body.encode('utf-8'))
 return path.relative_to(ROOT).as_posix()
def entry(id,name,desc,filename,enabled,entries):
 return {'id':id,'name':name,'description':desc,'version':'1.0.0','author':'NuvioGuard (upstream authors credited)','supportedTypes':sorted(set(t for x in entries for t in x['spec']['types'])),'filename':filename,'enabled':enabled,'hasSettings':False,'formats':sorted(set(t for x in entries for t in x['formats'])) or ['mp4','mkv','m3u8'],'contentLanguage':sorted(set(t for x in entries for t in x['languages'])) or ['en']}
def manifest(name,entries,path):
 write(ROOT/path,{'name':name,'version':'1.0.0','description':'Local least-privilege wrappers. No user credentials; authorized media only.','scrapers':entries})
# Clear generated files only.
for f in (ROOT/'providers').glob('*.js'):f.unlink()
core=[x for x in catalog if x['spec']['id'] in prefer and x['spec']['repo']=='yoru' and x['spec']['id'] not in quarantine]
other=[x for x in catalog if x not in core and x['spec']['id'] not in quarantine and x['spec']['repo']!='aio-local']
packs=[('core',core)]
for repo,*_ in REPOS:
 items=[x for x in other if x['spec']['repo']==repo]
 # small packs (4 for large minified bundles; 6 otherwise)
 size=4 if repo=='gowaru' else 6
 for i in range(0,len(items),size):packs.append((repo+'-'+str(i//size+1),items[i:i+size]))
for mode,manifest_name in [('strict','manifest.json'),('public-https','manifest-coverage.json')]:
 items=[]
 for tag,group in packs:
  if not group:continue
  file=emit(mode+'-'+tag+'.js',group,mode,concurrency=2 if tag=='core' else None)
  if mode=='strict' and tag=='core':
   # Owner decision 2026-12-22: the enabled default Core uses media-https output (strict output allowlists returned 0 links in testing).
   # The exact-host strict Core stays in the manifest as a disabled, opt-in entry.
   dfile=emit('default-core.js',group,'media-https',concurrency=2)
   names=', '.join(x['spec']['name'] for x in group)
   items.append(entry('ng-default-core','NuvioGuard Core ('+str(len(group))+') default, media-https output','Default. Same guard, media-shaped HTTPS playback links allowed; '+names,dfile,True,group))
   items.append(entry('ng-strict-core','NuvioGuard Core Strict ('+str(len(group))+') exact output hosts only','Opt-in, disabled. Exact output host allowlist; often returns no links. '+names,file,False,group))
   continue
  items.append(entry('ng-'+mode+'-'+tag,'NuvioGuard '+tag.title()+' ('+str(len(group))+')','Bounded discovery; '+', '.join(x['spec']['name'] for x in group),file,tag=='core',group))
 manifest('NuvioGuard '+('Strict' if mode=='strict' else 'Coverage (opt-in CDN URLs)'),items,manifest_name)
individual=[];experimental=[];localOnly=[]
for x in catalog:
 pid=x['spec']['id'];local=x['spec']['repo']=='aio-local';file=emit(('local-only-' if local else 'individual-')+pid+'.js',[x],'media-https')
 target=localOnly if local else (experimental if pid in quarantine else individual)
 target.append(entry('ng-individual-'+pid,'Guarded '+x['spec']['name'],'Least privilege; enable individually; media-https playback output. '+x['spec']['repo']+'; '+x['testStatus'],file,False,[x]))
# One opt-in script that runs the best-evidenced providers together so their links are sorted by quality
# across providers. Enable it alone: never together with the same providers' individual entries.
mixed_ids=BUILD_CONFIG.get('mixedPack',[])
mixed=[x for x in catalog if x['spec']['id'] in mixed_ids and x['spec']['id'] not in quarantine and x['spec']['repo']!='aio-local']
if mixed:
 mixed.sort(key=lambda x:mixed_ids.index(x['spec']['id']))
 mfile=emit('mixed-best.js',mixed,'media-https',concurrency=3,max_requests=min(160,len(mixed)*28))
 individual.append(entry('ng-mixed-best','NuvioGuard Mixed Best (sorted by quality)','Runs '+', '.join(x['spec']['name'] for x in mixed)+' together; all links sorted best quality first across providers; media-https output. Enable alone, not together with those providers individual entries.',mfile,False,mixed))
manifest('NuvioGuard Individual (all off)',individual,'manifest-individual.json')
manifest('NuvioGuard Experimental (all off)',experimental,'manifest-experimental.json')
# NuvioTV expects repository URLs ending in /manifest.json. Keep the existing
# root files and expose the same lists at canonical URLs.
for directory, name, entries in [
 ('individual','NuvioGuard Individual (all off)',individual),
 ('experimental','NuvioGuard Experimental (all off)',experimental),
]:
 (ROOT/directory).mkdir(exist_ok=True)
 manifest(name,[dict(item,filename='../'+item['filename']) for item in entries],directory+'/manifest.json')
if localOnly:manifest('NuvioGuard Local Only (all off)',localOnly,'manifest-local-only.json')
write(ROOT/'docs/source-catalog.json',[{k:v for k,v in x.items() if k!='sourceCode'} for x in catalog])
write(ROOT/'docs/excluded.json',skipped)
print('included',len(catalog),'by repository',{r:sum(x['spec']['repo']==r for x in catalog) for r,*_ in REPOS},'packs',len(packs),'excluded',len(skipped))
