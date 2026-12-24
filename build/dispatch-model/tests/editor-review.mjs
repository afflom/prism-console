import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const composed=process.argv[2]==='--transaction-editor';
assert.equal(process.argv.length,composed?3:2);
const raw=readFileSync(composed?'build/transaction-editor.json':'build/observed-editor.json');
assert.equal(sha(raw),composed?'263051a093f38553c5b80d1f3bb0e7d92a5f92b941faa404d9b2ff418b07b18e':'9bea3a7a8d4649511762bc1c4c8df4518e9d71463a8c33a17127897ba6fe9773');
const bundle=JSON.parse(raw),browser='/manager-app.js';
const script=bundle.assets[browser].bodyText;
const ast=parse(script,{ecmaVersion:'latest',sourceType:'module'});
const code=name=>{
 const n=ast.body.find(f=>f.type==='FunctionDeclaration'&&f.id.name===name);
 assert.ok(n,name);
 return script.slice(n.start,n.end);
};
const machine=new Function(code('executeMachine')+';return executeMachine')();
const machines=[0,1].map(i=>({prism:'machine-'+i,facets:{uml:{states:['first','last'],transitions:[
 {from:'first',event:'advance',to:'last'},{from:'last',event:'reset',to:'first'}
]}}}));
const input={prism:'machine-1',state:'first',event:'advance'};
const start=step=>async()=>({exports:{workspace_transition:step}});
const rows=new Map([[0,[1,-1]],[1,[-1,0]],[256,[257,-1]],[257,[-1,256]]]);
const transition=(s,e)=>rows.get(s)[e];
assert.deepEqual(await machine(machines,input,start(transition)),{prism:'machine-1',from:'first',event:'advance',nextState:'last',checked:8});
for(const state of rows.keys())for(const event of [0,1]){
 await assert.rejects(machine(machines,input,start((s,e)=>s===state&&e===event?900:transition(s,e))),/Transition mismatch/);
}
await assert.rejects(machine(machines,input,async({uor_host})=>({exports:{workspace_transition:uor_host.write}})),/host access/);
for(const [field,value,error] of [['prism','absent','UNKNOWN_PRISM'],['state','absent','UNKNOWN_STATE'],['event','absent','UNKNOWN_EVENT'],['state','last','TRANSITION_UNAVAILABLE']]){
 assert.deepEqual(await machine(machines,{...input,[field]:value},start(transition)),{error});
}
// Run the actual browser helpers with controlled inputs. Keep the model
// change below inside this invocation, outside the signed release path.
const desk=JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText).runtime.workspaceEditor;
const names=['deskStep','deskReport','deskWays','deskCall','deskText','deskLayout','deskRefusal',
 'requireMatch','journeyText','journeyIs','handoffRule','graphValue','sameRecord','canonJsonStr'];
const fields={field:{}};
const controls=new Function('desk','el',names.map(code).join('\n')+';return {'+names.join(',')+'}')(desk,k=>fields[k]);
const context={view:'bundle'};
assert.deepEqual(controls.deskCall(context),{name:'prism_compile',arguments:{action:'rebuild_workspace',context}});
assert.throws(()=>controls.deskStep('draftKey',{key:''}),/Unlock/);
controls.deskStep('draftKey',{key:'fixture'});
assert.throws(()=>controls.deskStep('sealed',{}),/changed/);
controls.deskStep('sealed',{seal:'reviewed',reviewed:'reviewed'});
assert.throws(()=>controls.deskStep('sealed',{seal:'changed',reviewed:'reviewed'}),/changed/);
assert.equal(controls.deskReport('revision',{built:{kernel:{sha256:'test'}}}).kernelSha256,'test');
assert.equal(controls.deskText('file',{path:'item',digest:'abcde1234567890'}),'item · abcde1234567');
assert.match(controls.deskRefusal('run',Error('TESTNET_HEAD_CHANGED')).message,/head changed/);
desk.steps.empty=['empty step'];
assert.throws(()=>controls.deskStep('empty',{}),/empty step/);
desk.layouts.probe={field:[['is active true'],['is ready true']]};
for(const [facts,hidden] of [[{},true],[{active:'true'},true],[{ready:true},false],[{active:true},false]]){
 controls.deskLayout('probe',facts);
 assert.equal(fields.field.hidden,hidden);
}
const report=runtimeReview(bundle);
const group=report.callbacks.modules.find(m=>m.path===browser).rows.find(r=>r.entry==='rebuildWorkspace');
const remaining=r=>r.decisions.modelTargets.find(m=>m.entry==='rebuildWorkspace').library;
assert.equal(group.callbacks.length,93);
assert.equal(remaining(report),57);
const counts={};
for(const {reviewed} of group.callbacks)if(reviewed){
 counts[reviewed.category]=(counts[reviewed.category]??0)+1;
}
assert.deepEqual(counts,{'generic-display':19,'generic-interpreter':17});
const html=bundle.assets['/index.html'];
const fallback=runtimeReview({...bundle,assets:{...bundle.assets,'/index.html':{...html,bodyText:html.bodyText+' '}}});
assert.equal(remaining(fallback),93);
if(composed){
 const signing=r=>r.decisions.modelTargets.find(m=>m.entry==='ensureLocalCustodyKey').library;
 assert.equal(signing(report),70);
 assert.equal(signing(fallback),90);
}
assert.equal(fallback.decisions.counts.modelTargetCallbacks-report.decisions.counts.modelTargetCallbacks,composed?210:36);
console.log('Editor review passed. 36 reviewed callbacks, 57 remaining, 93 on an unreviewed image.');
