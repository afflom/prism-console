import {packRuntime} from './pack-runtime.mjs';
import {writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {installStudioTypes} from './studio-types.mjs';
import {installIntentContracts} from './intent-contracts.mjs';
import {measureEvidenceCapacity} from '../verifier/evidence-capacity.mjs';
import {loadHost} from '../tests/runtime.mjs';
export async function extend(base){
 const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const studio=await installStudioTypes(base,host);
 console.log('Studio',JSON.stringify(studio).length);
 const child=await installIntentContracts(studio,host);
 const bytes=Buffer.from(JSON.stringify(child));
 console.log('Extended',bytes.length,createHash('sha256').update(bytes).digest('hex'));
 writeFileSync('build/extended-runtime.json',bytes);
 console.log(measureEvidenceCapacity(child));
 const packed=await packRuntime(child);
 const image=Buffer.from(JSON.stringify(packed));
 console.log('Packed',createHash('sha256').update(image).digest('hex'),measureEvidenceCapacity(packed));
 writeFileSync('build/runtime-expanded.json',image);
}
