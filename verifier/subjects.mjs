import assert from 'node:assert/strict';
// Resolve each ABI position in reverse, deriving a unique selector from the
// candidate documents and producer graph. Never interpolate a model URL.
export function verificationBatch({subjects,client},plan,{models,graph}){
 const slots=subjects.map(path=>{
   if(Object.hasOwn(models,path)){
     const {type}=models[path];
     assert.equal(typeof type,'string');
     assert.deepEqual(Object.keys(models).filter(k=>models[k].type===type),[path]);
     return {model:type};
   }
   if(path==='/artifacts/standards-conformance-witness.json'){
     const profiles=models['/artifacts/standards-catalog.json'].prisms;
     assert.ok(profiles.length&&profiles.every(p=>p.witnessPath===path));
     assert.ok(graph.handoff.evidence.includes(path));
     return {evidence:'standards'};
   }
   const producers=graph.nodes.filter(n=>n.id==='console'&&n.kind==='process'&&n.outputs.includes(path));
   assert.equal(producers.length,1);
   return {producer:'console',output:path};
 });
 const ops=subjects.map(path=>({op:'fetch_cid',path}));
 if(client){
   assert.deepEqual(client,{name:'chatgpt',metadata:'https://chatgpt.com/oauth/W62aSDE-VDno/client.json'});
   slots.push({client:client.name});
   ops.push({op:'fetch',method:'GET',url:client.metadata});
 }
 assert.deepEqual(plan,slots);
 return {op:'batch',ops};
}
