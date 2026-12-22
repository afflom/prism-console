// Inputs are public authoring choices only. The agent supplies no code or layouts.
export const edits=[
 ['guest.exports.v1',['memory','constants','transition','evaluation']],
 ['span.table.v1',['0..31','32..127']],
 ['record.fields.v1',['required','optional']],
 ['observer.arguments.v1',['prefix','suffix']],
 ['expression.dispatch.v1',['boolean','integer','text','array','object']]
].map(([contract,columns])=>({op:'defineProjection',value:{contract,columns}}));
export const bootstrap='84e2c9be3102af5e55368bd605ae88f7b4c253763fe4d5657c7c8459117eca04';
