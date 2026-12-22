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
    unsafe fn scan(&mut self, spec: i32, depth: usize, mode: &str) -> R<()> {
        let name = g(spec, "as");
        let index_name = str_concat(name, s(".index"));
        let rows = self.temp();
        let index = self.temp();
        let item = self.temp();
        let answer = self.temp();
        let audit = mode == "each";
        let reduce = mode == "reduce";
        if reduce && (g(self.function,"layouts")==0 || g(spec,"initial")==0 || g(spec,"select")==0) {
            return Err("INVALID_RELATION");
        }
        let indexed=mode=="closure";
        let grow = mode == "grow" || indexed;
        let known=if indexed {self.temp()} else {0};
        let key=if indexed {self.temp()} else {0};
        let flat=mode=="flatMap";
        let keyed=mode=="indexBy";
        let map = mode == "map" || flat || keyed;
        let maximum = mode == "maximum";
        let latest = mode == "latest";
        let best = if latest {self.temp()} else {0};
        let pass = if grow { self.temp() } else { 0 };
        let size = if grow { self.temp() } else { 0 };
        // Rule-table graphs range over the named node set. The fixed
        // 128-item limit still applies to ordinary application folds.
        let bounded=mode=="grow" && g(spec,"limit")!=0;
        if bounded && (!eq(g(self.function,"service"),"admission.rule") ||
            num(g(spec,"rounds"))?!=64 || val_len(g(spec,"initial"))>1) {
            return Err("INVALID_GRAPH_DOMAIN");
        }
        let fields = val_len(json_keys(spec));
        if fields != 3 + 2 * usize::from(reduce) + usize::from(keyed) + 3 * usize::from(latest) + usize::from(mode == "find" || map || maximum || mode=="total") + 2 * usize::from(grow) + 2 * usize::from(bounded)
            || (grow
                && (g(spec, "select") == 0
                    || json_type(g(spec, "initial")) != 4
                    || (!bounded && val_len(g(spec, "initial")) != usize::from(!indexed))))
            || ((map || maximum || mode=="find" || mode=="total") && g(spec,"select")==0)
            || (audit && g(spec, "rules") == 0)
            || (!audit && g(spec, "where") == 0)
        {
            return Err("INVALID_RELATION");
        }
        if eq(g(self.function, "service"), "mcp.schemaContract") || eq(g(self.function,"service"),"admission.jsonClosure") {
            let from = g(spec, "from");
            let root = if eq(name, "element") {
                from
            } else if eq(name, "property") && val_len(json_keys(from)) == 1 {
                g(from, "$keys")
            } else {
                return Err("INVALID_SCHEMA_DESCENT");
            };
            if val_len(json_keys(root)) != 1 || !eq(g(root, "$input"), "node") {
                return Err("INVALID_SCHEMA_DESCENT");
            }
        }
        if latest {
            self.expression(g(spec,"after"),depth+1)?;
            self.arg("local.set ",best);
        }
        self.expression(g(spec, "from"), depth + 1)?;
        self.arg("local.set ", rows);
        if grow {
            self.expression(g(spec, "initial"), depth + 1)?;
            self.arg("local.set ", answer);
            self.op("i32.const 0");
            self.arg("local.set ", pass);
            if indexed {
                self.op("call 4");
                self.arg("local.set ",known);
                self.bind_local(str_concat(name,s(".known")),known,b'v')?;
            }
            self.op("loop");
            self.arg("local.get ", answer);
            self.op("call 1");
            self.arg("local.set ", size);
            self.bind_local(str_concat(name, s(".seen")), answer, b'v')?;
        }
        self.op("i32.const 0");
        self.arg("local.set ", index);
        if reduce {
            self.expression(g(spec,"initial"),depth+1)?;
            self.arg("local.set ",answer);
            self.bind_local(str_concat(name,s(".current")),answer,b'v')?;
        } else if !grow {
            self.op(if keyed {"call 4"} else if map || mode == "filter" {
                "call 14"
            } else if mode == "every" {
                "i32.const 1"
            } else {
                "i32.const 0"
            });
            self.arg("local.set ", answer);
        }
        self.op("block");
        self.arg("local.get ", rows);
        self.op("call 13\ni32.const 4\ni32.ne\nbr_if 0\nloop");
        self.arg("local.get ", index);
        self.arg("local.get ", rows);
        self.op("call 1\ni32.ge_s\nbr_if 1");
        self.arg("local.get ", rows);
        self.arg("local.get ", index);
        self.op("call 20");
        self.arg("local.set ", item);
        self.bind_local(name, item, b'v')?;
        self.bind_local(index_name, index, b'i')?;
        if audit {
            self.rules(g(spec, "rules"), depth + 1)?;
        } else {
            self.expression(g(spec, "where"), depth + 1)?;
            self.op("call 12");
            if mode == "every" {
                self.op("i32.eqz")
            }
            self.op("if");
            match mode {
                "closure" | "grow" => {
                    self.arg("local.get ", answer);
                    self.op("call 1");
                    if bounded {
                        self.expression(g(spec,"limit"),depth+1)?;
                        self.op("call 1");
                    } else {self.op("i32.const 128");}
                    self.op("i32.ge_s\nbr_if 2");
                    self.arg("local.get ", answer);
                    self.expression(g(spec, "select"), depth + 1)?;
                    if indexed {
                        self.arg("local.tee ",key);
                        self.arg("local.get ",known);
                        self.literal(s("id:"))?;
                        self.arg("local.get ",key);
                        self.op("call 3\ni32.const 1\ncall 24\ncall 10\ndrop");
                    }
                    self.op("call 18")
                }
                "flatMap" => {
                    let (nested,cursor)=(self.temp(),self.temp());
                    self.expression(g(spec,"select"),depth+1)?;
                    self.arg("local.set ",nested);
                    self.op("i32.const 0");
                    self.arg("local.set ",cursor);
                    self.op("block");
                    self.arg("local.get ",nested);
                    self.op("call 13\ni32.const 4\ni32.ne\nbr_if 0\nloop");
                    self.arg("local.get ",cursor);
                    self.arg("local.get ",nested);
                    self.op("call 1\ni32.ge_u\nbr_if 1");
                    self.arg("local.get ",answer);
                    self.arg("local.get ",nested);
                    self.arg("local.get ",cursor);
                    self.op("call 20\ncall 18\ndrop");
                    self.arg("local.get ",cursor);
                    self.op("i32.const 1\ni32.add");
                    self.arg("local.set ",cursor);
                    self.op("br 0\nend\nend");
                    self.arg("local.get ",answer);
                }
                "indexBy" => {
                    let field=self.temp();
                    self.op("block");
                    self.expression(g(spec,"key"),depth+1)?;
                    self.arg("local.tee ",field);
                    self.op("call 13\ni32.const 3\ni32.ne\nbr_if 0");
                    for name in ["","__proto__","prototype","constructor"] {
                        self.arg("local.get ",field);
                        self.literal(s(name))?;
                        self.op("call 5\nbr_if 0");
                    }
                    self.arg("local.get ",answer);
                    self.arg("local.get ",field);
                    self.expression(g(spec,"select"),depth+1)?;
                    self.op("call 10\ndrop\nend");
                    self.arg("local.get ",answer);
                }
                "map" => {
                    self.arg("local.get ",answer);
                    self.expression(g(spec,"select"),depth+1)?;
                    self.op("call 18")
                }
                "latest" => {
                    // Preserve the first record at the highest strictly newer unsigned index.
                    let candidate=self.temp();
                    self.expression(g(spec,"by"),depth+1)?;
                    self.arg("local.tee ",candidate);
                    self.op("call 218");
                    self.arg("local.get ",best);
                    self.op("call 218\ni64.gt_u\nif");
                    self.arg("local.get ",candidate);
                    self.arg("local.set ",best);
                    self.expression(g(spec,"select"),depth+1)?;
                    self.arg("local.set ",answer);
                    self.op("end");
                    self.arg("local.get ",answer);
                }
                "maximum" => {
                    // Maximum non-negative rank. An empty group confers no authority.
                    let rank = self.temp();
                    self.expression(g(spec, "select"), depth + 1)?;
                    self.op("call 12");
                    self.arg("local.tee ", rank);
                    self.arg("local.get ", answer);
                    self.arg("local.get ", rank);
                    self.arg("local.get ", answer);
                    self.op("i32.gt_s\nselect");
                }
                "filter" => {
                    self.arg("local.get ", answer);
                    self.arg("local.get ", item);
                    self.op("call 18")
                }
                "reduce" | "find" => self.expression(g(spec, "select"), depth + 1)?,
                "some" => self.op("i32.const 1"),
                "every" => self.op("i32.const 0"),
                "total" => {
                    // Sum the number of events for each declared machine state.
                    // The registry bounds are checked before this reduction.
                    if !eq(g(self.function,"service"),"compiler.testMachines") {
                        return Err("UNDECLARED_TOTAL");
                    }
                    self.arg("local.get ",answer);
                    self.expression(g(spec,"select"),depth+1)?;
                    self.op("call 12\ni32.add")
                }
                "count" => {
                    self.arg("local.get ", answer);
                    self.op("i32.const 1\ni32.add")
                }
                _ => return Err("UNKNOWN_RELATION"),
            }
            self.arg("local.set ", answer);
            if !reduce && !grow && !map && !latest && !maximum && mode != "total" && mode != "count" && mode != "filter" {
                self.op("br 2")
            }
            self.op("end");
        }
        json_del(self.ports, name);
        json_del(self.ports, index_name);
        if reduce {json_del(self.ports,str_concat(name,s(".current")));}
        self.arg("local.get ", index);
        self.op("i32.const 1\ni32.add");
        self.arg("local.set ", index);
        self.op("br 0\nend\nend");
        if grow {
            if indexed {json_del(self.ports,str_concat(name,s(".known")));}
            json_del(self.ports, str_concat(name, s(".seen")));
            self.arg("local.get ", answer);
            self.op("call 1");
            self.arg("local.get ", size);
            self.op("i32.gt_s");
            self.arg("local.get ", pass);
            self.op("i32.const 1\ni32.add");
            self.arg("local.tee ", pass);
            self.arg("i32.const ",if bounded {num(g(spec,"rounds"))? as usize} else {128});
            self.op("i32.lt_s\ni32.and\nbr_if 0\nend");
        }
        if !audit {
            self.arg("local.get ", answer);
            match mode {
                "maximum" | "count" | "total" => self.op("call 28"),
                "some" | "every" => self.op("call 24"),
                _ => (),
            }
        }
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
                self.scan(g(rule, "each"), d + 1, "each")?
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
