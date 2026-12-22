// The catalog is sealed by projection_bindings before the first service
// is lowered. Only catalog nodes select operations, control flow and memory
// layouts. A user expression can supply values only at explicit input sites.
#[derive(Clone,Copy)]
struct Scope {
    argument:i32,
    bindings:i32,
    variables:i32,
    depth:usize,
}
unsafe fn plan_failure(spec:i32)->&'static str {
    let id=g(spec,"error");
    for reason in ["INVALID_FRAME_FORMAT","INVALID_MEDIA_FIELD","INVALID_TESTNET_INVENTORY","UNDECLARED_TOTAL","INVALID_RELATION","INVALID_FALLBACK","BAD_PROJECTION_CHOICE","INVALID_ARTIFACT_CODEC",
        "INVALID_ARTIFACT_SLICE","INVALID_GROUP_SIZE","INVALID_GRANT_OFFSET","INVALID_VECTOR_INPUT",
        "INVALID_BYTE_PARTITION","INVALID_OCTET_PROJECTION","INVALID_BINDINGS","INVALID_DIGEST_PORT",
        "INVALID_DRAFT_PORT","INVALID_UPDATE_PORT","INVALID_TOKEN_MATCH","INVALID_REGION_GRAMMAR"] {
        if eq(id,reason){return reason;}
    }
    "BAD_PROJECTION_ARITY"
}
impl Compiler {
    unsafe fn plan(&mut self,spec:i32,arg:i32,depth:usize)->R<()> {
        let service=g(self.function,"service");
        let sealed=g(self.function,"layouts")!=0;
        let permitted=g(spec,"services");
        let arity=g(spec,"arity");
        let minimum=g(spec,"minimum");
        let maximum=g(spec,"maximum");
        if (permitted!=0&&!includes(permitted,service)) || (g(spec,"sealed")!=0&&!sealed)
           || (arity!=0 && (json_type(arg)!=4 || val_len(arg)!=num(arity)? as usize))
           || (minimum!=0 && (json_type(arg)!=4 || val_len(arg)<num(minimum)? as usize))
           || (maximum!=0 && val_len(arg)>num(maximum)? as usize) {
            return Err(plan_failure(spec));
        }
        let relation=eq(g(spec,"form"),"relation");
        let binding=g(spec,"binding");
        let mut info=0;
        if relation {
            let fields=g(spec,"required");
            let growing=g(spec,"grow")!=0;
            let bounded=g(spec,"bounded")!=0 && g(arg,"limit")!=0;
            let initial=g(arg,"initial");
            if bounded && (val_eq(service,g(spec,"bounded"))==0||val_eq(g(arg,"rounds"),g(spec,"rounds"))==0||val_len(initial)>1){
                return Err("INVALID_GRAPH_DOMAIN");
            }
            if val_len(json_keys(arg))!=val_len(fields)+2*usize::from(bounded)
              || (growing&&(json_type(initial)!=4||(!bounded&&val_len(initial)!=usize::from(g(spec,"indexed")==0)))){
                return Err("INVALID_RELATION");
            }
            for i in 0..val_len(fields){if json_get(arg,json_at(fields,i))==0{return Err("INVALID_RELATION");}}
            if eq(service,"mcp.schemaContract")||eq(service,"admission.jsonClosure"){
                let name=g(arg,"as");
                let from=g(arg,"from");
                let root=if eq(name,"element"){from}
                  else if eq(name,"property")&&val_len(json_keys(from))==1{g(from,"$keys")}
                  else{return Err("INVALID_SCHEMA_DESCENT");};
                if val_len(json_keys(root))!=1||!eq(g(root,"$input"),"node"){return Err("INVALID_SCHEMA_DESCENT");}
            }
            info=spec;
        }else if binding!=0 {
            if eq(binding,"parameter"){info=input_binding(self.ports,arg)?;}
            else if eq(binding,"context"){info=context_plan(self.function,arg,self.cells)?;}
            else if eq(binding,"document"){
                if !sealed||json_type(arg)!=5{return Err("INVALID_CONSTANT_DOCUMENT");}
            }else if eq(binding,"absence"){
                if json_type(arg)!=1||json_to_i32(arg)!=1{return Err("BAD_ABSENCE");}
            }else if eq(binding,"mask"){
                let kind=json_at(arg,0);
                if !eq(kind,"add")&&!eq(kind,"remove")&&!eq(kind,"intersect"){return Err("INVALID_MASK_OPERATION");}
                info=json_new_obj();put(info,"mode",kind);
            }else if eq(binding,"dependency"){
                let name=json_at(arg,0);
                let target=json_get(self.symbols,name);
                if json_type(arg)!=4 || !includes(g(self.function,"dependencies"),name) || target==0 ||
                    json_to_i32(g(spec,"refresh"))!=json_to_i32(json_at(target,3)) ||
                    num(json_at(target,1))? as usize+1!=val_len(arg){return Err("INVALID_PROJECTION_DEPENDENCY");}
                info=json_new_obj();
                put(info,"slot",json_at(target,0));
                st(info,"result",if json_to_i32(json_at(target,4))==1{"integer"}
                    else if json_to_i32(json_at(target,2))==1{"boolean"}else{"handle"});
            }else if eq(binding,"responseKey"){
                let key=g(spec,"context");
                if !includes(g(self.function,"context"),key){return Err("UNDECLARED_RUNTIME_CONTEXT");}
                info=json_new_obj();put(info,"offset",json_at(json_get(self.cells,key),1));
            }else if eq(binding,"partition"){
                let text=eq(service,"compiler.handoff");
                if json_type(arg)!=4 || (if text {val_len(arg)!=3||!eq(json_at(arg,2),"utf8")||!sealed}else{val_len(arg)!=2}){
                    return Err("INVALID_BYTE_PARTITION");
                }
                if text{info=json_new_obj();int(info,"utf8",1);}
            }else if eq(binding,"token"){
                let mode=g(arg,"mode");
                let fold=g(arg,"fold");
                let needle=g(arg,"contains");
                let term=utf8(needle)?;
                if val_len(json_keys(arg))!=5||json_type(fold)!=1||!term.is_ascii()||term.len()>num(g(spec,"maxTerm"))? as usize||
                   (if eq(mode,"leading")||eq(mode,"substring"){!term.is_empty()}
                    else if eq(mode,"bounded"){term.is_empty()||json_to_i32(fold)!=1||val_eq(service,g(spec,"bounded"))==0}
                    else{!eq(mode,"word")}){return Err("INVALID_TOKEN_MATCH");}
                info=json_new_obj();
                put(info,"mode",mode);put(info,"needle",needle);int(info,"fold",json_to_i32(fold) as usize);
                if !term.is_empty(){int(info,"scan",1);}
            }else if eq(binding,"cases"){
                info=json_new_arr();
                for i in 0..val_len(arg){
                    let row=json_at(arg,i);let id=g(row,"id");let expect=g(row,"expect");
                    if val_eq(id,str_concat(s("D-"),json_stringify(json_from_i32(i as i32+1),0)))==0||
                       !safe_key(g(row,"label"))||json_type(expect)!=5||val_len(json_keys(row))!=3{return Err("INVALID_TESTNET_CASE");}
                    let entry=json_new_obj();
                    put(entry,"id",id);put(entry,"caseKappa",digest(json_stringify(row,1)));put(entry,"expect",expect);
                    json_push(info,entry);
                }
            }else if eq(binding,"canvas"){
                let fallback=json_at(arg,1);
                if !includes(g(spec,"colors"),fallback){return Err("INVALID_CANVAS");}
                info=json_new_obj();put(info,"fallback",fallback);
            }else if eq(binding,"media"){
                let fields=g(spec,"fields");
                for i in 0..val_len(fields){
                    let port=json_at(arg,i);
                    if val_len(json_keys(port))!=1||val_eq(g(port,"$input"),json_at(fields,i))==0{return Err("INVALID_MEDIA_MODULE");}
                }
                let policy=g(g(g(self.source,"models"),"/artifacts/console-ui-model.json"),"serviceWorker");
                let routes=json_parse(json_stringify(list(policy,"networkOnly")?,0));
                let endpoint=g(spec,"endpoint");
                if !includes(routes,endpoint){json_push(routes,endpoint);}
                info=json_new_obj();put(info,"routes",json_stringify(routes,0));
            }else if eq(binding,"filter"){
                info=json_new_obj();put(info,"table",self.filter_table(arg)?);
            }else if eq(binding,"frame"){
                let format=json_get(g(spec,"formats"),service);
                for (table,reason) in [(g(spec,"fixed"),"INVALID_FRAME_FORMAT"),(format,"INVALID_FRAME_CAPACITY")]{
                    let keys=json_keys(table);
                    for i in 0..val_len(keys){
                        let key=json_at(keys,i);
                        if val_eq(json_get(table,key),json_get(arg,key))==0{return Err(reason);}
                    }
                }
                info=json_new_obj();
                let cap=g(format,"capacity");let max=g(format,"outputCapacity");
                put(info,"capacity",cap);put(info,"limit",if max==0{cap}else{max});
                if max!=0{int(info,"release",1);}
            }else if eq(binding,"regions"){
                let port=json_get(self.ports,g(arg,"field"));
                let starts=list(arg,"select")?;
                let ignored=list(arg,"ignore")?;
                let prefix=num(g(arg,"open"))?;
                let delimiters=list(arg,"delimiters")?;
                let quotes=list(arg,"quotes")?;
                if val_len(json_keys(arg))!=8||num(json_at(port,1))?!=b's' as u32||
                    !(1..=16).contains(&val_len(starts))||val_len(ignored)>8||
                    !(1..=8).contains(&val_len(delimiters))||!(1..=4).contains(&val_len(quotes)){return Err("INVALID_REGION_GRAMMAR");}
                info=json_new_obj();
                for key in ["open","close","assignment"]{
                    let v=g(arg,key);
                    if !(1..=127).contains(&num(v)?){return Err("INVALID_REGION_GRAMMAR");}
                    put(info,key,v);
                }
                let source=num(json_at(port,0))? as usize;
                int(info,"source",source);int(info,"extent",source+1);
                let markers=json_new_arr();
                let count=val_len(ignored)*2;
                for i in 0..count+val_len(starts) {
                    let marker=if i<count{json_at(json_at(ignored,i/2),i%2)}else{json_at(starts,i-count)};
                    let bytes=utf8(marker)?;
                    if !(2..=64).contains(&bytes.len())|| !bytes.is_ascii() ||bytes[0] as u32!=prefix{return Err("INVALID_REGION_MARKER");}
                    let row=json_new_obj();
                    put(row,"marker",marker);int(row,"width",bytes.len());int(row,"extent",source+1);
                    if i<count {int(row,"mask",1<<(i/2));st(row,"mode",if i%2==0{"open"}else{"close"});}
                    else{int(row,"selection",1);st(row,"mode","select");}
                    json_push(markers,row);
                }
                put(info,"markers",markers);
            }else if eq(binding,"model"){
                info=model_input(self.source,service,arg)?;
            }else if eq(binding,"vocabulary"){
                let terms=g(g(g(self.source,"runtime"),"lexicon"),"terms");
                let mut at=0;
                for i in 0..val_len(terms) {
                    if val_eq(json_at(terms,i),arg)!=0{info=json_new_obj();int(info,"offset",at);break;}
                    at+=num(json_at(self.widths,i))? as usize+1;
                }
                if info==0{return Err("UNKNOWN_PROJECTION_TERM");}
            }else if eq(binding,"changes"){
                info=transition_plan(self.function,arg,self.cells)?;
            }else if eq(binding,"counter"){
                let fixed=g(spec,"fixed");
                let keys=json_keys(fixed);
                if val_len(json_keys(arg))!=val_len(keys)+2{return Err("INVALID_DRAFT_PORT");}
                for i in 0..val_len(keys){
                    let k=json_at(keys,i);
                    if val_eq(json_get(arg,k),json_get(fixed,k))==0{return Err("INVALID_DRAFT_PORT");}
                }
            }else if eq(binding,"digestFormat"){
                let fmt=json_at(arg,0);
                if !eq(fmt,"hex64")&&!eq(fmt,"blake3")&&!eq(fmt,"sha256"){return Err("UNKNOWN_DIGEST_FORMAT");}
                info=json_new_obj();put(info,"format",fmt);
                if includes(g(spec,"workspace"),service){int(info,"workspace",1);}
            }else if eq(binding,"mutation"){
                if json_type(arg)!=4{return Err("INVALID_UPDATE_PORT");}
                let mode=json_at(arg,0);
                let count=json_get(g(spec,"counts"),mode);
                if json_type(mode)!=3||count==0||val_len(arg)!=json_to_i32(count) as usize{return Err("INVALID_UPDATE_KIND");}
                info=json_new_obj();put(info,"mode",mode);
            }else if !eq(binding,"scope"){return Err("INVALID_INTRINSIC_BINDING");}
        }
        let locals=g(spec,"locals");
        let variables=json_new_obj();
        for j in 0..val_len(locals){
            json_set(variables,json_at(locals,j),json_from_i32(self.temp() as i32));
        }
        self.expand(if relation{self.traversal}else{g(spec,"body")},
            Scope{argument:arg,bindings:info,variables,depth:depth+usize::from(relation)})
    }
    #[inline(never)]
    unsafe fn expand(&mut self,node:i32,env:Scope)->R<()>{
        if json_type(node)==2 {
            json_push(self.code,s("i32.const "));json_push(self.code,json_stringify(node,0));json_push(self.code,s("\n"));
            return Ok(());
        }
        let tag=json_at(node,0);
        let x=json_at(node,1);
        let y=json_at(node,2);
        let z=json_at(node,3);
        let n=val_len(node);
        let arg=env.argument;
        let d=env.depth;
        let mut bytes=[0u8;36];
        let width=str_to_mem(tag,bytes.as_mut_ptr(),36);
        if width>=36 || !bytes.is_ascii(){return Err("INVALID_INTRINSIC_BINDING");}
        // A validated ASCII tag always ends at a UTF-8 boundary.
        let key=core::str::from_utf8_unchecked(&bytes[..width]);
        macro_rules! visit {($value:expr)=>{self.expand($value,env)?}}
        macro_rules! tail {($from:expr)=>{for i in $from..n{visit!(json_at(node,i));}}}
        macro_rules! variable {($name:expr)=>{num(json_get(env.variables,$name))? as usize}}
        macro_rules! bind {($name:expr,$slot:expr)=>{json_set(env.variables,$name,json_from_i32($slot as i32))}}
        macro_rules! parameter {()=>{json_at(arg,num(x)? as usize)}}
        match key {
            "output"=>self.expression(arg,0)?,
            "outputProperty"=>self.expression(json_get(arg,x),0)?,
            "outputPath"=>self.expression(json_get(json_get(arg,x),y),0)?,
            "outputItem"=>self.expression(parameter!(),0)?,
            "outputFields"=>self.fields(if n==1{arg}else{json_get(arg,x)},0)?,
            "outputSpan"=>{
                let v=json_get(arg,x);
                if !eq(x,"deny")&&(!safe_key(v)||val_len(v)>96){return Err("INVALID_RESULT_ERROR");}
                self.span(v)?;
            }
            "bindOutputs"=>{
                let pairs=json_get(arg,x);
                for i in 0..val_len(pairs){
                    let pair=json_at(pairs,i);
                    let slot=self.temp();
                    self.expression(json_at(pair,1),usize::from(eq(x,"bindings")))?;
                    self.arg("local.set ",slot);
                    self.bind_local(json_at(pair,0),slot,b'v')?;
                }
            }
            "forOutput"=>{
                let rows=if n==2{arg}else{json_get(arg,x)};
                for i in 0..val_len(rows){
                    self.expand(if n==2{x}else{y},Scope{argument:json_at(rows,i),..env})?;
                }
            }
            "actionCall"=>{
                tail!(2);
                self.arg("call ",num(json_get(self.action_targets,x))? as usize);
            }
            "loadState"|"saveState"=>{
                let field=json_get(self.state,x);
                let offset=num(json_at(field,0))? as usize;
                self.op("i32.const 0");
                if n==3{visit!(y);}
                self.arg(match (n,num(json_at(field,1))?) {
                    (2,4)=>"i32.load offset=",(3,4)=>"i32.store offset=",
                    (3,2)=>"i32.store16 offset=",(3,1)=>"i32.store8 offset=",
                    _=>return Err("INVALID_CONTINUATION")
                },offset);
            }
            "resumeValue"=>self.arg("i32.const ",num(json_get(g(self.function,"resume"),x))? as usize),
            "preserveInputs"|"preserveArguments"=>{
                let resume=g(self.function,"resume");
                let inputs=g(resume,"inputs");
                if key=="preserveArguments"{
                    if json_type(inputs)!=4{return Err("ARRAY_REQUIRED");}
                    for i in 0..self.params{
                        self.op("i32.const 0");
                        self.arg("local.get ",i);
                        let width=*utf8(g(self.function,"kinds"))?.get(i).ok_or("INVALID_CONTINUATION")?;
                        self.arg(if width==b'b'{"i32.store8 offset="}else{"i32.store offset="},num(json_at(inputs,i))? as usize);
                    }
                }else{
                    let keys=json_keys(inputs);
                    for i in 0..val_len(keys){
                        let name=json_at(keys,i);
                        let binding=json_get(self.ports,name);
                        if !matches!(num(json_at(binding,1))? as u8,b'i'|b'v'){return Err("INVALID_CONTINUATION");}
                        self.op("i32.const 0");
                        self.arg("local.get ",num(json_at(binding,0))? as usize);
                        self.arg("i32.store offset=",num(json_get(inputs,name))? as usize);
                    }
                    if g(resume,"clear")!=0{
                        self.op("i32.const 0\ni32.const 0");
                        self.arg("i32.store offset=",num(g(resume,"clear"))? as usize);
                    }
                }
            }
            "clearScratch"=>{
                let scratch=g(self.function,"scratch");
                let fields=json_keys(scratch);
                for i in 0..val_len(fields){
                    self.op("i32.const 0\ni32.const 0");
                    self.arg("i32.store offset=",num(json_get(scratch,json_at(fields,i)))? as usize);
                }
            }
            "forStep"=>{
                let steps=g(self.function,"steps");
                let keys=json_keys(steps);
                for j in 0..val_len(keys){
                    let k=json_at(keys,j);
                    let fields=json_clone(json_get(steps,k));
                    put(fields,"stepName",k);
                    self.expand(x,Scope{bindings:fields,..env})?;
                }
            }
            "stepName"=>self.literal(g(env.bindings,"stepName"))?,
            "outputRules"=>self.rules(if n==1{arg}else{json_get(arg,x)},0)?,
            "bindName"=>self.bind_local(y,variable!(x),if eq(z,"integer"){b'i'}else{b'v'})?,
            "bindField"=>self.bind_local(json_get(arg,y),variable!(x),b'v')?,
            "storeByte"|"loadWide"|"storeWide"=>{
                tail!(2);
                self.arg(match key{"storeByte"=>"i32.store8 offset=","storeWide"=>"i64.store offset=",_=>"i64.load offset="},
                    num(x)? as usize);
            }
            "wide"=>self.op(if json_to_i32(x)==0{"i64.const 0"}else{"i64.const -1"}),
            "atLeastWide"=>{tail!(1);self.op("i64.ge_s");}
            "forPort"=>{
                let fields=json_get(self.function,x);
                let keys=json_keys(fields);
                for j in 0..val_len(keys){
                    let name=json_at(keys,j);
                    let pair=json_new_obj();
                    put(pair,"stepName",name);
                    put(pair,"value",json_get(fields,name));
                    self.expand(y,Scope{bindings:pair,..env})?;
                }
            }
            "portNumber"=>self.arg("i32.const ",num(json_get(env.bindings,x))? as usize),
            "lastParameter"=>self.arg("local.get ",self.params.checked_sub(1).ok_or("WRONG_PROJECTION_INPUTS")?),
            "variantFields"=>{
                let fields=json_get(arg,g(env.bindings,"stepName"));
                if json_type(fields)!=5{return Err("UNKNOWN_RECORD_VARIANT");}
                self.fields(fields,0)?;
            }
            "ifPortValue"=>{
                if val_eq(json_get(self.function,x),y)!=0{visit!(z);}else{visit!(json_at(node,4));}
            }
            "forWritable"=>{
                let keys=list(env.bindings,"writable")?;
                for i in 0..val_len(keys){
                    let entry=json_new_obj();
                    put(entry,"stepName",json_at(keys,i));
                    self.expand(x,Scope{bindings:entry,..env})?;
                }
            }
            "forDiagnostic"=>{
                let config=g(g(self.actions,"diagnose"),"diagnostics");
                let table=json_get(g(g(self.source,"runtime"),"diagnostics"),g(self.function,"diagnostics"));
                let default=g(table,"code");
                let messages=g(table,"messages");
                let choices=json_keys(messages);
                let bound=json_get(g(config,"overrides"),g(self.function,"service"));
                let max=num(if bound!=0{bound}else{g(config,"limit")})? as usize;
                if !safe_key(default)||json_type(messages)!=5||!(1..=max).contains(&val_len(choices)){
                    return Err("INVALID_DIAGNOSTICS");
                }
                for i in 0..=val_len(choices){
                    let choice=json_at(choices,i);
                    let desc=json_new_obj();
                    let mut code=default;
                    let mut message=g(config,"fallback");
                    if i<val_len(choices){
                        if !safe_key(choice)||val_eq(choice,g(config,"accepted"))!=0{return Err("INVALID_DIAGNOSTICS");}
                        put(desc,"choice",choice);
                        message=json_get(messages,choice);
                        let alt=json_get(g(table,"codes"),choice);
                        if alt!=0{code=alt;}else if json_to_i32(g(table,"useDecisionCode"))==1{code=choice;}
                    }
                    if !safe_key(message)||!safe_key(code){return Err("INVALID_DIAGNOSTICS");}
                    if json_to_i32(g(self.function,"messageOnly"))==1{int(desc,"single",1);}
                    put(desc,"code",code);put(desc,"message",message);
                    self.expand(x,Scope{bindings:desc,..env})?;
                }
            }
            "population"=>{visit!(x);self.op("i32.popcnt");}
            "forExcluded"=>{
                let entries=g(env.bindings,"excluded");
                for i in 0..val_len(entries){
                    let item=json_new_obj();put(item,"value",json_at(entries,i));
                    self.expand(x,Scope{bindings:item,..env})?;
                }
            }
            "formatCall"=>{
                tail!(1);
                let id=num(json_get(self.action_targets,g(self.function,"format")))? as usize;
                self.arg("call ",id);
            }
            "subjectBatch"=>self.batch(arg,g(g(self.actions,"batch"),"batch"))?,
            "unit"=>(),
            "read"=>self.arg("local.get ",variable!(x)),
            "bind"|"capture"=>{visit!(y);self.arg(if key=="bind"{"local.set "}else{"local.tee "},variable!(x));}
            "allocate"=>{bind!(x,self.temp());}
            "readBinding"=>self.arg("local.get ",num(json_get(env.bindings,x))? as usize),
            "boundAdapter"=>self.invoke_port(json_get(env.bindings,x))?,
            "rule"=>{
                // env.bindings contains a sealed relation definition only
                // at these sites, never an operand supplied by a caller.
                if !eq(g(env.bindings,"form"),"relation"){return Err("INVALID_RELATION");}
                visit!(json_get(env.bindings,x));
            }
            "alias"=>{
                self.bind_local(str_concat(g(arg,"as"),y),variable!(x),if eq(z,"integer"){b'i'}else{b'v'})?;
            }
            "unalias"=>{json_del(self.ports,str_concat(g(arg,"as"),x));}
            "validateRows"=>self.rules(g(arg,"rules"),d+1)?,
            "argumentNumber"=>self.arg("i32.const ",num(json_get(arg,x))? as usize),
            "ifArgument"=>{if json_get(arg,x)!=0{visit!(y);}else{visit!(z);}}
            "ifBound"=>{
                if json_get(env.bindings,x)!=0{visit!(y);}else if n>3{visit!(z);}
            }
            "matchBinding"=>{
                let rule=json_get(y,json_get(env.bindings,x));
                if rule==0{return Err("INVALID_INTRINSIC_BINDING");}
                visit!(rule);
            }
            "markers"=>{
                let items=g(env.bindings,"markers");
                for i in 0..val_len(items){self.expand(x,Scope{bindings:json_at(items,i),..env})?;}
            }
            "memberOf"=>{
                let options=json_get(arg,x);
                for i in 0..val_len(options){
                    let value=num(json_at(options,i))? as usize;
                    if !(1..=127).contains(&value){return Err("INVALID_REGION_DELIMITER");}
                    visit!(y);self.arg("i32.const ",value);self.op("i32.eq");
                    if i>0{self.op("i32.or");}
                }
            }
            "boundByte"=>{visit!(y);self.arg("i32.load8_u offset=",num(json_get(env.bindings,x))? as usize);}
            "scratchBinding"=>self.arg("i32.const ",self.limit+num(json_get(env.bindings,x))? as usize),
            "scratchBoundRead"|"scratchBoundWrite"=>{
                tail!(2);
                self.arg(if key=="scratchBoundRead"{"i32.load8_u offset="}else{"i32.store8 offset="},self.limit+num(json_get(env.bindings,x))? as usize);
            }
            "adapterInputs"=>{
                let inputs=g(env.bindings,"inputs");
                for i in 0..val_len(inputs){
                    let row=json_at(inputs,i);
                    let template=json_get(self.adapter_inputs,g(row,"kind"));
                    self.expand(template,Scope{bindings:row,..env})?;
                }
            }
            "steps"=>{
                for i in 0..val_len(env.bindings){self.expand(x,Scope{bindings:json_at(env.bindings,i),..env})?;}
            }
            "bindingOperand"=>self.expression(json_get(env.bindings,x),d+1)?,
            "bindingConstant"=>self.arg("i32.const ",num(json_get(env.bindings,x))? as usize),
            "parameter"=>self.arg("local.get ",num(x)? as usize),
            "bindingText"=>self.literal(json_get(env.bindings,x))?,
            "boundSpan"=>self.span(json_get(env.bindings,x))?,
            "serialize"=>{
                let value=if eq(x,"context"){operating_context(self.source)?}
                    else if eq(x,"contracts"){resources::project(self.source)?}
                    else if eq(x,"exports"){self.guest_exports()?}
                    else if eq(x,"value"){g(env.bindings,"value")}
                    else{return Err("UNKNOWN_PROJECTION_MODEL");};
                self.literal(json_stringify(value,0))?;
            }
            "writeWordAt"|"writeByteAt"=>{
                tail!(2);
                self.arg(if key=="writeByteAt"{"i32.store8 offset="}else{"i32.store offset="},num(json_get(env.bindings,x))? as usize);
            }
            "scratchRead"|"scratchWrite"=>{
                tail!(2);
                self.arg(if key=="scratchRead"{"i32.load8_u offset="}else{"i32.store8 offset="},self.limit.checked_add_signed(json_to_i32(x) as isize).ok_or("EXPECTED_UNSIGNED_INTEGER")?);
            }
            "readWordAt"|"readByteAt"=>{
                visit!(y);
                self.arg(if key=="readWordAt"{"i32.load offset="}else{"i32.load8_u offset="},num(json_get(env.bindings,x))? as usize);
            }
            "integerAt"|"nonzeroAt"|"indexOrLast"|"groupWidth"=>{
                let v=parameter!();
                if key=="indexOrLast" && eq(v,"last"){self.op("i32.const -1");}
                else {
                    let a=num(v)? as usize;
                    if key=="groupWidth"&& !(1..=1024).contains(&a){return Err("INVALID_GROUP_SIZE");}
                    if key=="nonzeroAt"&&a==0{return Err("INVALID_INTEGER_DIVISOR");}
                    self.arg("i32.const ",a);
                }
            }
            "signedAt"=>{
                let v=parameter!();
                if json_type(v)!=2 || val_eq(v,json_from_i32(json_to_i32(v)))==0 {return Err("EXPECTED_SLICE_INTEGER");}
                visit!(v);
            }
            "literal"=>self.literal(x)?,
            "document"=>self.literal(json_stringify(arg,1))?,
            "fields"=>self.fields(parameter!(),d+1)?,
            "expression"=>self.expression(arg,d+1)?,
            "operand"=>self.expression(parameter!(),d+1)?,
            "property"=>self.expression(json_get(arg,x),d+1)?,
            "parameters"=>{
                for i in 1..val_len(arg){
                    self.expression(json_at(arg,i),d+1)?;
                    if i==1{visit!(x);}
                }
            }
            "invokeDependency"=>self.arg("call ",num(g(env.bindings,"slot"))? as usize),
            "bindings"=>{
                let count=val_len(arg)-1;
                for i in 0..count{
                    let pair=json_at(arg,i);
                    if json_type(pair)!=4||val_len(pair)!=2{return Err("INVALID_BINDINGS");}
                    let slot=self.temp();
                    self.expand(x,Scope{argument:pair,..env})?;
                    self.arg("local.set ",slot);
                    self.bind_local(json_at(pair,0),slot,b'v')?;
                }
                self.expand(y,Scope{argument:json_at(arg,count),..env})?;
                for i in 0..count{json_del(self.ports,json_at(json_at(arg,i),0));}
            }
            "alternatives"=>{
                self.expression(json_at(arg,0),d+1)?;
                for i in 1..val_len(arg){
                    let slot=self.temp();bind!(x,slot);self.arg("local.tee ",slot);
                    self.expression(json_at(arg,i),d+1)?;
                    visit!(y);self.op("select");
                }
            }
            "scratch"=>self.arg("i32.const ",self.limit+num(x)? as usize),
            "wordAt"|"storeAt"|"byteAt"=>{
                tail!(2);
                self.arg(match key{"wordAt"=>"i32.load offset=","byteAt"=>"i32.load8_u offset=",_=>"i32.store offset="},num(x)? as usize);
            }
            "guard"=>{
                visit!(x);self.op("if");visit!(y);
                if n>3{self.op("else");visit!(z);}
                self.op("end");
            }
            "scope"|"cycle"=>{
                self.op(if key=="scope"{"block"}else{"loop"});
                tail!(1);self.op("end");
            }
            "leaveIf"=>{visit!(x);self.arg("br_if ",if n>2{num(y)? as usize}else{0});}
            "leave"=>self.arg("br ",num(x)? as usize),
            "sequence"=>{tail!(1);}
            _=>{
                tail!(1);
                let id=json_get(self.links,tag);
                if id!=0 {self.arg("call ",num(id)? as usize);return Ok(());}
                self.op(match key {
                    "digestHex"=>"call 224","digestBytes"=>"call 315","writeDecimal"=>"call 228",
                    "sha256Format"=>"call 276","hex64Format"=>"call 242","blake3Format"=>"call 275",
                    "findAscii"=>"call 304","containsByte"=>"call 326","matchesAlternative"=>"call 43",
                    "containsAlternative"=>"call 39","whitespace"=>"call 71","nextToken"=>"call 42",
                    "searchText"=>"call 40","skip"=>"call 110","upsert"=>"call 162",
                    "writeWord"=>"i32.store","fill"=>"memory.fill",
                    "atOrPast"=>"i32.ge_s","unsignedCounter"=>"call 218","later"=>"i64.gt_u",
                    "transfer"=>"memory.copy","hexEncode"=>"call 301","locate"=>"call 109","compareText"=>"call 73",
                    "framePointer"=>"global.get 1","setFrame"=>"global.set 1","replaying"=>"global.get 3","setReplay"=>"global.set 3",
                    "lookupTerm"=>"call 45","reachableSubset"=>"call 138",
                    "sum"=>"i32.add","difference"=>"i32.sub","shiftRight"=>"i32.shr_u","shiftLeft"=>"i32.shl",
                    "residue"=>"i32.rem_u","quotient"=>"i32.div_s","remainder"=>"i32.rem_s",
                    "intersection"=>"i32.and","union"=>"i32.or","exclusive"=>"i32.xor","empty"=>"i32.eqz",
                    "equal"=>"i32.eq","distinct"=>"i32.ne","before"=>"i32.lt_u","atEnd"=>"i32.ge_u",
                    "within"=>"i32.le_u","after"=>"i32.gt_u","negative"=>"i32.lt_s","positive"=>"i32.gt_s",
                    "chooseValue"=>"select","result"=>"return","discard"=>"drop","repeat"=>"br 0","repeatIf"=>"br_if 0",
                    "word"=>"i32.load","octet"=>"i32.load8_u","writeByte"=>"i32.store8",
                    _=>return Err("INVALID_INTRINSIC_BINDING")
                });
            }
        }
        Ok(())
    }
}
