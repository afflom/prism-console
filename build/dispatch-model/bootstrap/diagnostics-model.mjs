// Generate the ordered decision records in the compiler model. A generic
// plan loop renders them. No diagnosis table is baked into the expander.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {canonical} from '../verifier/canonical.mjs';
import {loadHost,boot,sourcePath} from '../tests/runtime.mjs';
const pack=x=>Buffer.from(JSON.stringify(x)),sha=x=>createHash('sha256').update(x).digest('hex');
const bytes=readFileSync('build/linked-child.json');
assert.equal(sha(bytes),'7ea5b845bd9cb0f41363a4a7bf86aaddf9855f928c57c9787c604a07b170d9af');
const old=JSON.parse(bytes),library='/artifacts/prism-runtime-library.json';
const host=await loadHost(old.assets['/artifacts/edge-translator-shim.js'].bodyText);
const [root,lib]=[sourcePath,library].map(p=>JSON.parse(old.assets[p].bodyText));
const rules=root.runtime.services,compiler=rules['compiler.emitAction'],catalog=rules['compiler.intrinsicCatalog'];
const op=k=>(...a)=>({[k]:a}),i=$input=>({$input}),g=op('$get'),bind=op('$let'),branch=op('$branch'),eq=op('$equal'),all=op('$all');
const ge=op('$atLeast'),gt=op('$greater'),has=$present=>({$present}),length=$length=>({$length});
const valid=x=>({$project:['compiler.validKey',x]});
const fn=i('fn'),config=g(i('spec'),'diagnostics'),table=i('decisions'),messages=i('messages');
const choices=i('choices'),code=g(table,'code'),choice=i('decision'),alt=g(table,'codes',choice);
const override=g(config,'overrides',g(fn,'service')),max=i('limit');
const entry=(record)=>branch(eq({$integer:g(fn,'messageOnly')},1),{...record,single:1},record);
const rows=i('options');
const codeFor=branch(has(alt),alt,branch(eq({$integer:g(table,'useDecisionCode')},1),choice,code));
const expand=bind(
 ['decisions',g(i('compiler'),'source','runtime','diagnostics',g(fn,'diagnostics'))],
 ['messages',g(table,'messages')],['choices',{$keys:messages}],
 ['limit',branch(has(override),override,g(config,'limit'))],
 branch(all(eq({$type:max},'integer'),ge(max,0),eq(max,{$integer:max})),
   branch(all(valid(code),eq({$type:messages},'object'),gt(length(choices),0),ge(max,length(choices)),
     {$every:{from:choices,as:'decision',where:all(valid(choice),{$not:eq(choice,g(config,'accepted'))})}}),
     bind(['options',{$flatMap:{as:'part',where:true,select:i('part'),from:[{$map:{from:choices,as:'decision',where:true,
       select:entry({choice,code:codeFor,message:g(messages,choice)})}},[entry({code,message:g(config,'fallback')})]]}}],
       branch({$every:{from:rows,as:'option',where:all(valid(g(i('option'),'code')),valid(g(i('option'),'message')))}},
         {value:{$with:[fn,{markers:rows}]}},{error:'INVALID_DIAGNOSTICS'})),
     {error:'INVALID_DIAGNOSTICS'}),{error:'EXPECTED_UNSIGNED_INTEGER'}));
let changed=0;
function install(x){
 if(!x||typeof x!=='object')return;
 if(Array.isArray(x)&&x[0]==='bindingsResult'){
   assert.equal(x.length,2);x[1]=branch(has(config),expand,x[1]);changed++;return;
 }
 Object.values(x).forEach(install);
}
install(compiler.output);assert.equal(changed,1);
assert.equal(lib.kernel.functions[459].service,'compiler.emitAction');
lib.kernel.functions[459].dependencies.push('compiler.validKey');
const pin=slot=>{
 const fn=lib.kernel.functions[slot];
 fn.layouts=[host.blake3Hex(Buffer.from(canonical(rules[fn.service])))];
 console.log(fn.service,fn.layouts[0]);
};
pin(459);
const compile=async(b,inputs)=>{
 root.library='blake3:'+host.blake3Hex(pack(lib));
 const assets=inputs?new Map([[sourcePath,{body:pack(root)}],[library,{body:pack(lib)}]]):
  (await host.decodeKernelBundle(b,null,b.manifest.sha256,0,new Set(),'fixture')).assets;
 const run=await boot(host,Buffer.from(b.wasmBase64,'base64'),assets);
 const r=await run({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.ok(!r.isError,r.structuredContent.code);
 const {bundle,releaseReady}=r.structuredContent;
 assert.equal(releaseReady,false);
 for(const [p,x] of [[library,lib],[sourcePath,root]])assert.equal(sha(bundle.assets[p].bodyText),sha(pack(x)));
 return bundle;
};
const inspect=process.argv.includes('--inspect');
const interim=inspect?null:await compile(old,true);
const route=catalog.actions.actions.diagnose;
assert.equal(route.body[3][0],'forDiagnostic');
route.body[3][0]='markers';
assert.ok(!JSON.stringify(catalog.actions).includes('"forDiagnostic"'));
pin(496);
if(inspect)process.exit(0);
const child=await compile(interim,true);
console.log('Decision model',sha(pack(child)),child.manifest.sha256);
const fresh=await compile(child,false);
assert.equal(sha(pack(fresh)),sha(pack(child)));
console.log('Reproduced after cold start');
writeFileSync('build/diagnostics-child.json',pack(child));
