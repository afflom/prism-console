export const bootstrap='a89aec1f95768bef4e67236631c88ab07831442c005a327539bdb682980b089c';
const edit=columns=>({op:'defineProjection',value:{contract:'expression.planning.v1',columns}});
export const edits=[edit(['schema','compiler.handoff'])];
export const restore=edit(['mcp.schemaContract','admission.jsonClosure','compiler.handoff']);
