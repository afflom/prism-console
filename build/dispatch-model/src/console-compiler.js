async function rebuildWorkspace(context = {}) {
  const result = await mcpCall('tools/call', {name: 'prism_compile', arguments: {
    action: 'rebuild_workspace', context: {...context,view: 'bundle'}
  }});
  const evidence = result?.structuredContent;
  if (result?.isError || evidence?.generated !== true || !evidence.bundle)
    throw Error(evidence?.code || 'The workspace compiler did not return a bundle.');
  const {bundle, ...receipt} = evidence;
  const digest = bytes => 'blake3:' + uorBlake3Hex(bytes);
  const textHash = str => digest(UOR_TE.encode(str));
  const body = path => {
    const item=bundle.assets?.[path];
    if(item?.bodyBase64){
      const data=b64d(item.bodyBase64);
      if(item.bodyText!==undefined||!data.length||digest(data)!==receipt.outputs?.[path])throw Error('Changed binary '+path);
      return data;
    }
    const text = item?.bodyText;
    if (!text || textHash(text) !== receipt.outputs?.[path]) throw Error('Missing or changed output ' + path);
    return text;
  };
  const serialized = UOR_TE.encode(JSON.stringify(bundle));
  if (serialized.length !== receipt.bundleBytes || digest(serialized) !== receipt.bundleBlake3)
    throw Error('Workspace bundle digest mismatch.');
  const bytes = b64d(bundle.wasmBase64);
  if (!WebAssembly.validate(bytes) || bytes.length !== receipt.kernel.bytes ||
      digest(bytes) !== receipt.kernel.blake3 || await uorSha256Hex(bytes) !== receipt.kernel.sha256 ||
      bundle.manifest.sha256 !== receipt.kernel.sha256 || bundle.manifest.blake3 !== receipt.kernel.blake3)
    throw Error('Generated kernel failed validation.');
  const source = body('/artifacts/prism-workspace-source.json');
  if (textHash(source) !== receipt.sourceBlake3 || bundle.manifest.sourceBlake3 !== receipt.sourceBlake3)
    throw Error('Workspace source mismatch.');
  for (const path of new Set([...Object.keys(receipt.outputs), ...Object.keys(bundle.assets)])) body(path);
  const app = JSON.parse(body('/artifacts/prism-app-bundle-manifest.json'));
  const model = JSON.parse(body('/artifacts/console-ui-model.json'));
  const {modelKappa, ...definition} = model;
  if (modelKappa !== app.modelKappa || textHash(canonJsonStr(definition)) !== modelKappa)
    throw Error('Console model mismatch.');
  for (const path of ['/index.html','/manager-app.js','/brand-theme.css','/sw.js','/manifest.webmanifest']) {
    if (textHash(body(path)) !== app.entries[path]) throw Error('App entry mismatch ' + path);
  }
  const definitionSource=JSON.parse(source),handoff=definitionSource.graph.handoff;
  const subject={type:'prism.release.subject.v1',parentRevision:definitionSource.parentRevision,
    publisher:'uor://uor.foundation',target:'uor://uor/containers',version:definitionSource.version,
    evidence:['/artifacts/standards-conformance-witness.json','/artifacts/capability-conformance-transcript.json'],
    sourceBlake3:textHash(source),libraryBlake3:textHash(body('/artifacts/prism-runtime-library.json')),
    bundleBlake3:digest(serialized),kernelSha256:bundle.manifest.sha256,
    ruleTableKappa:JSON.parse(body('/artifacts/uorc-rule-table-v1.json')).kappa,modelKappa,
    componentBlake3:bundle.manifest.machineComponent.blake3,catalogBlake3:textHash(body('/artifacts/standards-catalog.json')),
    outputsBlake3:textHash(canonJsonStr(receipt.outputs))};
  if (canonJsonStr(subject)!==canonJsonStr(receipt.reviewSubject) ||
      textHash(canonJsonStr(subject))!==receipt.reviewSubjectBlake3 ||
      subject.parentRevision!==receipt.parentRevision || subject.libraryBlake3!==definitionSource.library ||
      subject.ruleTableKappa!==bundle.manifest.ruleTableKappa || subject.componentBlake3!==receipt.machineComponent.blake3 ||
      ['publisher','target','evidence'].some(key=>canonJsonStr(subject[key])!==canonJsonStr(handoff[key])))
    throw Error('Release subject mismatch.');
  return {bundle, receipt};
}

async function compileLiveBundlesInPrism() {
  state.lastCompiledBundles = null;
  txt('comp-output', 'Compiling the workspace through MCP…');
  const {receipt} = await rebuildWorkspace();
  showWorkspaceGraph(receipt.graph, receipt);
  const report = {
    status: 'Generated and checked in this browser. Independent release checks pending.',
    source: receipt.sourceBlake3, kernelFunctions: receipt.functions, runtimeCoverage: receipt.runtimeCoverage,
    bundleBytes: receipt.bundleBytes, bundleBlake3: receipt.bundleBlake3,
    outputCount: Object.keys(receipt.outputs).length,
    uorKernelBundle: receipt.kernel, prismAppBundle: receipt.app
  };
  state.lastCompiledBundles = report;
  txt('comp-output', JSON.stringify(report, null, 2));
  pushNotification('system', 'Rebuilt the kernel and console from workspace source.');
  return report;
}

function showWorkspaceGraph(graph, receipt) {
  const target = el('workspace-graph');
  if (!target) return;
  const cards = graph.nodes.map((node, i) => {
    const card = document.createElement('details');
    const title = document.createElement('summary');
    const step = document.createElement('small');
    const paths = node.outputs || [];
    step.textContent = String(i + 1).padStart(2, '0') + '  ·  ' + node.kind;
    title.append(step, document.createTextNode(node.label));
    card.append(title);
    const p = document.createElement('p');
    const inputs = (node.inputs || []).map(id => graph.nodes.find(n => n.id === id).label);
    p.textContent = inputs.length ? 'Uses ' + inputs.join(', ') : graph.source;
    card.append(p);
    for (const path of paths) {
      const item = document.createElement('code');
      const hash = path === '/kernel/uor-kernel-bundle.json' ? receipt.bundleBlake3 :
        path === '/prism-edge-kernel.wasm' ? receipt.kernel.blake3 : receipt.outputs[path];
      if (!hash) throw Error('Missing graph output ' + path);
      item.textContent = path + ' · ' + hash.slice(7, 19);
      card.append(item);
    }
    return card;
  });
  target.replaceChildren(...cards);
}
