// Interpret the sealed call signature. A request can only refer to an
// authorized observer/destination by its local name. All addresses, frame
// kinds, conversion steps and code templates belong to reviewed metadata.
impl Compiler {
    unsafe fn adapter(&mut self,spec:i32,args:i32,depth:usize)->R<()> {
        let name=json_at(args,0);
        let port=json_get(json_get(self.function,g(spec,"registry")),name);
        if json_type(args)!=4||!safe_key(name)||json_type(port)!=5{return Err("UNDECLARED_OBSERVER");}
        let service=g(self.function,"service");
        let result=g(port,"result");
        let body=json_get(self.adapter_results,result);
        if body==0{return Err("UNKNOWN_OBSERVER_RESULT");}
        let info=json_new_obj();
        let target=num(g(port,"target"))?;
        int(info,"slot",target as usize);
        if eq(result,"route"){
            if target==98&&eq(service,"gateway.graph"){int(info,"byte",1);}
            else if target!=99||!eq(service,"gateway.request"){return Err("INVALID_GATEWAY_ROUTE");}
        }else if eq(result,"effect"){
            if (!eq(service,"ledger.advance")&&!eq(service,"ledger.workspace"))||target!=192{return Err("INVALID_REPLAY_PORT");}
        }else if eq(result,"digest")&&(!eq(service,"release.chunk")||target!=8){return Err("INVALID_DIGEST_PORT");}
        let signature=g(port,"signature");
        let mut bytes=[0u8;16];
        let n=str_to_mem(signature,bytes.as_mut_ptr(),16);
        if n>=16{return Err("UNKNOWN_OBSERVER_INPUT");}
        let inputs=json_new_arr();
        let mut pos=1;
        for (i,&tag) in bytes[..n].iter().enumerate(){
            let id=mem_to_str(bytes.as_ptr().add(i),1);
            if json_get(self.adapter_inputs,id)==0||((tag==b'a'||tag==b'S')&&!eq(result,"payload")){
                return Err("UNKNOWN_OBSERVER_INPUT");
            }
            let row=json_new_obj();
            put(row,"kind",id);
            if !matches!(tag,b'a'|b'0'|b'1'){
                if pos>=val_len(args){return Err("OBSERVER_ARITY");}
                let input=json_at(args,pos);pos+=1;
                put(row,"input",input);
                if tag==b'K'{
                    let field=g(input,"$input");
                    let binding=json_get(self.ports,field);
                    if !safe_key(field)||val_len(json_keys(input))!=1||binding==0||num(json_at(binding,1))?!=b's' as u32 {
                        return Err("INVALID_TEXT_PORT");
                    }
                    let slot=num(json_at(binding,0))? as usize;
                    int(row,"index",slot);int(row,"extent",slot+1);
                }else if tag==b'R'{
                    if !eq(signature,"vRR")||!eq(service,"mcp.compatibility")||g(self.function,"layouts")==0{return Err("INVALID_TEXT_PORT");}
                    int(row,"offset",256*(pos-3));
                }else if tag==b's'&&json_type(input)!=3{return Err("EXPECTED_TEXT_SAMPLE");}
            }
            json_push(inputs,row);
        }
        if pos!=val_len(args){return Err("OBSERVER_ARITY");}
        put(info,"inputs",inputs);
        self.expand(body,Scope{argument:args,bindings:info,variables:json_new_obj(),depth})
    }
}
