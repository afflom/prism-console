import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {tmpdir} from 'node:os';
import {browserInstallation,checkedOrigin} from '../verifier/browser-installation.mjs';
import {reviewHostedBrowser,sha} from '../verifier/hosted-browser.mjs';
import {captureSubject} from '../verifier/browser-capture.mjs';
import {canonical} from '../verifier/canonical.mjs';
const bridge=resolve(process.argv[2]),pack=x=>Buffer.from(canonical(x));
const verifier=await import(join(bridge,'verifier/publisher-installation.mjs'));
const folder=mkdtempSync(join(tmpdir(),'browser-installation-'));
try{
 for(const modeled of [false,true]){
   const path=join(bridge,'build',modeled?'review-slot.json':'publisher-testnet.json');
   const model=join(bridge,'tests/review-origin.json');
   const image=readFileSync(path);
   const env=modeled?{PRISM_TESTNET_IMAGE:path,PRISM_TESTNET_MODEL:model,
     PRISM_MODEL_PIN:'8829fb49d2aeab4b7460cd7739fa1db7dac3660ee42228f67af85dee5f07f10c',
     PRISM_IMAGE_PIN:'6dec2709385b40d13271df05cbdcbcbff8735a12accbd8e0c424747ee38f6998',
     PRISM_REQUEST_PIN:'4c17b0b1c16116b106db41cd6f18c98e9dacdc9dd28ca4dfa2b922a706715672'}:{};
   const request=modeled?JSON.parse(readFileSync(join(bridge,'build/review-v2/publisher-installation-request.json'))):verifier.installationRequest(image);
   const receipt=pack({type:'prism.publisher.installation.v1',publisher:request.publisher,scope:request.scope,
     requestSha256:sha(pack(request)),status:'installed',bundleSha256:sha(image),entryPointSha256:request.entryPointSha256,
     ledgerSha256:sha('ledger'),slotSha256:sha('slot'),recoveryReportSha256:sha('recovery')});
   env.PRISM_RECEIPT_PIN=sha(receipt);
   const run=opts=>browserInstallation(bridge,verifier,folder,receipt,opts);
   const {bytes,installation}=run(env);
   const subject=captureSubject(installation);
   const replay=subject=>{
     const indexBytes=pack({type:'prism.browser.review.v1',subject,engine:'Chromium 1.2.3.4',rows:[]});
     return reviewHostedBrowser({bytes,installation,indexBytes,reviewPin:sha(indexBytes)});
   };
   const result=replay(subject);
   assert.equal(result.incomplete.length,37);
   assert.equal(result.environment.origin,modeled?'https://review.test':undefined);
   assert.throws(()=>replay({...subject,origin:'https://other.test'}));
   assert.throws(()=>run({...env,PRISM_RECEIPT_PIN:sha('other')}));
   if(modeled){
     assert.throws(()=>run({...env,PRISM_IMAGE_PIN:undefined}));
     assert.throws(()=>run({...env,PRISM_TESTNET_MODEL:folder}));
     const pkg={...env,PRISM_PACKAGE_DIR:join(bridge,'build/review-v2'),PRISM_SLOT_PIN:sha('slot'),
       PRISM_PACKAGE_PIN:'69fb0b5bfe6887816eb112b745f37ca30a3b62c5027c9927cfeb315839facbcd'};
     const bound=run(pkg).installation,subjectWithPackage=captureSubject(bound);
     const review=subject=>{
       const indexBytes=pack({type:'prism.browser.review.v1',subject,engine:'Chromium 1.2.3.4',rows:[]});
       return reviewHostedBrowser({bytes,installation:bound,indexBytes,reviewPin:sha(indexBytes)});
     };
     assert.equal(review(subjectWithPackage).environment.packageManifestSha256,pkg.PRISM_PACKAGE_PIN);
     assert.equal(subjectWithPackage.requestSha256,pkg.PRISM_REQUEST_PIN);
     assert.throws(()=>review(subject));
     assert.throws(()=>replay(subjectWithPackage));
     for(const key of ['requestSha256','packageManifestSha256']){
       assert.throws(()=>review({...subjectWithPackage,[key]:sha('wrong')}));
       assert.throws(()=>captureSubject({...bound,[key]:undefined}));
     }
     for(const key of ['PRISM_SLOT_PIN','PRISM_PACKAGE_PIN','PRISM_PACKAGE_DIR'])
       assert.throws(()=>run({...pkg,[key]:undefined}));
     assert.throws(()=>run({...pkg,PRISM_PACKAGE_PIN:sha('other')}));
     assert.throws(()=>run({...env,PRISM_REQUEST_PIN:sha('other')}));
   }
 }
 for(const site of ['https://prism.uor.foundation','http://review.test','https://review.test/other'])assert.throws(()=>checkedOrigin(site));
 console.log('Two verified fixture paths. Empty reviews each retain 37 incomplete journeys.');
}finally{rmSync(folder,{recursive:true,force:true})}
