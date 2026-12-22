// Bootstrap implementations for the sealed compiler projections. The first
// generated kernel replaces these bodies with the workspace definitions.
#[inline(never)]
unsafe fn parameter_layout(names:i32,kinds:i32)->R<i32>{
    let n=val_len(kinds);
    if json_type(names)!=4 || json_type(kinds)!=3 || n!=val_len(names) || n>16 {
        return Err("WRONG_PROJECTION_INPUTS");
    }
    let mut tags=[0u8;16];
    str_to_mem(kinds,tags.as_mut_ptr(),16);
    let ports=json_new_obj();
    let mut width=0;
    for i in 0..n {
        let name=json_at(names,i);
        if !safe_key(name)||json_get(ports,name)!=0{return Err("INVALID_PROJECTION_PORT");}
        let kind=tags[i];
        if !b"vibtsSdpz".contains(&kind){return Err("UNSUPPORTED_PORT_TYPE");}
        let pair=json_new_arr();
        json_push(pair,json_from_i32(width));
        json_push(pair,json_from_i32(kind as i32));
        json_set(ports,name,pair);
        width+=if matches!(kind,b's'|b'S'){2}else{1};
    }
    let plan=json_new_obj();
    put(plan,"ports",ports);
    put(plan,"arity",json_from_i32(width));
    Ok(plan)
}
#[inline(never)]
unsafe fn input_binding(ports:i32,name:i32)->R<i32>{
    if !safe_key(name){return Err("INVALID_RUNTIME_INPUT");}
    let row=json_get(ports,name);
    if row==0{return Err("UNBOUND_RUNTIME_INPUT");}
    if json_type(row)!=4 || val_len(row)!=2{return Err("EXPECTED_UNSIGNED_INTEGER");}
    let result=json_new_obj();
    let pos=num(json_at(row,0))? as usize;
    int(result,"index",pos);
    let kind=num(json_at(row,1))?;
    match kind{
        118=>(),
        100=>put(result,"indirect",json_from_bool(1)),
        116=>put(result,"vocabulary",json_from_bool(1)),
        105=>st(result,"convert","json_from_i32"),
        98=>st(result,"convert","json_from_bool"),
        115|83=>{
            int(result,"extent",pos+1);
            st(result,"convert","mem_to_str");
            if kind==83{put(result,"optional",json_from_bool(1));}
        }
        _=>return Err("UNSUPPORTED_PORT_TYPE")
    }
    Ok(result)
}
#[inline(never)]
unsafe fn record_fields(record:i32)->R<i32>{
    if json_type(record)!=5{return Err("EXPECTED_PROJECTION_RECORD");}
    let keys=json_keys(record);
    let rows=json_new_arr();
    for i in 0..val_len(keys){
        let k=json_at(keys,i);
        if !safe_key(k)||str_starts_with(k,s("$"))!=0{return Err("INVALID_RUNTIME_PROPERTY");}
        let value=json_get(record,k);
        let optional=json_type(value)==5&&g(value,"$optional")!=0;
        if optional&&val_len(json_keys(value))!=1{return Err("INVALID_OPTIONAL_FIELD");}
        let field=json_new_obj();
        put(field,"name",k);
        put(field,"optional",json_from_bool(optional as i32));
        put(field,"value",if optional{g(value,"$optional")}else{value});
        json_push(rows,field);
    }
    Ok(rows)
}
