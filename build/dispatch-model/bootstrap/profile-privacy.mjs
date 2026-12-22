import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';

const raw=readFileSync('build/handoff-files-seed.json');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
assert.equal(sha(raw),'41a1919f6ec65e4c5218b65c7c297ff9dbf63de341fe0a6162648bf7f0e3b53d');
const base=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
const [source,lib]=[sourcePath,library].map(path=>JSON.parse(base.assets[path].bodyText));
const pack=x=>Buffer.from(JSON.stringify(x));
const ui=source.models['/artifacts/console-ui-model.json'];
ui.configuration.profilePrivacy={
  all:['displayName','bio','link','avatarDataUrl','orgs','contacts'],
  public:['displayName','bio','link','avatarDataUrl']
};
const rules=source.runtime.services;
const digest=rule=>host.blake3Hex(Buffer.from(canonical(rule)));
const name='response.account',port=lib.kernel.functions.find(row=>row.service===name);
assert.deepEqual(port.layouts,[digest(rules[name])]);
const input=$input=>({$input}),get=(...$get)=>({$get});
const profile=input('profile'),account=input('account');
const visible=Object.fromEntries(['@context','kind','type','uri','subject','handle','name','displayName','summary','bio','visibility']
  .map(k=>[k,get(profile,k)]));
for(const key of ['url','avatarDataUrl'])visible[key]={$optional:get(profile,key)};
const owner={$equal:[{$context:'edge.lookupUri'},get(account,'subject')]};
const isPublic={$equal:[get(account,'profile','visibility'),'everyone']};
const gateway=value=>({$observe:['gateway',value]});
let changed=0;
function restrict(node){
  if(!node||typeof node!=='object')return;
  if(node.$branch?.[1]?.$observe?.[0]==='privacy'&&node.$branch[2]?.$observe?.[1]?.$input==='profile'){
    const denied=node.$branch[1];
    const self={$with:[profile,{sealed:{$optional:get(account,'profile','sealed')}}]};
    node.$branch=[owner,gateway(self),{$branch:[isPublic,gateway(visible),denied]}];
    changed++;return;
  }
  Object.values(node).forEach(restrict);
}
restrict(rules[name]);assert.equal(changed,1);
port.layouts=[digest(rules[name])];
// Authenticate the reader without requiring namespace ownership for exactly
// the profile endpoint. The signed account's visibility decides this read.
const route=rules['graphql.resources'];
const routePort=lib.kernel.functions.find(p=>p.service==='graphql.resources');
assert.deepEqual(routePort.layouts,[digest(route)]);
let scoped=0;
function profileRoute(node){
  if(!node||typeof node!=='object')return;
  if(node.$send?.[0]==='allow'&&node.$send[2]?.$input==='scope'){
    node.$send[2]={$branch:[{$equal:[input('resource'),{$join:[input('scope'),'/profile']}]},'',input('scope')]};
    scoped++;return;
  }
  Object.values(node).forEach(profileRoute);
}
profileRoute(route);assert.equal(scoped,1);
routePort.layouts=[digest(route)];
const access=rules['mcp.access'];
const accessPort=lib.kernel.functions.find(p=>p.service==='mcp.access');
assert.deepEqual(accessPort.layouts,[digest(access)]);
let authorized=0;
function resourceRoute(node){
  if(!node||typeof node!=='object')return;
  if(node.$send?.[0]==='authorize'&&node.$send[2]?.$input==='authority'){
    const isProfile={$all:[{$equal:[input('tool'),'resolve_resource']},
      {$equal:[get(input('args'),'uri'),{$join:[input('authority'),'/profile']}]}]};
    node.$send[2]={$branch:[isProfile,'',input('authority')]};
    authorized++;return;
  }
  Object.values(node).forEach(resourceRoute);
}
resourceRoute(access);assert.equal(authorized,1);
accessPort.layouts=[digest(access)];
const parts=lib.drivers.controller;
function replace(index,before,after){
  assert.equal(parts[index].split(before).length,2,before);
  parts[index]=parts[index].replace(before,()=>after);
}
replace(6,'async function commitAccountUpdate(patch){',
  readFileSync('src/profile-privacy.js','utf8')+'\nasync function commitAccountUpdate(patch){');
replace(8,"'account.publish':commitAccountUpdate","'account.publish':publishProfilePatch");
replace(6,'projection.visibility===visibility&&projection.bio===bio,',
  'projection.visibility===visibility&&(original.profile.sealed?sameRecord(projection.sealed,original.profile.sealed):projection.bio===bio),');
replace(6,'const ap=ua.account.profile ||{};',`const ap=await openProfile(ua.account.profile||{},owner);
if(!current())return null;`);
replace(6,"avatarDataUrl:ap.avatarDataUrl || state.profile.avatarDataUrl || '',","avatarDataUrl:ap.avatarDataUrl??'',");
replace(6,"displayName:ap.displayName || state.profile.displayName || ua.handle || 'Member',","displayName:ap.displayName||ua.handle||'Member',");
replace(6,"bio:ap.bio??state.profile.bio??'',","bio:ap.bio??'',");
replace(6,"link:ap.link??state.profile.link??'',","link:ap.link??'',");
for(const field of ["orgs","contacts"])replace(6,`(state.profile.${field} ||[])`, "[]");
replace(6,"const sig=await signPaeB64(pg.paeBase64);",`if(patch.profile){
  const statement=JSON.parse(new TextDecoder().decode(b64d(pg.payloadBase64)));
  requireMatch(sameRecord(statement.predicate?.profile,patch.profile),'Prepared profile changed.');
}
const sig=await signPaeB64(pg.paeBase64);`);
replace(6,'state.userAccount=upd.account;',`if(patch.profile)requireMatch(sameRecord(upd.account.profile,patch.profile),'Profile receipt mismatch.');
state.userAccount=upd.account;`);
replace(2,parts[2].match(/const saveProfileLocal=.*/)[0],
  "const saveProfileLocal=()=>{if(!state.issuance?.certificate?.subject)sessionStorage.setItem('prism.guest.profile',JSON.stringify(state.profile))};");
replace(2,"activeId,savedProf]","activeId]");
replace(2,",custodyGet('uor-profile-v1')",'');
replace(2,"if(savedProf && typeof savedProf==='object')state.profile={...state.profile,...savedProf};",'');
replace(17,"const sp = JSON.parse(localStorage.getItem('uor.profile.v1') || 'null'); if (sp) state.profile = {...state.profile, ...sp};",
  "const sp=JSON.parse(sessionStorage.getItem('prism.guest.profile')||'null');if(sp)state.profile={...state.profile,...sp};");
source.library='blake3:'+host.blake3Hex(pack(lib));
assets.set(sourcePath,{body:pack(source)});
assets.set(library,{body:pack(lib)});
const run=await boot(host,wasmBytes,assets);
const result=await run({action:'rebuild_workspace',context:{view:'bundle'}});
assert.ok(!result.isError,result.structuredContent.code);
const bundle=pack(result.structuredContent.bundle);
assert.ok(bundle.length<8388608);
writeFileSync('build/profile-privacy.json',bundle);
console.log(sha(bundle),bundle.length);
