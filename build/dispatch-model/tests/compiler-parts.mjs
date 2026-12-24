// The named parts of the compiler's plans, on the built images. No engine.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {expandPlans,partRule,verifyCompilerParts} from '../verifier/compiler-parts.mjs';
const [before,after]=process.argv.length===4?process.argv.slice(2):['build/platform-paths.json','build/shared-plans.json'];
const read=file=>JSON.parse(readFileSync(file)),old=read(before),next=read(after),sha=x=>createHash('sha256').update(x).digest('hex');
const doc=(b,name)=>JSON.parse(b.assets['/artifacts/prism-'+name+'.json'].bodyText),name='compiler.intrinsicCatalog';
const was=doc(old,'workspace-source'),is=doc(next,'workspace-source'),plans=is.runtime.services[name].actions.actions,{terms:parts}=plans.expandPlan;
// Undo the step by hand. The whole source has to be the parent's again.
const undone=structuredClone(is),open=undone.runtime.services[name].actions;
delete open.actions.expandPlan.terms;
open.actions=expandPlans(open.actions,parts);
const {body}=open.actions.expandPlan,at=body.findIndex(step=>JSON.stringify(step)===JSON.stringify(partRule));
assert.ok(at>0&&body[at+1][1]==='link');
body.splice(at,1);undone.library=was.library;
assert.deepEqual(undone,was);
const [a,b]=[old,next].map(x=>doc(x,'runtime-library')),slot=a.kernel.functions.findIndex(f=>f.service===name);
assert.notDeepEqual(a.kernel.functions[slot].layouts,b.kernel.functions[slot].layouts);
b.kernel.functions[slot].layouts=a.kernel.functions[slot].layouts;assert.deepEqual(b,a);
// The program differs in the interpreter alone.
function sections(bytes){
 let p=8;const out=[],uint=()=>{let n=0,shift=0;for(;;){const x=bytes[p++];n+=(x&127)*2**shift;shift+=7;if(x<128)return n}};
 while(p<bytes.length){const id=bytes[p++],size=uint(),end=p+size;if(id===10){const rows=[];for(let i=uint();i--;){const n=uint();rows.push(sha(bytes.subarray(p,p+n)));p+=n}out.push([id,rows])}else out.push([id,[sha(bytes.subarray(p,end))]]);p=end}
 return out;
}
const [x,y]=[old,next].map(b=>sections(Buffer.from(b.wasmBase64,'base64')));
const code=[],other=[];x.forEach(([id,rows],i)=>{assert.equal(y[i][0],id);assert.equal(y[i][1].length,rows.length);rows.forEach((r,j)=>{if(r!==y[i][1][j])(id===10?code:other).push(id===10?a.kernel.functions[j].service??j:id)})});
assert.deepEqual([code,other],[['compiler.expandPlan'],[]]);
const digests=x=>x.replace(/[0-9a-f]{64}/g,'#').replace(/[A-Za-z0-9+\/]{43}=/g,'#').replace(/(?<="(?:size|bytes|length)\w*":)\d+/gi,'#');
for(const path of Object.keys(old.assets))if(!/prism-(workspace-source|runtime-library)/.test(path)){const p=old.assets[path].bodyText,q=next.assets[path].bodyText;if(p!==q&&(!p||digests(p)!==digests(q)))console.log('Changed beyond digests',path,p?.length,q?.length)}
verifyCompilerParts(is,b);
const uses=Object.fromEntries(Object.keys(parts).map(k=>[k,JSON.stringify(plans).split('["'+k+'"]').length-1]));
assert.ok(Object.values(uses).every(n=>n>1),'Part used once');
console.log(Object.keys(parts).length,'parts,',Object.values(uses).reduce((a,b)=>a+b),'uses');
// Every part, and the rule itself, is part of the release review.
let refused=0;
const attempt=edit=>{const s=structuredClone(is);edit(s.runtime.services[name].actions.actions);assert.throws(()=>verifyCompilerParts(s,b));refused++};
for(const k of Object.keys(parts)){
 attempt(p=>{p.expandPlan.terms[k]=['unit']});
 attempt(p=>{delete p.expandPlan.terms[k]});
}
attempt(p=>{p.expandPlan.terms.extra=['unit']});
attempt(p=>{p.expandPlan.terms.first=['first']});
attempt(p=>{p.expandPlan.terms={...p.expandPlan.terms,json_push:['unit']}});
attempt(p=>{p.expandPlan.terms={...p.expandPlan.terms,sequence:['unit']}});
attempt(p=>{p.expandPlan.body.splice(at,1)});
attempt(p=>{p.expandPlan.body[at][2][1][2]=['parameter',1]});
attempt(p=>{p.result.body=['unit']});
console.log(refused,'altered plans refused');
