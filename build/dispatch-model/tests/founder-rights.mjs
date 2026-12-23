// Disposable governance only. Each signature uses its own fixture principal.
import assert from 'node:assert/strict';
import {assertOrganizations,assertRoleBindings,ORGANIZATION_STEWARD as foundation,
 FOUNDING_HUMAN_STEWARD as founder} from '../verifier/foundation-membership.mjs';

export async function founderRights({live,t2,owner,afflom,other,submitGovernedChange,assertApprovalRequired,
 readWhoAmI,readRoleBindings,readOrganizations,readWorkspace,signEnvelope}){
 assert.equal(afflom.subject,founder);
 assert.notEqual(owner.pub,afflom.pub);
 const auth=actor=>({authorization:actor.bearer});
 const roles=async actor=>{
  const who=await readWhoAmI(t2,actor);
  assert.equal(who.isMaintainer,true);
  assert.equal(who.publicKeyRaw,actor.pub);
  assert.equal(who.uri,actor.subject);
  const rows=await readRoleBindings(t2,actor);
  const expected=rows.map(({resourceUri,role})=>({resourceUri,role}));
  assertRoleBindings(who,rows,expected);
  return expected.sort((a,b)=>a.resourceUri.localeCompare(b.resourceUri));
 };
 async function change(actor,reviewer,subject,resourceUri,role){
  assert.notEqual(actor.pub,reviewer.pub);
  const ops=[{op:'upsert_role_binding',subject,resourceUri,role}];
  const {receipt}=await submitGovernedChange(t2,actor,ops,'Review one foundation role');
  const p=receipt.candidateUuid;
  await assertApprovalRequired(t2,actor,p);
  const approve=(await t2.gql('query($p:String!){prepareReleaseApprovalStatement(proposal:$p)}',{p},auth(reviewer))).sc.data.prepareReleaseApprovalStatement;
  const signed=await t2.gql('mutation($p:String!,$d:JSON!){submitReleaseSignature(proposal:$p,dsseEnvelope:$d)}',
   {p,d:await signEnvelope(approve,reviewer)},auth(reviewer));
  const approval=signed.sc.data.submitReleaseSignature;
  assert.equal(approval.approved,true);
  assert.equal(approval.approverUri,reviewer.subject);
  assert.equal(approval.readyToPromote,true);
  const prepared=(await t2.gql('mutation($p:String!){preparePromotionStatement(proposal:$p)}',{p},auth(actor))).sc.data.preparePromotionStatement;
  const released=await t2.gql('mutation($p:String!,$d:JSON!){deployApprovedRelease(proposal:$p,dsseEnvelope:$d)}',
   {p,d:await signEnvelope(prepared,actor)},auth(actor));
  const promotion=released.sc.data.deployApprovedRelease;
  assert.equal(promotion.promoted,true);
  const head=await readWorkspace(t2,actor);
  assert.equal(head.version,promotion.targetVersion);
  return {version:head.version,revision:head.revision,operations:ops.length};
 }
 const first=await roles(afflom),second=await roles(owner);
 assert.ok(first.some(r=>r.resourceUri===foundation&&r.role==='steward'));
 assert.ok(second.some(r=>r.resourceUri===foundation&&r.role==='maintainer'));
 const prior=live.directoryDigest();
 const addition=await change(owner,afflom,owner.subject,foundation,'steward');
 console.log('Promoted one steward binding after independent approval');
 await live.closeProfile();
 await live.restart();
 await live.reopen();
 const after=await roles(owner);
 console.log('Fresh role counts',after.length,after.filter(r=>r.role==='steward').length);
 assert.deepEqual(after,second.map(row=>row.resourceUri===foundation?{...row,role:'steward'}:row));
 assert.deepEqual(await roles(afflom),first);
 assert.equal(live.directoryDigest(),prior);
 assertOrganizations(await readOrganizations(t2),await readOrganizations(t2,owner.bearer));
 const exercise=await change(afflom,owner,other.subject,foundation,'contributor');
 const member=await readWhoAmI(t2,other);
 assert.equal(member.isMaintainer,false);
 // As in the R2 membership test, ordinary users see the graph binding
 // via roleBindings while whoAmI reports their account scope.
 assert.equal(member.role,'member');
 assert.deepEqual(member.roleBindings??[],[]);
 const rows=await readRoleBindings(t2,other);
 assert.deepEqual(rows.map(({subject,resourceUri,role,id})=>({subject,resourceUri,role,id})),
  [{subject:other.subject,resourceUri:foundation,role:'contributor',id:other.subject+'@'+foundation}]);
 assert.equal(live.directoryDigest(),prior);
 assert.deepEqual(await roles(owner),after);
 assert.deepEqual(await roles(afflom),first);
 assertOrganizations(await readOrganizations(t2),await readOrganizations(t2,owner.bearer));
 live.founders({addition,exercise,first,second,after,memberAccountRole:member.role,memberGraphRole:rows[0].role,directoryUnchanged:true,organizationSteward:foundation});
}
