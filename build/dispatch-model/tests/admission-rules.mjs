import {blake3} from '@noble/hashes/blake3';
import {createHash} from 'node:crypto';
export function ruleCases(source){
 const rows=[],add=(expr,subject,want,depth=0)=>rows.push({args:[expr,subject,depth],want:Number(want)});
 const both=(op,opts,yes,no)=>{const expr={op,path:'data',...opts};add(expr,{data:yes},true);add(expr,{data:no},false)};
 const one={op:'eq',value:1},two={op:'eq',value:2};
 for(const op of ['compose','partition_product','parallel_compose'])both(op,{steps:[one,one],branches:[two]},1,2);
 for(const op of ['partition_coproduct','first_admit'])both(op,{branches:[one,two],steps:[]},2,3);
 for(const op of ['tree_fold','fold_n'])both(op,{step:one},[1,1],[1,0]);
 both('any_in',{step:one},[0,1],[0,0]);
 both('not',{expr:one},0,1);
 both('eq',{value:{x:1,y:2}},{y:2,x:1},{x:1});
 both('neq',{value:[1,2]},[2,1],[1,2]);
 both('gte',{value:1},1,0);both('lte',{value:1},0,'1');
 both('min_len',{value:2},'xy',[1]);
 both('json_type',{value:5},{},[]);
 both('starts_with',{value:'xyz'},'xyz!','!xyz');
 both('contains',{value:'xyz'},['xyz'],'abc');
 both('not_contains',{value:'x'},null,'xyz');
 const hash=Buffer.from(blake3(Buffer.from('example'))).toString('hex');
 const std=source.models['/artifacts/standards-catalog.json'].standards[0].id;
 add({op:'all_pinned_standards'},[std,{id:std}],true);
 add({op:'normative_tag_match'},{blake3:'blake3:'+hash,tagSha256:createHash('sha256').update('bafzaajaiaejcbnyodf77are2iqifhux6o3ocpxp4zhf6ncqtascxrx3hg2wpk4pa#uorc-chunk-v1:blake3:'+hash).digest('hex')},true);
 const sha=createHash('sha256').update('example').digest('hex');
 both('valid_blake3',{},'blake3:'+hash,hash);both('valid_sha256',{},'sha256:'+sha,'sha256:x');
 both('valid_hex64',{},sha,'0'.repeat(64));both('valid_uor_uri',{},'uor://uor/prisms','http://example.org');
 both('valid_semver',{},'1.2.3','invalid');both('has_key',{key:'p'},{p:false},{});
 both('forbid_key',{key:'p'},{},{p:0});both('non_empty',{},{p:1},[]);
 both('unique_by',{key:'p'},[{p:1},{p:2}],[{p:1},{p:1}]);
 both('unique_by',{},['1',1],[1,1]);
 both('no_self_loop',{fromField:'a',toField:'b'},[{a:1,b:2}],[{a:1,b:1}]);
 for(const ok of [false,true]){
   add({op:'sets_disjoint',path:'s',otherPath:'t'},{s:[1,2],t:[ok?3:2]},ok);
   add({op:'field_in_set',path:'s',field:'ref',setPath:'t',setField:'id'},{s:[{ref:1}],t:[{id:ok?1:2}]},ok);
   add({op:'graph_reachable',initialPath:'start',nodesPath:'v',edgesPath:'e'},{start:1,v:[1,2,3],e:[{from:2,to:3},{from:1,to:ok?2:4}]},ok);
 }
 both('dag_acyclic',{idField:'key',requiresField:'refs'},[{key:'b',refs:['a']},{key:'a'}],[{key:'b',refs:['a']},{key:'a',refs:['b']}]);
 const chain=n=>Array.from({length:n},(_,i)=>({id:'id'+i,requires:i?['id'+(i-1)]:[]}));
 for(const [n,reversed,pass] of [[130,false,true],[64,true,true],[65,true,false],[66,true,false]]){
   const tasks=chain(n),states=tasks.map(e=>e.id);
   const transitions=states.slice(1).map((to,i)=>({from:states[i],to}));
   add({op:'graph_reachable'},{initialState:states[0],states,transitions:reversed?transitions.reverse():transitions},pass||n===65);
   add({op:'dag_acyclic'},reversed?tasks.reverse():tasks,pass);
 }
 for(const depth of [24,25])add(one,1,depth===24,depth);
 let expr=one;
 for(let i=1;i<=25;i++){expr={op:'compose',steps:[expr]};if(i>=23)add(expr,1,i<=24);}
 for(const expr of [null,{},[],{op:'unknown'},{op:'tree_fold'},{op:'not'},{op:'compose'},{op:'any_in'}])add(expr,{},false);
 add({op:'compose',steps:[]},{},true);add({op:'first_admit',branches:[]},{},false);
 add({op:'all_pinned_standards'},[],false);add({op:'all_pinned_standards'},['fake'],false);
 add({op:'normative_tag_match'},{tagSha256:'bad',blake3:hash},false);
 for(const {ruleExpr,validVector,plantedDefectVector}of source.models['/artifacts/uorc-rule-table-v1.json'].ranks){
   if(!ruleExpr||!validVector||!plantedDefectVector)continue;
   add(ruleExpr,validVector,true);add(ruleExpr,plantedDefectVector,false);
 }
 return rows;
}

// Add one inspection export to the real binary. The portable interpreter
// receives no native module. Discard the host handle table between probes.
export async function portableRules(bundle,source){
 const {loadHost}=await import('./runtime.mjs');
 const {execFileSync}=await import('node:child_process');
 const {default:assert}=await import('node:assert/strict');
 const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
 const convert=(cmd,input)=>execFileSync('wasm-tools',[cmd,'-'],{input,maxBuffer:16<<20});
 const wat=convert('print',Buffer.from(bundle.wasmBase64,'base64')).toString();
 const bytes=convert('parse',wat.slice(0,wat.lastIndexOf(')'))+'(export "inspect_rule" (func 272)))');
 const engine={parsed:host.parseWasmPortable(bytes)};
 const rows=ruleCases(source);
 for(const [i,{args:[expr,subject,depth],want}] of rows.entries()){
   const env=host.createHostEnv(),instance=await host.instantiateKernel(engine,env.imports);
   env.attach(instance);
   const actual=instance.exports.inspect_rule(env.alloc(expr),env.alloc(subject),depth);
   assert.equal(actual,want,'portable rule '+i+' ('+expr?.op+')');
 }
 console.log('Portable evaluator matched',rows.length,'admission decisions.');
}
