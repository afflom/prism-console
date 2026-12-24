import {providerImages} from '../verifier/combined-origin.mjs';
// Shared isolated package for browser handoffs. No external publisher.
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {tmpdir} from 'node:os';
import {mkdtempSync,readFileSync,writeFileSync,rmSync,mkdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {canonical} from '../verifier/canonical.mjs';
import {createWorkspace,startWorkspace,recoverWorkspace} from '../publisher/on-demand.mjs';
import {modeledRequest} from '../verifier/publisher-installation.mjs';
import {materializedOperator} from '../publisher/adapter.mjs';
import {exportInstallation} from '../publisher/export-installation.mjs';
import {interruptAndRecover,checkExport} from './interrupted-activation.mjs';
import {disposableIssuer} from './disposable-issuer.mjs';
export const sessionReview='ce175d47cd622ae26c44186b2ddee417a03706d4f7da9b597cffdbc85390e62a';
export const resetReview='4fb5dfd8e12b6176b3192b6d5f17fd741f22acf5b4bac029584b30a71ef5dc71';
const reviewedImages=new Map([
 ['f57cd66fc0484dbfad343d9dedc5bc23eb9d638223954d7cc6a046f123135403','publisher-enrollment-review.json'],
 ['9f5fe4e917bc1ae7415590a79a3d4cae12d88faae2a6f208ed555ca0613c3c95','publisher-combined-enrollment-review.json'],
 ['1dd64480be4487c779a5d345300a41eca32dd55506b028f63258f3ef864ac27c','publisher-self-test-review.json'],
 ['e24d805dc48d7cbecf7556a88c5885ac3d7fe326a3b99eec96cb8a5206bc7bac','publisher-shared-enrollment-review.json'],
 ['2ba3524f17974a9bb0f27667cfafd13f704c577ff9b037ce17f6a60ace284402','publisher-signing-review.json'],
 [sessionReview,'publisher-session-review.json'],
 [resetReview,'publisher-reset-review.json']
]);
export async function withDisposableWorkspace(exercise,stewardControl,issuedCertificates=[],governance=false){
const dir=mkdtempSync(join(tmpdir(),'private-member-'));
const sha=x=>createHash('sha256').update(x).digest('hex');
let running,server,failed;
try{
 const {model,keys}=await disposableIssuer();
 // Keep the new issuer key pairs in memory. Take only the origin and
 // public client metadata from the reviewed second-origin fixture.
 if(reviewedImages.has(process.env.PRISM_DISPOSABLE_IMAGE_SHA256)){
   const raw=readFileSync(new URL('./combined-review-origin.json',import.meta.url));
   assert.equal(sha(raw),'ac1e5102b8ec712cccddd68c2aba28d8e22e4cd2bad13c3b6908773cae696b04');
   const {origin,peerAudience,client}=JSON.parse(raw);
   Object.assign(model,{origin,peerAudience,client});
 }
 const workspace=join(dir,'workspace'),packageDirectory=join(dir,'package'),memberProfile=join(dir,'member');
 const modelBytes=Buffer.from(canonical(model)),path=join(dir,'model.json'),modelSha256=sha(modelBytes);
 writeFileSync(path,modelBytes);
 const root=resolve(import.meta.dirname,'..');
 const historical='dd10b70172628177746a221727efc2beaf82ec2873084f0966b8bade42de24f6';
 const imageSha256=process.env.PRISM_DISPOSABLE_IMAGE_SHA256??historical;
 const file=new Map([
   ...reviewedImages,
   ['433f5b29623504bf87271cf7913281c75d7112aa610333360ffa51247e1ba89f','publisher-combined-browser-bound.json'],
   ['b2414887ea4a2577dd863eb065844b8b6afe5712bb3cfa847da7731fc9a0ebc6','publisher-shared-browser-bound.json'],
   ['d5e40d055a6745ce37864b92fa5153b54459ef51deb4f9492848ce4cac774fde','publisher-issuer-transport-bound.json'],
   ['ed96eadf29fda6776b4f3e8120fc7b262c7b009cfc6a0bafc7c37d240b9a34f3','publisher-combined-bound.json'],
   ['a90056ef051ab03a53e33dc0205b828d2eca73d1da6a374061d7b86a26a400b7','isolated-live-version.json'],
   ['f1095ed2cb20b8abfb2ff5639e04a0f4ab3cf7648b831dc36e190f77e8eac7c1','isolated-cimd.json'],
   ['63210fd15e75860c1b3439d6b317f3e6baca447b6e789ad8c2887fa1545a7b49','isolated-issuer-browser-checks.json'],
   ['2faa484a3e616e00663b091d00703b9699f6c54285b4ad62c8771f8632c1d520','isolated-issuer-registration.json'],
   ['97d445f62fa89fe761693df4287424f01e9924524571e674145fe7bd732c62bb','isolated-issuer-requests.json'],
   ['ad5d42da0af0023104c988e5ae0f1c3a6fc1f2835ff94f5d3fcee07971a1cd1c','isolated-editor.json'],
   ['7aed16fbc0b612dfc280ce97622bcde83b25beca3faad01ebc23d7e727593c6d','isolated-handoff.json'],
   ['a54154f225e101dd7f3d33eb2ca72dfb6fa66358766c0c25bd15e1c8ebfd3a27','isolated-custody.json'],
   ['f440024de065d4c773976c57ec93d99ff8003e053c5681081b61035b6ca86dd2','isolated-address.json'],
   [historical,'replay-bound/visible.json'],
   ['bc92b613bd00f0468b122da0e476d741ca1d4003d95ed5408566c22f7f276951','isolated-identity.json'],
   ['9de86d5cdcd97990484b010545d31aa02bd75be8677eb9974561fb69f0768b27','isolated-handle.json']
 ]).get(imageSha256);
 assert.ok(file,'Unknown disposable workspace image');
 const imagePath=join(root,'build',file),image=readFileSync(imagePath);
 assert.equal(sha(image),imageSha256,'Different disposable workspace image');
 const request=modeledRequest(image,modelBytes,{modelSha256,imageSha256});
 const requestSha256=sha(canonical(request));
 const packageManifestSha256=execFileSync(process.execPath,['bootstrap/package-slot.mjs',packageDirectory,
   governance?'--model-governance':'--model-materialized',path,modelSha256,imagePath,imageSha256,requestSha256],{encoding:'utf8',cwd:root}).trim();
 const review={origin:model.origin,imageSha256,requestSha256,packageManifestSha256};
 const directory={type:'prism.publisher.directory.v1',publisher:'uor://uor.foundation',issuedCertificates:structuredClone(issuedCertificates)};
 const pair=generateKeyPairSync('ed25519');
 let identityPeer;
 const config={stewardControl,modelBytes,review,packageDirectory,bindings:()=>({directory,openid:{keys},identityPeer}),
   authorizationKey:pair.publicKey.export({format:'jwk'}),
   authorize:bytes=>sign(null,bytes,pair.privateKey).toString('base64url')};
 const operator=materializedOperator(workspace,config);
 const pins=createWorkspace(workspace,operator);
 await interruptAndRecover(workspace,config,pins,operator);
 running=await startWorkspace(workspace,operator);
 const out=join(dir,'export');
 exportInstallation(workspace,config,out);
 const checked=checkExport(workspace,config,pins);
 const installed=JSON.parse(readFileSync(join(out,'verified.json')));
 const receipt=readFileSync(join(out,'receipt.json')),recovery=readFileSync(join(out,'recovery.json'));
 assert.deepEqual(installed,checked.installed);
 assert.deepEqual(receipt,checked.receipt);
 assert.deepEqual(recovery,checked.recovery);
 const {signature}=checked;
 server=createServer(async(req,res)=>{
   try{
     assert.equal(req.headers.host,'127.0.0.1:'+server.address().port);
     const headers=new Headers(req.headers);
     for(const key of ['host','connection','content-length'])headers.delete(key);
     const chunks=[];for await(const c of req)chunks.push(c);
     const reply=await running.route.fetch(new Request(model.origin+req.url,{method:req.method,headers,
       body:chunks.length?Buffer.concat(chunks):undefined}));
     res.writeHead(reply.status,Object.fromEntries(reply.headers));
     res.end(Buffer.from(await reply.arrayBuffer()));
   }catch(e){failed=e;res.writeHead(500);res.end()}
 });
 mkdirSync(memberProfile,{mode:0o700});
 server.keepAliveTimeout=120000;
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const origin='http://127.0.0.1:'+server.address().port;
 await exercise({workspace,packageDirectory,modelPath:path,authorizationKey:config.authorizationKey,exportDirectory:out,origin,installed,model,image,imageSha256,memberProfile,receipt,recovery,signature,request,pins,directory,
   get gateway(){return running.gateway},
   // Only the next cold start sees the test operator binding.
   setTestIdentityPeer(binding){identityPeer=binding},
   fetch:req=>running.route.fetch(req),
   async restart(){
     await running.stop();
     assert.throws(()=>exportInstallation(workspace,config,join(dir,'inactive')));
     running=await startWorkspace(workspace,operator);
     assert.deepEqual(checkExport(workspace,config,pins).installed,installed);
   }});
 if(failed)throw failed;

 await running.stop();
 await recoverWorkspace(workspace,operator,true);
 await assert.rejects(startWorkspace(workspace,operator),/Workspace retired/);
}finally{
 server?.close();
 server?.closeAllConnections();
 await running?.stop();
 rmSync(dir,{recursive:true,force:true});
}
}

// The shared installer also runs older fixtures outside the provider
// suite. Extend it only with reviewed images and reject competing paths.
for(const {projected,projectionPath} of providerImages){
 assert.match(projectionPath,/^build\/[a-z0-9-]+\.json$/);
 const file=projectionPath.slice('build/'.length);
 if(reviewedImages.has(projected))assert.equal(reviewedImages.get(projected),file);
 else reviewedImages.set(projected,file);
}
