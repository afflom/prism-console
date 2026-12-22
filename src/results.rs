// The calling convention is in the sealed runtime. A model supplies value
// expressions, validation order, fault text and the record to construct.
// Result errors use a static (pointer,length) pair. A borrowed UTF-8 slice
// uses an additional discriminant. No model expression supplies a pointer.
impl Compiler {
    #[inline(always)]
    unsafe fn result_error(&mut self, action:i32, message:i32) -> R<()> {
        if !safe_key(message) || val_len(message)>96 {return Err("INVALID_RESULT_ERROR");}
        if eq(action,"insert"){
            self.span(message)?;
            self.op("drop\nreturn");
            return Ok(());
        }
        let text=eq(action,"textResult");
        let size=self.temp();
        if text {self.op("local.get 0\ni32.const 1\ni32.store");}
        self.op("local.get 0");
        self.span(message)?;
        self.arg("local.set ",size);
        self.arg("i32.store offset=",if text{4}else{0});
        self.op("local.get 0");
        self.arg("local.get ",size);
        self.arg("i32.store offset=",if text{8}else{4});
        self.op("return");
        Ok(())
    }
    #[inline(always)]
    unsafe fn typed_result(&mut self, action:i32, output:i32) -> R<()> {
        if g(output,"bindings")!=0 {
            let bindings=list(output,"bindings")?;
            if g(self.function,"layouts")==0 || val_len(bindings)>32 {return Err("INVALID_BINDINGS");}
            for i in 0..val_len(bindings) {
                let pair=json_at(bindings,i);
                if json_type(pair)!=4 || val_len(pair)!=2 {return Err("INVALID_BINDINGS");}
                let index=self.temp();
                self.expression(json_at(pair,1),1)?;
                self.arg("local.set ",index);
                self.bind_local(json_at(pair,0),index,b'v')?;
            }
        }
        let checks=list(output,"checks")?;
        let max_checks=if eq(g(self.function,"service"),"compiler.viewParts") || eq(g(self.function,"service"),"compiler.interactions") || eq(g(self.function,"service"),"compiler.editDecision") || eq(g(self.function,"service"),"compiler.spanRule"){32}else{8};
        if !(1..=max_checks).contains(&val_len(checks)){return Err("INVALID_RESULT_CHECKS");}
        for i in 0..val_len(checks){
            let check=json_at(checks,i);
            self.expression(g(check,"unless"),0)?;
            self.op("call 12\ni32.eqz\nif");
            self.result_error(action,g(check,"error"))?;
            self.op("end");
        }
        if eq(action,"textResult"){
            let base=num(g(self.function,"buffer"))? as usize;
            let capacity=num(g(self.function,"capacity"))? as usize;
            if !matches!(capacity,1048576|8388608) || base<2097152 || base+capacity>self.address {
                return Err("INVALID_COMPILER_BUFFER");
            }
            let size=self.temp();
            self.expression(g(output,"text"),0)?;
            self.arg("i32.const ",base);
            self.arg("i32.const ",capacity);
            self.op("call 0");
            self.arg("local.tee ",size);
            self.arg("i32.const ",capacity);
            self.op("i32.ge_u\nif");
            self.result_error(action,g(output,"overflow"))?;
            self.op("end\nlocal.get 0");
            self.arg("i32.const ",base);
            self.op("i32.store offset=4\nlocal.get 0");
            self.arg("local.get ",size);
            self.op("i32.store offset=8");
        } else if eq(action,"result"){
            let number=g(output,"unsigned");
            self.op("local.get 0");
            if number!=0 { self.expression(number,0)?;self.op("call 12"); }
            else { self.expression(g(output,"value"),0)?; }
            self.op("i32.store offset=4");
        } else {
            self.op(if eq(action,"insert"){"local.get 0"}else{"local.get 1"});
            self.expression(g(output,"key"),0)?;
            self.expression(g(output,"value"),0)?;
            self.op("call 10\ndrop");
            if eq(action,"insert"){self.op("i32.const 0");return Ok(());}
        }
        self.op("local.get 0\ni32.const 0\ni32.store");
        Ok(())
    }
    // A range is consumed up to and including the decisive row. Returning
    // the next position matters when the caller continues the same scan.
    #[inline(always)]
    unsafe fn search_result(&mut self, action:i32, output:i32) -> R<()> {
        let whole=eq(action,"lookup");
        let test=eq(action,"quantify");
        let every=g(output,"every")!=0;
        let cursor=if test{0}else{1};
        let rows=self.temp();
        let pos=self.temp();
        let stop=self.temp();
        let item=self.temp();
        let hit=self.temp();
        self.expression(g(output,"from"),0)?;
        self.arg("local.set ",rows);
        if whole {
            self.arg("local.get ",rows);
            self.op("call 1");
        } else {
            self.arg("local.get ",cursor);
            self.op("i32.load");
            self.arg("local.set ",pos);
            self.arg("local.get ",cursor);
            self.op("i32.load offset=4");
        }
        self.arg("local.set ",stop);
        self.bind_local(g(output,"as"),item,b'v')?;
        self.op("block\nloop");
        self.arg("local.get ",pos);
        self.arg("local.get ",stop);
        self.op("i32.ge_u\nbr_if 1");
        self.arg("local.get ",rows);
        self.arg("local.get ",pos);
        self.op("call 20");
        self.arg("local.set ",item);
        if !whole {
            self.arg("local.get ",cursor);
            self.arg("local.get ",pos);
            self.op("i32.const 1\ni32.add\ni32.store");
        }
        self.expression(g(output,if every{"every"}else if test{"some"}else{"where"}),0)?;
        self.op("call 12");
        if every {self.op("i32.eqz");}
        self.arg("local.tee ",hit);
        self.op("br_if 1");
        self.arg("local.get ",pos);
        self.op("i32.const 1\ni32.add");
        self.arg("local.set ",pos);
        self.op("br 0\nend\nend");
        if test {
            self.arg("local.get ",hit);
            if every {self.op("i32.eqz");}
        } else {
            self.op("local.get 0");
            self.arg("local.get ",hit);
            self.op("i32.store\nlocal.get 0");
            self.arg("local.get ",pos);
            self.op("i32.store offset=4");
        }
        Ok(())
    }
}
