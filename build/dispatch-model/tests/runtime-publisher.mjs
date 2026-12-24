// Read-only MCP replay. Only the pinned rule expressions and declaration
// leave the verifier. Redirect stdout to a private file for comparison.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parent} from '../verifier/publisher-parent.mjs';

const [image,pin,mode]=process.argv.slice(2);
assert.equal(process.argv.length,5,'Expected image SHA256 --live');
assert.equal(mode,'--live');
const server='https://prism.uor.foundation/mcp';
const sha=x=>createHash('sha256').update(x).digest('hex');
const bytes=readFileSync(image);
assert.equal(sha(bytes),pin,'Unexpected distribution');
const assets=JSON.parse(bytes).assets;
const declaration=assets['/artifacts/runtime-capabilities.json'].bodyText;
const caps=JSON.parse(declaration);
assert.equal(caps.type,'uor.prism.runtime-capabilities.v1');
assert.equal(caps.specVersion,'1.52.0');
assert.equal(JSON.stringify(caps),declaration);
const table=assets['/artifacts/uorc-rule-table-v1.json'].bodyText;
assert.equal(sha(table),'a034a9dafe1da8bcf6fac9983b7f81f13cb2cf019d63014910a25d62bfc437b2','Unreviewed rule table');
const {kappa,ranks}=JSON.parse(table);
const selected=ranks.filter(x=>[30,32].includes(x.rank));
assert.deepEqual(selected.map(r=>r.rank),[30,32]);

let seq=0;
async function read(name,args={}){
 const id=++seq;
 const response=await fetch(server,{method:'POST',redirect:'error',signal:AbortSignal.timeout(90000),
  headers:{'content-type':'application/json',accept:'application/json, text/event-stream'},
  body:JSON.stringify({jsonrpc:'2.0',id,method:'tools/call',params:{name,arguments:args}})});
 assert.ok(response.ok,'MCP HTTP '+response.status);
 const reply=await response.json();
 assert.equal(reply.id,id);
 assert.ok(!reply.error&&!reply.result?.isError,'Publisher refused '+name);
 return reply.result.structuredContent;
}
async function checkParent(){
 const w=await read('get_workspace');
 assert.deepEqual([w.version,w.revision,w.channel,w.address,w.policyPinMatches],
  [parent.version,parent.revision,parent.channel,parent.executable,true],'Publisher parent changed');
}
async function evaluate(ruleExpr,context){
 const verdict=await read('prism_compile',{action:'eval_rule',ruleExpr,context});
 assert.equal(typeof verdict.admissible,'boolean');
 assert.deepEqual(verdict,{compiled:true,evaluatedBy:'uor.prism-kappa.v2',admissible:verdict.admissible});
 return verdict;
}

await checkParent();
const results=[];
for(const {rank,ruleExpr,violationId} of selected){
 const actual=await evaluate(ruleExpr,caps);
 const fault={...caps,inPrismRuntimeComplete:true,graphicalAuthoringOnly:rank===30,hostToolchainRequired:rank===30};
 const counterexample=await evaluate(ruleExpr,fault);
 assert.equal(counterexample.admissible,false,'Publisher accepted a counterexample');
 results.push({rank,violationId,actual,counterexample});
}
await checkParent();
const {version,revision,channel}=parent;
console.log(JSON.stringify({server,version,revision,channel,action:'prism_compile eval_rule',
 declarationSha256:sha(declaration),ruleRevision:kappa,ranks:results},null,2));
