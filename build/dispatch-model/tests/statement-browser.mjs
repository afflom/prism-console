// Run only the statement reader and generated review model, with no signer,
// storage or network supplied to the isolated browser code.
import {parse} from 'acorn';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
export function statementBrowser(bundle){
 const script=bundle.assets['/manager-app.js'].bodyText;
 const wanted=['sameRecord','canonJsonStr','uorSha256Hex','requireMatch','preparedStatement','checkedReviewStatement'];
 const defs=parse(script,{ecmaVersion:'latest',sourceType:'module'}).body.filter(r=>
   r.type==='FunctionDeclaration'&&wanted.includes(r.id.name)||
   r.type==='VariableDeclaration'&&r.declarations[0].id.name==='reviewProtocol');
 assert.equal(defs.length,wanted.length+1);
 for(const key of ['apPrep','prPrep']){
  const at=script.indexOf('await checkedReviewStatement('+key+',');
  assert.ok(at>0&&script.indexOf('await signPaeB64('+key+'.paeBase64)',at)>at);
  assert.ok(script.includes('const '+key+'=Object.freeze('));
 }
 const source=defs.map(d=>script.slice(d.start,d.end)).join('\n')+'\n;({reviewProtocol,checkedReviewStatement})';
 const {reviewProtocol,checkedReviewStatement}=runInNewContext(source,{
   UOR_TE:new TextEncoder(),TextDecoder,crypto:webcrypto,b64d:text=>Buffer.from(text,'base64')
 },{timeout:1000});
 const canonical=record=>JSON.parse(JSON.stringify(record));
 const ref=from=>({from});
 const common={candidateUuid:ref('candidateUuid'),releaseKappa:ref('releaseKappa'),targetVersion:ref('targetVersion')};
 assert.deepEqual(canonical(reviewProtocol),{
  namespace:'uor://uor/containers',suffix:'#pure-kappa-ledger-v1',envelope:'https://in-toto.io/Statement/v1',
  actions:{
   approval:{path:'/approval/',predicateType:'https://uor.foundation/predicates/release-approval/v1',
     fields:{type:'uor.release.approval.v1',...common,candidateRevision:ref('candidateRevision'),decision:'approved'}},
   promotion:{path:'/promotion/',predicateType:'https://uor.foundation/predicates/channel-promotion/v1',
     fields:{type:'uor.channel.promotion.v1',...common,channel:'stable',predecessorRevision:ref('expectedRevision'),targetRevision:ref('candidateRevision')}}
  }
 });
 const encode=statement=>{
   const bytes=Buffer.from(JSON.stringify(statement)),payloadType='application/vnd.in-toto+json';
   return {payloadType,payloadBase64:bytes.toString('base64'),
    paeBase64:Buffer.concat([Buffer.from('DSSEv1 28 '+payloadType+' '+bytes.length+' '),bytes]).toString('base64')};
 };
 return async (envelope,candidate,kind)=>{
   const run=(payload,k=kind)=>checkedReviewStatement(payload,candidate,k);
   const good={...envelope,payloadType:'application/vnd.in-toto+json'};
   assert.deepEqual(canonical(await run(good)),envelope.document.predicate);
   await assert.rejects(run({...good,paeBase64:'AA=='}),/signing bytes/);
   await assert.rejects(run(good,'unknown'),/Unexpected review/);
   let refused=2;
   for(const mutate of [x=>x.subject[0].digest.sha256='4'.repeat(64),x=>x.subject[1].digest.sha256='3'.repeat(64),
    x=>x.subject.reverse(),x=>x.subject[0].name+='test',x=>x.subject[1].name+='test',
    x=>x.subject[1].digest.extra=true,x=>x.predicate.releaseKappa='other',x=>x.predicateType+='test',
    x=>x.predicate.targetVersion='2.0.0',x=>x.extra=true]){
     const bad=structuredClone(envelope.document);
     mutate(bad);await assert.rejects(run(encode(bad)),/does not match/);refused++;
   }
   return refused;
 };
}
