import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {canonical} from './canonical.mjs';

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
 for(const [name,digest] of [
   ['normalizeHandleLocal','a749ed261d5e4915ed69ccee269c4ff618c03a236bf576d2e6cf8c51e325f5ce'],
   ['isValidHandleLocal','a81124d96e012a15ffe6e376ff7f9ec7f4fe82f24da3e98b6b7465f633bcc2f4'],
   ['checkHandleLive','c79a56143c3a4d745b76b9da5cba1127ede84cf5766dd038a77900b90e6dc30e'],
   ['enrollNewUserAccount','0820dce4bd8dfbb88d8ad2890240d3de7b5f4fc827f42a2934f7f8148d16c83d']
 ]){
   const nodes=tree.body.filter(n=>n.id?.name===name);
   assert.equal(nodes.length,1,'Missing handle consumer '+name);
   const {start,end}=nodes[0];
   assert.equal(createHash('sha256').update(text.slice(start,end)).digest('hex'),digest,'Changed handle consumer '+name);
 }
}
