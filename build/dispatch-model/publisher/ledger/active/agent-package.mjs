// Emit one dependency-free client from the same policy exercised in onboarding.
// A release pin and the advertised tools constrain the generated module.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const source=path=>readFileSync(new URL(path,import.meta.url),'utf8');
export function agentModule(bundle){
 assert.equal(sha(bundle),'feda73b4be3aa3321cf0af9838dfaeb11e0de736b1496af1e4cbc389d46470fb');
 const manifest=JSON.parse(JSON.parse(bundle).assets['/mcp-manifest.json'].bodyText);
 const policy=JSON.parse(source('../../../models/agent-client.json'));
 assert.equal(policy.endpoint,'https://prism.uor.foundation/mcp');
 assert.equal(manifest.initialize.protocolVersion,policy.transport.protocolVersion);
 assert.deepEqual(Object.keys(policy.methods).sort(),['getWorkspace','whoAmI']);
 for(const [key,name] of [['whoAmI','who_am_i'],['getWorkspace','get_workspace']]){
  assert.equal(policy.methods[key].name,name);
  const [tool]=manifest.tools.filter(t=>t.name===name);
  assert.ok(tool&&Object.keys(policy.methods[key].arguments).every(k=>Object.hasOwn(tool.inputSchema.properties,k)));
 }
 const js=source('./agent-client.mjs');
 const line="import model from '../../../models/agent-client.json' with {type:'json'};";
 assert.equal(js.split(line).length,2);
 const output=js.replace(line,()=>'const model='+JSON.stringify(policy)+';');
 assert.ok(!/^\s*import\b/m.test(output));
 return Buffer.from(output);
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 assert.equal(process.argv.length,4,'Expected signed distribution and new client path');
 const bytes=agentModule(readFileSync(process.argv[2]));
 writeFileSync(process.argv[3],bytes,{flag:'wx',mode:0o600});
 console.log(sha(bytes)+'  prism-agent-reader.mjs');
}
