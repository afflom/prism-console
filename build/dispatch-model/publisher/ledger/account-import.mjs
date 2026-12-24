// Public-only, pinned SCM handoff review. No untrusted payload is evaluated.
// The file SHA-256 commits the BLAKE3 labels, frame checksums and review references.
// Independently reassemble every asset, kernel, DSSE preimage and chunk order
// from those bytes. Importing the proposal does not authorize any operation.
const bytes=50831378;
export const handoffSha256='3ac1f89e5f8192fc6f302f13ad95a685024c72609d60f43c54d7802af24738e0';
const publisher='uor://uor.foundation',target='uor://uor/containers';
const version='1.52.0',successor='1.52.1';
const revision='daafc388c282712bdc09ae151c7ad7165459613c44318a4fe6480ac96d5d5e8f';
const bundlePath='/kernel/uor-kernel-bundle.json';
const encode=new TextEncoder(),decode=new TextDecoder('utf-8',{fatal:true});
const digest=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),
 n=>n.toString(16).padStart(2,'0')).join('');
const parse=raw=>JSON.parse(decode.decode(raw));
function check(ok){if(!ok)throw Error('SCM handoff validation failed')}
function freeze(value){
 if(value&&typeof value==='object'){
   for(const child of Object.values(value))freeze(child);
   Object.freeze(value);
 }
 return value;
}
function same(a,b){
 check(a.length===b.length);
 for(let i=0;i<a.length;i++)check(a[i]===b[i]);
}
function base64(text){
 const data=atob(text);
 check(btoa(data)===text);
 const out=new Uint8Array(data.length);
 for(let i=0;i<data.length;i++)out[i]=data.charCodeAt(i);
 return out;
}

async function pinned(file){
 let raw;
 if(file instanceof Uint8Array){
   check(file.byteLength===bytes);
   raw=new Uint8Array(file);
 }else{
   check(file instanceof Blob&&file.size===bytes);
   raw=new Uint8Array(await Blob.prototype.arrayBuffer.call(file));
 }
 check(raw.length===bytes&&await digest(raw)===handoffSha256);
 return parse(raw);
}

function statement(wire,kind){
 const type='application/vnd.in-toto+json';
 check(wire.payloadType===type);
 const payload=base64(wire.payloadBase64),pae=base64(wire.dssePaeBase64);
 const prefix=encode.encode('DSSEv1 '+type.length+' '+type+' '+payload.length+' ');
 same(pae.subarray(0,prefix.length),prefix);
 same(pae.subarray(prefix.length),payload);
 const value=parse(payload);
 check(value._type==='https://in-toto.io/Statement/v1'&&
   value.predicateType==='https://uor.foundation/predicates/'+kind+'/v1'&&
   value.predicate.emissionReceipt.specVersion===version);
 return value;
}

function materialize(file,parts){
 const body=new Uint8Array(file.bytes);
 let offset=0;
 for(let i=0;i<file.count;i++){
   const wire=parts[file.first+i];
   const {subject,predicate:p}=statement(wire,'staged-uorc-chunk');
   const r=p.emissionReceipt;
   check(subject.length===1&&subject[0].digest.sha256===wire.tagSha256&&
     subject[0].name===file.path&&p.path===file.path&&wire.path===file.path&&
     wire.chunkIndex===i&&p.chunkIndex===i&&p.chunkCount===file.count&&wire.chunkCount===file.count&&
     p.type==='uor.uorc.staged-chunk.v1'&&p.codec==='uorc.edge.v1'&&p.blake3===wire.blake3&&
     r.target===file.path&&r.mediaType===file.contentType&&r.graphqlOp==='encodeUorcStage'&&
     r.sourceModelKappa===wire.blake3&&r.outputBlake3===wire.blake3&&
     Number.isSafeInteger(p.rawBytes)&&p.rawBytes>0&&p.rawBytes<=38000);
   const frame=base64(p.uorcChunkBase64);
   same(frame.subarray(0,6),[85,79,82,67,3,0]);
   let start=6;
   for(let field=0;field<2;field++){
     let n=p.rawBytes;
     do{
       const expected=(n&127)|(n>=128?128:0);
       check(frame[start++]===expected);
       n>>>=7;
     }while(n);
   }
   check(start+p.rawBytes+32===frame.length);
   body.set(frame.subarray(start,start+p.rawBytes),offset);
   offset+=p.rawBytes;
 }
 check(offset===body.length);
 return body;
}

async function validate({summary:s,operations,operationsKappa,files,parts,kernelHead},live){
 check(s.publisher===publisher&&s.target===target&&s.baseVersion===version&&
   s.parentRevision===revision&&s.targetVersion===successor&&s.releaseReady===false&&
   s.reviewSignatureVerified===false&&s.staged===false&&
   s.finalBundleSha256==='feda73b4be3aa3321cf0af9838dfaeb11e0de736b1496af1e4cbc389d46470fb'&&
   s.kernelSha256==='ed0aab03b8901612bc5f8ecda8d452bba1b6049e9d1e4ea01c01192736b3a357');
 check(operations.length===1&&operations[0].op==='upsert_concern'&&
   operations[0].prism==='console-ui'&&operations[0].payload.id==='account-selection-continuity'&&
   operationsKappa==='blake3:ff8d046b2a2d9d3cf76e29cf154ded1d3bc36da5bed0a3983c9d690f431d45fc');
 check(files.length===43&&s.assets===42&&s.totalParts===396&&parts.length===s.totalParts&&
   new Set(parts.map(part=>part.tagSha256)).size===parts.length);
 let cursor=0;
 for(const f of files){
   check(f.first===cursor&&Number.isSafeInteger(f.count)&&f.count>0);
   cursor+=f.count;
 }
 const last=files.at(-1);
 check(cursor===parts.length&&last.path===bundlePath&&last.contentType==='application/json'&&
   last.bytes===s.bundleBytes&&last.count===s.bundleParts&&s.bundleParts===219&&
   s.bundleBytes+s.remainingBytes===s.maximumBundleBytes&&s.maximumBundleBytes===8388607);
 const raw=materialize(last,parts);
 check(await digest(raw)===s.finalBundleSha256);
 live();
 const {assets,manifest,wasmBase64}=parse(raw),wasm=base64(wasmBase64);
 check(manifest.sha256===s.kernelSha256&&manifest.blake3===s.kernelBlake3&&
   wasm.length===manifest.bytes&&await digest(wasm)===s.kernelSha256);
 const paths=Object.keys(assets);
 check(paths.length===s.assets);
 const reviewed=[];
 for(const [i,path] of paths.entries()){
   live();
   const f=files[i],asset=assets[path];
   check(f.path===path&&f.contentType===asset.contentType);
   const body=materialize(f,parts);
   same(body,typeof asset.bodyText==='string'?encode.encode(asset.bodyText):base64(asset.bodyBase64));
   reviewed.push({...f,sha256:await digest(body)});
 }
 reviewed.push({...last,sha256:s.finalBundleSha256});
 const doc=path=>JSON.parse(assets[path].bodyText);
 const workspace=doc('/mcp-snapshot.json').workspace;
 const source=doc('/artifacts/prism-workspace-source.json');
 const checkpoint=source.graph.authoring.releasePolicy.decision.checkpoint;
 check(workspace.uri===target&&workspace.revision===revision&&workspace.version===successor&&
   source.version===successor&&source.parentRevision===revision&&checkpoint.revision===revision&&
   checkpoint.version===version&&checkpoint.target===successor&&doc('/uor-signature.json').subject===publisher);

 const {subject,predicate:p}=statement(kernelHead,'staged-edge-kernel-head');
 check(kernelHead.path==='kernel-head.json'&&subject.length===2&&subject[0].name===target&&
   subject[1].name===target+'/edge-kernel-head/'+s.kernelSha256&&subject[1].digest.sha256===p.blobTagSha256&&
   p.type==='uor.edge.kernel-head.v1'&&p.version===successor&&p.kernelBundleBlake3===s.kernelBundleBlake3&&
   p.kernelSha256===s.kernelSha256&&p.kernelBlake3===s.kernelBlake3&&p.bytes===wasm.length&&
   p.abi===manifest.abi&&p.modelKappa===manifest.modelKappa&&p.compressionModelKappa===manifest.compressionModelKappa&&
   p.emissionReceipt.target===target+'/kernel-head.json'&&p.emissionReceipt.graphqlOp==='prepareKernelHead'&&
   p.kernelChunks.length===last.count&&p.requiredChunkTags.length===last.count);
 for(const [i,chunk] of p.kernelChunks.entries()){
   const part=parts[last.first+i];
   check(chunk.tagSha256===part.tagSha256&&chunk.blake3===part.blake3&&p.requiredChunkTags[i]===part.tagSha256);
 }
 return freeze(reviewed);
}

function refused(){return Error('SCM review cancelled. Verify the selected account and current release.')}
function publicKey(raw){
 check(typeof raw==='string'&&/^[A-Za-z0-9_-]{43}$/.test(raw));
 check(base64(raw.replaceAll('-','+').replaceAll('_','/')+'=').length===32);
}

// Status is supplied by the installed controller. A local check accompanies
// each unsigned part. Explicit check() refreshes the guest at transaction
// boundaries. No positive result is a signing or staging permission.
export async function importAccountHandoff(file,{readStatus,signal}){
 let closed=false,identity,parts,head;
 const cancel=()=>{
   closed=true;
   parts=head=undefined;
   signal?.removeEventListener('abort',cancel);
 };
 const live=()=>{if(closed||signal?.aborted)throw refused()};
 signal?.addEventListener('abort',cancel,{once:true});
 async function status(refresh){
   try{
     live();
     const s=await readStatus({refresh});
     live();
     check(s.publisher===publisher&&s.version===version&&s.revision===revision&&
       (s.target===undefined||s.target===target)&&s.locked===false&&s.authenticated===true&&
       s.isMaintainer===true&&s.isDelegatedAgent!==true&&s.connected!==false);
     publicKey(s.publicKeyRaw);
     const marker=JSON.stringify([s.publicKeyRaw,s.subject]);
     if(identity===undefined)identity=marker;
     check(identity===marker);
     return true;
   }catch{cancel();throw refused()}
 }
 try{
   await status(false);
   const handoff=await pinned(file);
   live();
   const files=await validate(handoff,live);
   await status(true);
   live();
   parts=handoff.parts;
   head=handoff.kernelHead;
   return Object.freeze({summary:freeze(handoff.summary),files,
     operations:freeze(handoff.operations),operationsKappa:handoff.operationsKappa,
     cancel,check:()=>status(true),
     async part(index){
       check(Number.isSafeInteger(index)&&index>=0&&index<396);
       await status(false);
       live();
       return freeze(parts[index]);
     },
     async head(){
       await status(true);
       live();
       return freeze(head);
     }
   });
 }catch(error){cancel();throw error}
}

// The authenticated Prism controller supplies gql() (its data-only helper),
// the current public session projection and a synchronous invalidation hook.
// readSession() supplies {publisher,target,subject,publicKeyRaw,locked,connected}.
// subscribe(invalidate) returns an unsubscribe function. Call invalidate on
// logout, lock, disconnect, selection and identity changes. Subscribe before
// reading the file. Dropping the review cannot revive an earlier selection.
export async function importControllerHandoff(file,{readSession,gql,subscribe,signal}){
 const lifetime=new AbortController();
 const cancel=()=>lifetime.abort();
 if(signal?.aborted)throw refused();
 signal?.addEventListener('abort',cancel,{once:true});
 let unsubscribe;
 function end(){
   lifetime.signal.removeEventListener('abort',end);
   cancel();
   signal?.removeEventListener('abort',cancel);
   const stop=unsubscribe;
   unsubscribe=undefined;
   stop?.();
 }
 let selected,observed;
 function local(){
   check(!lifetime.signal.aborted);
   const s=readSession();
   check(s.publisher===publisher&&s.target===target&&s.locked===false&&s.connected===true&&
     typeof s.subject==='string'&&s.subject.startsWith('uor://')&&s.subject.length>6);
   publicKey(s.publicKeyRaw);
   const marker=JSON.stringify([s.subject,s.publicKeyRaw]);
   if(selected===undefined)selected=marker;
   check(selected===marker&&!lifetime.signal.aborted);
   return {publisher,target,subject:s.subject,publicKeyRaw:s.publicKeyRaw,locked:false,connected:true};
 }
 async function readStatus({refresh}){
   try{
     const session=local();
     if(!observed||refresh){
       const query='{ whoAmI workspace { uri version revision channel } }';
       const {whoAmI:actor,workspace}=await gql(query,{},{requireAuth:true});
       local();
       check(actor.authenticated===true&&actor.isMaintainer===true&&actor.isDelegatedAgent===false&&
         actor.uri===session.subject&&actor.publicKeyRaw===session.publicKeyRaw&&
         workspace.uri===target&&workspace.channel==='stable'&&workspace.version===version&&workspace.revision===revision);
       observed={version:workspace.version,revision:workspace.revision,
         authenticated:actor.authenticated,isMaintainer:actor.isMaintainer,isDelegatedAgent:actor.isDelegatedAgent};
     }
     return {...session,...observed};
   }catch{end();throw refused()}
 }
 try{
   unsubscribe=subscribe(cancel);
   check(typeof unsubscribe==='function');
   lifetime.signal.addEventListener('abort',end,{once:true});
   local();
   const review=await importAccountHandoff(file,{readStatus,signal:lifetime.signal});
   local();
   return Object.freeze({...review,cancel:end});
 }catch(error){end();throw error}
}
