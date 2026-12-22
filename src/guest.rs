// Application algebra. Only the compiler maps semantic operations to machine
// instructions. Both execution paths use the same checked expression and arity.
impl Compiler {
    unsafe fn guest_spec(&self, service: &str) -> i32 {
        g(
            g(g(g(self.source, "runtime"), "services"), service),
            "output",
        )
    }
    unsafe fn guest_exports(&self) -> R<i32> {
        let spec = self.guest_spec("app.module");
        let names = json_new_arr();
        json_push(names, g(spec, "memory"));
        let keys = list(spec, "constants")?;
        if val_len(keys) != 8 {
            return Err("INVALID_APP_EXPORT");
        }
        for i in 0..8 {
            json_push(names, json_at(keys, i));
        }
        json_push(names, g(spec, "transition"));
        json_push(names, g(spec, "evaluation"));
        for i in 0..11 {
            let name = json_at(names, i);
            if !safe_key(name)
                || val_len(name) > 63
                || !utf8(name)?
                    .iter()
                    .all(|b| b.is_ascii_alphanumeric() || *b == b'_')
                || (0..i).any(|j| val_eq(name, json_at(names, j)) != 0)
            {
                return Err("INVALID_APP_EXPORT");
            }
        }
        Ok(names)
    }
    unsafe fn guest_bytes(&mut self, bytes: &[u8]) -> R<()> {
        self.literal(b64_encode(mem_to_bytes(bytes.as_ptr(), bytes.len()), 0))?;
        self.op("i32.const 0\ni32.const 0\ncall 19");
        Ok(())
    }
    unsafe fn guest_sleb(&self) {
        // Consume one raw i32. Use the span model's signed constant writer.
        let n = self.temp();
        self.arg("local.set ", n);
        self.arg("i32.const ", self.limit);
        self.op("i32.const 0\ni32.store");
        self.arg("i32.const ", self.limit + 16);
        self.arg("i32.const ", self.limit);
        self.arg("local.get ", n);
        self.op("call 267");
        self.arg("i32.const ", self.limit + 16);
        self.arg("i32.const ", self.limit);
        self.op("i32.load\ncall 21");
    }
    unsafe fn guest_frame(&self) {
        // Consume a byte string and prefix its exact unsigned length.
        let v = self.temp();
        self.arg("local.set ", v);
        self.arg("i32.const ", self.limit);
        self.op("i32.const 0\ni32.store");
        self.arg("local.get ", v);
        self.op("call 1");
        self.arg("i32.const ", self.limit);
        self.op("call 234\ni32.const 1363856");
        self.arg("i32.const ", self.limit);
        self.op("i32.load\ncall 21");
        self.arg("local.get ", v);
        self.op("call 3");
    }
    unsafe fn guest(&mut self, form: i32, spec: i32) -> R<()> {
        let reduce = self.guest_spec("program.reduce");
        let operators = g(reduce, "operators");
        let names = json_keys(operators);
        let fields = list(reduce, "operands")?;
        let normalize = eq(form, "normalize");
        if eq(form, "module") {
            return self.guest_module(spec);
        }
        let depth = num(g(reduce, "maxDepth"))? as usize;
        if !(normalize || eq(form, "reduce"))
            || !(1..=24).contains(&depth)
            || !eq(g(reduce, "invalid"), "refuse")
            || num(g(reduce, "zeroDivisor"))? != 1
            || !safe_key(g(reduce, "constant"))
            || val_len(json_keys(reduce)) != 6
            || json_type(operators) != 5
            || !(1..=32).contains(&val_len(names))
            || !eq(json_stringify(fields, 0), r#"["a","b","cond"]"#)
        {
            return Err("INVALID_APP_ALGEBRA");
        }
        let (key, item, result) = (self.temp(), self.temp(), self.temp());
        let (index, stack, sp) = (self.temp(), self.temp(), self.temp());
        let stack_max = if normalize {
            let n = num(g(spec, "stackLimit"))? as usize;
            if !(1..=32).contains(&n)
                || !eq(g(spec, "source"), "treeOrPostfix")
                || !eq(g(spec, "invalid"), "refuse")
                || !safe_key(g(spec, "tree"))
                || !safe_key(g(spec, "list"))
                || val_eq(g(spec, "tree"), g(spec, "list")) != 0
                || val_len(json_keys(spec)) != 5
            {
                return Err("INVALID_APP_PROGRAM");
            }
            n
        } else {
            0
        };
        self.op("local.get 0\ncall 13\ni32.const 5\ni32.ne\nif\ni32.const 0\nreturn\nend");
        if normalize {
            self.op("local.get 0");
            self.literal(g(spec, "list"))?;
            self.op("call 17");
            self.arg("local.set ", stack);
            self.op("local.get 0");
            self.literal(g(spec, "tree"))?;
            self.op("call 17");
            self.arg("local.tee ", item);
            self.op("if");
            self.arg("local.get ", item);
            self.op("i32.const 0");
            self.arg("local.get ", stack);
            self.op("i32.eqz\nselect\nreturn\nend");
            self.arg("local.get ", stack);
            self.op("call 13\ni32.const 4\ni32.ne\nif\ni32.const 0\nreturn\nend\nblock\nloop");
            self.arg("local.get ", index);
            self.arg("local.get ", stack);
            self.op("call 1\ni32.ge_u\nbr_if 1");
            self.arg("local.get ", stack);
            self.arg("local.get ", index);
            self.op("call 20");
            self.arg("local.tee ", item);
            self.op("call 13\ni32.const 3\ni32.eq\nif\ncall 4");
            self.literal(s("op"))?;
            self.arg("local.get ", item);
            self.op("call 10");
            self.arg("local.set ", item);
            self.op("end");
        } else {
            self.op("local.get 3\ncall 12");
            self.arg("i32.const ", depth);
            self.op("i32.gt_u\nif\ni32.const 0\nreturn\nend\nlocal.get 0");
            self.arg("local.set ", item);
        }
        self.arg("local.get ", item);
        self.literal(s("op"))?;
        self.op("call 17");
        self.arg("local.set ", key);
        self.op("block");
        for i in 0..val_len(names) {
            let name = json_at(names, i);
            if !safe_key(name) || val_len(name) > 40 {
                return Err("INVALID_APP_OPERATOR");
            }
            let kind = json_get(operators, name);
            let (op, code) = if eq(kind, "constant") {
                ("", 0x41)
            } else if eq(kind, "left") {
                ("", 0x20)
            } else if eq(kind, "right") {
                ("", 0x21)
            } else if eq(kind, "choose") {
                ("select", 0x1b)
            } else if eq(kind, "unsignedRemainder") {
                ("i32.rem_u", 0x70)
            } else if eq(kind, "sum") {
                ("i32.add", 0x6a)
            } else if eq(kind, "difference") {
                ("i32.sub", 0x6b)
            } else if eq(kind, "product") {
                ("i32.mul", 0x6c)
            } else if eq(kind, "intersection") {
                ("i32.and", 0x71)
            } else if eq(kind, "union") {
                ("i32.or", 0x72)
            } else if eq(kind, "exclusiveOr") {
                ("i32.xor", 0x73)
            } else if eq(kind, "equal") {
                ("i32.eq", 0x46)
            } else if eq(kind, "different") {
                ("i32.ne", 0x47)
            } else if eq(kind, "lessThan") {
                ("i32.lt_s", 0x48)
            } else if eq(kind, "greaterThan") {
                ("i32.gt_s", 0x4a)
            } else {
                return Err("INVALID_APP_OPERATOR");
            };
            let arity = if op.is_empty() {
                0
            } else if code == 0x1b {
                3
            } else {
                2
            };
            self.arg("local.get ", key);
            self.literal(name)?;
            self.op("call 5\nif");
            if normalize {
                self.arg("local.get ", sp);
                self.arg("i32.const ", if arity == 0 { stack_max } else { arity });
                self.op(if arity == 0 { "i32.ge_u" } else { "i32.lt_u" });
                self.op("if\ni32.const 0\nreturn\nend");
                if arity == 0 {
                    self.arg("local.get ", item);
                } else {
                    self.arg("local.get ", sp);
                    self.arg("i32.const ", arity);
                    self.op("i32.sub");
                    self.arg("local.set ", sp);
                    self.op("call 4");
                    self.literal(s("op"))?;
                    self.arg("local.get ", key);
                    self.op("call 10");
                    for j in 0..arity {
                        self.literal(json_at(fields, j))?;
                        self.arg("local.get ", sp);
                        self.op("i32.const 4\ni32.mul");
                        self.arg("i32.load offset=", self.limit + 4 * j);
                        self.op("call 10");
                    }
                }
            } else {
                let children = [self.temp(), self.temp(), self.temp()];
                for j in 0..arity {
                    self.op("local.get 0");
                    self.literal(json_at(fields, j))?;
                    self.op("call 17\nlocal.get 1\nlocal.get 2\nlocal.get 3\ncall 12\ni32.const 1\ni32.add\ncall 28\ncall 368");
                    self.arg("local.tee ", children[j]);
                    self.op("i32.eqz\nif\ni32.const 0\nreturn\nend");
                }
                self.op("call 4");
                self.literal(s("value"))?;
                if code == 0x41 {
                    self.op("local.get 0");
                    self.literal(g(reduce, "constant"))?;
                    self.op("call 17");
                    self.arg("local.tee ", item);
                    self.op("call 13\ni32.const 2\ni32.ne\nif\ni32.const 0\nreturn\nend");
                    self.arg("local.get ", item);
                    self.arg("local.get ", item);
                    self.op("call 12\ncall 28\ncall 5\ni32.eqz\nif\ni32.const 0\nreturn\nend");
                    self.arg("local.get ", item);
                } else if arity == 0 {
                    self.arg("local.get ", if code == 0x20 { 1 } else { 2 });
                    self.op("call 12\ncall 28");
                } else {
                    for &child in &children[..arity] {
                        self.arg("local.get ", child);
                        self.literal(s("value"))?;
                        self.op("call 17\ncall 12");
                    }
                    if code == 0x70 {
                        self.arg("local.tee ", item);
                        self.op("i32.const 1");
                        self.arg("local.get ", item);
                        self.op("select");
                    }
                    self.op(op);
                    self.op("call 28");
                }
                self.op("call 10");
                self.literal(s("body"))?;
                if code == 0x41 {
                    self.guest_bytes(&[0x41])?;
                    self.arg("local.get ", item);
                    self.op("call 12");
                    self.guest_sleb();
                    self.op("call 3");
                } else if arity == 0 {
                    self.guest_bytes(&[0x20, code - 0x20])?;
                } else {
                    for j in 0..arity {
                        self.arg("local.get ", children[j]);
                        self.literal(s("body"))?;
                        self.op("call 17");
                        if j != 0 {
                            self.op("call 3");
                        }
                    }
                    if code == 0x70 {
                        self.guest_bytes(&[
                            0x21, 2, 0x20, 2, 0x45, 4, 0x7f, 0x41, 1, 5, 0x20, 2, 11, 0x70,
                        ])?;
                    } else {
                        self.guest_bytes(&[code])?;
                    }
                    self.op("call 3");
                }
                self.op("call 10");
            }
            self.arg("local.set ", result);
            self.op("br 1\nend");
        }
        self.op("i32.const 0\nreturn\nend");
        if normalize {
            self.arg("local.get ", sp);
            self.op("i32.const 4\ni32.mul");
            self.arg("local.get ", result);
            self.arg("i32.store offset=", self.limit);
            self.arg("local.get ", sp);
            self.op("i32.const 1\ni32.add");
            self.arg("local.set ", sp);
            self.arg("local.get ", index);
            self.op("i32.const 1\ni32.add");
            self.arg("local.set ", index);
            self.op("br 0\nend\nend");
            self.arg("local.get ", sp);
            self.op("i32.const 1\ni32.ne\nif\ni32.const 0\nreturn\nend");
        }
        self.arg("local.get ", result);
        Ok(())
    }
    unsafe fn guest_module(&mut self, spec: i32) -> R<()> {
        let max = num(g(spec, "maxFunctionBytes"))? as usize;
        let names = self.guest_exports()?;
        let data = list(spec, "data")?;
        if val_len(json_keys(spec)) != 9
            || num(g(spec, "pages"))? != 1
            || !(16..=2048).contains(&max)
            || val_eq(g(spec, "defaultEvaluation"), g(spec, "transition")) == 0
            || !eq(json_stringify(g(spec, "missingTransition"), 0), "-1")
            || val_len(data) != 2
            || !safe_key(json_at(data, 0))
            || !safe_key(json_at(data, 1))
        {
            return Err("INVALID_APP_LAYOUT");
        }
        // Two types, eight constants and two binary functions, private memory.
        self.guest_bytes(&[
            0, 97, 115, 109, 1, 0, 0, 0, 1, 11, 2, 96, 0, 1, 127, 96, 2, 127, 127, 1, 127, 3, 11,
            10, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 5, 3, 1, 0, 1, 7,
        ])?;
        let (row, i, body, expr) = (self.temp(), self.temp(), self.temp(), self.temp());
        self.guest_bytes(&[11])?;
        for j in 0..11 {
            let name = json_at(names, j);
            self.guest_bytes(&[val_len(name) as u8])?;
            self.op("call 3");
            self.literal(name)?;
            self.op("call 3");
            self.guest_bytes(&if j == 0 { [2, 0] } else { [0, (j - 1) as u8] })?;
            self.op("call 3");
        }
        self.guest_frame();
        self.op("call 3");
        self.guest_bytes(&[10])?;
        self.op("call 3");
        self.guest_bytes(&[10])?;
        // The transition table and scalar vector are data, never guest code.
        self.op("local.get 0\ncall 1\ni32.const 8\ni32.ne\nlocal.get 1\ncall 13\ni32.const 4\ni32.ne\ni32.or\nif\ni32.const 0\nreturn\nend");
        for j in 0..8 {
            self.guest_bytes(&[0, 65])?;
            self.op("local.get 0");
            self.arg("i32.const ", j);
            self.op("call 20\ncall 12");
            self.guest_sleb();
            self.op("call 3");
            self.guest_bytes(&[11])?;
            self.op("call 3");
            self.guest_frame();
            self.op("call 3");
        }
        self.guest_bytes(&[0])?;
        self.arg("local.set ", body);
        self.op("block\nloop");
        self.arg("local.get ", i);
        self.op("local.get 1\ncall 1\ni32.ge_u\nbr_if 1\nlocal.get 1");
        self.arg("local.get ", i);
        self.op("call 20");
        self.arg("local.set ", row);
        self.arg("local.get ", body);
        for (field, prefix) in [
            ("from", &[32, 0, 65][..]),
            ("event", &[70, 32, 1, 65][..]),
            ("to", &[70, 113, 4, 64, 65][..]),
        ] {
            self.guest_bytes(prefix)?;
            self.op("call 3");
            self.arg("local.get ", row);
            self.literal(s(field))?;
            self.op("call 17\ncall 12");
            self.guest_sleb();
            self.op("call 3");
        }
        self.guest_bytes(&[15, 11])?;
        self.op("call 3");
        self.arg("local.tee ", body);
        self.op("call 1");
        self.arg("i32.const ", max - 3);
        self.op("i32.gt_u\nif\ni32.const 0\nreturn\nend");
        self.arg("local.get ", i);
        self.op("i32.const 1\ni32.add");
        self.arg("local.set ", i);
        self.op("br 0\nend\nend");
        self.arg("local.get ", body);
        self.guest_bytes(&[65, 127, 11])?;
        self.op("call 3");
        self.guest_frame();
        self.op("call 3");
        self.guest_bytes(&[1, 1, 127])?;
        self.op("local.get 2\nif\nlocal.get 2\ni32.const 0\ncall 28\ni32.const 0\ncall 28\ni32.const 0\ncall 28\ncall 368");
        self.literal(s("body"))?;
        self.op("call 17");
        self.arg("local.tee ", expr);
        self.op("i32.eqz\nif\ni32.const 0\nreturn\nend\nelse");
        self.guest_bytes(&[32, 0, 32, 1, 16, 8])?;
        self.arg("local.set ", expr);
        self.op("end");
        self.arg("local.get ", expr);
        self.op("call 1");
        self.arg("i32.const ", max - 4);
        self.op("i32.gt_u\nif\ni32.const 0\nreturn\nend");
        self.arg("local.get ", expr);
        self.op("call 3");
        self.guest_bytes(&[11])?;
        self.op("call 3");
        self.guest_frame();
        self.op("call 3");
        self.guest_frame();
        self.op("call 3");
        self.guest_bytes(&[11])?;
        self.op("call 3");
        for j in 0..2 {
            self.guest_bytes(if j == 0 {
                &[2, 0, 65, 0, 11]
            } else {
                &[0, 65, 128, 1, 11]
            })?;
            if j != 0 {
                self.op("call 3");
            }
            self.op("i32.const 0\ni32.const 0\ncall 21\nlocal.get 3");
            self.literal(json_at(data, j))?;
            self.op("call 17\ncall 3");
            self.arg("local.tee ", row);
            self.op("call 1");
            self.arg("i32.const ", if j == 0 { 128 } else { 65536 - 128 });
            self.op("i32.gt_u\nif\ni32.const 0\nreturn\nend");
            self.arg("local.get ", row);
            self.guest_frame();
            self.op("call 3");
        }
        self.guest_frame();
        self.op("call 3");
        Ok(())
    }
}
