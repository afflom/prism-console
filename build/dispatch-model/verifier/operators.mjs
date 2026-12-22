import assert from 'node:assert/strict';
export const operatorPins={editOne:"ff5a592359ffb4fdb8baa3009809d1ce9c51a2d223b53680dfebf7163bbbc142",editContract:"1e5e8dc22df9919b814471dcca9acf3876f18a344bccd6ab9028f51f3fedc21d",composeReceipt:"1dac6b10db9409e49d8f6cb312ba76cedeac958d9eb1bfba834daace01efc39a",previewReceipt:"aef5b2b5c9b94ff14bffa27b5d2e3286f720ced5565fc10ec6e0759eebc1d781"};
// Public evaluator operations. A review may introduce a new name and binding,
// but the author cannot supply a lowering expression, signature or host import.
const primitives=new Map([
 ['add',['$sum','integer','integer','integer']],
 ['concatenate',['$join','text','text','text']]
]);
export function operatorSignature(name,descriptor){
 assert.match(name,/^[A-Za-z]{1,30}$/);
 assert.ok(!['prototype','constructor'].includes(name));
 const signature=primitives.get(descriptor.primitive);
 assert.ok(signature,'unknown evaluator primitive');
 const [,type,...inputs]=signature;
 assert.deepEqual(descriptor,{label:name,inputs,type,primitive:descriptor.primitive});
 return signature;
}
export function registerOperator(source,edit,forms){
 const {value:name,control}=edit;
 assert.deepEqual(edit,{op:'defineOperator',control,value:name});
 const composition=source.graph.authoring.composition,table=composition.operators;
 assert.ok(!Object.hasOwn(table,name)&&Object.keys(table).length<25);
 assert.ok(typeof name==='string'&&name.length<=forms.nameLimit);
 const signature=primitives.get(control);
 assert.ok(signature);
 const [,type,...inputs]=signature;
 const info={label:name,inputs,type,primitive:control};
 operatorSignature(name,info);
 table[name]=info;
 const schema=source.graph.contextSchema.properties.edits.items;
 const projections=schema.allOf.find(x=>x.if.properties.op.const==='defineProjection');
 const create=projections.then.oneOf.find(x=>x.properties.control?.const==='compose');
 create.properties.value.properties.operator.enum.push(name);
 const ui=source.models['/artifacts/console-ui-model.json'];
 const walk=nodes=>nodes.flatMap(node=>node?.children?[node,...walk(node.children)]:[]);
 const menus=walk(ui.document).filter(n=>n.attributes?.id==='workspace-target');
 assert.equal(menus.length,1);
 for(const scope of Object.keys(composition.interfaces)){
   menus[0].children.push({element:'option',attributes:{value:'derive/'+name+(scope==='receipt'?'':'/'+scope)},children:[name+' · '+scope]});
 }
}
