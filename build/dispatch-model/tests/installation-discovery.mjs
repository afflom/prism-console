// Local reviewer controls only. No publisher receipt or OAuth login.
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,randomBytes} from 'node:crypto';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {canonical} from '../verifier/canonical.mjs';
import {bindInstallationDiscovery} from '../verifier/installation-discovery.mjs';
import {publisherExpectations} from '../verifier/publisher-machine.mjs';
import {inventory,outcomes} from '../verifier/machine-journeys.mjs';
import {openCommonSlot} from '../publisher/common-slot.mjs';
import {initialize} from '../publisher/storage.mjs';
import {fixtureDirectory} from './runtime.mjs';
import {disposableIssuer} from './disposable-issuer.mjs';
import {reviewPins} from './measurement-images.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex'),random=()=>randomBytes(32).toString('hex');
const checkpoint=process.argv.includes('--checkpoint');
const bytes=readFileSync(checkpoint?'build/checkpoint-mcp.json':'build/split-issuer.json');
const bundle=JSON.parse(bytes),imageSha256=checkpoint?'d31e8ed86d439b8e29e2ce4fe11b0f8207dc9f78332444bc9f915210af57e2ba':'46293611f2d14cf6578944b039ae77d4ea870b3ebff56e1df9b38c89f391e801';
const {model,keys}=await disposableIssuer(),modelBytes=Buffer.from(JSON.stringify(model)),{origin}=model;
const modelSha256=sha(modelBytes),ledgerSha256=random(),receiptSha256=random(),slotSha256=random();
const ledger={kind:'publisher-testnet',publisher:'uor://uor.foundation',installationSha256:receiptSha256,ledgerSha256};
const verified={origin,imageSha256,receiptSha256,ledger,slotSha256};
const oauthKeys={keys:[{...generateKeyPairSync('ed25519').publicKey.export({format:'jwk'}),kid:'fixture',alg:'EdDSA',use:'sig'}]};
const binding={type:'prism.publisher.discovery.v1',...verified,modelSha256,oauthJwksSha256:sha(canonical(oauthKeys))};
const pin=sha(canonical(binding)),bind=(v=verified,m=modelBytes,k=oauthKeys,p=pin)=>bindInstallationDiscovery(bytes,v,m,k,p);
const installation=bind();
const admission={engines:['native','portable'],contradictions:[],allPassed:true};
const expected=(v=installation)=>publisherExpectations(bundle,origin,v.jwksSha256,admission,v.issuerDiscoverySha256,v);
const publisher=expected(),context={bundle,publisher,...inventory(bundle)};
const folder=mkdtempSync(join(tmpdir(),'private-projection-')),database=join(folder,'db');
let slot,refusals=0;
const refuse=fn=>{assert.throws(fn,assert.AssertionError);refusals++};
try{
 initialize(database,ledgerSha256);
 const authorization=checkpoint?{origin,clientId:origin+'/oauth/client-metadata.json',resource:origin+'/mcp',
   redirectUri:origin+'/oauth/callback',key:oauthKeys.keys[0]}:undefined;
 slot=await openCommonSlot({origin,authorization,bytes,imageSha256,modelBytes,modelSha256,ledgerSha256,database,directory:fixtureDirectory(),openid:{keys}});
 async function get(path){
   const res=await slot.fetch(new Request(origin+path));
   assert.equal(res.status,200);
   assert.equal(res.headers.get('x-prism-installation'),imageSha256);
   assert.equal(res.headers.get('x-prism-ledger'),ledgerSha256);
   return res.json();
 }
 const discovery=await get('/.well-known/openid-configuration'),issuer=await get('/oauth/identity/jwks.json');
 const original=readFileSync('build/common-signal.json');
 const prior=await openCommonSlot({origin,bytes:original,imageSha256:reviewPins['common-signal'],modelBytes,modelSha256,ledgerSha256,database,directory:fixtureDirectory(),openid:{keys}});
 try{
   const mixed=await (await prior.fetch(new Request(origin+'/oauth/identity/jwks.json'))).json();
   assert.equal(mixed.keys.length,6);
   refuse(()=>outcomes('MJ-20',[oauthKeys,{namespace:oauthKeys,issuer:mixed}],context));
 }finally{prior.close()}
 const docs=[publisher.metadata,publisher.servedMetadata.with(1,discovery)];
 const sets=[oauthKeys,{namespace:oauthKeys,issuer}];
 outcomes('MJ-19',docs,context);
 outcomes('MJ-20',sets,context);
 for(const k of ['slotSha256','imageSha256','receiptSha256','origin'])refuse(()=>bind({...verified,[k]:random()}));
 refuse(()=>bind({...verified,ledger:{...ledger,ledgerSha256:random()}}));
 refuse(()=>bind(verified,Buffer.from(JSON.stringify({...model,origin:'https://other.test'}))));
 refuse(()=>bind(verified,modelBytes,issuer));
 refuse(()=>expected({...installation}));
 refuse(()=>expected({...installation,issuerDiscoverySha256:random()}));
 refuse(()=>outcomes('MJ-19',docs.toReversed(),context));
 refuse(()=>outcomes('MJ-19',[docs[0],docs[1].with(1,{...discovery,issuer:'https://other.test'})],context));
 refuse(()=>outcomes('MJ-20',[issuer,sets[1]],context));
 refuse(()=>outcomes('MJ-20',[oauthKeys,{namespace:issuer,issuer:oauthKeys}],context));
 refuse(()=>outcomes('MJ-20',[oauthKeys,{namespace:oauthKeys,issuer:{keys:issuer.keys.toReversed()}}],context));
 const reused={keys:[model.openid.keys[1]]};
 refuse(()=>bind(verified,modelBytes,reused,sha(canonical({...binding,oauthJwksSha256:sha(canonical(reused))}))));
 assert.equal(sha(JSON.stringify(bundle)),imageSha256);
 if(checkpoint){
   const {prepareReplay}=await import('./machine-slot-replay.mjs');
   const {providerTarget}=await import('./provider-target.mjs');
   await providerTarget({origin,bytes,candidate:imageSha256,ledger:ledgerSha256,send:(url,init)=>slot.fetch(new Request(url,init))});
   const replay=await prepareReplay(bytes,installation);
   await replay(req=>slot.fetch(req));
 }
 console.log('Private issuer readback, local OAuth projections and',refusals,'refusals');
}finally{slot?.close();rmSync(folder,{recursive:true,force:true})}
