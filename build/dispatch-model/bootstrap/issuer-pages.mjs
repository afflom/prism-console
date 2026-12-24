// Move the texts, styles, limits and accepted values of the sign-in page, the
// consent page and the grant rules into runtime.issuer. The compiler accepts
// only the reviewed values, as it does for the issuer's request rules.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {canonical} from '../verifier/canonical.mjs';
import {sections,fixed,rewritten} from '../verifier/issuer-pages.mjs';
import {changer} from './handoff-review.mjs';
import {shortLocals} from './local-names.mjs';
const local=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const code=()=>local('src/issuer-pages.js').split('\n').filter(line=>!line.startsWith('//')).join('\n').replaceAll(/\n */g,'');
export function changeIssuerPages(parts){
 const at=parts.flatMap((p,i)=>typeof p==='string'&&p.includes('function issuerKeys(')?[i]:[]);
 assert.equal(at.length,1);
 const text=parts[at[0]];
 const prefix=text.slice(0,text.indexOf('const oidcHeader='));
 assert.equal(prefix,';@prism:issuerBindings@');
 // The two page scripts keep their names, so that their reviewed helpers stay byte for byte the same.
 const read=code(),kept=['browserConsent','runConsentDialog'];
 const next=parse(read,{ecmaVersion:'latest',sourceType:'module'}).body.map(n=>{const own=read.slice(n.start,n.end);return kept.includes(n.id.name)?own:shortLocals(own).text}).join('');
 const made=new Map(parse(next,{ecmaVersion:'latest',sourceType:'module'}).body.map(n=>[n.id.name,next.slice(n.start,n.end)]));
 assert.deepEqual([...made.keys()].sort(),[...rewritten].sort());
 const body=text.slice(prefix.length);
 // The text holds other markers and stops where the next projection starts.
 assert.ok(body.endsWith('const INTEROP='));
 const tree=parse(body.replaceAll(/@prism:\w+@/g,m=>' '.repeat(m.length))+'0',{ecmaVersion:'latest',sourceType:'module'});
 let out='',from=0,replaced=0;
 for(const n of tree.body){
  if(!made.has(n.id?.name))continue;
  // The two new functions stand before the first one that is replaced.
  const extra=n.id.name==='issuerKeys'?made.get('issuerText')+made.get('issuerDocument'):'';
  out+=body.slice(from,n.start)+extra+made.get(n.id.name);from=n.end;replaced++;
 }
 assert.equal(replaced,rewritten.length-2);
 out+=body.slice(from);
 // The other functions keep their code. A limit or a path is now read from the model.
 for(const [before,after,count] of [
  ["l.pathname.startsWith('/oauth/identity/')",'l.pathname.startsWith(ISSUER.grants.routes.identity)',1],
  ["l.pathname==='/.well-known/openid-configuration'",'l.pathname===ISSUER.grants.routes.metadata',1],
  ["l.pathname==='/.well-known/jwks.json'",'l.pathname===ISSUER.grants.routes.keys',1],
  ["e.assets.get('/artifacts/oauth-protocol-model.json')",'e.assets.get(ISSUER.grants.routes.published)',1],
  ['e.subject.length>255','e.subject.length>ISSUER.grants.maxSubject',1],['limit:32}','limit:ISSUER.grants.sweep}',2]
 ]){
  assert.equal(out.split(before).length,count+1,before);out=out.replaceAll(before,after);
 }
 parts[at[0]]=prefix+out;
 return parts;
}
export function installIssuerPages(source,lib,host){
 const model=JSON.parse(local('models/issuer-pages.json')),{issuer}=source.runtime;
 assert.deepEqual(Object.keys(model),sections);
 for(const name of sections)assert.ok(!Object.hasOwn(issuer,name));
 assert.equal(model.grants.maxSubject,255);assert.equal(model.grants.sweep,32);
 assert.deepEqual(Object.values(model.grants.routes),['/oauth/identity/','/.well-known/openid-configuration','/.well-known/jwks.json','/artifacts/oauth-protocol-model.json']);
 changeIssuerPages(lib.drivers.edgeHost);
 changer(source,lib,host)('compiler.edgeHost',output=>{
  const checks=output.checks.find(c=>c.error==='INVALID_ISSUER_POLICY').unless.$all;
  assert.deepEqual(checks[0],{$equal:[{$length:{$keys:{$input:'issuer'}}},7]});
  checks[0].$equal[1]+=sections.length;
  // Keep discovery last so origin rebinding still targets discovery alone.
  checks.splice(-1,0,...sections.map(name=>fixed(name,host.blake3Hex(Buffer.from(canonical(model[name]))))));
 });
 // The parent's compiler takes no other issuer. Its child does.
 return ()=>{Object.assign(issuer,model)};
}
