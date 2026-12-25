// Build-only adaptation of the checked-in projection. The emitted function
// is private to publisherHost. It consumes only the active resolver and the
// original guest's request-scoped MCP bridge. No dynamic code evaluation.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
function pinned(name,digest){
 const text=readFileSync(new URL('../../'+name,import.meta.url),'utf8');
 assert.equal(createHash('sha256').update(text).digest('hex'),digest,name);
 return text;
}
function once(text,key){
 const at=text.indexOf(key);
 assert.ok(at>=0&&at===text.lastIndexOf(key),'Missing or ambiguous membership source fragment');
 return at;
}
function portable(){
 const model=pinned('models/ledger-membership.json','7a2a364399bc1325d052473e263cf706f319363a961892bb53287a7742cff2ca');
 const policy=JSON.parse(pinned('models/membership-policy.json','11e8508450cc5178e5ba0836f733bffc6aadfad5afc34407b2e95d0e1f50d9b1'));
 const binding=pinned('verifier/membership-policy.mjs','141f41f37267fb129206ed19750579c62680b0c1c8767f27dba78f6829b4dbda');
 const operations=binding.slice(once(binding,'export function membershipOperations'),once(binding,'export async function evaluateMembership'))
   .replace('export function','function').replaceAll('model.','policy.');
 const code=pinned('verifier/ledger-membership.mjs','ff6e237982d1762e657400e22a62dafbcab7f97f52a9b02fffb2c3d6e5db032d');
 const projection=code.slice(once(code,'const digest='))
   .replace('function project(','async function project(')
   .replace('const candidate=project(','const candidate=await project(')
   .replaceAll('sha(','await sha256Hex(')
   .replace('export async function ledgerMembership','async function ledgerMembership');
 const {publisher,scope,binding:template}=policy;
 return 'const model='+model+';const policy='+JSON.stringify({publisher,scope,binding:template})+
   ';const {publisher,scope}=policy;const canonical=canonicalJson,same=(a,b)=>canonical(a)===canonical(b);\n'+operations+projection;
}

// Runs inside publisherHost. Genesis supplies replay signers, never session
// authentication. The current member is separate so a new appointment cannot
// retroactively authorize earlier ledger records.
const bridge=`
 const activation=readActivation();
 check(activation?.available===true&&typeof activation.assertCurrent==='function');
 activation.assertCurrent();
 const issuedCertificates=structuredClone(activation.issuedCertificates);
 const replay={type:PRIVATE_DIRECTORY.type,publisher,issuedCertificates};
 check(publisher===PRIVATE_DIRECTORY.publisher&&issuedCertificates.length>0);
 const verified=readDirectory(replay).issuedCertificates;
 check(verified.length===issuedCertificates.length&&verified.some(row=>row.certificate.role==='maintainer'));
 const seeds=new Set(),seedKeys=new Set();
 for(const {certificate:c} of verified){
   check(c.issuer===publisher&&c.revoked===false&&!seeds.has(c.subject));
   seeds.add(c.subject);
   seedKeys.add(c.publicKey.raw);
 }
 async function call(args,tool,publicRead=false){
   activation.assertCurrent();
   const result=await invoke({publisherDirectory:structuredClone(replay),tool,args,publicRead});
   activation.assertCurrent();
   check(!result?.isError&&result?.structuredContent);
   return result;
 }
 async function query(text,publicRead=false){
   const {structuredContent:out}=await call({query:text,variables:{}},'execute_graphql',publicRead);
   check(out.data&&!out.errors?.length);
   return structuredClone(out.data);
 }
 const actor=(await query('{ whoAmI }')).whoAmI;
 check(typeof actor?.authenticated==='boolean');
 const personal=actor.authenticated&&actor.isDelegatedAgent===false;
 const selection=personal?model.reads.site:'{ workspace { uri revision channel } pureKappaLedger releaseProposals }';
 const site=await query(selection,!personal),l=site.pureKappaLedger;
 check(site.workspace.uri===model.namespace&&site.workspace.channel==='stable'&&l.type==='uor.pure-kappa.ledger.v1');
 check(site.workspace.revision===l.activeRevision&&l.ledgerTag===await sha256Hex(model.namespace+'#pure-kappa-ledger-v1'));
 check(Array.isArray(l.appliedPromotions)&&Array.isArray(site.releaseProposals)&&digest(l.baseRevision));
 const records=new Map(site.releaseProposals.map(p=>[p.candidateUuid,p]));
 check(records.size===site.releaseProposals.length);
 let tip=l.baseRevision,last=-1;
 for(const edge of l.appliedPromotions){
   const row=records.get(edge.candidateUuid);
   check(id(edge.promotionUuid)&&id(edge.candidateUuid)&&position(edge.logIndex)&&edge.logIndex>last);
   check(row?.status==='promoted'&&row.expectedRevision===tip&&edge.predecessorRevision===tip);
   check(digest(edge.targetRevision)&&row.candidateRevision===edge.targetRevision&&row.releaseKappa===edge.releaseKappa);
   check(Array.isArray(row.operations)&&row.operations.length===row.operationsCount);
   // Removing a replay signer would change the historical proof. A new
   // activation must resolve that change before these records can be used.
   for(const op of row.operations){
     if(op.op!==model.operation)continue;
     const entry=op.payload??{};
     const subject=op.subject??op.s??entry.subject??entry.s;
     const resource=op.resourceUri??op.uri??entry.resourceUri??entry.uri;
     const boundId=op.id??entry.id??subject+'@'+resource;
     check(!(seeds.has(subject)&&scope.includes(resource))&&!seedKeys.has(op.publicKeyRaw??entry.publicKeyRaw));
     for(const name of seeds)for(const uri of scope)check(boundId!==name+'@'+uri);
   }
   last=edge.logIndex;
   tip=edge.targetRevision;
 }
 check(tip===l.activeRevision);
 let certificate=null;
 if(personal){
   check(same(actor,site.whoAmI)&&Array.isArray(site.roleBindings));
   // The first site read was authenticated above. The evaluator separately
   // rechecks account identity, promoted operations, role bindings and head.
   let first=true;
   certificate=await ledgerMembership((args,tool)=>{
     if(first){
       first=false;
       check(tool==='execute_graphql'&&args.query===selection);
       return {structuredContent:{data:site}};
     }
     return call(args,tool);
   });
   if(certificate)check(!seeds.has(certificate.subject)&&!seedKeys.has(certificate.publicKey.raw));
 }
 check(same(site,await query(selection,!personal)));
 activation.assertCurrent();
 return {publisherDirectory:replay,certificate,assertCurrent:()=>activation.assertCurrent()};
`;

export function installMembership(source){
 const anchor='async function serveEntry(n,r){';
 const at=once(source,anchor);
 assert.ok(once(source,'function publisherHost(')<at);
 once(source,'function canonicalJson(');
 once(source,'async function sha256Hex(');
 assert.ok(!source.includes('function currentMembership('));
 const code='\nasync function currentMembership({readActivation,invoke}){\ntry{\n'+portable()+bridge+
   "\n}catch{throw Error('LEDGER_AUTHORITY_UNAVAILABLE')}\n}\n";
 return source.slice(0,at)+code+source.slice(at);
}
