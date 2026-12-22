// Use one line encoder for the lexical and portable module generators.
#[inline(never)]
unsafe fn span_line(code:i32,text:&str) {
    json_push(code,s(text));
    json_push(code,s("\n"));
}
// These signatures are compiler ports. The projections in the model
// replace the bootstrap implementations in the first generated module.
#[inline(never)]
unsafe fn span_segment(kernel:i32,address:usize,value:i32){
    let segment=json_new_arr();
    json_push(segment,json_from_i32(address as i32));
    json_push(segment,value);
    json_push(g(kernel,"data"),segment);
}
#[inline(never)]
unsafe fn span_limits(rule:i32,intervals:i32)->bool {
    if json_type(intervals)!=4 || val_len(intervals)==0 {return false;}
    for i in 0..val_len(intervals) {
        let spec=json_at(intervals,i);
        let value=json_get(rule,g(spec,"field"));
        let ceiling=g(spec,"ceiling");
        let integer=json_to_i32(value);
        if val_eq(value,json_from_i32(integer))==0 ||
           integer<json_to_i32(g(spec,"minimum")) || integer>json_to_i32(g(spec,"maximum")) ||
           (ceiling!=0 && integer>json_to_i32(json_get(rule,ceiling))) {return false;}
    }
    true
}
#[inline(never)]
unsafe fn span_character(value:i32)->R<u32>{
    let bytes=utf8(value)?;
    if bytes.len()!=1 || !bytes.is_ascii(){return Err("INVALID_SPAN_BYTE");}
    Ok(bytes[0] as u32)
}
#[inline(never)]
unsafe fn class_mask(bits:i32,classes:i32)->R<u32>{
    if json_type(classes)!=4 || val_len(classes)==0 {return Err("EMPTY_IDENTIFIER_CLASSES");}
    if val_len(classes)>8 {return Err("DUPLICATE_BYTE_CLASS");}
    let mut mask=0;
    for j in 0..val_len(classes) {
        let id=json_at(classes,j);
        let bit=num(json_get(bits,id))?;
        if json_type(id)!=3 || val_len(id)==0 || !bit.is_power_of_two() || bit>128 {
            return Err("EXPECTED_UNSIGNED_INTEGER");
        }
        if mask&bit!=0 {return Err("DUPLICATE_BYTE_CLASS");}
        mask|=bit;
    }
    Ok(mask)
}
// Span operands use the existing kernel ABI. Numeric call targets are
// resolved here, outside the editable byte predicates and fault policy.
// The initial bootstrap reads the declarative catalog. Both of the
// following functions are replaced by sealed projections during generation.
#[inline(never)]
unsafe fn span_catalog(runtime:i32)->i32 {
    g(g(g(g(runtime,"services"),"compiler.spanCatalog"),"output"),"$data")
}
#[inline(never)]
unsafe fn span_contract(rule:i32,contract:i32)->bool {
    let fixed=g(contract,"fixed");
    let parameters=g(contract,"parameters");
    if json_type(rule)!=5 || json_type(fixed)!=5 || json_type(parameters)!=5 {return false;}
    let keys=json_keys(fixed);
    let fields=json_keys(parameters);
    if val_len(json_keys(rule))!=val_len(keys)+val_len(fields){return false;}
    for i in 0..val_len(keys) {
        let k=json_at(keys,i);
        if val_eq(json_stringify(json_get(rule,k),1),json_stringify(json_get(fixed,k),1))==0 {return false;}
    }
    for i in 0..val_len(fields) {
        let k=json_at(fields,i);
        if json_get(fixed,k)!=0 {return false;}
        let kind=match json_type(json_get(rule,k)){2=>"integer",3=>"text",4=>"array",_=>return false};
        if !eq(json_get(parameters,k),kind){return false;}
    }
    true
}
#[inline(never)]
unsafe fn span_bindings(kernel:i32,rules:i32,catalog:i32)->R<i32>{
    let fs = list(kernel, "functions")?;
    let symbols = json_new_obj();
    let offset = val_len(list(kernel, "imports")?);
    let mut count = 0;
    for i in 0..val_len(fs) {
        let f = json_at(fs, i);
        let kind = g(f, "derive");
        let name = if eq(kind, "span") {
            count += 1;
            g(f, "name")
        } else if eq(kind, "lexicon") {
            g(f, "relation")
        } else {
            continue;
        };
        if json_type(name)!=3 || val_len(name)==0 || json_get(symbols, name) != 0 {
            return Err("DUPLICATE_SPAN_SYMBOL");
        }
        json_set(symbols, name, json_from_i32((i + offset) as i32));
    }
    if count != val_len(json_keys(rules)) || count != val_len(json_keys(catalog)) || count != 79 {
        return Err("INCOMPLETE_SPANS");
    }
    Ok(symbols)
}
#[inline(never)]
unsafe fn span_rule(rules:i32,catalog:i32,name:i32)->R<i32>{
        let rule = json_get(rules, name);
        if json_type(rule) != 5 {
            return Err("INVALID_SPAN");
        }
        let contract=json_get(catalog,name);
        let valid=span_contract(rule,contract);
        let intervals=g(contract,"intervals");
        if !valid || (intervals!=0 && !span_limits(rule,intervals)) {
            let fault=g(contract,if valid {"rangeDiagnostic"}else{"diagnostic"});
            for reason in ["INVALID_PORTABLE_PROFILE","INVALID_WRITER_RULE","INVALID_DIGEST_SPEC",
                "INVALID_LENGTH_READER","INVALID_SECTION_LAYOUT","INVALID_LENGTH_WRITER","INVALID_QUERY_READER",
                "INVALID_SEARCH_POLICY","INVALID_TOKEN_RULE","INVALID_ALTERNATIVES","INVALID_PATH_SYNTAX",
                "INVALID_SPAN_CAPACITY","INVALID_SELECTION_FIELDS","INVALID_PAGE_LIMIT","INVALID_QUERY_SELECTION",
                "INVALID_OWNER_HANDLE","INVALID_ALIAS_LIMIT","INVALID_VERSION_COMPONENT","ORDINAL_LIMIT"] {
                if eq(fault,reason) {return Err(reason);}
            }
            return Err("INVALID_SPAN_RULE");
        }
        Ok(rule)
}
#[inline(never)]
unsafe fn span_operand(code:i32,v:&str,n:usize){
    json_push(code,s(v));
    json_push(code,json_stringify(json_from_i32(n as i32),0));
    json_push(code,s("\n"));
}
include!("ranges.rs");
unsafe fn lower_spans(kernel: i32, runtime: i32, bits: i32, scratch: usize) -> R<()> {
    let rules=g(runtime,"spans");
    let catalog=span_catalog(runtime);
    let fs = list(kernel, "functions")?;
    let symbols=span_bindings(kernel,rules,catalog)?;
    for i in 0..val_len(fs) {
        let f = json_at(fs, i);
        if !eq(g(f, "derive"), "span") {
            continue;
        }
        let name = g(f, "name");
        let rule=span_rule(rules,catalog,name)?;
        let layout=range_layout(name,rule,bits,g(g(rules,"operator"),"literal"))?;
        let segments=g(layout,"segments");
        for row in 0..val_len(segments){
            let entry=json_at(segments,row);
            span_segment(kernel,scratch+num(json_at(entry,0))? as usize,json_at(entry,1));
        }
        let fields=if g(layout,"parameters")!=0{g(layout,"parameters")}else{range_fields(name,rule,bits)?};
        let plan=range_plan(f,fields,symbols,json_from_i32(scratch as i32))?;
        if json_type(g(plan,"body"))!=3{return Err("INVALID_SPAN_RULE");}
        let locals=num(g(plan,"locals"))? as usize;
        let args = json_new_arr();
        for j in 0..locals {
            json_push(args, s(if j==3 && eq(name,"unsignedCounter") {"i64"} else {"i32"}));
        }
        put(f, "locals", args);
        put(f,"body",g(plan,"body"));
    }
    portable_tables(kernel,g(rules,"portableModule"),scratch)?;
    let data=json_new_arr();
    json_push(data,json_from_i32((scratch+25000) as i32));
    json_push(data,s("OUTPUT_LIMITCOMPONENT_LIMITBAD_WASM_NAME\x47\x04\x40\x41\x01\x0f\x0b"));
    json_push(g(kernel,"data"),data);
    digest_tables(kernel,scratch+26384);
    Ok(())
}

include!("binary.rs");

