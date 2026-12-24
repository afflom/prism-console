// On the combined enrollment input, bind a pending stream to the same
// session as the drawer. A lock invalidates replies even after unlock.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parseExpressionAt} from 'acorn';
import {canonical} from '../verifier/canonical.mjs';
import {drawerPolicy,routeDigest,streamSession,streamRetry,streamIssuance} from '../verifier/browsing.mjs';
import {changer} from './handoff-review.mjs';

const sha=text=>createHash('sha256').update(text).digest('hex');
export function installStreamSession(source,lib,host){
 const next=structuredClone(source.runtime.browsing);
 assert.equal(sha(canonical(next)),drawerPolicy.rules);
 const file=next.stream.routes.filter(route=>route.via==='file');
 assert.deepEqual(file,[{via:'file'}]);
 Object.assign(file[0],JSON.parse(readFileSync(new URL('../models/stream-file.json',import.meta.url))));
 const pins={rules:sha(canonical(next)),compiled:host.blake3Hex(Buffer.from(canonical(next))),helpers:{...drawerPolicy.helpers}};
 const change=editor(lib,pins);
 change('drawerRequest',drawerPolicy.helpers.drawerRequest,[
  ['if(changed){this.page=null;', 'if(changed){this.streamSession={};this.page=null;'],
  ['if(locked)this.enter();','if(locked){this.streamSession={};this.enter();}']
 ]);
 change('subscribeSource',routeDigest,[
  ['let c=null,e;',`
    const session=drawerRequest.streamSession,signer=browseSigner(),field=browse.collection.credential,
     credential=state.custody?.[field]||state.custody,key=state.custody?.keyPair?.privateKey;
    let c=null,e;`],
  ['c=await(await fetch(j)).json();',`
    const response=await fetch(j);
    if(!response.ok)throw Error(journeyText(d.failure,{status:response.status}));
    c=await response.json();`],
  ['if(a.latest&&g.get(b)!==f)throw f;',`
    if(a.latest&&g.get(b)!==f||session!==drawerRequest.streamSession||
     !sameRecord(signer,browseSigner())||credential!==(state.custody?.[field]||state.custody)||
     key!==state.custody?.keyPair?.privateKey)throw f;`]
 ]);
 assert.deepEqual(pins,streamSession);
 return project(source,lib,host,drawerPolicy,next,pins);
}

// A server rejecting the first signature may trigger a public retry. Only
// that request can finish across the transition to an unissued key.
export function installStreamRetry(source,lib,host){
 const next=structuredClone(source.runtime.browsing);
 assert.equal(sha(canonical(next)),streamSession.rules);
 next.stream.identity=JSON.parse(readFileSync(new URL('../models/stream-retry.json',import.meta.url)));
 const pins={rules:sha(canonical(next)),compiled:host.blake3Hex(Buffer.from(canonical(next))),helpers:{...streamSession.helpers}};
 const change=editor(lib,pins);
 change('mcpCall','e8a802f0ca53066ef52dca214dcb3f17a52c513aba5f131317b705449ee29c1f',[
  ['state.custodyUnissued=true;', 'f.checkStream?.(true);state.custodyUnissued=true;']
 ]);
 change('drawerRequest',streamSession.helpers.drawerRequest,[
  ['if(!this.signer||changed)this.restore(signer);',`
    if(changed&&(this.key!==key||this.signer.locked!==signer.locked||
     this.signer.signer!==signer.signer||this.signer.subject&&this.signer.subject!==signer.subject))this.streamSession={};
    if(!this.signer||changed)this.restore(signer);`],
  ['if(changed){this.streamSession={};this.page=null;', 'if(changed){this.page=null;']
 ]);
 change('subscribeSource',streamSession.helpers.subscribeSource,[
  ['let c=null,e;',`
    let c=null,e,publicRetry=false;
    function checkStream(retry=false){
     const now=browseSigner(),policy=a.identity;
     if(a.latest&&g.get(b)!==f||session!==drawerRequest.streamSession||
      credential!==(state.custody?.[field]||state.custody)||key!==state.custody?.keyPair?.privateKey||
      signer.locked!==now.locked||signer.signer!==now.signer||
      signer.subject!==now.subject&&!(policy.allowFirstSubjectWithSameKey&&key&&!signer.subject&&now.subject)||
      signer.unissued!==now.unissued&&!(publicRetry&&now.unissued))throw f;
     if(retry)publicRetry=policy.allowPublicRetry;
    }`],
  ['gql(browse.queries[a.query],{[d.variable]:b})','gql(browse.queries[a.query],{[d.variable]:b},{checkStream})'],
  ['if(a.latest&&g.get(b)!==f||session!==drawerRequest.streamSession||!sameRecord(signer,browseSigner())||credential!==(state.custody?.[field]||state.custody)||key!==state.custody?.keyPair?.privateKey)throw f;','checkStream();']
 ]);
 assert.deepEqual(pins,streamRetry);
 return project(source,lib,host,streamSession,next,pins);
}

// Several requests can be refused at once, and only the first one sees the key
// change to unissued. Each request may still retry after its own refusal. A
// request that started unsigned gets a public reply, so a certificate that
// arrives meanwhile does not make that reply stale.
export function installStreamIssuance(source,lib,host){
 const next=structuredClone(source.runtime.browsing);
 assert.equal(sha(canonical(next)),streamRetry.rules);
 Object.assign(next.stream.identity,JSON.parse(readFileSync(new URL('../models/stream-issuance.json',import.meta.url))));
 const pins={rules:sha(canonical(next)),compiled:host.blake3Hex(Buffer.from(canonical(next))),
  transport:streamRetry.transport,helpers:{...streamRetry.helpers}};
 editor(lib,pins)('subscribeSource',streamRetry.helpers.subscribeSource,[
  ['signer.unissued!==now.unissued&&!(publicRetry&&now.unissued)',`
      signer.unissued!==now.unissued&&!(now.unissued?publicRetry||retry&&policy.allowPublicRetry:
       policy.allowIssuanceAfterPublicStart)`]
 ]);
 assert.deepEqual(pins,streamIssuance);
 return project(source,lib,host,streamRetry,next,pins);
}

function editor(lib,pins){
 const parts=lib.drivers.controller;
 return function change(name,prior,edits){
  const drawer=name==='drawerRequest';
  const prefix=drawer?'const drawerRequest=':'async function '+name+'(';
  const matches=parts.flatMap((p,i)=>typeof p==='string'&&p.includes(prefix)?[i]:[]);
  assert.equal(matches.length,1);
  const [i]=matches,text=parts[i],start=text.indexOf(prefix);
  const end=parseExpressionAt(text,start+(drawer?prefix.length:0),{ecmaVersion:'latest'}).end+Number(drawer);
  let body=text.slice(start,end);
  assert.equal(sha(body),prior,name);
  for(const [from,to] of edits){
   assert.equal(body.split(from).length,2,from);
   body=body.replace(from,()=>to.replaceAll(/\n */g,''));
  }
  if(name==='mcpCall')pins.transport=sha(body);
  else pins.helpers[name]=sha(body);
  parts[i]=text.slice(0,start)+body+text.slice(end);
 }
}

function project(source,lib,host,parent,next,pins){
 changer(source,lib,host)('compiler.controller',output=>{
  const guards=output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all.filter(c=>c.$equal?.[1]===parent.compiled);
  assert.equal(guards.length,1);
  guards[0].$equal[1]=pins.compiled;
 });
 return ()=>{source.runtime.browsing=next};
}
