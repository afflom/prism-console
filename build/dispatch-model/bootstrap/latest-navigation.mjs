// A URI is not a request identity. In particular A → B → A must not
// let the first A commit after the second one. Keep the token off the
// serialized browser state. Blank submissions do not start a request.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {parseExpressionAt} from 'acorn';
import {helpers,orderDigests} from '../verifier/browsing.mjs';

export function installLatestNavigation(source,lib){
 const parts=lib.drivers.controller,name='openBrowserUri',prefix='async function '+name+'(';
 const matches=parts.flatMap((text,i)=>typeof text==='string'&&text.includes(prefix)?[i]:[]);
 assert.equal(matches.length,1);
 const [index]=matches,text=parts[index],start=text.indexOf(prefix);
 assert.equal(start,text.lastIndexOf(prefix));
 const {end}=parseExpressionAt(text,start,{ecmaVersion:'latest'});
 let body=text.slice(start,end);
 const ordered=!!source.runtime.browsing.flows;
 const expected=ordered?orderDigests[name]:new Map(helpers).get(name);
 assert.equal(createHash('sha256').update(body).digest('hex'),expected);
 function change(from,to){
   assert.equal(body.split(from).length,2,from);
   body=body.replace(from,()=>to);
 }
 const guard='if(openBrowserUri.active!==request)return;';
 change('if(!a)return;','if(!a)return;const request=openBrowserUri.active={};');
 // In the ordered model the flow continues after a step returns, so
 // each write needs a guard. The original has one synchronous commit.
 if(ordered){
   for(const step of ['local','keep','visit','describe'])change(step+'(){',step+'(){'+guard);
   change('show:renderBrowserSurface','show(){'+guard+'renderBrowserSurface()}');
 }else{
   change('d.doc=b||',guard+'d.doc=b||');
 }
 change('d.doc={uri:a,kind:browse.failed',guard+'d.doc={uri:a,kind:browse.failed');
 parts[index]=text.slice(0,start)+body+text.slice(end);
}
