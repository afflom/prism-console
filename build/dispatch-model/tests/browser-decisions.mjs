import {traceOperations} from '../verifier/browser-operations.mjs';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {loadHost,boot,sourcePath} from './runtime.mjs';
import {installBrowserDecisions,uiPath} from '../bootstrap/browser-decisions.mjs';
import {verifyBrowser} from '../verifier/browser-decisions.mjs';
import {inventory} from '../verifier/browser-inventory.mjs';
import {launch,observe} from './browser-reload.mjs';
const sha=data=>createHash('sha256').update(data).digest('hex');
const raw=readFileSync('build/handoff-files-seed.json');
assert.equal(sha(raw),'41a1919f6ec65e4c5218b65c7c297ff9dbf63de341fe0a6162648bf7f0e3b53d');
const seed=JSON.parse(raw);
const host=await loadHost(seed.assets['/artifacts/edge-translator-shim.js'].bodyText);
const parent=await installBrowserDecisions(seed,host);
writeFileSync("build/browser-parent.json",JSON.stringify(parent));
const decode=b=>host.decodeKernelBundle(b,null,b.manifest.sha256,0,new Set(),'fixture');
const decoded=await decode(parent);
const compile=await boot(host,decoded.wasmBytes,decoded.assets);
const control='home-open-explorer-btn';
const edits=[{op:'submitForm',control:'setRoute/'+control,value:{text:'testnet',selected:[],path:[],state:''}}];
const response=await compile({action:'rebuild_workspace',context:{view:'bundle',expectedSource:parent.manifest.sourceBlake3,edits}});
assert.ok(!response.isError,response.structuredContent.code);
const child=response.structuredContent.bundle;
writeFileSync("build/browser-child.json",JSON.stringify(child));

const ui=b=>JSON.parse(b.assets[uiPath].bodyText);
const expected=ui(parent);
const binding=expected.interactions.find(e=>e.target===control);
assert.equal(binding.parameters.route,'explorer');
binding.parameters.route='testnet';
expected.modelKappa=ui(child).modelKappa;
assert.deepEqual(ui(child),expected);
const report={edits,environment:'local fixture',node:process.version};
for(const [name,bundle] of Object.entries({seed,parent,child})){
  const rawRecords=inventory(bundle);
  const records=name==='seed'?rawRecords:traceOperations(rawRecords,JSON.parse(bundle.assets[sourcePath].bodyText));
  writeFileSync('build/browser-'+name+'-inventory.json',JSON.stringify(records,null,2));
  report[name]={sha256:sha(JSON.stringify(bundle)),decisions:records.length,
    origins:Object.fromEntries(Object.entries(Object.groupBy(records,x=>x.origin)).map(([k,v])=>[k,v.length]))};
  if(name!=='seed')report[name].projection=verifyBrowser(bundle);
}
function reject(path,from,to,reason){
  const asset=child.assets[path];
  const bodyText=asset.bodyText.replace(from,to);
  assert.notEqual(bodyText,asset.bodyText);
  const altered={...child,assets:{...child.assets,[path]:{...asset,bodyText}}};
  assert.throws(()=>verifyBrowser(altered),reason);
}
reject('/index.html','id="'+control+'"','',/Document differs/);
reject('/brand-theme.css','color:','background:',/Stylesheet differs/);
reject('/manager-app.js',"'drawer.open':openDrawer","'drawer.open':closeDrawer",/Mismatch in library/);
report.rejected=['missing target','altered style','substituted callback'];
const browser=await launch();
try{
  report.browser=browser.version();
  report.parent.observed=await observe(browser,host,decoded,control,'explorer',response.structuredContent.bundleBlake3);
  report.child.observed=await observe(browser,host,await decode(child),control,'testnet');
}finally{await browser.close()}
writeFileSync('build/browser-decisions.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
