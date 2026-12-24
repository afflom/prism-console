import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {canonical} from './canonical.mjs';
import {setupPin} from './account-setup.mjs';

export const marker='@prism:handlePolicy@';
const pin=x=>createHash('sha256').update(canonical(x)).digest('hex');
const root={$input:'root'};
const output=name=>({$get:[root,'runtime','services',name,'output']});
export const projection={
 'account.handle':output('account.handle'),
 'syntax.handleCharacters':output('syntax.handleCharacters'),
 messages:{$get:[root,'runtime','diagnostics','handle','messages']}
};
export function handleBranch(runtime,next){
 if(!JSON.stringify(runtime.services['compiler.assetDocuments']).includes('"handlePolicy"'))return next;
 return {$branch:[{$equal:[{$input:'piece'},marker]},{$json:{$input:'handleRules'}},next]};
}
export function handlePart(source,drivers){
 const {services,diagnostics}=source.runtime;
 const parts=drivers.controller;
 const docs=JSON.stringify(services['compiler.assetDocuments']);
 if(!docs.includes('"handlePolicy"')&&!parts.some(x=>x===marker||typeof x==='string'&&x.includes('const handlePolicy=')))return [];
 assert.equal(parts.filter(p=>p===marker).length,1,'Missing or repeated handle projection');
 assert.equal(docs.split('"handlePolicy":').length,2);
 assert.ok(docs.includes('"handlePolicy":'+JSON.stringify(projection)),'Handle rules must come from guest services');
 const i=parts.indexOf(marker);
 assert.ok(parts[i-1].endsWith('const handlePolicy=')&&parts[i+1].startsWith(';function isValidHandleLocal('));
 const inputs=services['compiler.controller'].output.bindings.filter(([k])=>k.startsWith('handle_')||k==='handleRules');
 assert.equal(pin(inputs),'ec2573cdcfd98334a1c4bf820d9b16f576f6734d1e1b7ac9ae3e644776a49bc9','Changed handle rule extraction');
 const check=services['account.handle'],syntax=services['syntax.handleCharacters'];
 assert.equal(pin([check,syntax]),'4764b6c0bc657c79f2110861172acc00c3e33127197f5691e9a71513e884fe1d','Changed handle grammar');
 let rule=check.output;
 const when={};
 while(rule.$branch){
   const [condition,reason,next]=rule.$branch;
   when[reason]=condition;
   rule=next;
 }
 assert.equal(rule,'accepted');
 const [,min,max]=when.length.$not.$all;
 const {messages}=diagnostics.handle;
 assert.deepEqual(Object.keys(messages).sort(),Object.keys(when).sort());
 return [JSON.stringify({min:min.$atLeast[1],max:max.$atLeast[0],initial:when.start.$not.$contains[0],
   suffix:when.end.$equal[1],alphabet:syntax.output.classes.allowed,pair:when.pair.$contains[1],
   reserved:when.reserved.$project[1],messages})];
}

// The policy data alone does not establish how it is used. Keep the
// local validation and the gate before key access in the inventory.
export function verifyHandleBrowser(tree,text){
 if(!text.includes('const handlePolicy='))return;
 // Match the three consumers as a unit. A writer from the previous
 // controller can otherwise overwrite the atomic vault index.
 const creation=tree.body.filter(n=>n.id?.name==='ensureLocalCustodyKey');
 assert.equal(creation.length,1);
 const created=createHash('sha256').update(text.slice(creation[0].start,creation[0].end)).digest('hex'),commit=[committedCreation,flowCreation].includes(created);

 for(const [name,digest] of [
   ...commit?[
     ['openCustodyDb','ddc82f56727b1a396aed8ef9ca100175e0b84c8f8dc51d65c2c9a7c47f8c1b2c'],
     ['custodyGet','73ece9aa7d5b08c7e8cb07400f669e7d59db89e6422a0f1c3fdb0a24b53ebd76'],
     ['custodyAddOnly','433dbc6cc5fb6df3a065f1bd5a2a876790ce23add89a8e61250345cc17cf8757'],
     ['custodyPutMeta','823c3fb03e49fb888de034ecec4341cd0b83e058bc6f523614242f88a4247fda'],
     ['loadExistingCustody','ff26971a0f2e82582e0806fbc89dd24da956fff84d1c12a6332ed3fd6a5a1eca']
   ]:[],
   ['normalizeHandleLocal','a749ed261d5e4915ed69ccee269c4ff618c03a236bf576d2e6cf8c51e325f5ce'],
   ['isValidHandleLocal','a81124d96e012a15ffe6e376ff7f9ec7f4fe82f24da3e98b6b7465f633bcc2f4'],
   ['checkHandleLive','c79a56143c3a4d745b76b9da5cba1127ede84cf5766dd038a77900b90e6dc30e'],
   ['ensureLocalCustodyKey',commit?created:'cdde57fc52f9b987c13de92f7f1331edac4e88b7000bc8db570326ddfdaca6f6'],
   ['custodyGetAllVaultKeys',commit?'cca6a8bb5652b4aa2970cc891b8e8203a2d34d1a66c5ab406d040f05a60a9adf':'4cb266e88b0ecc8d7372ac81efd7136ea8b4ee02ab5e59784b52b459b9ebc913'],
   ['enrollNewUserAccount',commit?'f6827e38fddcaee6de63ed761bfa598b23eedd0b0ffa9c388df794931d312387':'0820dce4bd8dfbb88d8ad2890240d3de7b5f4fc827f42a2934f7f8148d16c83d']
 ]){
   const nodes=tree.body.filter(n=>n.id?.name===name);
   assert.equal(nodes.length,1,'Missing handle consumer '+name);
   const {start,end}=nodes[0];
   assert.equal(createHash('sha256').update(text.slice(start,end)).digest('hex'),setupPin(text,name)??digest,name==='ensureLocalCustodyKey'?'Changed custody key creation':'Changed handle consumer '+name);
 }
 return commit;
}

// The same steps as rows of the ensureKey flow, whose rules are pinned in
// signing-flows.mjs. newCustodyKey makes the key, which can't be exported.
export const flowCreation='699b0b9c81a0ff93fbd2db0785ddd092a05bf342f528f027eb267c91a8ba07c1';
export const committedCreation='5edf4dfeeb731aa8590a7ef70e68482a10cfd21c7ec9a59b354d824233f22306';
