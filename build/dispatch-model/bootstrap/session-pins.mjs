// Preserve hidden pins and scope the active list to the signed-in subject.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {drawerOrderDigests,pinDigests} from '../verifier/browsing.mjs';
import {displaySessionDrawer} from '../verifier/driver-instructions.mjs';
const sha=s=>createHash('sha256').update(s).digest('hex');
export function installSessionPins(source,lib){
 const parts=lib.drivers.controller,start='function savePersonalPins(',boundary='const drawerRequest=';
 const hits=parts.flatMap((s,i)=>typeof s==='string'&&s.includes(start)?[i]:[]);
 assert.equal(hits.length,1);
 const [i]=hits,text=parts[i],a=text.indexOf(start),b=text.indexOf(boundary,a),c=text.indexOf('function mergePersonalPrisms(',b);
 assert.equal(sha(text.slice(a,b)),drawerOrderDigests.savePersonalPins);
 assert.equal(sha(text.slice(b,c)),displaySessionDrawer);
 const next=readFileSync(new URL('../src/session-pins.js',import.meta.url),'utf8').replaceAll(/\n */g,'');
 const mid=next.indexOf(boundary);
 assert.equal(sha(next.slice(0,mid)),pinDigests.savePersonalPins);
 assert.equal(sha(next.slice(mid)),pinDigests.drawerRequest);
 parts[i]=text.slice(0,a)+next+text.slice(c);
}
