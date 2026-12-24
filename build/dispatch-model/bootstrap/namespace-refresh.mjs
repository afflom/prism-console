// The release page and the drawer have separate consumers of the same
// namespace. A later drawer read supersedes only the drawer projection.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {parseExpressionAt} from 'acorn';
import {helpers,refreshDigest} from '../verifier/signing-journey.mjs';
const sha=text=>createHash('sha256').update(text).digest('hex');
export function installNamespaceRefresh(source,lib){
 const parts=lib.drivers.controller,name='refreshPersonalNamespacePrisms',prefix='async function '+name+'(';
 assert.ok(source.runtime.browsing.collection);
 const indexes=parts.flatMap((part,i)=>typeof part==='string'&&part.includes(prefix)?[i]:[]);
 assert.equal(indexes.length,1);
 const [index]=indexes,text=parts[index],start=text.indexOf(prefix);
 assert.equal(start,text.lastIndexOf(prefix));
 const {end}=parseExpressionAt(text,start,{ecmaVersion:'latest'});
 let body=text.slice(start,end);
 assert.equal(sha(body),new Map(helpers).get(name));
 function edit(before,after){
  assert.equal(body.split(before).length,2,before);
  body=body.replace(before,()=>after);
 }
 const stale='refreshPersonalNamespacePrisms.active!==ticket||state.custody!==custody||!sameRecord(browseSigner(),signer)';
 edit("c('personalSignIn');","refreshPersonalNamespacePrisms.active=null;c('personalSignIn');");
 edit('const ns=journeyOwner();','const ticket=refreshPersonalNamespacePrisms.active=drawerRequest={},custody=state.custody,signer=browseSigner(),ns=journeyOwner();');
 edit(',d=await journeyAsk', ';if('+stale+')return [];const d=await journeyAsk');
 edit('const a=Array.isArray','if('+stale+')return [];const a=Array.isArray');
 edit('mergePersonalPrisms(a);','if(drawerRequest===ticket)mergePersonalPrisms(a);');
 edit('catch(f){c(', 'catch(f){if('+stale+')return [];c(');
 assert.equal(sha(body),refreshDigest);
 parts[index]=text.slice(0,start)+body+text.slice(end);
}
