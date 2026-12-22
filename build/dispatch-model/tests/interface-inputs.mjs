export const bootstrap='f287ee3b6a4acf9d64e350bdcc47a99593ea30fe8bb80611ff53569c2512d04c';
export const define={op:'defineProjection',control:'compose',value:{name:'SummarySize',operator:'size',inputs:['handoff.summary'],mode:'derive',scope:'handoff'}};
export const apply={op:'defineProjection',control:'compose',value:{name:'ExplainRelease',operator:'minimum',inputs:['SummarySize','number.eight'],mode:'require',scope:'handoff'}};
export const edits=[define,apply],profile='interface';
const form=({value:v})=>({op:'submitForm',control:[v.mode,v.operator,v.scope].join('/'),value:{text:v.name,selected:[v.inputs[0]],path:[],state:v.inputs[1]||''}});
export const formDefinition=form(define),formApplication=form(apply);
