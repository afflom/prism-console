export const bootstrap='e04fa3226f09b0dea3afbffc6403c6ba80c2562173053cf8230aa4a56f8c2751';
export const define={op:'defineContract',control:'PartBudget',value:['ceiling/chunkCount']};
export const apply={op:'applyContract',control:'PartBudget',value:64};
export const edits=[define,apply],profile='policy';
export const formDefinition={op:'submitForm',control:'defineContract/ceiling',value:{text:define.control,selected:define.value,path:[],state:''}};
export const formApplication={op:'submitForm',control:'applyContract',value:{text:'64',selected:[define.control],path:[],state:''}};
