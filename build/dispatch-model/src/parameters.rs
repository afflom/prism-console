// Query and form requests share a bounded decoder. Decode each component
// exactly once and compare sizes before attaching it to the result.
impl Compiler {
    unsafe fn parameters(&self, spec: i32) -> R<()> {
        let base = self.limit;
        let key = base + 98312;
        let value = key + 136;
        let limit = num(g(spec, "maxBodyBytes"))? as usize;
        let names = num(g(spec, "maxNameBytes"))? as usize;
        let values = num(g(spec, "maxValueBytes"))? as usize;
        if val_len(json_keys(spec)) != 10
            || !eq(g(spec, "prefix"), "?")
            || !eq(g(spec, "separator"), "&")
            || !eq(g(spec, "assignment"), "=")
            || !eq(g(spec, "duplicates"), "last")
            || !eq(g(spec, "emptyName"), "skip")
            || !eq(g(spec, "malformed"), "literal")
            || !eq(g(spec, "overflow"), "refuse")
            || !(1..=98304).contains(&limit)
            || !(1..=128).contains(&names)
            || !(1..=8192).contains(&values)
        {
            return Err("INVALID_PARAMETER_RULE");
        }
        for _ in 0..8 {
            self.temp();
        }
        self.op("call 4\nlocal.set 1\nlocal.get 0");
        self.arg("i32.const ", base);
        self.arg("i32.const ", limit + 1);
        self.op("call 0\nlocal.tee 2");
        self.arg("i32.const ", limit);
        self.op("i32.gt_u\nif\ncall 4\nreturn\nend");
        self.arg("i32.const ", base);
        self.op("i32.load8_u\ni32.const 63\ni32.eq\nlocal.set 3");
        self.op("block\nloop\nlocal.get 3\nlocal.get 2\ni32.ge_u\nbr_if 1");
        self.op("local.get 3\nlocal.set 4\nlocal.get 2\nlocal.set 5");
        self.op("block\nloop\nlocal.get 4\nlocal.get 2\ni32.ge_u\nbr_if 1\nlocal.get 4");
        self.arg("i32.load8_u offset=", base);
        self.op("local.tee 6\ni32.const 38\ni32.eq\nbr_if 1\nlocal.get 6\ni32.const 61\ni32.eq\nlocal.get 5\nlocal.get 2\ni32.eq\ni32.and\nif\nlocal.get 4\nlocal.set 5\nend");
        self.op("local.get 4\ni32.const 1\ni32.add\nlocal.set 4\nbr 0\nend\nend");
        self.op(
            "local.get 5\nlocal.get 4\ni32.lt_u\nlocal.get 5\nlocal.get 3\ni32.gt_u\ni32.and\nif",
        );
        for part in 0..2 {
            self.arg("i32.const ", base);
            self.op(if part==0 {"local.get 3\ni32.add\nlocal.get 5\nlocal.get 3\ni32.sub"}else{
                "local.get 5\ni32.add\ni32.const 1\ni32.add\nlocal.get 4\nlocal.get 5\ni32.sub\ni32.const 1\ni32.sub"
            });
            let capacity = if part == 0 { names } else { values };
            self.arg("i32.const ", if part == 0 { key } else { value });
            self.arg("i32.const ", capacity + 1);
            self.op("call 261");
            self.arg("local.tee ", 7 + part);
            self.arg("i32.const ", capacity);
            self.op("i32.gt_u\nif\ncall 4\nreturn\nend");
        }
        self.op("local.get 1");
        self.arg("i32.const ", key);
        self.op("local.get 7\ncall 15");
        self.arg("i32.const ", value);
        self.op("local.get 8\ncall 15\ncall 10\ndrop\nend");
        self.op("local.get 4\ni32.const 1\ni32.add\nlocal.set 3\nbr 0\nend\nend\nlocal.get 1");
        Ok(())
    }
}
