const fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.resolve(__dirname,'..');
let acorn;try{acorn=require('acorn')}catch{acorn=require('internal/deps/acorn/acorn/dist/acorn')}
const catalog=JSON.parse(fs.readFileSync(path.join(root,'docs/source-catalog.json')));
const reports=[];
function walk(n,fn){if(!n||typeof n!=='object')return;if(n.type)fn(n);for(const [k,v] of Object.entries(n)){if(k==='start'||k==='end')continue;if(Array.isArray(v))v.forEach(x=>walk(x,fn));else if(v&&typeof v==='object')walk(v,fn);}}
for(const item of catalog){
 const file=path.join(root,item.source);let s=fs.readFileSync(file,'utf8').replace(/\bFunction\(\s*(['"])return this\1\s*\)\s*\(\s*\)/g,'globalThis');
 const issues=[];
 try{const ast=acorn.parse(s,{ecmaVersion:'latest',allowReturnOutsideFunction:true});
 walk(ast,n=>{if((n.type==='CallExpression'||n.type==='NewExpression')&&n.callee.type==='Identifier'&&/^(eval|Function|__native_fetch|__get_tmdb_api_key|__get_scraper_settings|XMLHttpRequest|WebSocket|EventSource)$/.test(n.callee.name))issues.push('direct '+n.callee.name);if(n.type==='ImportExpression'||n.type==='ImportDeclaration')issues.push('dynamic/module import');});
 }catch(e){issues.push('parser: '+e.message);}
 reports.push({id:item.spec.id,repo:item.spec.repo,issues});
}
const f=path.join(root,'providers');let syntax=0,fail=[];
for(const name of fs.readdirSync(f).filter(n=>n.endsWith('.js'))){try{new vm.Script(fs.readFileSync(path.join(f,name),'utf8'));syntax++;}catch(e){fail.push([name,e.message]);}}
console.log(JSON.stringify({sources:reports.length,issues:reports.filter(x=>x.issues.length),syntax,fail},null,2));
if(reports.some(x=>x.issues.length)||fail.length)process.exitCode=1;
