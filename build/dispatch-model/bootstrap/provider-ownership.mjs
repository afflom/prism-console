// Prevent one provider identity from being linked to two live Prism accounts.
// The check runs after tokeninfo verifies the new proofs and before the account
// update is published. It reuses the same verifiedIdentity lookup chain as
// Google login: index by verifiedIdentity, fetch the latest record for its
// handle, and check whether that latest record still carries the binding.
// Installed on the contributor child so its pinned bytes stay unchanged.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';

const ISSUER='https://accounts.google.com';
const ACTION=6, PROOF_FIRST=8, PROOF_LATEST=9;
const LIBRARY='/artifacts/prism-runtime-library.json';
const input=value=>({$input:value});
const context=name=>({$context:name});
const equal=(a,b)=>({$equal:[a,b]});
const all=(...conditions)=>({$all:conditions});
const not=condition=>({$not:condition});
const branch=(condition,then,otherwise)=>({$branch:[condition,then,otherwise]});
const transition=(fields,body)=>({$transition:[fields,body]});
const observe=(name,...args)=>({$observe:[name,...args]});
const project=(name,...args)=>({$project:[name,...args]});
const get=(...path)=>({$get:path});
const at=(values,index)=>({$item:[values,index]});
const first=(values,fallback)=>({$first:[at(values,0),fallback]});
const length=value=>({$length:value});
const atLeast=(value,minimum)=>({$atLeast:[value,minimum]});
const greater=(a,b)=>({$greater:[a,b]});
const type=value=>({$type:value});
const filter=(from,as,where)=>({$filter:{from,as,where}});
const pending=context('edge.pendingIdentity');
const subject=get(first(pending,{}),'subject');
// Each advancement drops the identity just checked from pendingIdentity.
const rest=filter(pending,'remaining',greater(input('remaining.index'),0));
const nextSubject=get(first(rest,{}),'subject');
const providerIdentity=value=>project('account.verifiedIdentity',ISSUER,value);

const advance=()=>branch(
  all(
    equal(type(rest),'array'),
    atLeast(length(rest),1),
    equal(type(nextSubject),'text'),
    atLeast(length(nextSubject),1)
  ),
  {$let:[
    ['nextQueue',rest],
    ['nextSubject',nextSubject],
    transition(
      {pendingIdentity:input('nextQueue'),oidcSubject:input('nextSubject')},
      observe('lookup',providerIdentity(input('nextSubject')),ACTION,PROOF_FIRST))
  ]},
  transition({mode:'ready'},observe('publish'))
);
const account=input('account');
const handle=get(account,'handle');
const proofFirst=branch(
  all(
    equal(type(account),'object'),
    equal(type(handle),'text'),
    atLeast(length(handle),1)
  ),
  transition({handle},observe('lookup',observe('handle',handle),ACTION,PROOF_LATEST)),
  advance()
);
const linked=project('account.linkedIdentity',account,ISSUER,context('edge.oidcSubject'));
const proofLatest=branch(
  all(
    equal(type(account),'object'),
    equal(type(linked),'object'),
    not(equal(get(account,'subject'),context('edge.lookupUri')))
  ),
  observe('error',{code:'IDENTITY_PROOF_REQUIRED',error:'Provider identity is already linked to another account'}),
  advance()
);

export function installProviderOwnership(source,lib,host){
  const services=source.runtime.services;
  const byService=name=>{
    const row=lib.kernel.functions.find(entry=>entry.service===name);
    assert.ok(row,name);
    return row;
  };
  const updateLayout=name=>{
    const row=byService(name);
    row.layouts=[host.blake3Hex(Buffer.from(canonical(services[name])))];
  };
  // Reuse the existing observer targets and context cells rather than
  // duplicating addresses in this bootstrap.
  const identityMeta=byService('response.identity'),linksMeta=byService('response.links');
  const lookupObserver={...identityMeta.observers.lookup};
  const errorObserver={...linksMeta.observers.error};
  const publishObserver={...linksMeta.observers.publish};
  assert.deepEqual([lookupObserver.target,lookupObserver.signature,lookupObserver.result],[419,'vii','value']);
  const handleCell=name=>{
    const cell=lib.kernel.contextCells[name];
    assert.ok(Array.isArray(cell)&&Number.isInteger(cell[1]),name);
    return ['handle',cell[1]];
  };
  const oidcSubjectCell=handleCell('edge.oidcSubject');
  const pendingIdentityCell=handleCell('edge.pendingIdentity');

  // response.links validates tokeninfo first. Only a clean proof set starts the
  // ownership lookup; each result continues through response.accounts/account/identity.
  {
    const rule=services['response.links'];
    const body=rule.output.$transition[1].$let.at(-1);
    assert.deepEqual(body.$branch.at(-1),{$observe:['publish']});
    body.$branch[2]=branch(
      all(equal(type(subject),'text'),atLeast(length(subject),1)),
      transition({oidcSubject:subject},
        observe('lookup',providerIdentity(subject),ACTION,PROOF_FIRST)),
      observe('publish')
    );
    linksMeta.dependencies=[...new Set([...linksMeta.dependencies,'account.verifiedIdentity'])];
    linksMeta.observers.lookup=lookupObserver;
    linksMeta.changes.oidcSubject=structuredClone(oidcSubjectCell);
    updateLayout('response.links');
  }

  // New accountProof values: 8 resolves the latest account from the verified
  // identity index, 9 checks that latest account still links the subject.
  {
    const rule=services['response.identity'];
    const existing=structuredClone(rule.output);
    rule.output=branch(
      equal(context('edge.accountProof'),PROOF_FIRST),proofFirst,
      branch(equal(context('edge.accountProof'),PROOF_LATEST),proofLatest,existing)
    );
    identityMeta.context=[...new Set([...identityMeta.context,'edge.pendingIdentity'])];
    identityMeta.dependencies=[...new Set([...identityMeta.dependencies,'account.verifiedIdentity'])];
    identityMeta.observers.error=errorObserver;
    identityMeta.observers.publish=publishObserver;
    identityMeta.changes.pendingIdentity=structuredClone(pendingIdentityCell);
    identityMeta.changes.oidcSubject=structuredClone(oidcSubjectCell);
    updateLayout('response.identity');
  }

  // Ownership lookup uses accountAction 6. Fail closed on a lookup error or
  // malformed non-array index response; an empty index [] is legitimate and
  // continues to the next pending identity.
  {
    const rule=services['response.accounts'];
    const responseBinding=rule.output.$let[0][1];
    const idsBinding=rule.output.$let[1];
    const body=rule.output.$let.at(-1);
    const response=input('response');
    const failed=all(
      equal(context('edge.accountAction'),ACTION),
      not(all(
        equal({$integer:get(response,'ok')},1),
        equal({$integer:get(response,'status')},200),
        equal(type(input('ids')),'array')
      ))
    );
    const idsBranch=body.$branch[2];
    assert.equal(idsBranch.$branch.length,3);
    const bottom=idsBranch.$branch[2];
    assert.equal(bottom.$transition[0].mode,'ready');
    bottom.$transition[1]=branch(
      equal(context('edge.accountAction'),ACTION),
      project('response.identity',{$absent:true}),
      bottom.$transition[1]
    );
    rule.output={
      $let:[
        ['response',responseBinding],
        idsBinding,
        branch(
          failed,
          transition({mode:'ready'},
            observe('error',{code:'IDENTITY_PROOF_REQUIRED',error:'Provider identity ownership lookup failed'})),
          body
        )
      ]
    };
    const accountsMeta=byService('response.accounts');
    accountsMeta.dependencies=[...new Set([...accountsMeta.dependencies,'response.identity'])];
    updateLayout('response.accounts');
  }

  protectAccountRead(services);
  updateLayout('response.account');
}

// A signing-machine image already has proofs 8 and 9. Keep its lookup
// continuations and replace only the two incomplete read guards.
export function hardenProviderReads(source,lib,host){
  const services=source.runtime.services;
  const index=services['response.accounts'].output.$let;
  const [responseName]=index[0], [idsName]=index[1];
  assert.ok(typeof idsName==='string'&&idsName.length>0);
  const response=input(responseName);
  const filter=index.at(-1).$branch[0];
  assert.deepEqual(filter,all(equal(context('edge.accountAction'),ACTION),not(all(
    equal({$integer:get(response,'ok')},1),equal({$integer:get(response,'status')},200)
  ))));
  filter.$all[1].$not.$all.push(equal(type(input(idsName)),'array'));
  const lookup=services['response.account'].output.$transition[1].$let;
  const [action,next,rest]=lookup.at(-1).$branch;
  assert.deepEqual(action,equal(context('edge.accountAction'),ACTION));
  assert.deepEqual(next,project('response.identity',account));
  lookup[lookup.length-1]=rest;
  protectAccountRead(services);
  for(const name of ['response.accounts','response.account']){
    const row=lib.kernel.functions.find(entry=>entry.service===name);
    row.layouts=[host.blake3Hex(Buffer.from(canonical(services[name])))];
  }
}

function protectAccountRead(services){
  // response.account fetches the latest account from the index. For action 6
  // (both identity lookup proof 8 and account lookup proof 9), refuse any
  // unavailable, malformed, empty, or incomplete second read instead of
  // treating it as "no account". Resolve the items binding name dynamically so
  // compacted Studio services (e.g. z0 instead of items) stay valid.
  {
    const rule=services['response.account'];
    const bindings=rule.output.$transition[1].$let;
    const itemsName=bindings[0]?.[0];
    assert.ok(typeof itemsName==='string'&&itemsName.length>0,'Missing response.account items binding');
    const itemsRef=input(itemsName);
    const body=bindings.at(-1);
    const existing=structuredClone(body);
    const firstResult=at(get(input('reply'),'results'),0);
    const accountSubject=get(account,'subject');
    const accountValid=all(
      equal({$integer:get(firstResult,'ok')},1),
      equal({$integer:get(firstResult,'status')},200),
      equal(type(itemsRef),'array'),
      atLeast(length(itemsRef),1),
      equal(type(account),'object'),
      equal(type(handle),'text'),
      atLeast(length(handle),1),
      equal(type(accountSubject),'text'),
      atLeast(length(accountSubject),1)
    );
    bindings[bindings.length-1]=branch(
      equal(context('edge.accountAction'),ACTION),
      branch(
        accountValid,
        project('response.identity',account),
        observe('error',{code:'IDENTITY_PROOF_REQUIRED',error:'Provider identity ownership lookup failed'})
      ),
      existing
    );
  }
}

export async function buildProviderOwnership(parent,host){
  const {assets,wasmBytes}=await host.decodeKernelBundle(parent,null,parent.manifest.sha256,0,new Set(),'fixture');
  const [source,lib]=[sourcePath,LIBRARY].map(path=>JSON.parse(parent.assets[path].bodyText));
  installProviderOwnership(source,lib,host);
  const pack=value=>Buffer.from(JSON.stringify(value));
  source.library='blake3:'+host.blake3Hex(pack(lib));
  assets.set(sourcePath,{body:pack(source)});
  assets.set(LIBRARY,{body:pack(lib)});
  const run=await boot(host,wasmBytes,assets);
  const result=await run({action:'rebuild_workspace',context:{view:'bundle'}});
  assert.ok(!result.isError,JSON.stringify(result.structuredContent).slice(0,800));
  return pack(result.structuredContent.bundle);
}

if(import.meta.main){
  const option=name=>{const at=process.argv.indexOf('--'+name);return at<0?null:process.argv[at+1];};
  const inPath=option('bundle')??'build/handoff-files-child.json';
  const outPath=option('out')??'build/provider-ownership.json';
  const raw=fs.readFileSync(inPath),parent=JSON.parse(raw);
  const host=await loadHost(parent.assets['/artifacts/edge-translator-shim.js'].bodyText);
  const bundle=await buildProviderOwnership(parent,host);
  fs.writeFileSync(outPath,bundle);
  const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
  console.log(outPath,bundle.length,sha(bundle),'base='+sha(raw),'headroom='+(8388608-bundle.length));
  assert.ok(bundle.length<8388608,`bundle exceeds 8MiB limit: ${bundle.length}`);
}
