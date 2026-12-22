export const edits=[
 {op:'add_object',name:'Order'},{op:'add_process',name:'Check'},
 {op:'add_link',from:'Order',to:'Check',label:'input'},
 {op:'add_state',name:'Waiting'},{op:'add_transition',from:'Idle',to:'Waiting',event:'wait'},
 {op:'bind_standard',standardId:'iso.test'},
 {op:'bind_token',key:'primary',value:'red'},{op:'bind_control',label:'Stop',action:'stop'},
 {op:'bind_media_type',mimeType:'image/jpeg'}
];
export function graphInputs(){
 const create={action:'create_prism_graph',prism:'store',title:'Store Ω'};
 const apply={...create,action:'apply_graph_ops'};
 const delta={...create,action:'to_graph_delta'};
 const validate={action:'validate_completeness'};
 const origin={uri:'uor://fixture/store',prism:'store',title:'Original',facets:{}};
 const rows=[{},create,apply,delta,validate,{...validate,prismModel:null},
   {...validate,prismModel:{}},{...validate,prismModel:{...origin,facets:{health:{status:'ok'}}}},
   {...validate,prismModel:origin,ops:edits},{...validate,prismModel:{...origin,facets:null}},
   {...create,prismModel:origin},{...apply,prismModel:origin,ops:[]},{...apply,prismModel:origin,ops:edits},
   {...delta,ops:edits},{...apply,ops:[{op:'bind_token',key:'red',value:'function('}]},
   {...apply,ops:[{op:'bind_control',label:'ok',client_secret:'test'}]},
   {...apply,ops:[{op:'bind_token',key:'primary',value:'red'},{op:'bind_token',key:'primary',value:'blue'}]},
   {...apply,ops:[{op:'bind_standard',name:'a'},{op:'bind_media_type',value:'image/png'}]},
   {...apply,ops:[{op:'add_link',from:'a',to:'b'},{op:'add_transition',from:'off',to:'on'}]},
   ...edits.flatMap(step=>[{...apply,ops:[step]},{...apply,ops:[step,step]},{...delta,ops:[step]}])];
 return rows;
}
