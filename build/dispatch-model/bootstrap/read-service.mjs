// One-time installation of the typed read operation. The author supplies no
// slots, instruction fragments, layout digests, dependency lists or authority.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
const pack=x=>Buffer.from(JSON.stringify(x)),sha=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync('build/integrated-child.json');
assert.equal(sha(raw),'d1556e6f1c73acf211701da99098e85164dd74b816cf8f5e8f702a446968b201');
const doc=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
const [root,lib]=[sourcePath,library].map(p=>JSON.parse(doc.assets[p].bodyText));
const port=lib.kernel.functions[796],installer=root.runtime.services[port.service];
assert.equal(port.service,'compiler.installProjection');
const op=k=>(...args)=>({[k]:args}),i=$input=>({$input}),data=$data=>({$data});
const get=op('$get'),item=op('$item'),eq=op('$equal'),all=op('$all'),any=op('$any'),branch=op('$branch');
const bind=op('$let'),put=op('$update'),call=op('$project'),join=op('$join'),ge=op('$atLeast');
const count=$length=>({$length}),keys=$keys=>({$keys}),absent=x=>({$not:{$present:x}});
const hash=x=>({$blake3:{$canonical:x}}),requireType=(x,t)=>eq({$type:x},t);
const e=i('edit'),v=get(e,'value'),name=get(v,'name'),field=get(v,'field'),service=i('reader');
const model=i('root'),services=get(model,'runtime','services'),links=get(i('library'),'kernel','functions');
const caller='compiler.assetBody',slot=563,old=item(links,slot),body=get(services,caller);
const path=get(body,'output','$branch'),binary=eq(field,'bodyBase64');
const predicate=get(item(path,0),'$present'),decode=get(item(path,1),'$base64Bytes');
const before=branch(binary,predicate,item(path,2)),ref=i('reference');
const alphabet=Array.from('abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ',s=>s.charCodeAt(0));
const label=all(requireType(name,'text'),ge(count(name),1),ge(32,count(name)),
 {$every:{from:call('compiler.byteSequence',name),as:'letter',where:call('compiler.member',get(data({alphabet}),'alphabet'),i('letter'))}});
const valid=all(eq(count(keys(e)),2),eq(get(e,'op'),'defineProjection'),requireType(v,'object'),eq(count(keys(v)),3),
 label,any(binary,eq(field,'bodyText')));
const match=all(eq(get(old,'service'),caller),eq(get(old,'type'),1),eq(count(get(old,'layouts')),1),
 eq(item(get(old,'layouts'),0),hash(body)),absent(get(services,service)),
 eq(count(links),{$sum:[800,count(get(old,'dependencies'))]}),ge(801,count(links)),
 eq(hash(before),hash(branch(binary,data({$get:[{$input:'value'},'bodyBase64']}),data({$get:[{$input:'value'},'bodyText']})))),
 branch(binary,eq(hash(decode),hash(before)),true));
const replace=(obj,k,x)=>put('put',obj,k,x);
const install=bind(['reader',join('compiler.reader.',name)],branch(match,bind(
 ['definition',{action:'return',inputs:['value'],output:before}],
 ['link',{type:1,derive:'projection',service,kinds:'v',action:'return',context:[],dependencies:[],layouts:[hash(i('definition'))]}],
 ['reference',replace({},'$project',[service,data({$input:'value'})])],
 ['rewrite',branch(binary,bind(['guardRead',replace(item(path,0),'$present',ref)],replace(item(path,1),'$base64Bytes',ref)),
   put('replaceIndex',path,2,ref))],
 ['edge',put('append',get(old,'dependencies'),service)],['rehash',replace(old,'layouts',[hash(body)])],
 ['addedReader',replace(services,service,i('definition'))],['addedLink',put('append',links,i('link'))],
 ['linkedReader',replace(model,'library',join('blake3:',{$blake3:{$json:i('library')}}))],
 {value:true}),{error:'STALE_PROJECTION_TARGET'}));
const contract='extract.read.v1';
installer.output=branch(eq(get(v,'contract'),contract),branch(valid,install,{error:'INVALID_PROJECTION_CONTRACT'}),installer.output);
const variants=root.graph.contextSchema.properties.edits.items.allOf.find(x=>x.if.properties.op.const==='defineProjection').then.properties.value.oneOf;
variants.push({type:'object',additionalProperties:false,required:['contract','name','field'],properties:{
 contract:{const:contract},name:{type:'string',pattern:'^[A-Za-z]{1,32}$'},field:{enum:['bodyBase64','bodyText']}}});
port.layouts=[host.blake3Hex(Buffer.from(canonical(installer)))];
root.library='blake3:'+host.blake3Hex(pack(lib));
if(process.argv.includes('--inspect')){
 console.log('Installer digest',port.layouts[0]);
 process.exit(0);
}
const assets=new Map([[library,{body:pack(lib)}],[sourcePath,{body:pack(root)}]]);
const dispatch=await boot(host,Buffer.from(doc.wasmBase64,'base64'),assets);
const result=await dispatch({action:'rebuild_workspace',context:{view:'bundle'}});
assert.ok(!result.isError,result.structuredContent.code);
const {bundle,releaseReady}=result.structuredContent;
assert.equal(releaseReady,false);
for(const [path,{body}] of assets)assert.equal(sha(bundle.assets[path].bodyText),sha(body));
writeFileSync('build/read-seed.json',pack(bundle));
console.log(sha(pack(bundle)),port.layouts[0]);
