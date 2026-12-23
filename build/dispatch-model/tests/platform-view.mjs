// Compare actual Chromium DOM, selection and request order from the two
// emitted modules. Mock transport and the final handoff to the signing UI.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {chromium} from 'playwright';
import {verifyViews} from '../verifier/views.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';

const ui='/artifacts/console-ui-model.json',script='/manager-app.js';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
function load(name,pin){
 const bytes=readFileSync('build/'+name+'.json');
 assert.equal(sha(bytes),pin);
 const image=JSON.parse(bytes),text=image.assets[script].bodyText;
 const tree=parse(text,{sourceType:'module',ecmaVersion:'latest'}).body.map(n=>n.declaration??n);
 const code=['loadPlatformData','loadSchemaStudio','renderStudioFields','journeyIs','journeyText','journeyView',
   'reviewDecision','proposalLogIndex','actionableProposal','patchNumber','patchSeries','graphValue','handoffRule',
   'bindButtonData','mkEl','signing','OP_TEMPLATES'].map(name=>{
   const hit=tree.filter(n=>(n.id?.name??n.declarations?.[0]?.id?.name)===name);
   assert.equal(hit.length,1,name);
   return text.slice(hit[0].start,hit[0].end);
 }).join('\n');
 return {image,input:{code,config:JSON.parse(image.assets[ui].bodyText).configuration}};
}
const parent=load('issuer-browser-checks','5f55d2cadc92914e50f63e0b39c9644c5beb0ff7c52db035aba2eaf121c5d757');
const child=load('platform-view','3780ce3fddf01949da52b0421f7dfea365b0260e894184184cd4a9aea7c4550f');
verifyViews(child.image);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
try{
 const page=await browser.newPage();
 const run=input=>page.evaluate(async({code,config})=>{
   document.body.innerHTML='<span id="scm-rev-pill"></span><div id="scm-proposals-list"></div><select id="studio-op-select"></select><p id="studio-schema-hint"></p><textarea id="studio-payload-input"></textarea><div id="studio-schema-fields"></div>';
   const el=id=>document.getElementById(id),state={},replies=[],queries=[],bindings=new WeakMap();
   let refresh=0;
   const scope={state,config,el,document,visibleProposals:()=>state.lastProposals,
     gql:query=>{queries.push(query);return replies.shift()},
     bindRow:(node,name,context)=>bindings.set(node,{name,context}),
     queueControls:()=>{},refreshScmDrafts:async()=>{refresh++}};
   const api=new Function(...Object.keys(scope),'let queueRequest=0,renderedProposals;\n'+code+
     '\nreturn {loadPlatformData,loadSchemaStudio,renderStudioFields}')(...Object.values(scope));
   const rows=[],workspace={revision:'123456789012345',version:'1.52.0'};
   for(const status of ['ready_to_sign','approved_ready_to_promote','promoted','rejected']){
     for(let mask=0;mask<64;mask++){
       const accepted=!(mask&1);
       const row={status,targetVersion:'1.53.0',candidateUuid:'id-'+rows.length,
         expectedRevision:mask&2?'stale':workspace.revision,
         admission:{eligible:accepted,admissible:accepted,scaleInvariant:!(mask&4),antiPatternHits:mask%4},
         approvals:mask&8?[{approverUri:'uor://reviewer'}]:[],
         operations:[{op:'test',prism:String(rows.length)}]};
       if(mask&16)Object.assign(row,{proposerUri:'uor://test',logIndex:mask,summary:'<read & verify>',stagedArtifacts:[{}]});
       if(mask&32)row.blockers=['pending'];
       rows.push(row);
     }
   }
   let settle;
   replies.push(new Promise(resolve=>{settle=resolve}),{workspace,releaseProposals:rows});
   const prior=api.loadPlatformData();
   await api.loadPlatformData();
   settle({workspace:{version:'old'},releaseProposals:[]});
   await prior;
   const list=el('scm-proposals-list');
   const cards=[...list.children].map((card,index)=>{
     const button=card.querySelector('button'),binding=bindings.get(button);
     if(button&&binding?.context.proposal!==rows[index])throw Error('Wrong proposal on button');
     return [card.outerHTML,binding?.name,button?.disabled];
   });
   const schema={operationVocabulary:[null,{op:''},{op:'upsert_concern',required:['prism','payload']},{op:'archive_resource'}],mandatoryFacets:['test']};
   replies.push({consoleSchema:schema});
   await api.loadSchemaStudio();
   const input=el('studio-payload-input'),fields=el('studio-schema-fields');
   const initial=[input.value,fields.innerHTML];
   input.value=JSON.stringify([{op:'archive_resource',uri:'uor://test'},
     {op:'upsert_concern',prism:'test',payload:{count:0,sampled:false,items:[1,2],other:null}}]);
   api.renderStudioFields(1);
   const ports=[...fields.querySelectorAll('button,input')].map(node=>{
     const {name,context}=bindings.get(node);
     return [name,context.index,context.path,node.value,context.original];
   });
   replies.push({consoleSchema:{operationVocabulary:[]}});
   let refusal;
   try{await api.loadSchemaStudio()}catch(e){refusal=e.message}
   // Attribute order varies with DOM creation order. Compare every name,
   // value, child position and text node instead of serialized attributes.
   const dom=n=>n.nodeType===3?n.data:[n.tagName,n.getAttributeNames().sort().map(k=>[k,n.getAttribute(k)]),[...n.childNodes].map(dom)];
   return {cards,queries,initial,ports,refresh,refusal,revision:el('scm-rev-pill').textContent,
     menu:el('studio-op-select').innerHTML,hint:el('studio-schema-hint').textContent,fields:dom(fields)};
 },input);
 const before=await run(parent.input),after=await run(child.input);
 assert.equal(after.refresh,1);
 assert.equal(after.cards.length,256);
 assert.equal(after.revision,'v1.52.0 · rev 1234567890');
 for(const [i,card] of after.cards.entries())assert.deepEqual(card,before.cards[i],'Proposal '+i);
 for(const field of Object.keys(before))if(field!=='cards')assert.deepEqual(after[field],before[field],field);
 assert.ok(after.ports.some(([name])=>name==='typedField'));
 assert.ok(after.ports.some(([name])=>name==='operation'));
 assert.ok(after.refusal);
 console.log('Matched',after.cards.length,'cards,',after.ports.length,'editor bindings,',after.queries.length,'requests, stale reply and empty schema');
}finally{await browser.close()}
const report=runtimeReview(child.image);
console.log(report.decisions.modelTargets.find(r=>r.entry==='loadPlatformData'));

// Paired substitutions in source, emitted config and controller must fail
// even if they still agree with one another.
const assets=child.image.assets,sourcePath='/artifacts/prism-workspace-source.json',libPath='/artifacts/prism-runtime-library.json';
function change(paths,from,to){
 const altered={...assets};
 for(const path of paths){
   assert.ok(assets[path].bodyText.includes(from),path);
   altered[path]={...assets[path],bodyText:assets[path].bodyText.replaceAll(from,to)};
 }
 return {...child.image,assets:altered};
}
const label='Review patchset {patch}';
assert.throws(()=>runtimeReview(change([sourcePath,ui,'/index.html'],label,'Changed card')),/Unexpected platform rules/);
assert.throws(()=>runtimeReview(change([ui],label,'Changed card')),/Changed platform UI/);
assert.throws(()=>runtimeReview(change(['/index.html'],label,'Changed card')),/Changed platform document/);
for(const [from,to] of [['!journeyIs(q.allowed','journeyIs(q.allowed'],['ticket!==queueRequest','ticket===queueRequest'],
 ['await gql(model.query)','await gql(q.query)'],['fi.type=model.types','fi.type=other.types']]){
 assert.throws(()=>runtimeReview(change([script,libPath],from,to)),/Changed platform renderer/);
}
console.log('Rejected three model and four paired renderer changes');
