// Bounded relational expressions over JSON values. Inputs in an iteration
// are lexical names and can never shadow parameters or outer bindings.
impl Compiler {
    unsafe fn bind_local(&self, name: i32, index: usize, kind: u8) -> R<()> {
        if !safe_key(name) || json_get(self.ports, name) != 0 {
            return Err("DUPLICATE_ROW_BINDING");
        }
        let pair = json_new_arr();
        json_push(pair, json_from_i32(index as i32));
        json_push(pair, json_from_i32(kind as i32));
        json_set(self.ports, name, pair);
        Ok(())
    }
    unsafe fn rules(&mut self, rows: i32, d: usize) -> R<()> {
        if json_type(rows) != 4 || val_len(rows) == 0 || d > 24 {
            return Err("INVALID_AUDIT_RULES");
        }
        for i in 0..val_len(rows) {
            let rule = json_at(rows, i);
            let n = val_len(json_keys(rule));
            if n == 2 && g(rule, "require") != 0 && json_type(g(rule, "failure")) == 5 {
                let error = g(rule, "failure");
                if val_len(json_keys(error)) != 3
                    || !safe_key(g(error, "code"))
                    || g(error, "message") == 0
                    || g(error, "prism") == 0
                {
                    return Err("INVALID_AUDIT_DIAGNOSTIC");
                }
                self.expression(g(rule, "require"), d + 1)?;
                self.op("call 12\ni32.eqz\nif");
                self.arg("local.get ", self.sink);
                self.op("call 4");
                for field in ["code", "message", "prism"] {
                    self.literal(s(field))?;
                    self.expression(g(error, field), d + 1)?;
                    self.op("call 10")
                }
                self.op("call 18\ndrop\nend");
            } else if n == 1 && g(rule, "emit") != 0 {
                self.arg("local.get ", self.sink);
                self.expression(g(rule, "emit"), d + 1)?;
                self.op("call 18\ndrop");
            } else if n == 2 && g(rule, "when") != 0 {
                self.expression(g(rule, "when"), d + 1)?;
                self.op("call 12\nif");
                self.rules(g(rule, "rules"), d + 1)?;
                self.op("end");
            } else if n == 1 && g(rule, "each") != 0 {
                self.plan(self.each,g(rule,"each"),d)?
            } else if eq(g(self.function,"service"),"admission.payload") && g(rule,"schema")!=0 && n==1 {
                self.expression(g(rule,"schema"),d+1)?;
                self.op("local.get 2\nlocal.get 3\nlocal.get 4\ncall 329");
            } else if eq(g(self.function,"service"),"admission.payload") && g(rule,"descend")!=0 {
                let path=g(rule,"descend");
                let property=eq(path,"property");
                if property && n==2 && g(rule,"strict")!=0 {
                    self.op("local.get 0");self.input(path)?;self.op("call 17");
                } else if !property && n==1 && eq(path,"element") {
                    self.input(path)?;
                } else {return Err("INVALID_SCHEMA_DESCENT");}
                // Keep the rule table, output sink and prism. A child is
                // never a root. Only a property can narrow the strict scope.
                self.op("local.get 1\nlocal.get 2\nlocal.get 3\nlocal.get 4\ni32.const 0");
                if property {
                    self.op("local.get 6");self.expression(g(rule,"strict"),d+1)?;
                    self.op("call 12\ni32.and");
                } else {self.op("local.get 6");}
                self.arg("call ",self.current_slot);
            } else if n == 1
                && g(rule, "schema") != 0
                && eq(g(self.function, "service"), "mcp.manifestContract")
            {
                self.expression(g(rule, "schema"), d + 1)?;
                self.op("local.get 1");
                self.span(s("mcp-gmi"))?;
                self.op("call 329");
            } else if n == 1
                && g(rule, "descend") != 0
                && (eq(g(self.function, "service"), "mcp.schemaContract") || eq(g(self.function,"service"),"admission.jsonClosure"))
            {
                // Only recurse into an actual child of this schema, never an
                // arbitrary model expression referring back to the root.
                let path = g(rule, "descend");
                if val_eq(path, s("element")) != 0 {
                    self.input(path)?;
                } else if val_eq(path, s("property")) != 0 {
                    self.op("local.get 0");
                    self.input(path)?;
                    self.op("call 17");
                } else {
                    return Err("INVALID_SCHEMA_DESCENT");
                }
                // Pass the original policy inputs and diagnostic sink unchanged.
                for i in 1..self.params {self.arg("local.get ",i);}
                self.arg("call ",self.current_slot);
            } else if n == 1
                && g(rule, "clientMetadata") != 0
                && eq(g(self.function, "service"), "oauth.protocolContract")
            {
                // Bridge the pinned CIMD document validator's tuple ABI.
                let frame = self.temp();
                let client = self.temp();
                self.expression(g(rule, "clientMetadata"), d + 1)?;
                self.arg("local.set ", client);
                self.op("global.get 1\ni32.const 16\ni32.sub");
                self.arg("local.tee ", frame);
                self.op("global.set 1");
                self.arg("local.get ", frame);
                self.arg("local.get ", client);
                self.arg("local.get ", client);
                self.literal(s("client_id"))?;
                self.op("call 17\ni32.const 0\ncall 307");
                self.arg("local.get ", frame);
                self.op("i32.load\nif\nlocal.get 1");
                for offset in [0, 4, 8, 12] {
                    self.arg("local.get ", frame);
                    self.arg("i32.load offset=", offset)
                }
                self.span(s("access-control"))?;
                self.op("call 318\nend");
                self.arg("local.get ", frame);
                self.op("i32.const 16\ni32.add\nglobal.set 1");
            } else {
                return Err("UNKNOWN_AUDIT_RULE");
            }
        }
        Ok(())
    }
}

// Structural recursion only follows a child of the current JSON value.
// No projection can supply its own recursive arguments or call address.
impl Compiler {
    unsafe fn tree(&mut self, spec: i32, kind: i32) -> R<()> {
        let select = eq(kind, "project");
        let diagnostic=eq(kind,"diagnostic");
        if (!select && !diagnostic && !eq(kind,"match")) ||
            !eq(g(spec,"arrays"), if select {"map"} else if diagnostic {"first"} else {"some"}) ||
            !eq(g(spec,"objects"), if select {"project"} else if diagnostic {"first"} else {"some"}) ||
            !eq(g(spec,"keys"), if select {"selection"} else {"node"}) ||
            (select && !eq(g(spec,"emptySelection"),"preserve")) ||
            val_len(json_keys(spec)) != if select {6} else {5} {
            return Err("INVALID_TREE_RULE");
        }
        let port = json_get(self.symbols, g(self.function, "service"));
        let target = num(json_at(port,0))? as usize;
        let keys=self.temp();
        let index=self.temp();
        let name=self.temp();
        let out=self.temp();
        if select {
            self.op("local.get 1\ncall 13\ni32.const 5\ni32.ne\nif\nlocal.get 0\nreturn\nend\nlocal.get 1\ncall 23");
            self.arg("local.tee ",keys);
            self.op("call 1\ni32.eqz\nif\nlocal.get 0\nreturn\nend");
        }
        for object in [false,true] {
            self.op("local.get 0\ncall 13");
            self.arg("i32.const ",if object {5} else {4});
            self.op("i32.eq\nif");
            if object && !select {
                self.op("local.get 0\ncall 23");
                self.arg("local.set ",keys);
            }
            if select {
                self.op(if object {"call 4"} else {"call 14"});
                self.arg("local.set ",out);
            }
            self.op("block\nloop");
            self.arg("local.get ",index);
            self.arg("local.get ",if object {keys} else {0});
            self.op("call 1\ni32.ge_u\nbr_if 1");
            self.arg("local.get ",if object {keys} else {0});
            self.arg("local.get ",index);
            self.op("call 20");
            self.arg("local.set ",name);
            if object {
                self.bind_local(s("key"),name,b'v')?;
                if select {
                    for bad in ["__proto__","prototype","constructor"] {
                        self.arg("local.get ",name);
                        self.literal(s(bad))?;
                        self.op("call 5\ni32.eqz");
                    }
                    self.op("i32.and\ni32.and\nif");
                    self.expression(g(spec,"include"),0)?;
                    self.op("call 12\nif");
                } else {
                    self.expression(g(spec,"matchKey"),0)?;
                    if diagnostic {
                        self.arg("local.tee ",out);
                        self.op("if");
                        self.arg("local.get ",out);
                        self.op("return\nend");
                    } else {self.op("call 12\nif\ni32.const 1\nreturn\nend");}
                }
                json_del(self.ports,s("key"));
            }
            if select {
                self.arg("local.get ",out);
                if object {self.arg("local.get ",name);}
            }
            if object {
                self.op("local.get 0");
                self.arg("local.get ",name);
                self.op("call 17");
            } else {self.arg("local.get ",name);}
            if select {
                self.op("local.get 1");
                if object {
                    self.arg("local.get ",name);
                    self.op("call 17");
                }
            }
            self.arg("call ",target);
            if diagnostic {
                self.arg("local.tee ",out);
                self.op("if");
                self.arg("local.get ",out);
                self.op("return\nend");
            } else {self.op(if !select {"if\ni32.const 1\nreturn\nend"}
                else if object {"call 10\ndrop\nend\nend"} else {"call 18\ndrop"});}
            self.arg("local.get ",index);
            self.op("i32.const 1\ni32.add");
            self.arg("local.set ",index);
            self.op("br 0\nend\nend");
            if select {self.arg("local.get ",out);} else {self.op("i32.const 0");}
            self.op("return\nend");
        }
        self.expression(g(spec,if select {"scalar"} else {"matchValue"}),0)?;
        if !select && !diagnostic {self.op("call 12");}
        Ok(())
    }
}
