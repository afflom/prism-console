// Compile a bounded sequence of word and suffix tests. The model supplies
// text and boundary constraints. Calls use the existing lexical relations.
impl Compiler {
    #[inline(always)]
    unsafe fn word_rules(&mut self, spec:i32) -> R<()> {
        let words=list(spec,"words")?;
        let start=self.temp();
        let end=self.temp();
        let next=self.temp();
        // The caller reserves the first 256 KiB of this region for the UTF-8 input.
        let cursor=self.limit+262144;
        self.op("local.get 0\nlocal.get 1");
        self.span(g(spec,"exact"))?;
        self.op("i32.const 0\ncall 73\nif\ni32.const 1\nreturn\nend\nblock");
        let gate=utf8(g(spec,"delimiters"))?;
        if gate.is_empty() || !gate.is_ascii() || val_len(words)==0 {return Err("INVALID_WORD_RULE");}
        for &byte in gate {
            self.op("local.get 0\nlocal.get 1");
            self.arg("i32.const ",byte as usize);
            self.op("call 109\nlocal.get 1\ni32.ne\nbr_if 0");
        }
        self.op("i32.const 0\nreturn\nend\nlocal.get 0\nlocal.get 1");
        self.span(g(spec,"contains"))?;
        self.arg("i32.const ",(json_to_i32(g(spec,"ignoreCaseInContains"))!=0) as usize);
        self.op("call 39\nif\ni32.const 1\nreturn\nend");
        self.arg("i32.const ",cursor);
        self.op("i32.const 0\ni32.store\nblock\nloop\nlocal.get 0\nlocal.get 1");
        self.arg("i32.const ",cursor);
        self.op("call 42");
        self.arg("local.tee ",start);
        self.op("i32.const -1\ni32.eq\nbr_if 1");
        self.arg("i32.const ",cursor);
        self.op("i32.load");
        self.arg("local.set ",end);
        for i in 0..val_len(words) {
            let row=json_at(words,i);
            let suffix=g(row,"after");
            let width=val_len(suffix);
            let charset=g(row,"nextWordOr");
            self.op("block");
            self.span(g(row,"tokens"))?;
            self.op("local.get 0");
            self.arg("local.get ",start);
            self.op("i32.add");
            self.arg("local.get ",end);
            self.arg("local.get ",start);
            self.op("i32.sub\ni32.const 0\ncall 43\ni32.eqz\nbr_if 0");
            if width>0 {
                self.op("local.get 1");
                self.arg("local.get ",end);
                self.op("i32.sub");
                self.arg("i32.const ",width);
                self.op("i32.lt_u\nbr_if 0\nlocal.get 0");
                self.arg("local.get ",end);
                self.op("i32.add");
                self.arg("i32.const ",width);
                self.span(suffix)?;
                self.op("i32.const 0\ncall 73\ni32.eqz\nbr_if 0");
            }
            if json_to_i32(g(row,"boundary"))!=0 || charset!=0 {
                self.arg("local.get ",end);
                self.arg("i32.const ",width);
                self.op("i32.add");
                self.arg("local.tee ",next);
                self.op("local.get 1\ni32.eq");
                self.op(if charset==0 {"if\ni32.const 1\nreturn\nend"} else {"br_if 0"});
                self.op("local.get 0");
                self.arg("local.get ",next);
                self.op("i32.add\ni32.load8_u");
                self.arg("local.tee ",next);
                self.op("call 118");
                if charset!=0 {
                    for &byte in utf8(charset)? {
                        self.arg("local.get ",next);
                        self.arg("i32.const ",byte as usize);
                        self.op("i32.eq\ni32.or");
                    }
                    self.op("i32.eqz");
                }
                self.op("br_if 0");
            }
            self.op("i32.const 1\nreturn\nend");
        }
        self.op("br 0\nend\nend\ni32.const 0");
        Ok(())
    }
}
