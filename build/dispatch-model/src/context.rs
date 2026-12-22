// Seed implementation only. Both functions are replaced by compiler
// projections in the generated kernel. Read coordinates belong to the ABI.
#[inline(never)]
unsafe fn context_plan(f:i32,name:i32,cells:i32)->R<i32>{
    if !safe_key(name)|| !includes(g(f,"context"),name){return Err("UNDECLARED_RUNTIME_CONTEXT");}
    let out=json_new_obj();
    if eq(name,"clock"){st(out,"kind","clock");return Ok(out);}
    let fixed=json_get(cells,name);
    let dynamic=fixed==0;
    let port=if dynamic{json_get(g(f,"changes"),name)}else{fixed};
    if port==0{return Err("UNKNOWN_RUNTIME_CONTEXT");}
    let kind=json_at(port,0);
    let byte=eq(kind,"byte")||eq(kind,"flag");
    let offset=num(json_at(port,1))? as usize;
    if offset==0||(!dynamic&&offset>2097148){return Err("INVALID_CONTEXT_BINDING");}
    st(out,"kind",if byte{"byte"}else{"word"});
    int(out,"offset",offset);
    let conversion=if eq(name,"verifiedCapability"){
        int(out,"guard",num(json_at(g(cells,"verifiedGrant"),1))? as usize);
        "guarded"
    }else if eq(name,"compileIndex")||eq(name,"omitAuthorization"){"boolean"}
    else if ["ledgerPhase","operationCode","admissionRoute","metadataKind","namespaceOperation","expectedArtifacts",
             "edge.mask","edge.accountAction","edge.savedTransport","edge.accountProof","edge.chunk","edge.direct","edge.phase"]
           .iter().any(|x|eq(name,x)){"integer"}
    else if ["proposalRead","relayDirect","savedGraph","directMode"].iter().any(|x|eq(name,x)){"nonzero"}
    else if byte{"lowBit"}else{"handle"};
    st(out,"conversion",conversion);
    Ok(out)
}
#[inline(never)]
unsafe fn transition_plan(f:i32,arg:i32,cells:i32)->R<i32>{
    let fields=json_at(arg,0);
    let changes=g(f,"changes");
    if json_type(arg)!=4 || val_len(arg)!=2 || json_type(fields)!=5 ||
       json_type(changes)!=5 || val_len(g(f,"layouts"))==0 {return Err("INVALID_TRANSITION");}
    let edits=json_new_arr();
    let keys=json_keys(fields);
    for i in 0..val_len(keys){
        let name=json_at(keys,i);
        let port=json_get(changes,name);
        if !safe_key(name)||port==0{return Err("UNDECLARED_TRANSITION");}
        let value=json_get(fields,name);
        let row=json_new_obj();
        if eq(name,"mode"){
            if !safe_key(value){return Err("INVALID_CONTINUATION");}
            st(row,"kind","continuation");
            int(row,"offset",num(json_at(g(cells,"edge.phase"),1))? as usize);
            int(row,"tag",num(json_get(port,value))? as usize);
        }else{
            let kind=json_at(port,0);
            put(row,"value",value);
            if eq(kind,"body"){
                st(row,"kind","body");
            }else{
                int(row,"offset",num(json_at(port,1))? as usize);
                st(row,"kind",if eq(kind,"flag")||eq(kind,"byte"){"byte"}else{"word"});
                let conversion=if eq(kind,"flag")||eq(kind,"word"){"boolean"}
                else if eq(kind,"number")||eq(kind,"byte"){"integer"}
                else if eq(kind,"handle"){"handle"}else{return Err("INVALID_TRANSITION");};
                st(row,"conversion",conversion);
            }
        }
        json_push(edits,row);
    }
    Ok(edits)
}
