// Isolated OAuth model experiment. Never rewrite the production image.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {effectLedgers} from '../verifier/effect-ledgers.mjs';
import {readTestnetOrigin} from '../verifier/testnet-origin.mjs';
const args=process.argv.slice(2);
const bindClientCheck=args.at(-1)==='--bind-client-check';
if(bindClientCheck){
 args.pop();
 assert.ok(['--issuer-browser-checks','--live-version'].includes(args[0]));
}
const signing=args[0]==='--model-signing';
const identity=['--live-version','--identity-browser','--handle-browser','--peer-address','--custody-commit','--handoff-transaction','--transaction-editor','--issuer-requests','--issuer-registration','--issuer-browser-checks'].includes(args[0]);
const reviewed=identity||args[0]==='--reviewed-origin';
const ownership=reviewed||['--model-ownership','--bound-issuer'].includes(args[0]);
const variant=identity||signing?effectLedgers.find(([flag])=>flag===(identity?args[0]:'--signing-machine')):null;
if(identity||signing)assert.ok(variant,'Unrecognized ledger image');
const raw=readFileSync(variant?'build/publisher-'+variant[1]+'.json':ownership?'build/publisher-studio-ownership.json':'build/publisher-studio-review.json');
const sha=x=>createHash('sha256').update(x).digest('hex');
assert.equal(sha(raw),variant?variant[3]:ownership?'0305ecf7e058ede36374239da387b76aaec7fafdb14e84d2d23d4a40509f1d7d':'574b3a3e86670c20c8a132b7dc3a34cd826d56224df8d4ae915dddb9759d8660');
const pack=x=>Buffer.from(JSON.stringify(x));
const current='https://prism.uor.foundation';
const bound=reviewed||args[0]==='--bound-issuer';
const custom=signing||ownership||args[0]==='--model';
assert.ok(custom?args.length===4:args.length===0||(args.length===1&&args[0]==='--peer'));
const model=readTestnetOrigin(readFileSync(custom?args[1]:'tests/bridge-origin.json'),
 custom?args[2]:'ed00076989cfd21b0984fd548962efbc6997f37fc5d27f404c0be99f09ef0dc8');
const {origin,peerAudience,client}=model;
if(bound&&(!reviewed||model.openid))assert.equal(model.openid?.jwksPath,'/oauth/identity/jwks.json');
const local=x=>JSON.parse(JSON.stringify(x).replaceAll(current,origin));
const discovery=value=>{
 const result=local(value);
 if(model.openid.jwksPath)result.jwks_uri=origin+model.openid.jwksPath;
 return result;
};
const edge='/artifacts/edge-translator-shim.js',library='/artifacts/prism-runtime-library.json',oauth='/artifacts/oauth-protocol-model.json';
const doc=JSON.parse(raw),host=await loadHost(doc.assets[edge].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
const [source,lib]=[sourcePath,library].map(p=>JSON.parse(doc.assets[p].bodyText));
source.models[oauth]=local(source.models[oauth]);
source.models[oauth].selfClientMetadata=client;
// Bind only the origin-dependent CIMD equality to the reviewed model.
// Never infer the expected value from a runtime response.
const clientCheck=model=>model.userJourneys.find(j=>j.id==='J-23-mcp-oauth-cimd-compliance').probe.checks;
const ui='/artifacts/console-ui-model.json';
if(bindClientCheck){
 const checks=clientCheck(source.models[ui]);
 assert.deepEqual(checks[0],['clientId','equals',current+'/oauth/client-metadata.json']);
 assert.equal(client.client_id,origin+'/oauth/client-metadata.json');
 checks[0][2]=client.client_id;
}
for(const key of ['oauth.resourceIndicator','oauth.authorize','oauth.exchange','ingress.client','ingress.authorize',
                  'rpc.authenticationRequired','edge.response',...(reviewed?['protocol.replay']:[])]){
 const old=source.runtime.services[key];
 if(key==='protocol.replay'){
   const text=JSON.stringify(old);
   assert.equal(text.split(current).length,3);
   assert.ok(text.includes('"oauth.resourceIndicator","'+current+'/mcp/"'));
   assert.ok(text.includes('"authorizationServerMetadata","issuer"]},"'+current+'"'));
 }
 const fn=lib.kernel.functions.find(f=>f.service===key);
 const layout=x=>host.blake3Hex(Buffer.from(canonical(x)));
 if(fn.layouts)assert.deepEqual(fn.layouts,[layout(old)],key);
 source.runtime.services[key]=local(old);
 if(fn.layouts)fn.layouts=[layout(source.runtime.services[key])];
}
source.library='blake3:'+host.blake3Hex(pack(lib));
assets.set(sourcePath,{body:pack(source)});
assets.set(library,{body:pack(lib)});
async function build(bytes){
 const send=await boot(host,bytes,assets);
 const r=await send({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.ok(!r.isError,JSON.stringify(r.structuredContent).slice(0,200));
 return r.structuredContent.bundle;
}
const peer=custom||process.argv.includes('--peer');
let compiler=wasmBytes;
if(peer){
 // Project a compiler whose interop check pins only the isolated audience.
 // Its input must still match the previous compiler until that step completes.
 const key='compiler.edgeHost',plan=source.runtime.services[key];
 const fn=lib.kernel.functions.find(f=>f.service===key);
 const layout=()=>host.blake3Hex(Buffer.from(canonical(plan)));
 if(fn.layouts)assert.deepEqual(fn.layouts,[layout()]);
 const guard=plan.output.checks.find(c=>c.error==='INVALID_INTEROP_POLICY');
 // The identity compiler validates the lifetime separately. Preserve
 // that expression while moving the audience to the reviewed origin.
 const required=identity?guard.unless.$all.at(-1).$equal[1].$canonical:guard.unless.$equal[1].$canonical.$data;
 const expected=structuredClone(source.runtime.interop);
 if(identity)expected.maxAgeSeconds={$get:[{$input:'peer'},'maxAgeSeconds']};
 // Newer compilers hold a digest of these two and read them from the model.
 if(expected.exchange)for(const name of ['exchange','decisions'])expected[name]={$get:[{$input:'peer'},name]};
 assert.deepEqual(required,expected);
 required.audience=peerAudience;
 if(model.openid){
   const issuer=plan.output.checks.find(c=>c.error==='INVALID_ISSUER_POLICY');
   const pinned=issuer.unless.$all.at(-1).$equal[1].$canonical;
   assert.deepEqual(pinned.$data,source.runtime.issuer.discovery);
   pinned.$data=discovery(pinned.$data);
 }
 if(fn.layouts)fn.layouts=[layout()];
 source.library='blake3:'+host.blake3Hex(pack(lib));
 assets.set(sourcePath,{body:pack(source)});
 assets.set(library,{body:pack(lib)});
 compiler=Buffer.from((await build(wasmBytes)).wasmBase64,'base64');
 source.runtime.interop.audience=peerAudience;
 if(model.openid){
   source.runtime.issuer.discovery=discovery(source.runtime.issuer.discovery);
   if(!bound)source.models[oauth].openidConfiguration=structuredClone(source.runtime.issuer.discovery);
   if(!model.openid.jwksPath)source.models[oauth].jwks={keys:model.openid.keys};
 }
 assets.set(sourcePath,{body:pack(source)});
}
const child=await build(compiler);
assert.ok(pack(child).length<8388608);
console.log(sha(pack(child)),pack(child).length);
assert.ok(pack(await build(Buffer.from(child.wasmBase64,'base64'))).equals(pack(child)));
assert.deepEqual(JSON.parse(child.assets['/oauth/client-metadata.json'].bodyText),client);
if(bindClientCheck){
 const expected=JSON.parse(doc.assets[ui].bodyText);
 clientCheck(expected)[0][2]=client.client_id;
 delete expected.modelKappa;
 expected.modelKappa='blake3:'+host.blake3Hex(Buffer.from(canonical(expected)));
 assert.deepEqual(JSON.parse(child.assets[ui].bodyText),expected);
}
if(custom)writeFileSync(args[3],pack(child),{flag:'wx',mode:0o600});
else writeFileSync(peer?'build/isolated-peer.json':'build/isolated-oauth.json',pack(child));
