// Only the preceding internal compiler reply may supply executable bytes.
async function runSavedMachine(kernel,reply,input,flow=false) {
  const {bundle}=reply;
  const hash=bytes=>'blake3:'+blake3Hex(bytes);
  const serialized=TE.encode(JSON.stringify(bundle));
  if(reply.generated!==true||reply.releaseReady!==false||serialized.length!==reply.bundleBytes||
     hash(serialized)!==reply.bundleBlake3||bundle.manifest.sourceBlake3!==reply.sourceBlake3)
    throw Error('Unverified revision');
  const bytes=b64ToBytes(bundle.wasmBase64);
  if(bytes.length!==reply.kernel.bytes||hash(bytes)!==reply.kernel.blake3||
      bundle.manifest.blake3!==reply.kernel.blake3||bundle.manifest.sha256!==reply.kernel.sha256||
      await sha256Hex(bytes)!==reply.kernel.sha256)throw Error('Unverified kernel');
  const doc=path=>{
    const text=bundle.assets[path].bodyText;
    if(hash(TE.encode(text))!==reply.outputs[path])throw Error('Unverified model');
    return JSON.parse(text);
  };
  const path='/artifacts/prism-workspace-source.json';
  const ui='/artifacts/console-ui-model.json';
  const machines=doc(path).models[ui].builtInPrisms;
  if(reply.outputs[path]!==reply.sourceBlake3||JSON.stringify(machines)!==JSON.stringify(doc(ui).builtInPrisms))
    throw Error('Machine definition mismatch');
  const compiled=kernel.compiled.parsed?{parsed:parseWasmPortable(bytes)}:await compileKernel(bytes);
  if(flow){
    const env=createHostEnv();
    const instance=await instantiateKernel(compiled,env.imports);
    env.attach(instance);
    const snapshot=env.get(instance.exports.workspace_flow(env.alloc(input),env.alloc(reply.sourceBlake3)));
    if(!snapshot||(!snapshot.error&&snapshot.revisionSource!==reply.sourceBlake3))throw Error('Flow mismatch');
    return snapshot;
  }
  return executeMachine(machines,input,imports=>instantiateKernel(compiled,imports));
}
