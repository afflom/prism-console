// Compile a small deterministic transducer from named states. Each input
// byte produces at most one output byte. Non-ASCII bytes share the default
// transition and are never changed by ASCII case conversion.
impl Compiler {
    unsafe fn filter_table(&self,spec:i32)->R<i32> {
        if g(self.function,"layouts")==0 || !eq(g(self.function,"kinds"),"s") || !eq(g(spec,"field"),"source") {
            return Err("INVALID_SPAN_FILTER");
        }
        let states=list(spec,"states")?;
        let n=val_len(states);
        if !(1..=16).contains(&n){return Err("INVALID_SPAN_STATES");}
        let mut table=[0u8;2048];
        for i in 0..n {
            let row=json_at(states,i);
            let paths=list(row,"rules")?;
            if !safe_key(g(row,"name")) || val_len(paths)>24 {return Err("INVALID_SPAN_ROW");}
            for j in 0..=val_len(paths) {
                let edge=if j==0 {g(row,"otherwise")}else{json_at(paths,j-1)};
                let mut dest=None;
                for k in 0..n {
                    if val_eq(g(edge,"next"),g(json_at(states,k),"name"))!=0 {
                        if dest.is_some(){return Err("DUPLICATE_SPAN_STATE");}
                        dest=Some(k);
                    }
                }
                let mode=match utf8(g(edge,"emit"))? {
                    b"skip"=>0,b"copy"=>1,b"lower"=>2,b"space"=>3,b"equals"=>4,
                    _=>return Err("INVALID_SPAN_OUTPUT")
                };
                let cell=(dest.ok_or("UNKNOWN_SPAN_STATE")?*8+mode) as u8;
                if j==0 {table[i*128..i*128+128].fill(cell);}
                else {
                    for &b in utf8(g(edge,"chars"))? {
                        if b>=127 {return Err("INVALID_ASCII_CLASS");}
                        table[i*128+b as usize]=cell;
                    }
                }
            }
        }
        Ok(mem_to_str(table.as_ptr(),n*128))
    }
}
