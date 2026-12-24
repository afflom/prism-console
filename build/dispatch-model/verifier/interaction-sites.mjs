import assert from 'node:assert/strict';

// These sites use the checked interaction, template and transaction models.
export const interactionPolicySites=[
 ['roleLabel','selectOperationTemplate','96bc06cdde1be8c23924019c82d6370312f0217de4a0c9358a5ff0418634da62','generic-interpreter',['selectOperationTemplate']],
 ['roleLabel','described','17bdf63079e36d5f84b2d70e85cdcdcc85ca7f28b57c8959539cec9912215a51','generic-interpreter',['selectOperationTemplate']],
 ['roleLabel','(anonymous)','f7f9ffa1efbb8ead244ecbdc3dd1c2409439504b1126a75575e2219da9edd9fc','generic-interpreter',['selectOperationTemplate']],
 ['roleLabel','template','bdfdf4cac98f028455e5d352421af624563d8132e462ef82b1042e8ea9626e04','generic-interpreter',['selectOperationTemplate']],
 ['roleLabel','(anonymous)','7038c07bb383ee1a4141fb8bb511d1453c7c97807a10c905479b190f51420cb1','generic-interpreter',['selectOperationTemplate']],
 ['roleLabel','(anonymous)','d9b7060ddd66f3e6634752e74114fb2ea31a87243109e83ed965b5fed5de8272','generic-interpreter',['selectOperationTemplate']],
 ['roleLabel','planInteractionPrepare','9af740d4ec33e19671aee7f1440d7ab73318c26a7965c7f1c7f2a4c030f1392a','generic-interpreter',['planInteractionPrepare']],
 ['roleLabel','planInteractionSubmit','0bc1245abea1ce37af37c97542e23a8d11bb7888f432fc21acc696e2c3fc52f3','generic-interpreter',['planInteractionSubmit']],
 ['roleLabel','installInteractions','c7f3f7ec72160c2b5e1f0a03f47d1bb381e50f8a6f3652bfa22a8b4bb26965e0','generic-interpreter',['installInteractions']],
 ['roleLabel','graph.verify','42d3fe3bb9de363c23ee42cecd68c804d3b36d052b7b16761f713a8b972a4c31','generic-interpreter',['installInteractions']],
 ['roleLabel','accountProfile','03cef45a13cf83ccdd73e4ffeeb6326deda7b3f40c6a32ff1dd8eeb2ca2fd130','generic-host',['installInteractions']],
 ['roleLabel','(anonymous)','ba0a3e5c6f102758a2747ad826d6075f870a2ec42ba2f8dd52c035ea31e22487','generic-interpreter',['installInteractions']],
 ['roleLabel','value','8d0ac5a118262d307fca308297b2e126ae0ce6a5b0ae992271dd8791b46c3811','generic-interpreter',['installInteractions']],
 ['roleLabel','execute','603762548127e77c6b0ba7dc2de0dcbe6a53799de3860c080ae3069d858aff49','generic-interpreter',['installInteractions']],
 ['roleLabel','(anonymous)','f6a58a4598992f555dd47937ee274aeff7f45e7644dabb16130040540e4bcb53','generic-interpreter',['installInteractions']],
 ['roleLabel','(anonymous)','b6e7d31891ccc52080490acf92629492e71c9e901cdde1efb5051a04742b3a12','generic-interpreter',['installInteractions']],
];

// These two identical no-ops have no enclosing named function. Bind each
// to the complete top-level statement and exact callback position.
export const ignoredRejections=[
 ['serviceWorker.register.catch',"if(navigator.serviceWorker && location.protocol==='https:'){navigator.serviceWorker.register('/sw.js').catch(()=>{});}"],
 ['loadExistingCustody.catch','loadExistingCustody().catch(()=>{});']
];
export function reviewInteractionCatches(rows,tree,text){
 const row=rows.find(r=>r.entry==='roleLabel');
 assert.equal(row.classification.category,'model-target');
 const hits=row.callbacks.filter(c=>c.sha256==='dec7a076dec41531da7f2d40bd4b896e27d45dd09ecd541190941bf88e6de894');
 assert.equal(hits.length,2,'Changed rejection handler');
 for(const [owner,source] of ignoredRejections){
  const found=tree.body.filter(n=>n.end-n.start===source.length&&text.slice(n.start,n.end)===source);
  assert.equal(found.length,1,'Changed rejection context '+owner);
  const node=found[0],call=(node.consequent?.body[0]??node).expression;
  const {line,column}=call.arguments[0].loc.start;
  const matches=hits.filter(c=>c.line===line&&c.column===column);
  assert.equal(matches.length,1,'Moved rejection handler '+owner);
  const [hit]=matches;
  assert.ok(hit.kind==='library'&&hit.name==='(anonymous)'&&!hit.reviewed);
  hit.reviewed={owner,category:'generic-host'};
 }
}
