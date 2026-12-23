import assert from 'node:assert/strict';

// A promoted graph can differ from the installed kernel. Carry the workspace
// and the proposal queue from one kernel read to the preview projection.
export function installLivePreview(source,lib){
 const input=$input=>({$input}),get=(name,...keys)=>({$get:[input(name),...keys]});
 const eq=(a,b)=>({$equal:[a,b]});
 const rule=source.runtime.services['release.preview'];
 const [matches,,result]=rule.output.$let;
 const scope=matches[1].$filter;
 assert.deepEqual(scope.from,input('proposals'));
 const list=eq({$type:input('proposals')},'array');
 const rows=get('proposals','releaseProposals');
 scope.from={$branch:[list,input('proposals'),rows]};
 const conditions=result.$when[0].$all;
 const installed={$model:'parentRevision'};
 const expected=get('selected','expectedRevision');
 assert.deepEqual(conditions[5],eq(expected,installed));
 const revision=get('proposals','workspace','revision');
 const version=get('proposals','workspace','version');
 const history={$filter:{from:rows,as:'prior',where:{$all:[
   eq(get('prior','status'),'promoted'),eq(get('prior','candidateRevision'),revision),
   eq(get('prior','targetVersion'),version)
 ]}}};
 // Preserve installed-only checks for legacy array callers. Artifact
 // approvals still require the installed parent.
 conditions[5]={$branch:[list,conditions[5],{$all:[
   {$validDigest:['hex64',revision]},eq(expected,revision),
   {$any:[eq(revision,installed),{$all:[
     {$present:version},eq({$length:history},1),
     {$not:{$present:get('selected','stagedArtifacts',0)}}
   ]}]}
 ]}]};
 const parts=lib.drivers.edgeHost;
 const index=parts.findIndex(v=>typeof v==='string'&&v.includes('function serveGraphPreview'));
 function change(before,after){
   assert.equal(parts[index].split(before).length,2,before);
   parts[index]=parts[index].replace(before,()=>after);
 }
 change("JSON.stringify({query:'{ releaseProposals }'})","JSON.stringify({query:'{ workspace { version revision } releaseProposals }'})");
 change('const rows=(await response.json()).data?.releaseProposals;if(!Array.isArray(rows))',
   'const rows=(await response.json()).data;if(!rows?.workspace||!Array.isArray(rows.releaseProposals))');
}
