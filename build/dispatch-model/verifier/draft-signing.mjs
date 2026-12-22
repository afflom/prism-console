import assert from 'node:assert/strict';
export const marker='@prism:draftSigning@';
// Attribute only the generated entry point. Keep the frame helper and
// its byte decoder in the inherited inventory until independently reviewed.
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
