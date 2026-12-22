#!/usr/bin/env python3
"""Local-only optional import of individually authorized, readable providers.
Requires an explicit manually reviewed host policy; never downloads code.
Do not distribute the result unless you have redistribution permission.
"""
import argparse,json,shutil,re,pathlib,sys
p=argparse.ArgumentParser()
p.add_argument('checkout',type=pathlib.Path,help='Local authorized All-in-One source checkout')
p.add_argument('policy',type=pathlib.Path,help='JSON object keyed by provider id: hosts, postHosts, configPaths')
p.add_argument('--confirm-rights',action='store_true',help='I have the necessary rights to use and modify these files locally')
a=p.parse_args()
if not a.confirm_rights:p.error('confirm rights first; public GitHub visibility is not a reuse license')
root=pathlib.Path(__file__).resolve().parents[1]; checkout=a.checkout.resolve(); policy=json.loads(a.policy.read_text()); manifest=json.loads((checkout/'manifest.json').read_text())
target=root/'upstream/aio-local'
if target.exists():p.error('aio-local already exists; review and remove it manually before replacing')
target.mkdir();(target/'providers').mkdir(); selected=[]; overlay={}
for item in manifest['scrapers']:
 id=item['id'].lower()
 if id not in policy:continue
 if not re.fullmatch('[a-z0-9-]+',id):continue
 f=(checkout/item['filename']).resolve()
 if checkout not in f.parents or not f.is_file():continue
 s=f.read_text()
 if re.search(r'\b_0x[a-fA-F\d]{4,}\b|\b(?:__native_fetch|__get_tmdb_api_key|__get_scraper_settings)\b|\b(?:new\s+)?Function\s*\(',s):
  print('REJECT opaque/direct-native code:',id);continue
 cfg=policy[id]; hosts=cfg.get('hosts',[])
 if not hosts or not all(isinstance(h,str) and re.fullmatch('[a-z0-9.-]+',h) for h in hosts):print('REJECT missing exact host policy:',id);continue
 dest=target/'providers'/(id+'.js');shutil.copyfile(f,dest)
 item=dict(item);item['filename']='providers/'+id+'.js';selected.append(item)
 overlay['aio-local:'+id]={'hosts':hosts,'postHosts':cfg.get('postHosts',[]),'configPaths':cfg.get('configPaths',[]),'manualOnly':True}
(target/'manifest.json').write_text(json.dumps({'scrapers':selected},indent=2))
(root/'src/aio-local-policy.json').write_text(json.dumps(overlay,indent=2))
print('Imported for local review:',len(selected),'Run build.py, tests/preflight.js and tests/guard.test.js. Do not publish without separate permission.')
