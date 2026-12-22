export const bootstrap='56d47ab2c47230960619c82725c51b00c4ae77a5844843059c75d62b21b668e2';
const contract='expression.planning.v1';
export const choices=[['schema','compiler.handoff'],['mcp.schemaContract','admission.jsonClosure','compiler.handoff']].map(columns=>({op:'defineProjection',value:{contract,columns}}));
export const edits=[choices[1]];
