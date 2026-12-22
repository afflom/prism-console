// The entire catalog, including the action plans, is pinned by projection_bindings.
// A projection may change its operands but never its action or the selected plan.
unsafe fn action_error(id:i32)->&'static str{
    for reason in ["INVALID_CACHE_ACTION","INVALID_BATCH_BINDING","INVALID_FIELD_ASSIGNMENT",
      "EXPECTED_PROJECTION_RECORD","INVALID_OUTPUT_SEQUENCE","INVALID_TEMPORARY","INVALID_STAMP_TARGET",
      "INVALID_SUPPLY_RULE","INVALID_DELEGATION_PORT","INVALID_DRAFT_PORT","INVALID_PROOF_PORT",
      "INVALID_DISPATCH_PORT","INVALID_REVIEW_PHASE","INVALID_EXCHANGE_PORT","INVALID_GRANT_PORT",
      "INVALID_EXCHANGE_CONTRACT","INVALID_GRANT_CONTRACT","INVALID_RELAY_PORT","INVALID_REQUEST_ROUTE","INVALID_WORD_RULE",
      "INVALID_LIST_MERGE","INVALID_ROW_REVISION","INVALID_EXTENSION_PORT","INVALID_MERGE_INPUTS",
      "INVALID_STATEMENT_FRAME","INVALID_LEDGER_FRAME","INVALID_RECORD_VARIANTS"] {
        if eq(id,reason){return reason;}
    }
    "PROJECTION_ACTION_MISMATCH"
}

impl Compiler {
    unsafe fn action_plan(&mut self,action:i32,rule:i32)->R<()>{
        let output=g(rule,"output");
        let func=self.function;
        let service=g(func,"service");
        let mut spec=json_get(self.actions,action);
        if spec==0{return Err("PROJECTION_ACTION_MISMATCH");}
        let specialized=json_get(g(spec,"specialized"),service);
        if specialized!=0{spec=specialized;}
        let variants=g(spec,"variants");
        if variants!=0{
            spec=json_get(variants,service);
            if spec==0{return Err(if eq(action,"advanceReview"){"INVALID_REVIEW_PHASE"}
                else if eq(action,"forward"){"INVALID_RELAY_PORT"}else{"INVALID_PROOF_PORT"});}
        }
        // An in-place projection may refresh only its declared transient fields.
        let reset = g(func, "reset");
        if reset != 0 || g(rule, "reset") != 0 {
            if g(spec,"refresh")==0
                || reset == 0
                || val_eq(
                    json_stringify(reset, 0),
                    json_stringify(list(rule, "reset")?, 0),
                ) == 0
            {
                return Err("INVALID_REFRESH_FIELDS");
            }
            let keys = json_keys(output);
            if val_len(keys) + 1 != val_len(reset) {
                return Err("INVALID_REFRESH_FIELDS");
            }
            for i in 0..val_len(reset) {
                let field = json_at(reset, i);
                if !safe_key(field) || (i < val_len(keys) && val_eq(field, json_at(keys, i)) == 0) {
                    return Err("INVALID_REFRESH_FIELDS");
                }
                self.op("local.get 0");
                self.literal(field)?;
                self.op("call 27\ndrop");
            }
        }
        let writes=g(spec,"writes");
        if writes!=0 {
            // A model revision cannot expand its write set or inject a computed property name.
            let fields=if eq(writes,"set") {json_get(output,writes)} else {
                let parts=g(output,"$let");
                let last=json_at(parts,val_len(parts).saturating_sub(1));
                if val_len(json_keys(last))!=1 {return Err("INVALID_EXTENSION_PORT");}
                json_at(g(last,"$when"),1)
            };
            let keys=json_keys(fields);
            let allowed=list(func,"writable")?;
            if val_len(keys)!=val_len(allowed) || (0..val_len(keys)).any(|i|!includes(allowed,json_at(keys,i))) {
                return Err("INVALID_WRITE_SET");
            }
        }
        let resume=g(func,"resume");
        let required=g(spec,"required");
        let exact=g(spec,"exact");
        let keys=json_keys(exact);
        let array=g(spec,"array");
        let invalid=||action_error(g(spec,"error"));
        for (key,obj) in [("service",func),("kinds",func),("phase",resume),("mode",resume)]{
            let v=g(spec,key);
            if v!=0&&val_eq(v,g(obj,key))==0{return Err(invalid());}
        }
        if (g(spec,"fields")!=0 && val_len(json_keys(output))!=num(g(spec,"fields"))? as usize)
           || (g(spec,"sealed")!=0 && g(func,"layouts")==0)
           || (g(spec,"record")!=0 && json_type(output)!=5)
           || (array!=0 && (json_type(output)!=4 || val_len(output)<num(json_at(array,0))? as usize
                || val_len(output)>num(json_at(array,1))? as usize))
           || (g(spec,"safeField")!=0 && !safe_key(g(func,"field"))) {
            return Err(invalid());
        }
        for i in 0..val_len(required){
            if json_get(output,json_at(required,i))==0{return Err(invalid());}
        }
        for i in 0..val_len(keys){
            let k=json_at(keys,i);
            if val_eq(json_stringify(json_get(exact,k),1),json_stringify(json_get(output,k),1))==0 {
                return Err(invalid());
            }
        }
        if g(spec,"objectAt")!=0&&json_type(json_get(output,g(spec,"objectAt")))!=5{return Err(invalid());}
        if g(spec,"inputs")!=0{
            let names=g(json_get(g(g(self.source,"runtime"),"services"),service),"inputs");
            let expected=g(spec,"inputs");
            for i in 0..val_len(expected){
                if val_eq(json_get(output,json_at(expected,i)),json_at(names,i))==0{return Err(invalid());}
            }
        }
        let slots=g(spec,"slots");
        if slots!=0 && val_eq(json_stringify(slots,0),json_stringify(list(func,"slots")?,0))==0{return Err(invalid());}
        if g(spec,"prefix")!=0 && str_starts_with(g(func,"kinds"),g(spec,"prefix"))==0{return Err(invalid());}
        if g(spec,"fieldIfPresent")!=0 && g(func,"field")!=0 && (!safe_key(g(func,"field"))||g(func,"layouts")==0){
            return Err(invalid());
        }
        if g(spec,"variantFields")!=0 &&
            (json_type(output)!=5||val_len(json_keys(output))!=val_len(json_keys(g(func,"selectors")))){return Err(invalid());}
        if g(spec,"context")!=0 && !includes(g(func,"context"),g(spec,"context")){return Err("UNDECLARED_RUNTIME_CONTEXT");}
        if g(spec,"writeOnly")!=0{
            let steps=g(func,"steps");
            let labels=json_keys(steps);
            for i in 0..val_len(labels){
                let allowed=list(json_get(steps,json_at(labels,i)),"writable")?;
                for j in 0..val_len(allowed){
                    if val_eq(json_at(allowed,j),g(spec,"writeOnly"))==0{return Err("INVALID_WRITE_SET");}
                }
            }
        }
        let limits=g(spec,"resultChecks");
        if limits!=0{
            if g(output,"bindings")!=0{
                let pairs=list(output,"bindings")?;
                if g(func,"layouts")==0||val_len(pairs)>32{return Err("INVALID_BINDINGS");}
                for i in 0..val_len(pairs){
                    let pair=json_at(pairs,i);
                    if json_type(pair)!=4||val_len(pair)!=2{return Err("INVALID_BINDINGS");}
                }
            }
            let max=num(g(limits,if includes(g(limits,"services"),service){"extended"}else{"normal"}))? as usize;
            if !(1..=max).contains(&val_len(list(output,"checks")?)){return Err("INVALID_RESULT_CHECKS");}
            let sizes=g(spec,"bufferSizes");
            if sizes!=0 {
                let base=num(g(func,"buffer"))? as usize;
                let capacity=num(g(func,"capacity"))? as usize;
                if !includes(sizes,g(func,"capacity"))||base<2097152||base+capacity>self.address{
                    return Err("INVALID_COMPILER_BUFFER");
                }
            }
        }
        let sizes=g(spec,"lists");
        let lists=json_keys(sizes);
        for i in 0..val_len(lists){
            let key=json_at(lists,i);
            let value=json_get(output,key);
            if json_type(value)!=4{return Err("ARRAY_REQUIRED");}
            if val_len(value)!=num(json_get(sizes,key))? as usize{return Err(action_error(g(spec,"listError")));}
        }
        if g(spec,"releaseEffect")!=0{
            let binding=list(output,"$let")?;
            let command=json_at(binding,1);
            if val_len(binding)!=2 || !eq(json_stringify(g(command,"resume"),0),r#"{"$input":"next"}"#) ||
                !eq(json_at(g(g(command,"effect"),"$project"),0),"text.sha256") {return Err("INVALID_RELEASE_EFFECT");}
        }
        let adapter=g(spec,"adapter");
        if adapter!=0{
            if eq(adapter,"wordRules"){return self.word_rules(output);}
            let value=g(spec,"value");
            if value==0 || val_eq(json_get(func,adapter),value)==0{return Err("PROJECTION_ACTION_MISMATCH");}
            if eq(adapter,"formFields"){return self.parameters(output);}
            if eq(adapter,"archive"){return self.archive(output);}
            if eq(adapter,"encoding"){return self.encode_media(value,output);}
            if eq(adapter,"form"){return self.guest(value,output);}
            if eq(adapter,"traversal"){return self.tree(output,value);}
            return Err("PROJECTION_ACTION_MISMATCH");
        }
        let locals=g(spec,"locals");
        let variables=json_new_obj();
        for j in 0..val_len(locals){
            json_set(variables,json_at(locals,j),json_from_i32(self.temp() as i32));
        }
        let grammar=g(spec,"grammar");
        let bindings=if grammar!=0{self.language(output,g(func,"kinds"),grammar)?}else{func};
        self.expand(g(spec,"body"),Scope{argument:output,bindings,variables,depth:0})?;
        Ok(())
    }
}
