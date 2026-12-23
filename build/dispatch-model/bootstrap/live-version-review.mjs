import assert from 'node:assert/strict';

// A sibling compiler can split the controller into more operands. Require
// the exact anchor in one string, regardless of its position.
export function edit(parts,from,to,count=1){
 const matches=parts.flatMap((part,i)=>typeof part==='string'&&part.includes(from)?[i]:[]);
 assert.equal(matches.length,1,from);
 const [index]=matches;
 assert.equal(parts[index].split(from).length,count+1,from);
 parts[index]=parts[index].replaceAll(from,()=>to.replaceAll('\n',''));
}

// The parent is the live workspace. The installed version remains the floor
// and artifact reviews still require the exact installed base.
export function installLiveVersion(source,lib){
 const {edgeHost,controller}=lib.drivers;
 // The post-promotion member read needs 35 effects plus its response.
 // Keep the independent preview loop at its original bound.
 edit(edgeHost,'const MAX_EFFECT_STEPS=32;','const MAX_EFFECT_STEPS=32,MAX_REQUEST_STEPS=48;');
 edit(edgeHost,'step<MAX_EFFECT_STEPS;step++){a.attach(e)','step<MAX_REQUEST_STEPS;step++){a.attach(e)');
 const review=(from,to)=>edit(controller,from,to);
 review('function checkOperations(vars,purpose,receipt){',`function graphTarget(version){
 const {baseVersion,defaultVersion}=candidate;
 if(version===baseVersion)return defaultVersion;
 checkVersion(version,baseVersion);
 const [major,minor]=version.split('.');
 const next=major+'.'+(Number(minor)+1)+'.0';
 checkVersion(next,version);return next;
 }function checkOperations(vars,purpose,receipt){`);
 review('check(version===baseVersion&&/^[a-f0-9]',"check((kind==='graph'||version===baseVersion)&&/^[a-f0-9]");
 review('vars.targetVersion??defaultVersion','vars.targetVersion??graphTarget(version)');
 review('return{compare,authorize,wire,countersign};','return{compare,authorize,wire,countersign,graphTarget};');
 // Capture the version before preparing approval and keep it through promotion.
 edit(controller,"f('loading',{proposal:a});","f('loading',{proposal:a});const parent=await proposalHead();");
 edit(controller,'await requireCurrentReview(i,e);','await requireCurrentReview(i,e,parent);',2);
 review('async function requireCurrentReview(a,d){const b=await proposalHead();requireMatch(b.revision===a.expectedRevision&&b.version===reviewProtocol.candidate.baseVersion&&',
 `async function requireCurrentReview(a,d,parent){const b=await proposalHead();
 requireMatch(b.revision===a.expectedRevision&&(a.stagedArtifacts?.length?
 b.version===reviewProtocol.candidate.baseVersion:
 a.targetVersion===proposalReview().graphTarget(b.version))&&
 (!parent||(parent.revision===b.revision&&parent.version===b.version))&&`);
}
