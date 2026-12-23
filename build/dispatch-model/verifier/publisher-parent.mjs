// Read-only parent checks for the one-time 1.51 bootstrap. No release writes.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {blake3} from '@noble/hashes/blake3';

const file = path => readFileSync(new URL('../'+path,import.meta.url));
const digest = value => 'blake3:'+Buffer.from(blake3(value)).toString('hex');
const sha = value => createHash('sha256').update(value).digest('hex');
export const parent = Object.freeze(JSON.parse(file('models/publisher-parent.json')));
const probes = ['/mcp-manifest.json','/artifacts/edge-kernel-manifest.json','/artifacts/edge-translator-shim.js'];

export function recoverParent() {
  const raw = file('work/bundle_v151.json');
  assert.equal(sha(raw),'bac2b436fd54326036699b7882cf05045974307da0404356670b6fb0ad5b549e');
  const restored = JSON.parse(raw);
  const chunks = Object.entries(restored.chunkManifest);
  assert.equal(chunks.length,37);
  for (const [path,meta] of chunks) {
    const name = path==='/artifacts/uor_admission_v2.rs'?'uor_admission_v2.v1510.rs':'live_'+path.slice(1).replaceAll('/','__');
    const bytes = file('work/'+name);
    assert.equal(digest(bytes),meta.blake3,path);
    restored.assets[path] = {contentType:meta.contentType,bodyBase64:bytes.toString('base64')};
  }
  assert.equal(restored.chunkManifest[probes[1]].blake3,parent.kernelManifest);
  restored.chunkManifest = {};
  assert.equal(sha(Buffer.from(restored.wasmBase64,'base64')),restored.manifest.sha256);
  const bytes = Buffer.from(JSON.stringify(restored));
  assert.equal(sha(bytes),'4149d5e0c0fed3444c77b20f9de5b905b8f7d6fc49faddfbda5113e08a7f4d01');
  return bytes;
}

export function verifyParent({workspace, inventory, compiler, inspected}, archive) {
  assert.equal(workspace.policyPinMatches,true);
  assert.equal(workspace.address,workspace.activation.serving.executable);
  assert.equal(inventory.revision,workspace.revision);
  assert.equal(inventory.version,workspace.version);
  const channel=inventory.catalog.channels.find(row=>row.name===workspace.channel);
  assert.equal(channel.revision,workspace.revision);
  assert.equal(channel.version,workspace.version);
  const release=inventory.catalog.releases.find(row=>row.promotionUuid===channel.head);
  assert.equal(release.targetRevision,workspace.revision);
  assert.equal(release.targetVersion,workspace.version);
  const proposal=inventory.proposals.find(row=>row.candidateUuid===release.candidateUuid);
  assert.equal(proposal.status,'promoted');
  assert.equal(proposal.candidateRevision,workspace.revision);
  assert.equal(proposal.releaseKappa,release.releaseKappa);
  assert.equal(proposal.channel,workspace.channel);
  const {manifest}=compiler;
  assert.equal(compiler.specVersion,workspace.version);
  assert.equal(manifest.version,workspace.version);
  const restored=JSON.parse(archive);
  for (const path of probes) {
    const probe=inspected.find(row=>row.path===path);
    const bytes=Buffer.from(restored.assets[path].bodyBase64,'base64');
    assert.ok(probe.ok && probe.totalBytes===bytes.length,path);
    assert.equal(probe.blake3,digest(bytes),path);
  }
  const pinned={workspace:workspace.uri,version:workspace.version,channel:workspace.channel,
    revision:workspace.revision,executable:workspace.address,promotion:channel.head,
    candidate:proposal.candidateUuid,release:release.releaseKappa,
    kernelManifest:inspected.find(row=>row.path===probes[1]).blake3,
    mcpRevision:manifest.revision,admissionKernelVersion:compiler.admissionKernelVersion};
  assert.deepEqual(pinned,parent,'Publisher parent changed. Review the new installation before proceeding.');
  assert.deepEqual(manifest,JSON.parse(Buffer.from(restored.assets[probes[0]].bodyBase64,'base64')));
  return {pinned,verifiedPaths:probes,channels:inventory.catalog.channels.map(row=>row.name)};
}

export async function observeParent(call) {
  const workspace=await call('get_workspace',{});
  const inventory=await call('list_release_proposals',{});
  const compiler=await call('prism_compile',{action:'inspect'});
  const inspected=[];
  for(const path of probes) inspected.push(await call('prism_inspect_artifact',{path,limit:40}));
  const after=await call('get_workspace',{});
  assert.equal(after.revision,workspace.revision,'Parent changed during readback');
  assert.equal(after.address,workspace.address);
  assert.equal(after.policyPinMatches,true);
  return {workspace,inventory,compiler,inspected};
}
