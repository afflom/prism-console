// Regenerate the compact review table from the full predicate inventories.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const read=name=>JSON.parse(readFileSync('build/browser-'+name+'-inventory.json'));
function summarize(rows){
  const groups=Object.groupBy(rows,r=>r.origin==='library'?r.scope.split('.')[0]:'@'+r.origin);
  return Object.fromEntries(Object.entries(groups).map(([name,group])=>{
    const data=group.map(({scope,kind,condition})=>[scope,kind,condition]);
    return [name,{count:data.length,hash:createHash('sha256').update(JSON.stringify(data)).digest('hex'),
      operation:group[0].operation,inputs:group[0].inputs}];
  }));
}
const before=summarize(read('seed')),after=summarize(read('child'));
const names=[...new Set([...Object.keys(before),...Object.keys(after)])].sort();
const rows=names.map(name=>{
  const previous=before[name],current=after[name];
  const changed=current?.hash===previous?.hash?'':'yes';
  return ['`'+name+'`',previous?.count??0,current?.count??0,changed,current?.operation??'Removed',
    current?.inputs.map(s=>'`'+s+'`').join(', ')||'Browser API'].join(' | ');
});
writeFileSync('../../docs/evidence/browser-inventory.md',`# Browser decision inventory

Each scope includes its nested functions. A changed row means the ordered list of scopes, predicate types or expressions changed. The full inventories include source positions and expressions. Run the [browser checks](browser-models.md) to regenerate them. The driver model row groups expressions projected by the compiler across all scopes.

Scope | Seed | Child | Changed | Operation | Inputs
---|---:|---:|---|---|---
${rows.join('\n')}
`);
