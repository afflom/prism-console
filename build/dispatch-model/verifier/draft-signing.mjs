import assert from 'node:assert/strict';
export const marker='@prism:draftSigning@';
// Attribute only the generated entry point. Check the frame helper and
// its byte decoder separately against the two independently reviewed hashes.
export function signingParts(runtime,drivers){
 const rule=runtime.draftSigning;
 const locations=drivers.edgeHost.flatMap((p,i)=>Array(p.split(marker).length-1).fill(i));
 if(!locations.length&&!rule)return [];
 assert.deepEqual(locations,[2],'Missing or repeated signing projection');
 const {maxBytes}=rule;
 assert.ok(Number.isSafeInteger(maxBytes)&&maxBytes>=65536&&maxBytes<=98304);
 assert.deepEqual(rule,{operation:'draft_anchor',maxBytes,
   destination:{op:'fetch',method:'POST',url:'https://rekor.sigstore.dev/api/v1/log/entries'}});
 const output=runtime.services['compiler.edgeHost'].output;
 const bindings=output.bindings.filter(([key])=>key==='signing');
 assert.deepEqual(bindings,[['signing',{$get:[{$input:'runtime'},'draftSigning']}]]);
 const prefix='async function signDraftContent(effect,complete){return signFrame(effect,complete,';
 const part=n=>({$split:[{$input:'afterIssuer'},marker,n]});
 assert.deepEqual(output.value[4].$branch[1].$join.slice(-5),
   [part(0),prefix,{$json:{$input:'signing'}},')}',part(1)]);
 return [prefix+JSON.stringify(rule)+')}'];
}

// Independent review at #8 issuecomment-7971101171 covers exactly these
// two bodies when the generated wrapper supplies the signing policy.
export function reviewSigningHelpers(rows,tree){
 const row=rows.find(x=>x.entry==='signDraftContent');
 if(!row.model)return;
 const index=tree.body.findIndex(x=>x.id?.name==='signDraftContent');
 assert.ok(index>=0);
 const [entry,helper,next]=tree.body.slice(index,index+3);
 assert.equal(helper.id?.name,'signFrame');
 assert.equal(next.declarations?.[0]?.id?.name,'INTEROP');
 assert.equal(entry.end,helper.start);
 assert.equal(helper.end,next.start);
 assert.deepEqual([row.model,row.library,row.mixed],[1,2,0]);
 assert.deepEqual(row.callbacks.map(c=>c.sha256),[
   'e7fba3a8ca210ad3ee0d94eca1364d05ad1480223dc33eba90929a6f49dabe01',
   'a184a07c48ec2ae6e4c14149d634dc85941a7b11e4ae1a0106c3f88fd29bef2b'
 ],'Unreviewed signing helper');
 row.classification={category:'generic-crypto',moveTo:null,note:'platform signing and byte decoding under the projected policy'};
}
