function drawMachine(index,next,checked) {
  const {uml}=editor.machine;
  const selected=uml.transitions[index];
  if(!selected||!uml.states.includes(next))throw Error('Select a transition and its destination.');
  const diagram=el('workspace-transitions');
  diagram.replaceChildren(...uml.transitions.map((edge,i)=>{
    const row=el('workspace-edge').content.firstElementChild.cloneNode(true);
    if(i===index)row.setAttribute('aria-current','true');
    for(const cell of row.querySelectorAll('[data-node]')){
      const key=cell.dataset.node;
      cell.textContent=i===index&&key==='to'?next:edge[key];
    }
    return row;
  }));
  txt('workspace-change',(next===selected.to?'Current destination · '+next:'Destination · '+selected.to+' → '+next)+
    (checked?' · '+checked+' state and event pairs verified in the generated kernel':''));
}
function machineField(index) {
  const {uml}=editor.machine;
  const edge=uml.transitions[index];
  if(!edge)throw Error('No transition selected.');
  el('workspace-next-state').value=edge.to;
  drawMachine(index,edge.to);
}
function transitionEdit(prism,index,value) {
  const edge=editor.machine?.uml.transitions[index];
  if(!edge||editor.machine.name!==prism||!editor.machine.uml.states.includes(value))
    throw Error('Select a transition and its destination.');
  if(edge.to===value)throw Error('Choose a different destination to preview a change.');
  return {op:'setTransition',prism,from:edge.from,event:edge.event,value};
}
async function checkTransitions(bundle,edit) {
  const model=JSON.parse(bundle.assets['/artifacts/console-ui-model.json'].bodyText);
  const module=await WebAssembly.compile(b64d(bundle.wasmBase64));
  const result=await executeMachine(model.builtInPrisms,{prism:edit.prism,state:edit.from,event:edit.event},
    imports=>WebAssembly.instantiate(module,imports));
  if(result.error||result.nextState!==edit.value)throw Error('Generated model differs from the transition edit.');
  return result;
}
const editor = {base:null,preview:null,prior:null,fields:[],selection:0};
function serviceField(index) {
  const entry=editor.fields[Number(index)];
  if (!entry) return;
  el('workspace-value').value=String(entry.value);
  txt('workspace-service-binding',entry.label+' · '+typeof entry.value);
}
async function selectService(target) {
  const token=++editor.selection;
  editor.preview=null;editor.fields=[];editor.service=null;
  const [op,...parts]=target.split('/');
  const service=parts.join('/'),machine=op==='setTransition';
  editor.machine=null;
  el('workspace-diagram').hidden=true;
  el('workspace-value-label').hidden=machine||!!el('workspace-target').selectedOptions[0]?.dataset.edit;
  el('workspace-next-label').hidden=!machine;
  el('workspace-next-state').replaceChildren();
  txt('workspace-field-title',machine?'Transition':'Output field');
  const active=op==='setProjection',policy=op==='setFlowPolicy'||op==='setReaderLimit';
  el('workspace-service').hidden=!active&&!policy;
  el('workspace-field-label').hidden=!active&&!machine;
  el('workspace-value').value='';
  el('workspace-value').disabled=active||policy;
  const select=el('workspace-field');
  select.replaceChildren();
  txt('workspace-status','');
  if (!active&&!machine&&!policy) return;
  txt('workspace-service-name',service);
  txt('workspace-service-inputs','Reading model…');
  txt('workspace-service-binding','');
  const context={view:'model',...(editor.prior||{})};
  const result=await workspaceRequest(context);
  if (token!==editor.selection) return;
  if(op==='setReaderLimit'){
    const [name,field]=service.split('.');
    const value=result.runtime.spans[name]?.[field];
    const conditions=result.graph.contextSchema.properties.edits.items.allOf;
    const option=conditions.find(c=>c.if.properties.op.const===op).then.oneOf.find(c=>c.properties.setting.const===service);
    if(!option||!Number.isSafeInteger(value))throw Error('Reader setting unavailable.');
    const {minimum,maximum}=option.properties.value;
    txt('workspace-service-name',option.title);
    txt('workspace-service-inputs',name+' · '+field);
    txt('workspace-service-binding','Enter a whole number from '+minimum+' to '+maximum+'.');
    el('workspace-value').value=String(value);
    el('workspace-value').disabled=false;
    return;
  }
  if(policy){
    const p=result.flowPolicy;
    if(!Number.isSafeInteger(p?.[service]))throw Error('Flow policy unavailable.');
    txt('workspace-service-name',el('workspace-target').selectedOptions[0].textContent);
    txt('workspace-service-inputs','Credits · '+p.minCredits+' minimum, '+p.initialCredits+' initial, '+p.maxCredits+' maximum');
    txt('workspace-service-binding','Enter a whole number. The retry delay must fit within the budget.');
    el('workspace-value').value=String(p[service]);
    el('workspace-value').disabled=false;
    return;
  }
  if(machine){
    const {uml}=result.machines[service];
    editor.machine={name:service,uml};
    txt('workspace-machine-name',el('workspace-target').selectedOptions[0].textContent);
    txt('workspace-initial','Initial state · '+uml.initialState);
    uml.transitions.forEach(({from,event},i)=>select.add(new Option(from+' · '+event,String(i))));
    for(const state of uml.states)el('workspace-next-state').add(new Option(state,state));
    if(!uml.transitions.length)throw Error('This machine has no transitions.');
    machineField(0);
    el('workspace-diagram').hidden=false;
    return;
  }
  const definition=result.runtime.services[service];
  editor.service={name:service,definition};
  txt('workspace-service-inputs',(definition.inputs.join(', ')||'No inputs')+' → '+definition.action);
  const visit=(value,path)=>{
    if(value!==null && typeof value==='object'){
      for(const [k,child] of Object.entries(value)){
        if(k.startsWith('$')&&['$model','$context','$input','$absent'].includes(k))continue;
        if((['$project','$observe'].includes(path.at(-1))&&k==='0')||(path.at(-1)==='$refresh'&&k!=='1'))continue;
        if(path[0]==='$cases'&&path.length===2&&k==='id')continue;
        visit(child,[...path,Array.isArray(value)?Number(k):k]);
      }
    } else if(value!=null){
      const label=definition.output.$firstText && path.length===2 && path[0]==='$firstText' &&
        Number(path[1])===definition.output.$firstText.length-1?'Fallback text':
        path[0]==='$cases'?definition.output.$cases[path[1]].id+' · '+path.slice(2).map(k=>String(k).replace(/^\$/,'')).join(' › '):
        path.map(k=>String(k).replace(/^\$/,'')).join(' › ')||'Output';
      const i=editor.fields.push({value,path,label})-1;
      select.add(new Option(label,String(i)));
    }
  };
  visit(definition.output,[]);
  const writable=editor.fields.length>0;
  el('workspace-field-label').hidden=!writable;
  el('workspace-value').disabled=!writable;
  if(writable) serviceField(0);
  else txt('workspace-service-binding',definition.output.$model?'Bound to '+definition.output.$model:'Derived from inputs. No constant fields.');
}
function projectionEdit(name,index,raw) {
  const field=editor.fields[Number(index)];
  if(!field || editor.service?.name!==name)throw Error('Select a constant field first.');
  let value=raw;
  if(typeof field.value==='number'){
    if(!/^-?\d+$/.test(raw)||!Number.isSafeInteger(Number(raw)))throw Error('Enter a whole number.');
    value=Number(raw);
  }
  if(typeof field.value==='boolean'){
    if(!['true','false'].includes(raw))throw Error('Enter true or false.');
    value=raw==='true';
  }
  return {op:'setProjection',service:name,...(field.path.length?{path:field.path}:{}),value};
}
async function workspaceRequest(context) {
  const r = await mcpCall('tools/call', {name:'prism_compile',arguments:{action:'rebuild_workspace',context}});
  if (r?.isError || !r?.structuredContent?.sourceBlake3) throw Error(r?.structuredContent?.code || 'No workspace response');
  return r.structuredContent;
}
async function draftRequest(plan) {
  const key = await deriveDraftKey();
  if (!key) throw Error('Unlock the enrolled account to use private drafts.');
  const r = await mcpCall('tools/call',plan,{requireAuth:true,headers:{'x-uor-draft-key':key}});
  if (r?.isError && r.structuredContent?.code==='REVISION_PENDING' && plan.arguments.action==='save_revision') return r.structuredContent;
  if (r?.isError || !r?.structuredContent) throw Error(r?.structuredContent?.code || 'Private storage unavailable');
  return r.structuredContent;
}
async function editWorkspace(action,property,raw,draftId,field,summary,operationsText,nextState) {
  const status = el('workspace-status');
  const hash = text => 'blake3:'+uorBlake3Hex(UOR_TE.encode(text));
  const pin = async () => {
    const graph = await workspaceRequest({view:'graph'});
    if (editor.base && graph.sourceBlake3 !== editor.base) throw Error('Workspace changed. Reopen the compiler to review the new version.');
    editor.base = graph.sourceBlake3;
    return editor.base;
  };
  if (editor.busy) return;
  function clearReview(){
    editor.review=null;
    txt('workspace-handoff','Review draft');
  }
  if(action!=='handoff')clearReview();
  if(action==='choose'){
    try{await selectService(property)}catch(e){status.textContent=e.message}
    return;
  }
  if(action==='field'||action==='destination'){
    editor.preview=null;status.textContent='';
    if(editor.machine){
      if(action==='field')machineField(Number(field));
      else drawMachine(Number(field),nextState);
    }else serviceField(field);
    return;
  }
  if(action==='reset'){
    editor.reference=editor.prior=editor.preview=null;
    el('workspace-target').value='setTitle';el('workspace-draft').value='';
    await selectService('setTitle');
    txt('workspace-branch','Editing from the stable parent.');
    txt('comp-output','Ready to preview.');return;
  }
  const form=JSON.stringify([property,field,raw,nextState]);
  const locked=Array.from(el('workspace-editor').querySelectorAll('input,select,textarea,button')).filter(x=>!x.disabled);
  editor.busy=true;
  for(const item of locked)item.disabled=true;
  status.textContent='Checking the workspace…';
  try {
    const expectedSource=await pin();
    if(action==='handoff'){
      const p=editor.preview;
      if(!p||p.form!==form)throw Error('Preview these changes before preparing a draft.');
      summary=summary.trim();
      if(!summary||!operationsText.trim())throw Error('Enter a change summary and the graph operations.');
      const operations=JSON.parse(operationsText);
      const {checkpoint,checkpointBlake3}=p.result;
      const context={view:'handoff',expectedSource,checkpoint,checkpointBlake3,summary,operations};
      const plan=await workspaceRequest(context);
      const review=canonJsonStr({summary,operations,edits:checkpoint.operations,files:plan.finish.arguments.artifactManifest.map(f=>f.path),
        parent:plan.parentRevision,bundle:plan.bundleBlake3,revision:checkpointBlake3});
      if(editor.review!==review){
        clearReview();
        await checkedGraphOperations(operations);
        editor.review=review;
        txt('comp-output',JSON.stringify(JSON.parse(review),null,2));
        txt('workspace-handoff','Save SCM draft');
        status.textContent='Review the changes below. Saving creates a private draft only.';
        return;
      }
      clearReview();
      const result=await saveHandoff({...p.result,baseSource:expectedSource},summary,operations,status);
      status.textContent='Saved SCM draft · '+result.count+' encrypted parts · '+result.id;
      return;
    }
    if (action==='save') {
      const p=editor.preview;
      if (!p || p.form!==form) throw Error('Preview these changes before saving.');
      const id='edit-'+p.result.checkpointBlake3.slice(7);
      const result=await draftRequest({name:'prism_workspace_draft',arguments:{action:'save_revision',expectedSource,
        edits:p.edits,expectedCheckpoint:p.result.checkpointBlake3,...(p.reference?{reference:p.reference}:{})}});
      if(!/^edit-[0-9a-f]{64}@[0-9a-f]{64,128}$/.test(result.reference)||!result.reference.startsWith(id+'@'))
        throw Error('Missing ledger record ID.');
      if(result.code==='REVISION_PENDING'){
        el('workspace-draft').value=result.reference;
        throw Error('Waiting for the ledger. Copy the full reference and try restoring it later.');
      }
      if (result.durable!==true || result.sealed!==true || result.stored!==true ||
          result.sourceBlake3!==p.result.sourceBlake3 || result.checkpointBlake3!==p.result.checkpointBlake3)
        throw Error('No durable private receipt.');
      el('workspace-draft').value=result.reference;
      status.textContent='Saved private revision '+id.slice(0,17)+'… · Copy the full reference to reopen it later.';
      return;
    }
    let ctx={expectedSource},result,reference;
    if (action==='restore') {
      const [id,recordUuid]=draftId.trim().split('@');
      if (!/^edit-[a-f0-9]{64}(?:@[a-f0-9]{64,128})?$/.test(draftId.trim())) throw Error('Enter a complete edit ID.');
      reference=draftId.trim();
      if(!recordUuid){
        const data=await draftRequest({name:'prism_workspace_draft',arguments:{action:'get_artifact',draftId:id,path:'/workspace/edit.json',chunkIndex:0}});
        if(data.found!==true||!data.contentBase64||!(/^[0-9a-f]{64,128}$/.test(data.rekorUuid))||
          hash(new TextDecoder().decode(b64d(data.contentBase64)))!=='blake3:'+id.slice(5))throw Error('Private revision unavailable.');
        reference=id+'@'+data.rekorUuid;
      }
      result=await draftRequest({name:'prism_workspace_draft',arguments:{action:'open_revision',expectedSource,reference}});
      if(result.checkpointBlake3!=='blake3:'+id.slice(5)||result.reference!==reference)throw Error('Restored revision does not match this ID.');
      editor.preview=null;
    } else {
      const [op,...parts]=property.split('/'),control=parts.join('/');
      if(editor.prior)Object.assign(ctx,editor.prior);
      const value=op==='setPartBytes'?Number(raw):raw;
      const edit={op,value};
      if (control) edit.control=control;
      const template=el('workspace-target').selectedOptions[0]?.dataset.edit;
      ctx.edits=[template?JSON.parse(template):op==='setTransition'?transitionEdit(control,Number(field),nextState):
        op==='setProjection'?projectionEdit(control,field,raw):
        op==='setReaderLimit'?{op,setting:control,value:/^[0-9]+$/.test(raw)?Number(raw):null}:
        op==='setFlowPolicy'?{op,field:control,value:Number(raw)}:edit];
    }
    if(!result)result=await workspaceRequest({...ctx,view:'edit'});
    const checkpoint=result.checkpoint;
    if (!checkpoint || checkpoint.baseSource!==expectedSource || checkpoint.resultSource!==result.sourceBlake3 ||
        hash(canonJsonStr(checkpoint))!==result.checkpointBlake3) throw Error('Revision receipt mismatch.');
    const {receipt,bundle}=await rebuildWorkspace({expectedSource,checkpoint,checkpointBlake3:result.checkpointBlake3});
    if(receipt.sourceBlake3!==result.sourceBlake3) throw Error('Preview source mismatch.');
    const last=checkpoint.operations.at(-1);
    const transition=last.op==='setTransition'?await checkTransitions(bundle,last):undefined;
    if(action==='preview'&&transition)drawMachine(Number(field),nextState,transition.checked);
    if(action==='preview')editor.preview={result,form,edits:ctx.edits,reference:editor.reference};
    if(action==='restore'){
      editor.reference=reference;
      el('workspace-draft').value=reference;
      editor.prior={expectedSource,checkpoint,checkpointBlake3:result.checkpointBlake3};
      el('workspace-target').value='setTitle';
      await selectService('setTitle');
      txt('workspace-branch','Editing from '+draftId.trim().slice(0,17)+' · '+checkpoint.operations.length+(checkpoint.operations.length===1?' saved change':' saved changes'));
    }
    showWorkspaceGraph(receipt.graph,receipt);
    txt('comp-output',JSON.stringify({operations:checkpoint.operations,source:receipt.sourceBlake3,bundle:receipt.bundleBlake3,kernel:receipt.kernel.sha256,transition},null,2));
    status.textContent=(action==='restore'?'Restored':'Previewed')+' · '+receipt.bundleBlake3.slice(7,23)+' · Stable unchanged';
  } catch(err) { clearReview();status.textContent=err.message; }
  finally { for(const item of locked)item.disabled=false;editor.busy=false; }
}
