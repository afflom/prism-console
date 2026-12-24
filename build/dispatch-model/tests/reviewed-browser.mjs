import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {blake3} from '@noble/hashes/blake3';
import assert from 'node:assert/strict';
import {input,output,reviewedChild,reviewedSource} from './migration-inputs.mjs';
import {assembleComponent} from '../verifier/component.mjs';

const bytes=fs.readFileSync(input);
assert.equal(createHash('sha256').update(bytes).digest('hex'),reviewedChild);
const candidate=JSON.parse(bytes);
const asset=n=>JSON.parse(candidate.assets['/artifacts/'+n+'.json'].bodyText);
const source=asset('prism-workspace-source');
assert.equal(candidate.manifest.sourceBlake3,reviewedSource);
const transitionCases=asset("console-ui-model").builtInPrisms.reduce((count,{facets:{uml}})=>
  count+uml.states.length*new Set(uml.transitions.map(t=>t.event)).size,0);
const inspection={version:source.version,parent:source.parentRevision,built:{transitionCases},bundleSha256:reviewedChild,bundleBlake3:'blake3:'+Buffer.from(blake3(bytes)).toString('hex'),
  source:reviewedSource,ui:asset('console-ui-model').modelKappa};
const component=assembleComponent(asset('prism-runtime-library').kernel,source,Buffer.from(candidate.wasmBase64,'base64'));
const suites={browser:['--probes','--diagnostics'],offline:[],admission:[],grants:[],onboarding:[],personal:[],
  'flow-journey':[],studio:[],navigation:[],handoff:['--protocol']};
for(const name of process.argv.slice(2))assert.ok(Object.hasOwn(suites,name),'Unknown suite '+name);
const out=path.resolve(output);
fs.mkdirSync(out,{recursive:true,mode:0o700});
for(const [suite,flags] of Object.entries(suites)){
  if(process.argv.length>2&&!process.argv.slice(2).includes(suite))continue;
  console.log(suite);
  // An interrupted rerun must invalidate the previous receipt.
  fs.rmSync(out+'/'+suite+'.run',{force:true});
  fs.rmSync(out+'/inventory.json',{force:true});
  const dir=fs.mkdtempSync(path.resolve('build/.journey-'));
  const build=dir+'/build';
  fs.mkdirSync(build);
  const log=fs.openSync(out+'/'+suite+'.log','w',0o600);
  try{
    for(const folder of ['tests','verifier','package.json'])fs.cpSync(folder,dir+'/'+folder,{recursive:true});
    fs.writeFileSync(build+'/bundle.json',bytes);
    fs.writeFileSync(build+'/machine.wasm',component);
    fs.writeFileSync(build+'/independent-report.json',JSON.stringify(inspection));
    const result=spawnSync(process.execPath,['--expose-gc','--max-old-space-size=2600','--import','./tests/chromium-path.mjs',
      'tests/'+suite+'.mjs','--migration',...flags],{cwd:dir,stdio:['ignore',log,log],timeout:900000});
    const reports=[];
    for(const name of fs.readdirSync(build)){
      if(!name.endsWith('.json')||['bundle.json','independent-report.json'].includes(name))continue;
      const body=fs.readFileSync(build+'/'+name);
      fs.writeFileSync(out+'/'+name,body,{mode:0o600});
      reports.push({name,sha256:createHash('sha256').update(body).digest('hex')});
    }
    if(result.status!==0)process.exitCode=1;
    console.log(suite,result.status,reports.map(x=>x.name));
    fs.writeFileSync(out+'/'+suite+'.run',JSON.stringify({suite,...inspection,status:result.status,reports}));
  }finally{fs.closeSync(log);fs.rmSync(dir,{recursive:true})}
}
