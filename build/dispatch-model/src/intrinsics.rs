// Seed reader for the sealed operation catalog. The resident compiler
// receives a fresh copy from the model on every rebuild.
#[inline(never)]
unsafe fn intrinsic_catalog(runtime: i32) -> i32 {
    g(
        g(
            g(g(runtime, "services"), "compiler.intrinsicCatalog"),
            "output",
        ),
        "$data",
    )
}
#[inline(never)]
unsafe fn intrinsic_bindings(kernel: i32, ports: i32) -> R<i32> {
    let imports = list(kernel, "imports")?;
    let functions = list(kernel, "functions")?;
    let types = list(kernel, "types")?;
    let index = json_new_obj();
    let keys = json_keys(ports);
    for i in 0..val_len(keys) {
        let key = json_at(keys, i);
        let spec = json_get(ports, key);
        let signature = g(spec, "signature");
        let mut matches = 0;
        let mut slot = 0;
        let mut kind = 0;
        if eq(g(spec, "origin"), "host") {
            for j in 0..val_len(imports) {
                let row = json_at(imports, j);
                if val_eq(key, json_at(row, 0)) != 0 {
                    matches += 1;
                    slot = j;
                    kind = json_at(row, 1);
                }
            }
        } else if eq(g(spec, "origin"), "model") {
            for j in 0..val_len(functions) {
                let row = json_at(functions, j);
                if eq(g(row, "derive"), "projection") && val_eq(key, g(row, "service")) != 0 {
                    matches += 1;
                    slot = val_len(imports) + j;
                    kind = g(row, "type");
                }
            }
        }
        if matches != 1 {
            return Err("INVALID_INTRINSIC_BINDING");
        }
        let actual = json_at(types, num(kind)? as usize);
        if val_eq(json_stringify(actual, 1), json_stringify(signature, 1)) == 0 {
            return Err("INVALID_INTRINSIC_SIGNATURE");
        }
        json_set(index, key, json_from_i32(slot as i32));
    }
    Ok(index)
}
impl Compiler {
    // Resolve named adapter calls through the checked ABI. Only the
    // immutable catalog can define operations, options or result conversions.
    #[inline(always)]
    unsafe fn invoke_port(&self, port: i32) -> R<()> {
        self.arg("call ", num(json_get(self.links, port))? as usize);
        Ok(())
    }
    #[inline(always)]
    unsafe fn intrinsic(&mut self, spec: i32, arg: i32, depth: usize) -> R<()> {
        let form = g(spec, "form");
        if eq(form,"adapter"){return self.adapter(spec,arg,depth); }
        if eq(form,"field"){return Err("UNKNOWN_RUNTIME_OPERATOR");}
        if eq(form,"plan")||eq(form,"relation"){return self.plan(spec,arg,depth);}
        let port = g(spec, "port");
        let services=g(spec,"services");
        if services!=0 && !includes(services,g(self.function,"service")){
            return Err(if eq(port,"json_parse"){"INVALID_VERSION_TOKEN"}
              else if eq(port,"b64_encode"){"INVALID_STATEMENT_ENCODING"}else{"INVALID_ARTIFACT_CODEC"});
        }
        if eq(form, "unary") {
            self.expression(arg, depth + 1)?;
            let options = g(spec, "options");
            for i in 0..val_len(options) {
                self.arg("i32.const ", json_to_i32(json_at(options, i)) as usize);
            }
            self.invoke_port(port)?;
        } else {
            if json_type(arg) != 4 || val_len(arg) < 2 || (!eq(form, "fold") && val_len(arg) != 2) {
                return Err("BAD_PROJECTION_ARITY");
            }
            let each=g(spec,"each");
            let prepare=g(spec,"prepare");
            let combine=g(spec,"combine");
            for i in 0..val_len(arg) {
                self.expression(json_at(arg, i), depth+1)?;
                if each!=0{self.invoke_port(each)?;}
                if prepare!=0{
                    let adapter=g(prepare,if i==0{"0"}else{"1"});
                    if adapter!=0{self.invoke_port(adapter)?;}
                }
                if i==0{continue;}
                if port!=0{self.invoke_port(port)?;}
                else if eq(combine,"addition"){self.op("i32.add");}
                else if eq(combine,"atLeast"){self.op("i32.ge_s");}
                else if eq(combine,"greater"){self.op("i32.gt_s");}
                else if eq(combine,"conjunction"){self.op("i32.and");}
                else if eq(combine,"disjunction"){self.op("i32.or");}
                else{return Err("INVALID_INTRINSIC_BINDING");}
            }
        }
        let conversions = g(spec, "convert");
        for i in 0..val_len(conversions) {
            let action = json_at(conversions, i);
            if eq(action, "isZero") {
                self.op("i32.eqz");
            } else if eq(action, "nonzero") {
                self.op("i32.eqz\ni32.eqz");
            } else {
                self.invoke_port(action)?;
            }
        }
        Ok(())
    }
}
