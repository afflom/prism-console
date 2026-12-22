import assert from 'node:assert/strict';
const names=['workspace','integrated','plan','linked','components','core','evaluator','factor','columns','measure','decisions','replay','receipts','policy'].filter(n=>process.argv.includes('--'+n));
assert.ok(names.length<2,'Select one development bundle');
export const candidate=names[0];
export const candidatePath=kind=>'build/'+(candidate?candidate+'-'+kind:kind==='child'?'bundle':kind)+'.json';
