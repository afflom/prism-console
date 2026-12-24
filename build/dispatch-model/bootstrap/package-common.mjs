import {previewAdapter} from './preview-adapter.mjs';
// Materialize a shared Testnet package from independently reviewed inputs.
// Only public model and key data travel with the immutable package.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {canonical} from '../verifier/canonical.mjs';
import {commonSlotRequest} from '../verifier/publisher-installation.mjs';
import {reconstructParent151} from '../verifier/publisher-rehearsal.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
export function packageCommon(out,bytes,modelBytes,oauthKeys,pins){
 const archive=reconstructParent151();
 const spec=commonSlotRequest(bytes,modelBytes,oauthKeys,pins,archive);
 const request=Buffer.from(canonical(spec)),requestSha256=sha(request);
 assert.equal(requestSha256,pins.requestSha256,'Unexpected shared installation request');
 // Inline the same adapter used by the reviewed serving route.
 const graph=read('publisher/graph-post.mjs').replace('export async function graphPost','async function graphPost');
 const common=read('publisher/common-slot.mjs').replace("import {graphPost} from './graph-post.mjs';\n",()=>graph);
 const shell=read('publisher/shell-cache.mjs').replace('export function shellRequest','function shellRequest');
 const imports=common.replace("import {shellRequest} from './shell-cache.mjs';",()=>shell)
   .replace("import {readTestnetOrigin} from '../verifier/testnet-origin.mjs';",'')
   .replace("import {openMaterialized} from './materialized.mjs';",'');
 const model=read('verifier/testnet-origin.mjs').replace(/^import .*;$/gm,'');
 const pinned=[imports,model,previewAdapter(read('publisher/materialized.mjs'),bytes)].join('\n');
 const entry=`import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {openCommonSlot} from './pinned.mjs';
const read=name=>readFileSync(new URL(name,import.meta.url));
export async function openSlot({origin,ledgerSha256,database,directory,identityPeer,openid}){
 const request=read('publisher-installation-request.json');
 assert.equal(createHash('sha256').update(request).digest('hex'),'${requestSha256}');
 const spec=JSON.parse(request);
 assert.equal(spec.authorization.origin,origin);
 return openCommonSlot({origin,ledgerSha256,database,directory,identityPeer,openid,
   bytes:read('publisher-testnet.json'),imageSha256:spec.imageSha256,
   modelBytes:Buffer.from('${Buffer.from(modelBytes).toString('base64')}','base64'),modelSha256:spec.modelSha256,
   authorization:{...spec.authorization,key:JSON.parse(Buffer.from('${Buffer.from(canonical(oauthKeys.keys[0])).toString('base64')}','base64'))}});
}
`;
 const files={'publisher-testnet.json':bytes,'publisher-installation-request.json':request,
   'storage.mjs':read('publisher/storage.mjs'),'slot.mjs':entry,'recovery-1.51.0.json':archive,'pinned.mjs':pinned};
 mkdirSync(out,{mode:0o700});
 const write=(name,data)=>writeFileSync(join(out,name),data,{flag:'wx',mode:0o600});
 const hashes=[];
 for(const [name,data] of Object.entries(files)){
   write(name,data);
   hashes.push(sha(data)+'  '+name+'\n');
 }
 const manifest=hashes.join('');
 write('SHA256SUMS',manifest);
 return {origin:spec.authorization.origin,imageSha256:spec.imageSha256,requestSha256,packageManifestSha256:sha(manifest)};
}
