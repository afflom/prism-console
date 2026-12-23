export async function loadPlatformData(){
const {queue:q}=config.display.platform,policy=config.display.proposals,quorum=config.scmReview.quorum;
const ticket=++queueRequest,reply=await gql(q.query);
if(ticket!==queueRequest)return reply;
const workspace=state.lastWorkspace=reply.workspace||null;
state.lastProposals=Array.isArray(reply.releaseProposals)?reply.releaseProposals:[];
const label=el(q.version[0]),list=el(q.list);
if(label&&workspace)label.textContent=journeyText(q.version[1],{version:workspace.version,revision:workspace.revision||''});
if(list){
const rows=visibleProposals();
renderedProposals=rows;
list.replaceChildren(...rows.map(p=>{
const decision=reviewDecision(p,quorum),named={};
const [card]=journeyView(q.card,{p,decision,quorum,index:proposalLogIndex(p),patch:patchNumber(p,state.lastProposals),
visible:policy.visible.includes(p.status),scale:p.admission?.scaleInvariant!==false,
rebase:p.status===policy.rebase&&workspace?.revision&&p.expectedRevision&&p.expectedRevision!==workspace.revision,
artifacts:Array.isArray(p.stagedArtifacts)?p.stagedArtifacts.length:0,
operations:p.operationsCount??(Array.isArray(p.operations)?p.operations.length:0)},named);
if(named.button){
const [binding,...meta]=q.action;
bindButtonData(named.button,...meta);
named.button.disabled=!journeyIs(q.allowed,{actionable:actionableProposal(p),decision})||
(p.status===q.ready&&!journeyIs(q.promote,{decision}));
bindRow(named.button,binding,{proposal:p});
}
return card;
}));
queueControls(list);
}
refreshScmDrafts().catch(()=>{});
return reply;
}
const OP_TEMPLATES=config.display.studio.templates;
async function loadSchemaStudio(){
const model=config.display.platform.studio,reply=await gql(model.query);
state.lastSchema=reply.consoleSchema||null;
state.lastWorkspace=reply.workspace||state.lastWorkspace;
const menu=el(model.select),hint=el(model.hint),input=el(model.input);
const rows=(state.lastSchema?.operationVocabulary||[]).filter(r=>typeof r?.op==='string'&&r.op.length>0);
if(!rows.length)throw Error(model.missing);
if(menu&&menu.options.length===0){
for(const {op,required=[]} of rows){
const [option]=journeyView(model.option,{op,required:(required||[]).join(', ')});
option.value=op;
menu.append(option);
}
const {initial}=config.studio.select;
if(initial!=='first')menu.value=initial;
if(initial==='first'||menu.selectedIndex<0)menu.value=rows[0].op;
}
const selected=rows.find(r=>r.op===menu?.value)||rows[0];
if(hint)hint.textContent=journeyText(model.help,{required:(selected.required||[]).join(', '),count:(state.lastSchema?.mandatoryFacets||[]).length});
if(input&&!input.value.trim())input.value=JSON.stringify([Object.hasOwn(OP_TEMPLATES,selected.op)?OP_TEMPLATES[selected.op]:{op:selected.op,...config.display.studio.defaults}],null,2);
renderStudioFields();
}
function renderStudioFields(activeIdx=state._studioIdx||0){
const model=config.display.platform.studio,box=el(model.fields),inp=el(model.input);
if(!box||!inp)return;
let arr;
try{arr=JSON.parse(inp.value)}catch{}
if(!Array.isArray(arr)||!arr.length)arr=[structuredClone(config.display.studio.empty)];
const idx=Math.max(0,Math.min(arr.length-1,Number(activeIdx)||0));
state._studioIdx=idx;
const d=config.studio.fields,c=arr[idx]||{},payload=c[d.payload];
const pl=payload&&typeof payload==='object'?payload:{};
const g=[];
if(arr.length>1){
const [bar]=journeyView(model.bar,{}),[binding,...meta]=model.action;
arr.forEach((item,i)=>{
const [btn]=journeyView(model.tab,{number:i+1,op:item?.op});
btn.className=model.classes[Number(i===idx)];
bindButtonData(btn,...meta);
bindRow(btn,binding,{index:i});
bar.append(btn);
});
g.push(bar);
}
@typedFields@
for(const [field,value,inPl,origVal,fieldPath] of l){
const named={},type=Array.isArray(origVal)?'array':origVal===null?'null':typeof origVal;
const [card]=journeyView(model.row,{label:field,type},named);
const fi=named.control;
fi.type=model.types[type]||model.types.default;
fi.value=value;
fi.setAttribute('aria-label',field);
bindRow(fi,model.binding,{document:inp,operation:c,index:idx,payload:inPl,field,path:fieldPath,original:origVal,parse:parseTypedValue});
g.push(card);
}
box.replaceChildren(...g);
}
