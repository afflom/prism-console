let launchSequence=0;
async function checkedPersonalModule(uri,doc,media,opts){
  const model=doc?.prismModel;
  requireMatch(model?.uri===uri&&doc.uri===uri,'Personal model unavailable.');
  const {modelKappa,...definition}=model;
  const kappa=releaseDigest(UOR_TE.encode(canonJsonStr(definition)));
  requireMatch(kappa===modelKappa&&kappa===doc.modelKappa&&kappa===media.modelKappa,'Personal model mismatch.');
  async function receipt(payload,bytes,type,op){
    const r=payload.emissionReceipt,digest=releaseDigest(bytes);
    verifyEmissionBeforeRender(payload);
    requireMatch(payload.mediaType===type&&payload.contentType===type&&r.mediaType===type&&
      payload.modelKappa===kappa&&r.sourceModelKappa===kappa&&r.target===uri&&r.graphqlOp===op&&
      payload.bytes===bytes.length&&payload.blake3===digest&&r.outputBlake3===digest&&
      r.emissionTagSha256===await uorSha256Hex(UOR_TE.encode(['uor-emission-v1',kappa,type,digest,op].join(':'))),
      'Invalid '+op+' receipt.');
  }
  await receipt(media,UOR_TE.encode(media.bodyText),'text/html; charset=utf-8','renderPrismMedia');
  const {compilePrismWasm:artifact}=await gql('query($input:JSON!){compilePrismWasm(input:$input)}',
    {input:{prismModel:model}},opts);
  const bytes=b64d(artifact.wasmBase64);
  await receipt(artifact,bytes,'application/wasm','compilePrismWasm');
  requireMatch(artifact.compiled===true&&artifact.portableOpcodesOnly===true&&artifact.uri===uri&&
    artifact.bodyBase64===artifact.wasmBase64&&await uorSha256Hex(bytes)===artifact.sha256,
    'App module mismatch.');
  const module=await WebAssembly.compile(bytes);
  requireMatch(!WebAssembly.Module.imports(module).length,'App imports denied.');
  const check=exec=>requireMatch(stageResult(exec,uri,kappa)&&exec.wasmSha256===artifact.sha256&&
    exec.wasmBlake3===artifact.blake3&&exec.wasmBytes===bytes.length&&
    sameRecord(exec.emissionReceipt,artifact.emissionReceipt)&&sameRecord(exec.umlEventIndex,artifact.umlEventIndex)&&
    sameRecord(exec.umlStateIndex,artifact.umlStateIndex),'App execution receipt mismatch.');
  return {module,check};
}
