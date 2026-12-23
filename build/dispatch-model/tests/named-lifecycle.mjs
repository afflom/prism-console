import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
const sha=data=>createHash('sha256').update(data).digest('hex');
const digest=data=>'blake3:'+Buffer.from(blake3(Buffer.from(data))).toString('hex');
const short=id=>sha(id).slice(0,16);

// Exercise the installed graphical controls alongside an independent MCP caller.
// The caller supplies its own authenticated session and ledger.
export async function exerciseLifecycle({page,open,go,rpc,expectedSource,prefix}){
  const field=name=>page.locator('#workspace-'+name);
  const output=async()=>JSON.parse(await page.locator('#comp-output').textContent());
  const draft=args=>rpc('prism_workspace_draft',args);
  const history=[],observations=[];
  const registry=async name=>{
    await field('net-name').fill(name);
    await go('net-refresh',/named Testnets/);
    const ui=await output();
    const direct=await draft({action:'list',kind:'testnet-instances'});
    const select=r=>r.instances.find(x=>x.name===name);
    assert.equal(ui.owner,direct.owner);
    assert.deepEqual(select(ui),select(direct));
    return select(ui);
  };
  const [a,b,c]=['alpha','beta','replacement'].map(label=>prefix+'-'+label);
  for(const name of [a,b,c])assert.equal(await registry(name),undefined);
  async function save(edits){
    const saved=await draft({action:'save_revision',expectedSource,edits});
    assert.equal(saved.sealed,true);
    return saved.reference;
  }
  const original=await save([{op:'setTitle',value:'Original named workspace'}]);
  const parallel=await save([{op:'setTransition',prism:'prism-testnet',from:'Idle',event:'summon',value:'OfflineReady'}]);
  const upgrade=await save([{op:'setTitle',value:'Upgraded named workspace'}]);
  assert.equal(new Set([original,parallel,upgrade]).size,3);
  const artifacts=new Map();
  async function apply(name,event,state,reference){
    const prior=await registry(name);
    if(reference)await field('draft').fill(reference);
    await field('net-event').selectOption(event);
    await go('net-apply',new RegExp(name+' · '+state));
    const row=await registry(name);
    assert.equal(row.state,state);
    assert.notEqual(prior?.head,row.head);
    if(reference)assert.equal(row.selected.reference,reference);
    history.push({name,event,state,head:short(row.head),selection:row.selected?.instance});
    return row;
  }
  async function inspect(name,reference,nextState){
    const row=await registry(name);
    assert.equal(row.state,'Running');
    assert.equal(row.selected.reference,reference);
    await go('net-run',new RegExp('^Ran '+name+' · '+nextState+'$'));
    const ui=await output();
    const direct=await draft({action:'run_testnet',draftId:name,expectedSource,expectedRevision:row.head,
      draftState:{owner:ui.owner,head:row.head}});
    for(const run of [ui,direct]){
      assert.equal(run.name,name);assert.equal(run.reference,reference);
      assert.equal(run.head,row.head);assert.equal(run.instance,row.selected.instance);
      assert.equal(run.startup.nextState,nextState);assert.equal(run.releaseReady,false);
      assert.equal(run.graph.plantedDefectsCaught,52);
    }
    assert.deepEqual(ui.subject,direct.subject);
    const bytes=artifacts.get(reference);
    assert.ok(bytes);assert.equal(bytes.bundle,direct.instance);
    assert.equal(bytes.kernel,direct.subject.kernelSha256);
    observations.push({name,head:short(row.head),nextState,interfaces:['browser','MCP'],...bytes});
  }
  function capture(result){
    const {bundle,checkpointBlake3}=result;
    const ref=[original,parallel,upgrade].find(x=>x.startsWith('edit-'+checkpointBlake3.slice(7)+'@'));
    if(!ref)return;
    const kernel=sha(Buffer.from(bundle.wasmBase64,'base64'));
    assert.equal(kernel,result.kernel.sha256);
    const source=digest(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText);
    assert.equal(source,result.sourceBlake3);
    const instance=digest(JSON.stringify(bundle));
    assert.equal(instance,result.bundleBlake3);
    const bytes={kernel,source,bundle:instance,assets:sha(JSON.stringify(bundle.assets)),assetCount:Object.keys(bundle.assets).length};
    if(artifacts.has(ref))assert.deepEqual(bytes,artifacts.get(ref));
    artifacts.set(ref,bytes);
  }
  const observer=async response=>{
    if(!response.url().endsWith('/mcp'))return;
    const args=response.request().postDataJSON()?.params?.arguments;
    if(args?.action==='rebuild_workspace'&&args.context?.view==='bundle')capture((await response.json()).result.structuredContent);
  };
  page.on('response',observer);
  try{
    for(const [name,ref] of [[a,original],[b,parallel]]){
      await apply(name,'provision','Provisioned',ref);
      await apply(name,'start','Running');
    }
    const stable=(await registry(b)).head;
    await inspect(a,original,'Active');await inspect(b,parallel,'OfflineReady');
    await apply(a,'upgrade','Running',upgrade);
    await page.evaluate(()=>sessionStorage.clear());
    await open();
    await inspect(a,upgrade,'Active');await inspect(b,parallel,'OfflineReady');
    await apply(a,'rollback','Running');
    await inspect(a,original,'Active');
    await apply(a,'stop','Stopped');
    const retired=await apply(a,'retire','Retired');
    assert.equal(await field('net-apply').isDisabled(),true);
    await assert.rejects(draft({action:'run_testnet',draftId:a,expectedSource,expectedRevision:retired.head}),/TESTNET_NOT_RUNNING/);
    const refused=await draft({action:'put',visibility:'private',kind:'testnet-instance-event.v1',
      draftId:a,expectedRevision:retired.head,operations:[{event:'start'}]});
    const after=await registry(a);
    assert.equal(after.head,retired.head);assert.ok(after.rejected.includes(refused.rekorUuid));
    await apply(c,'provision','Provisioned',upgrade);await apply(c,'start','Running');
    await inspect(c,upgrade,'Active');await inspect(b,parallel,'OfflineReady');
    assert.equal((await registry(b)).head,stable);
    assert.equal(new Set(observations.map(x=>x.bundle)).size,3);
    return {history,observations,retiredStartRejected:true,unchangedPeer:true};
  }finally{page.off('response',observer)}
}
