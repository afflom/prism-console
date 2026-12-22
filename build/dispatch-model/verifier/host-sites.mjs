import assert from 'node:assert/strict';
// Independent review in #8 issuecomment-7971404404. Each occurrence is
// restricted to its enclosing top-level function and matched once.
const sites=[
 ['ISSUER','encode','bd612e651ea95e4c907eddcf74a036af0451dd3dadf399a2a6887f53b586363c','generic-crypto',["browserConsent","runConsentDialog"]],
 ['ISSUER','read','c25f39f4b40a9d2e027c23dab951e987972bbd01a772ab853cfef61f6674d076','generic-storage',["browserConsent","runConsentDialog"]],
 ['ISSUER','(anonymous)','a61e3a666fd754639103bde2ee4f83cc390d4ac0f7f287c920ae927a6d2561b8','generic-storage',["browserConsent","runConsentDialog"]],
 ['ISSUER','onsuccess','945be0726c1db678f1302467fc358f5a49c869076ca2d40103fe09ffcaf49957','generic-storage',["browserConsent","runConsentDialog"]],
 ['ISSUER','onerror','723cabe7f7df37cfbed6b0830a116f8e915d9a9615393cdfc2169c623e56f768','generic-storage',["browserConsent","runConsentDialog"]],
 ['ISSUER','bytes','d1b4fe4e8eeb46a9b3710e415ca263c13896a234872d257508dff047a919500e','generic-crypto',["runConsentDialog"]],
 ['ISSUER','sign','ae301c14e07048bd9f2d44bb4a44c35444dd6cc1a93a734c400cc5cdd52cbb7f','generic-crypto',["runConsentDialog"]],
 ['runKernelRequest','esc','9a96eb4b123d695990f5d9aefc0fd1ee4fb0d2fbbfde4ea25919e8f56bb3e12c','generic-display',["renderPublisherView"]],
 ['renderBootstrapAnchorHtml','esc','cc293fa9244218718646088fa82eb2d82afbd13701ff4a67ebafff04fd1d189f','generic-display',["renderBootstrapAnchorHtml"]]
];
export function reviewHostSites(rows,tree){
 for(const [entry,name,sha256,category,owners] of sites){
   const group=rows.find(row=>row.entry===entry);
   assert.equal(group.classification.category,'model-target');
   const hits=group.callbacks.filter(c=>c.sha256===sha256);
   assert.equal(hits.length,owners.length,'Unreviewed host helper '+entry+' '+name);
   for(const owner of owners){
     const declarations=tree.body.filter(n=>n.type==='FunctionDeclaration'&&n.id.name===owner);
     assert.equal(declarations.length,1,'Missing host context '+owner);
     const {start,end}=declarations[0].loc;
     const local=hits.filter(c=>c.line>=start.line&&c.line<=end.line&&
       (c.line!==start.line||c.column>=start.column)&&(c.line!==end.line||c.column<end.column));
     assert.equal(local.length,1,'Moved host helper '+owner+' '+name);
     const [hit]=local;
     assert.ok(hit.kind==='library'&&hit.name===name&&!hit.reviewed,'Invalid host site '+name);
     hit.reviewed={owner,category};
   }
 }
}

// Keep original boundary rows intact. Split out only reviewed callbacks
// when computing per-category totals and displaying outstanding work.
export function decisionRows(rows){
 return rows.flatMap(row=>{
   const approved=new Map(),remaining=[];
   for(const c of row.callbacks){
     if(!c.reviewed){remaining.push(c);continue}
     const {category}=c.reviewed;
     if(!approved.has(category))approved.set(category,[]);
     approved.get(category).push(c);
   }
   if(!approved.size)return [row];
   const count=row.callbacks.length-remaining.length;
   assert.ok(row.library>=count&&remaining.length);
   return [{...row,callbacks:remaining,library:row.library-count},
     ...Array.from(approved,([category,callbacks])=>({
       entry:row.entry,role:row.role,library:callbacks.length,mixed:0,model:0,callbacks,
       classification:{category,moveTo:null,note:'individually reviewed host sites'}
     }))];
 });
}
