import assert from 'node:assert/strict';
export function previewAdapter(adapter,bytes){
   // Delegate a single read-only preview to the installed kernel. Keep the
   // original private directory refusal and fail closed on any other shape.
   const guard="(url.pathname==='/'&&url.searchParams.has('candidate'))";
   assert.equal(adapter.split(guard).length,2);
   assert.equal(JSON.parse(bytes).manifest.previewParam,'candidate');
   adapter=adapter.replace(guard,guard.slice(0,-1)+
     "&&(!['GET','HEAD'].includes(req.method)||!/^\\?candidate=[a-f0-9]{80}$/.test(url.search)))");
   return adapter;
}
