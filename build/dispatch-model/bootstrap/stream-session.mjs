// On the combined enrollment input, bind a pending stream to the same
// session as the drawer. A lock invalidates replies even after unlock.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parseExpressionAt} from 'acorn';
import {canonical} from '../verifier/canonical.mjs';
import {drawerPolicy,routeDigest,streamSession} from '../verifier/browsing.mjs';
import {changer} from './handoff-review.mjs';

const sha=text=>createHash('sha256').update(text).digest('hex');
export function installStreamSession(source,lib,host){
 const next=structuredClone(source.runtime.browsing),parts=lib.drivers.controller;
 assert.equal(sha(canonical(next)),drawerPolicy.rules);
 const file=next.stream.routes.filter(route=>route.via==='file');
 assert.deepEqual(file,[{via:'file'}]);
 Object.assign(file[0],JSON.parse(readFileSync(new URL('../models/stream-file.json',import.meta.url))));
 const pins={rules:sha(canonical(next)),compiled:host.blake3Hex(Buffer.from(canonical(next))),helpers:{...drawerPolicy.helpers}};
 function change(name,prior,edits){
  const drawer=name==='drawerRequest';
  const prefix=drawer?'const drawerRequest=':'async function subscribeSource(';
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
  pins.helpers[name]=sha(body);
  parts[i]=text.slice(0,start)+body+text.slice(end);
 }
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
 changer(source,lib,host)('compiler.controller',output=>{
  const guards=output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all.filter(c=>c.$equal?.[1]===drawerPolicy.compiled);
  assert.equal(guards.length,1);
  guards[0].$equal[1]=pins.compiled;
 });
 return ()=>{source.runtime.browsing=next};
}
