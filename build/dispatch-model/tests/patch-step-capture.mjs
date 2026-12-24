// Intercept the installed asset in Chromium. A version helper on another
// build cannot supply step evidence for this one.
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {createSessionRecorder,sha} from '../verifier/browser-capture.mjs';

const origin='https://capture.test',path='/artifacts/edge-translator-shim.js';
const ledger={kind:'publisher-testnet',publisher:'uor://uor.foundation',installationSha256:sha('installation'),ledgerSha256:sha('ledger')};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
try{
 const paths=process.argv.slice(2);
 assert.equal(paths.length,2);
 const images=paths.map(path=>readFileSync(path));
 const sources=images.map(raw=>JSON.parse(raw).assets[path].bodyText);
 assert.ok(sources[0].includes('function semverIsPatch('));
 assert.ok(sources[1].includes('function versionAllows(')&&!sources[1].includes('function semverIsPatch('));
 for(const [i,bundleBytes] of images.entries()){
   for(const [j,body] of sources.entries()){
     const page=await browser.newPage();
     const rec=createSessionRecorder({ledger,bundleBytes});
     await rec.attachPage(page,origin);
     await page.route('**/*',route=>route.fulfill({status:200,headers:{'x-prism-ledger':ledger.ledgerSha256},
       body:new URL(route.request().url()).pathname===path?body:'<title>Capture</title>'}));
     await page.goto(origin);
     await page.evaluate(path=>fetch(path).then(r=>r.text()).then(()=>true),path);
     await rec.flush();
     assert.equal(rec.responsesOffLedger,0);
     const evidence=rec.evidenceForStep(path+'#semverIsPatch');
     if(i===j)assert.equal(evidence.responseDigest,sha(body));
     else assert.equal(evidence,null);
     await page.close();
   }
 }
 console.log('Two installed patch controls captured, both cross-image substitutions refused');
}finally{await browser.close()}
