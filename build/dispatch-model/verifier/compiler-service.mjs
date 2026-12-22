// Run in the reviewer's process. Neither trust keys nor verifier selection
// belong in the workspace, a private checkpoint, or the compiler's reply.
import assert from 'node:assert/strict';
import {createHash,verify} from 'node:crypto';
import {canonical} from './canonical.mjs';
import {composeModel,installDeclaredInterface} from './compose.mjs';
import {replayEditorCase} from './editor-cases.mjs';
import {registerOperator} from './operators.mjs';
import {reviewWorkspaceObservation} from './workspace-observation.mjs';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const digest=value=>hash(canonical(value));
const read=(bundle,path)=>JSON.parse(bundle.assets[path].bodyText);
const sourcePath='/artifacts/prism-workspace-source.json';
const libraryPath='/artifacts/prism-runtime-library.json';
const catalog='compiler.receiptValues';
const format='prism.compiler.service.review.v1';

// Only these four declarations are legal in a pure service proposal. Model
// replay at each step prevents a later binding from satisfying an earlier use.
export function deriveBindings(parentBytes,parentSha256,edits){
  assert.equal(hash(parentBytes),parentSha256,'Stale compiler parent');
  const base=JSON.parse(parentBytes);
  const source=read(base,sourcePath),ports=read(base,libraryPath).kernel.functions;
  const author=source.graph.authoring,types=author.composition;
  const definitions=[],rules=source.runtime.services;
  const slot=ports.findIndex(p=>p.service===catalog);
  const empty=composeModel([]);
  assert.deepEqual(ports[slot],empty.root);
  assert.deepEqual(rules[catalog],empty.table);
  assert.ok(Array.isArray(edits)&&edits.length>0&&edits.length<=32);
  let program=empty;
  for(const edit of edits){
    switch(edit.op){
      case 'defineEditCase':
        replayEditorCase(source,edit);
        break;
      case 'defineOperator':
        registerOperator(source,edit,author.formSelection);
        break;
      case 'defineInterface':
        assert.ok(edit.control.length<=author.formSelection.nameLimit);
        assert.ok(edit.value.fields.length<=author.formSelection.fieldLimit);
        definitions.push(edit);
        installDeclaredInterface(source,definitions,true);
        break;
      case 'defineProjection': {
        assert.equal(edit.control,'compose','Only pure projection bodies are permitted');
        assert.ok(edit.value.name.length<=author.formSelection.nameLimit);
        definitions.push(edit);
        program=composeModel(definitions,'route',types.operators,true);
        const port=program.ports.at(-1);
        assert.ok(!Object.hasOwn(rules,port.service),'Service replacement');
        rules[port.service]=program.rules[port.service];
        break;
      }
      default: throw Error('Undeclared compiler operation');
    }
  }
  assert.ok(program.ports.length,'A service definition is required');
  const bindings=program.ports.map((port,index)=>{
    const {scope,inputs,type,operator,mode}=program.table.output[port.service.split('.').at(-1)];
    const signature=types.operators[operator];
    assert.equal(type,signature.type);
    return {slot:ports.length+index,port,scope,operator,mode,inputs:inputs.map((name,i)=>({name,type:signature.inputs[i]})),type};
  });
  const schema=structuredClone(source.graph.contextSchema.properties.edits.items);
  schema.properties.service.enum=Object.keys(rules);
  return {bindings,caller:{slot,port:program.root},schema,author,program};
}

export function reviewService(parentBytes,parentSha256,edits,candidate){
  const plan=deriveBindings(parentBytes,parentSha256,edits);
  const bundle=JSON.parse(candidate),source=read(bundle,sourcePath);
  const ports=read(bundle,libraryPath).kernel.functions;
  assert.equal(ports.length,plan.bindings.at(-1).slot+1);
  for(const {slot,port} of [...plan.bindings,plan.caller]){
    assert.deepEqual(ports[slot],port,'Unapproved port '+slot);
    assert.deepEqual(source.runtime.services[port.service],
      port.service===catalog?plan.program.table:plan.program.rules[port.service],'Service body mismatch');
  }
  const {authoring}=source.graph;
  assert.deepEqual(authoring.composition,plan.author.composition);
  assert.deepEqual(authoring.forms,plan.author.forms);
  const tools=read(bundle,'/mcp-manifest.json').tools;
  const input=name=>tools.find(t=>t.name===name).inputSchema;
  const schema=read(bundle,'/artifacts/agent-operating-context.json').workspaceGraph.contextSchema;
  for(const view of [input('prism_compile').then.properties.context,input('prism_workspace_draft'),schema])
    assert.deepEqual(view.properties.edits.items,plan.schema,'Generated editor schema mismatch');
  const html=bundle.assets['/index.html'].bodyText;
  for(const {port} of plan.bindings)
    assert.ok(html.includes('value="setProjection/'+port.service+'"'),'Missing graphical service');
  // Independent Wasm lowering, assembly and complete transport reconstruction.
  const review=reviewWorkspaceObservation(parentBytes,undefined,edits,candidate);
  return {format,parentSha256,editsSha256:digest(edits),bundleSha256:review.reviewedChild,
    kernelSha256:review.kernel,schemaSha256:digest(plan.schema),bindings:plan.bindings,caller:plan.caller};
}

// The publisher supplies the authenticated author and trusted reviewer keys
// outside the proposal. A preview alone confers no installation authority.
export function serviceAuthority({parentSha256,authorKey,reviewerKey}){
  const fingerprint=key=>{
    assert.equal(key.type,'public');
    assert.equal(key.asymmetricKeyType,'ed25519');
    return hash(key.export({type:'spki',format:'der'}));
  };
  const author=fingerprint(authorKey),reviewer=fingerprint(reviewerKey);
  assert.notEqual(author,reviewer,'Independent reviewer required');
  function statement(parent,edits,candidate){
    return {...reviewService(parent,parentSha256,edits,candidate),author,reviewer};
  }
  function admit(parent,edits,candidate,signature){
    assert.ok(Buffer.isBuffer(signature)&&signature.length===64,'Reviewer signature required');
    const subject=statement(parent,edits,candidate);
    assert.ok(verify(null,Buffer.from(canonical(subject)),reviewerKey,signature),'Invalid reviewer signature');
    return subject;
  }
  return Object.freeze({statement,admit});
}
