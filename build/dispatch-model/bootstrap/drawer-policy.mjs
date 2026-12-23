import assert from 'node:assert/strict';
import {parseExpressionAt} from 'acorn';
import {createHash} from 'node:crypto';
import {drawerOrderDigests,helpers,mediaDigests} from '../verifier/browsing.mjs';

const sha=text=>createHash('sha256').update(text).digest('hex');
export function drawerHelpers(parts,pins){
 const expected={...Object.fromEntries(helpers),...drawerOrderDigests,...mediaDigests};
 function change(name,edits){
  const declaration=name==='drawerRequest';
  const prefix=declaration?'const drawerRequest=':(['browseKey','syncPersonalPrismsIntoDrawer'].includes(name)?'async ':'')+'function '+name+'(';
  const hits=parts.flatMap((p,i)=>typeof p==='string'&&p.includes(prefix)?[i]:[]);
  assert.equal(hits.length,1,name);
  const [i]=hits,text=parts[i],start=text.indexOf(prefix);
  const {end}=parseExpressionAt(text,start+(declaration?prefix.length:0),{ecmaVersion:'latest'});
  const stop=end+Number(declaration);
  let body=text.slice(start,stop);
  assert.equal(sha(body),expected[name],name);
  for(const [from,to] of edits){
   assert.equal(body.split(from).length,2,from);
   body=body.replace(from,()=>to.replaceAll(/\n */g,''));
  }
  pins[name]=sha(body);
  parts[i]=text.slice(0,start)+body+text.slice(stop);
 }
 // Signer and credential equality, clearing on lock and namespace boundaries
 // are mandatory. The table can disable legacy import, never widen its scope.
 change('drawerRequest',[
  ['const legacy=browse.stores[store],owner=legacy+\':\'+account;', 'const policy=browse.collection.policy.pins,legacy=browse.stores[store],owner=legacy+\':\'+account;'],
  ['account===namespace?', 'policy.inherit&&account===namespace?'],
  ['if(scoped===null&&state[selection].length)', 'if(policy.copy&&scoped===null&&state[selection].length)'],
  ['syncPersonalPrismsIntoDrawer().catch(()=>{});void refreshPersonalNamespacePrisms()',`
   for(const op of browse.collection.policy.unlock){
    if(op==='drawer')syncPersonalPrismsIntoDrawer().catch(()=>{});
    else if(op==='namespace')void refreshPersonalNamespacePrisms();
    else throw Error(op);
   }`]
 ]);
 change('openDrawer',[
  ["syncPersonalPrismsIntoDrawer().catch(()=>{});el(b)?.focus();",`
   const policy=browse.collection.policy.onOpen;
   if(policy.refresh)syncPersonalPrismsIntoDrawer().catch(()=>{if(policy.onError)pushNotification(policy.onError.topic,policy.onError.text)});
   if(policy.focus)el(b)?.focus();`]
 ]);
 change('browseKey',[
  ["browseIs('signer',browseSigner())","browse.collection.policy.derive&&browseIs('signer',browseSigner())"],
  ['.catch(()=>null)', ".catch(error=>{if(browse.collection.policy.keyFailure==='omit')return null;throw error})"]
 ]);
 change('mergePersonalPrisms',[
  ['const h=new Map()', 'const policy=browse.collection.policy,h=new Map()'],
  ['if(!c.has(b[d]))', "if(policy.previous==='last'||!c.has(b[d]))"],
  ['if(!a)continue;', "if(!a||policy.incoming==='first'&&h.has(a))continue;"],
  ['state[i]=[...j,...h.values()]', "state[i]=policy.placement==='after'?[...j,...h.values()]:[...h.values(),...j]"]
 ]);
 change('syncPersonalPrismsIntoDrawer',[
  ['const i=graphValue(k,r),g=Array.isArray(i)?i:[];',`
   const i=graphValue(k,r);
   if(!Array.isArray(i)&&browse.collection.policy.missing!=='empty')return[];
   const g=Array.isArray(i)?i:[];`]
 ]);
}
