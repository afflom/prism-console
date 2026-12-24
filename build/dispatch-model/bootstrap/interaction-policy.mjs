// Eliminate the sole mixed callback (interactionSources) by lifting eventInputs
// to arity 1 taking sourceContext, and move remaining roleLabel choices
// (template, queries, profile patch, focus, pin, bookmark, download) into
// runtime.interactionRules on shared-enrollment (5c182ab6).
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';
import {fixed} from '../verifier/interaction-rules.mjs';
import {changer} from './handoff-review.mjs';

const local=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const ctxRefs=new Set(['receiver','input','selection','subject','publicKey','signedIn','accountProfile']);

export function interactionPolicyRules(interactionRules){
 const {added,extended}=JSON.parse(local('models/interaction-policy.json')),next=structuredClone(interactionRules);
 for(const [name,value] of Object.entries(added)){
  assert.ok(!Object.hasOwn(next,name),name);
  next[name]=value;
 }
 for(const [name,rows] of Object.entries(extended)){
  assert.ok(Object.hasOwn(next,name),name);
  for(const [k,v] of Object.entries(rows)){
   assert.ok(!Object.hasOwn(next[name],k),name+'.'+k);
   next[name][k]=v;
  }
 }
 return next;
}

export function changeEventInputs(output){
 const list=output.$let[0][1].$data.eventInputs;
 assert.equal(list.length,17);
 for(const fn of list){
  assert.equal(fn.arity,0,fn.name);
  const nextRows=[],indexMap=[];
  for(let i=0;i<fn.rows.length;i++){
   const row=fn.rows[i];
   if(row[0]==='reference'&&ctxRefs.has(row[2])){
    const pIdx=nextRows.length;nextRows.push(['parameter',null,0]);
    const kIdx=nextRows.length;nextRows.push(['literal',null,row[2]]);
    const propIdx=nextRows.length;nextRows.push(['property',[pIdx,kIdx]]);
    indexMap[i]=propIdx;
   }else{
    const remapped=Array.isArray(row[1])?row[1].map(idx=>indexMap[idx]):row[1];
    indexMap[i]=nextRows.length;
    nextRows.push(row.length===3?[row[0],remapped,row[2]]:row.length===2?[row[0],remapped]:[row[0]]);
   }
  }
  fn.arity=1;
  fn.rows=nextRows;
  fn.output=indexMap[fn.output];
 }
}

const exact=(text,before,after)=>{
 assert.equal(text.split(before).length,2,'Expected single match: '+before.slice(0,120));
 return text.replace(before,()=>after);
};

export function changeInteractionPolicy(parts){
 const ei=parts.indexOf('@prism:eventInputs@');
 assert.ok(ei>=1&&ei+1<parts.length);
 const beforeFn='function interactionSources(receiver,input,selection,subject,publicKey,signedIn,accountProfile){return {';
 assert.ok(parts[ei-1].endsWith(beforeFn),'Unexpected interactionSources header');
 assert.ok(parts[ei+1].startsWith('};}\n'),'Unexpected interactionSources footer');
 parts[ei-1]=parts[ei-1].slice(0,-beforeFn.length)+'const interactionSources={';
 let tail='};\n'+parts[ei+1].slice('};}\n'.length);
 tail=exact(
  tail,
  "const cfg=flowRules.template,described=name=>state.lastSchema?.operationVocabulary?.find(row=>row.op===name);const template=name=>{if(Object.hasOwn(OP_TEMPLATES,name))return OP_TEMPLATES[name];const descriptor=described(name);if(!descriptor)throw Error(flowText('operation'));return{op:name,...Object.fromEntries((descriptor.required||[]).filter(k=>k!=='op').map(k=>[k,cfg.objectFields.includes(k)?{}:'']))};};const next=structuredClone(template(op));let batch;try{batch=JSON.parse(el(cfg.input)?.value.trim()||cfg.empty)}catch{batch=null}if(!Array.isArray(batch))throw Error(flowText('batch'));const first=batch[0],unedited=batch.length===1&&first!==null&&typeof first==='object'&&typeof first.op==='string'&&(Object.hasOwn(OP_TEMPLATES,first.op)||described(first.op))&&sameRecord(first,template(first.op)),replace=config.studio.select.replace;if((!batch.length&&replace.includes(cfg.replaceEmpty))||(unedited&&replace.includes(cfg.replaceUnedited))){state._studioIdx=0;return[next];}state._studioIdx=batch.length;return[...batch,next];",
  "const cfg=flowRules.template,described=name=>state.lastSchema?.[cfg.vocabulary]?.find(row=>row[cfg.key]===name);const template=name=>{if(Object.hasOwn(OP_TEMPLATES,name))return OP_TEMPLATES[name];const descriptor=described(name);if(!descriptor)throw Error(flowText(cfg.missingText));return{[cfg.key]:name,...Object.fromEntries((descriptor[cfg.required]||[]).filter(k=>k!==cfg.key).map(k=>[k,cfg.objectFields.includes(k)?{}:'']))};};const next=structuredClone(template(op));let batch;try{batch=JSON.parse(el(cfg.input)?.value.trim()||cfg.empty)}catch{batch=null}if(!Array.isArray(batch))throw Error(flowText(cfg.batchText));const first=batch[0],unedited=batch.length===1&&first!==null&&typeof first==='object'&&typeof first[cfg.key]==='string'&&(Object.hasOwn(OP_TEMPLATES,first[cfg.key])||described(first[cfg.key]))&&sameRecord(first,template(first[cfg.key])),replace=config.studio.select.replace;if((!batch.length&&replace.includes(cfg.replaceEmpty))||(unedited&&replace.includes(cfg.replaceUnedited))){state[cfg.indexField]=0;return[next];}state[cfg.indexField]=batch.length;return[...batch,next];"
 );
 tail=exact(
  tail,
  "'graph.verify':async operations=>{const current=await gql(flowRules.queries.revision);const expectedRevision=current?.workspace?.revision;flowStep('revision',{expectedRevision});return{expectedRevision,version:current.workspace.version,operations:await checkedGraphOperations(operations)};}",
  "'graph.verify':async operations=>{const q=flowRules.queries,current=await gql(q.revision),root=current?.[q.revisionRoot],expectedRevision=root?.[q.revisionField];flowStep('revision',{expectedRevision});return{expectedRevision,version:root[q.versionField],operations:await checkedGraphOperations(operations)};}"
 );
 tail=exact(
  tail,
  "const accountProfile=()=>{const p=state.profile;return{profile:{displayName:p.displayName||p.handle||flowRules.profile.name,bio:p.bio,link:p.link,visibility:p.visibility,avatarDataUrl:p.avatarDataUrl||'',orgs:p.orgs||[],contacts:p.contacts||[]}};};",
  "const accountProfile=()=>{const p=state.profile,c=flowRules.profile,r=c.patch,out={[r.display]:p[r.display]||p[r.fallback]||c.name};for(const k of r.copy)out[k]=p[k];for(const k of r.emptyText)out[k]=p[k]||'';for(const k of r.emptyLists)out[k]=p[k]||[];return{[r.root]:out};};"
 );
 tail=exact(
  tail,
  "const sources=interactionSources(receiver,input,selection,subject,publicKey,signedIn,accountProfile);",
  "const sourceContext={receiver,input,selection,subject,publicKey,signedIn,accountProfile},sources={...interactionSources};"
 );
 tail=exact(
  tail,
  "if(own(v,'read'))return lookup(sources,v.read)();",
  "if(own(v,'read'))return lookup(sources,v.read)(sourceContext);"
 );
 tail=exact(
  tail,
  "const items=[...dialog.querySelectorAll('button,input,textarea,select,a[href],summary,[tabindex]')].filter(n=>n.tabIndex>=0&&!n.matches(':disabled')&&n.checkVisibility());",
  "const items=[...dialog.querySelectorAll(flowRules.focus.selector)].filter(n=>n.tabIndex>=0&&!n.matches(flowRules.focus.disabled)&&n.checkVisibility());"
 );
 tail=exact(
  tail,
  "if(!item)throw Error(flowText('select'));",
  "if(!item)throw Error(flowText(flowRules.pin.emptyText));"
 );
 tail=exact(
  tail,
  "if(index<0)state.places.unshift({uri,title:doc?.title||doc?.name||uri});",
  "if(index<0){let title=uri;for(const k of flowRules.bookmark.titleFields)if(doc?.[k]){title=doc[k];break;}state.places.unshift({uri,title});}"
 );
 tail=exact(
  tail,
  "a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));",
  "a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,flowRules.download.indent)],{type:flowRules.download.contentType}));"
 );
 parts[ei+1]=tail;
}

export function installInteractionPolicy(source,lib,host){
 const digest=x=>host.blake3Hex(Buffer.from(canonical(x)));
 const {runtime}=source;
 const priorDigest=digest(runtime.interactionRules);
 const next=interactionPolicyRules(runtime.interactionRules);
 const nextDigest=digest(next);
 changeInteractionPolicy(lib.drivers.controller);
 changer(source,lib,host)('compiler.driverModule',changeEventInputs);
 changer(source,lib,host)('compiler.controller',output=>{
  const all=output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all;
  const target=fixed(priorDigest);
  const idx=all.findIndex(c=>canonical(c)===canonical(target));
  assert.ok(idx>=0,'interactionRules guard not found');
  all[idx]=fixed(nextDigest);
 });
 return ()=>{runtime.interactionRules=next};
}
