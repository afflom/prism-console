// Rust establishes the first seed. compiler.rangeLayout replaces this body.
#[inline(never)]
unsafe fn range_layout(name:i32,rule:i32,bits:i32,suffix:i32)->R<i32>{
    let out=json_new_obj();let rows=json_new_arr();put(out,"segments",rows);
    let fields=json_new_obj();
    macro_rules! segment { ($p:expr,$v:expr)=>{{
        let pair=json_new_arr();json_push(pair,json_from_i32($p as i32));json_push(pair,$v);json_push(rows,pair);
    }} }
    if eq(name,"pageLimit"){segment!(24700,g(rule,"name"));return Ok(out);}
    if eq(name,"operator"){
       int(fields,"width",val_len(g(rule,"literal")));
       segment!(0,g(rule,"literal"));
    }else if eq(name,"markupField"){
        for key in ["stops","nameStops"] {
            let values=json_new_arr();
            for byte in utf8(g(rule,key))? {json_push(values,json_from_i32(*byte as i32));}
            put(fields,key,values);
        }
    }else if eq(name,"privateAuthority"){
        let prefix=g(rule,"prefix");
        segment!(4224,prefix);
        int(fields,"width",val_len(prefix));
        int(fields,"mask",class_mask(bits,g(rule,"characters"))? as usize);
        let allowed=list(rule,"public")?;let lens=json_new_arr();
        for j in 0..val_len(allowed){
            let text=json_at(allowed,j);
            json_push(lens,json_from_i32(val_len(text) as i32));
            segment!((4256+j*64),text);
        }
        put(fields,"lengths",lens);
    }else if eq(name,"operatorPath") || eq(name,"resourcePath"){
        let op=eq(name,"operatorPath");
        let base:usize=if op{11000}else{10000};
        let words=list(rule,if op{"authorities"}else{"categories"})?;
        let mut names=s("|");
        for j in 0..val_len(words){names=str_concat(str_concat(names,json_at(words,j)),s("|"));}
        segment!(base,g(rule,"scheme"));segment!((base+8),names);
        int(fields,"width",val_len(names));put(fields,"capacity",g(rule,"capacity"));
        if op{
            segment!(11960,g(rule,"optional"));
            int(fields,"mask",class_mask(bits,g(rule,"characters"))? as usize);
            int(fields,"suffix",6+val_len(suffix));
        }
    }else{return Ok(out);}
    put(out,"parameters",fields);
    Ok(out)
}
// Bootstrap only. Resolve byte values and class masks before expression printing.
#[inline(never)]
unsafe fn range_fields(name:i32,rule:i32,bits:i32)->R<i32>{
    let out=json_new_obj();
    if eq(name,"readToken") || eq(name,"nextToken") || eq(name,"componentName"){
        let names=g(rule,if eq(name,"componentName"){"remaining"}else{"characters"});
        int(out,"mask",class_mask(bits,names)? as usize);
        return Ok(out)
    }
    let keys:&[&str]=if eq(name,"containsAlternative") || eq(name,"matchesAlternative") || eq(name,"dottedOctets"){&["delimiter"]}
        else if eq(name,"skipTrivia"){&["separator","comment","through"]}
        else if eq(name,"skipArguments"){&["open","close","quote","escape"]}
        else if eq(name,"releaseVersion"){put(out,"maxDigits",g(rule,"maxDigits"));&["prefix","delimiter"]}
        else{return Ok(rule)};
    for key in keys {int(out,key,span_character(g(rule,key))? as usize);}
    Ok(out)
}
// Seed only. The resident range projection replaces the complete routine.
#[inline(never)]
unsafe fn range_plan(f:i32,rule:i32,symbols:i32,base:i32)->R<i32>{
        let name=g(f,"name");
        let scratch=num(base)? as usize;
        let out=json_new_obj();
        let code=json_new_arr();
        let op=|text:&str|span_line(code,text);
        macro_rules! arg {($prefix:expr,$index:expr)=>{span_operand(code,$prefix,$index)}}
        macro_rules! call {($key:expr)=>{arg!("call ",num(g(symbols,$key))? as usize)}}
        let mut locals=0;
        if eq(name,"digestHex") || eq(name,"digestBytes") || eq(name,"digestBlock") {
            include!("digest.rs");
        } else if eq(name,"portableModule") {
            locals=portable_scan(code,rule,scratch)?;
        } else if str_starts_with(name,s("emit"))!=0 || eq(name,"expectInteger") {
            include!("writer.rs");
        } else if eq(name,"asciiSpan") {
            locals=1;
            op("block\nloop\nlocal.get 2\nlocal.get 1\ni32.ge_u\nbr_if 1");
            op("local.get 0\nlocal.get 2\ni32.add\ni32.load8_u\ni32.const 127\ni32.gt_u\nif\ni32.const 0\nreturn\nend");
            op("local.get 2\ni32.const 1\ni32.add\nlocal.set 2\nbr 0\nend\nend\ni32.const 1");
        } else if eq(name,"byteDifference") {
            locals=2;
            op("block\nloop\nlocal.get 3\nlocal.get 2\ni32.ge_u\nbr_if 1");
            for i in 0..2 {
                arg!("local.get ",i);
                op("local.get 3\ni32.add\ni32.load8_u");
            }
            op("i32.sub\nlocal.tee 4\nif\nlocal.get 4\nreturn\nend");
            op("local.get 3\ni32.const 1\ni32.add\nlocal.set 3\nbr 0\nend\nend\ni32.const 0");
        } else if eq(name,"joinRange") {
            locals=1;
            op("local.get 1\nlocal.get 2\ni32.gt_u\nlocal.get 2\nlocal.get 0\ncall 1\ni32.gt_u\ni32.or\nif\nunreachable\nend");
            op("local.get 2\nlocal.get 1\ni32.sub\nlocal.tee 3\ni32.eqz\nif\ni32.const 0\ni32.const 0\ncall 15\nreturn\nend");
            op("local.get 3\ni32.const 1\ni32.eq\nif\nlocal.get 0\nlocal.get 1\ncall 20\nreturn\nend");
            op("local.get 0\nlocal.get 1\nlocal.get 1\nlocal.get 3\ni32.const 1\ni32.shr_u\ni32.add\nlocal.tee 3");
            call!("joinRange");
            op("local.get 0\nlocal.get 3\nlocal.get 2");
            call!("joinRange");
            op("call 3");
        } else if eq(name,"equalAscii") {
            op("local.get 0\nlocal.get 1\nlocal.get 2\nlocal.get 3\ni32.const 1");
            call!("equal");
        } else if eq(name,"boundedText") {
            locals=1;
            op("local.get 1\nif\nlocal.get 1\nlocal.get 2\nlocal.get 3\ncall 0\nlocal.set 4\nlocal.get 4\ni32.const 0\nlocal.get 4\ni32.const 0\ni32.gt_s\nselect\nlocal.set 4\nelse\ni32.const 1\nlocal.set 2\nend\nlocal.get 0\nlocal.get 2\ni32.store\nlocal.get 0\nlocal.get 4\nlocal.get 3\nlocal.get 4\nlocal.get 3\ni32.lt_u\nselect\ni32.store offset=4");
        } else if eq(name,"boundedBytes") {
            let capacity=num(g(rule,"capacity"))? as usize;
            op("local.get 0\ni32.const 166992");
            arg!("i32.const ",capacity);
            op("call 9\nlocal.set 0\nlocal.get 0\ni32.const 0\nlocal.get 0\ni32.const 0\ni32.gt_s\nselect\nlocal.set 0\nlocal.get 0");
            arg!("i32.const ",capacity);
            op("local.get 0");
            arg!("i32.const ",capacity);
            op("i32.lt_u\nselect");
        } else if eq(name,"difference") {
            locals=2;
            op("block\nloop\nlocal.get 3\nlocal.get 2\ni32.ge_u\nbr_if 1\nlocal.get 0\nlocal.get 3\ni32.add\ni32.load8_u\nlocal.get 1\nlocal.get 3\ni32.add\ni32.load8_u\ni32.sub\nlocal.tee 4\nbr_if 1\nlocal.get 3\ni32.const 1\ni32.add\nlocal.set 3\nbr 0\nend\nend\nlocal.get 4");
        } else if eq(name,"searchBytes") || eq(name,"searchText") {
            let folded=eq(name,"searchText");
            locals=if folded {2}else{3};
            op("local.get 0\ni32.const 0\ni32.store\nlocal.get 0\ni32.const 0\ni32.store offset=4\nlocal.get 4\ni32.eqz\nif");
            if folded {op("local.get 0\ni32.const 1\ni32.store");}
            op("return\nend\nlocal.get 4\nlocal.get 2\ni32.gt_u\nif\nreturn\nend\nlocal.get 2\nlocal.get 4\ni32.sub\nlocal.set 7\nloop\nlocal.get 1\nlocal.get 6\ni32.add");
            if folded {
                op("local.get 4\nlocal.get 3\nlocal.get 4\nlocal.get 5");
                call!("equal");
            } else {
                op("local.get 3\nlocal.get 4");
                call!("difference");
                op("i32.eqz");
            }
            op("if\nlocal.get 0\ni32.const 1\ni32.store\nlocal.get 0\nlocal.get 6\ni32.store offset=4\nreturn\nend\nlocal.get 6\ni32.const 1\ni32.add\nlocal.tee 6\nlocal.get 7\ni32.le_u\nbr_if 0\nend\nlocal.get 0\nlocal.get 7\ni32.store offset=4");
        } else if eq(name,"tail") {
            op("local.get 1\nlocal.get 2\ni32.ge_u\nif\ni32.const 0\nreturn\nend\nloop\nlocal.get 0\nlocal.get 1\ni32.add\ni32.load8_u");
            call!("class");
            op("local.get 3\ni32.and\ni32.eqz\nif\ni32.const 0\nreturn\nend\nlocal.get 1\ni32.const 1\ni32.add\nlocal.tee 1\nlocal.get 2\ni32.lt_u\nbr_if 0\nend\ni32.const 1");
        } else if eq(name,"equal") {
            locals = 2;
            op("local.get 1\nlocal.get 3\ni32.ne\nif\ni32.const 0\nreturn\nend\nblock\nloop\nlocal.get 1\ni32.eqz\nbr_if 1\nlocal.get 0\ni32.load8_u\nlocal.set 5\nlocal.get 2\ni32.load8_u\nlocal.set 6\nlocal.get 4\nif\nlocal.get 5");
            call!("fold");
            op("local.set 5\nlocal.get 6");
            call!("fold");
            op("local.set 6\nend\nlocal.get 5\nlocal.get 6\ni32.ne\nif\ni32.const 0\nreturn\nend\nlocal.get 0\ni32.const 1\ni32.add\nlocal.set 0\nlocal.get 2\ni32.const 1\ni32.add\nlocal.set 2\nlocal.get 1\ni32.const 1\ni32.sub\nlocal.set 1\nbr 0\nend\nend\ni32.const 1");
        } else if eq(name,"locate") {
            locals = 1;
            op("block\nloop\nlocal.get 3\nlocal.get 1\ni32.ge_u\nbr_if 1\nlocal.get 0\nlocal.get 3\ni32.add\ni32.load8_u\nlocal.get 2\ni32.const 255\ni32.and\ni32.eq\nbr_if 1\nlocal.get 3\ni32.const 1\ni32.add\nlocal.set 3\nbr 0\nend\nend\nlocal.get 3");
        } else if eq(name,"skip") {
            locals = 1;
            op("local.get 2\ni32.load\nlocal.set 3\nblock\nloop\nlocal.get 3\nlocal.get 1\ni32.ge_u\nbr_if 1\nlocal.get 0\nlocal.get 3\ni32.add\ni32.load8_u");
            call!("whitespace");
            op("i32.eqz\nbr_if 1\nlocal.get 2\nlocal.get 3\ni32.const 1\ni32.add\nlocal.tee 3\ni32.store\nbr 0\nend\nend");
        } else if eq(name,"prefix") {
            op("local.get 1\nlocal.get 3\ni32.lt_u\nif\ni32.const 0\nreturn\nend\nlocal.get 0\nlocal.get 3\nlocal.get 2\nlocal.get 3\ni32.const 0");
            call!("equal");
        } else if eq(name,"copy") {
            locals = 1;
            op("block\nloop\nlocal.get 3\nlocal.get 2\ni32.ge_u\nbr_if 1\nlocal.get 0\nlocal.get 3\ni32.add\nlocal.get 1\nlocal.get 3\ni32.add\ni32.load8_u\ni32.store8\nlocal.get 3\ni32.const 1\ni32.add\nlocal.set 3\nbr 0\nend\nend");
        } else if eq(name,"caseFold") {
            locals = 3;
            let capacity = num(g(rule, "maxBytes"))? as usize;
            op("local.get 0\ni32.eqz\nlocal.get 0\ncall 1\ni32.eqz\ni32.or\nif\ni32.const 0\ni32.const 0\ncall 15\nreturn\nend");
            arg!("i32.const ", scratch + 128);
            op("local.set 1\nlocal.get 0\nlocal.get 1");
            arg!("i32.const ", capacity);
            op("call 0\nlocal.set 2\nblock\nloop\nlocal.get 3\nlocal.get 2\ni32.ge_u\nbr_if 1\nlocal.get 1\nlocal.get 3\ni32.add\nlocal.get 1\nlocal.get 3\ni32.add\ni32.load8_u");
            call!("fold");
            op("i32.store8\nlocal.get 3\ni32.const 1\ni32.add\nlocal.set 3\nbr 0\nend\nend\nlocal.get 1\nlocal.get 2\ncall 15");
        } else if eq(name,"digestToken") {
            locals=2;
            let buf=scratch+23000;
            op("local.get 0");arg!("i32.const ",buf);
            op("i32.const 65\ncall 0\ni32.const 64\ni32.ne\nif\ni32.const 0\nreturn\nend");
            arg!("i32.const ",buf);
            op("i32.const 64\ncall 242\ni32.eqz\nif\ni32.const 0\nreturn\nend");
            op("loop\nlocal.get 1");
            for j in 0..2 {
                op("local.get 1\ni32.const 1\ni32.shl");arg!("i32.load8_u offset=",buf+j);
                op("local.tee 2\nlocal.get 2\ni32.const 58\ni32.lt_u\nif\ni32.const 48\nlocal.set 2\nelse\ni32.const 87\nlocal.set 2\nend\nlocal.get 2\ni32.sub");
                if j==0 { op("i32.const 4\ni32.shl"); }
            }
            op("i32.or");arg!("i32.store8 offset=",buf+128);
            op("local.get 1\ni32.const 1\ni32.add\nlocal.tee 1\ni32.const 32\ni32.lt_u\nbr_if 0\nend");
            arg!("i32.const ",buf+128);op("i32.const 32\ncall 21\ni32.const 1\ncall 22");
        } else if eq(name,"checksum") {
            locals=3;
            op("i32.const -1\nlocal.set 2\nblock\nloop\nlocal.get 3\nlocal.get 1\ni32.ge_u\nbr_if 1");
            op("local.get 2\nlocal.get 0\nlocal.get 3\ni32.add\ni32.load8_u\ni32.xor\nlocal.set 2\ni32.const 8\nlocal.set 4");
            op("loop\ni32.const -306674912\ni32.const 0\nlocal.get 2\ni32.const 1\ni32.and\nselect\nlocal.get 2\ni32.const 1\ni32.shr_u\ni32.xor\nlocal.set 2");
            op("local.get 4\ni32.const 1\ni32.sub\nlocal.tee 4\nbr_if 0\nend\nlocal.get 3\ni32.const 1\ni32.add\nlocal.set 3\nbr 0\nend\nend\nlocal.get 2\ni32.const -1\ni32.xor");
        } else if eq(name,"writeDecimal") {
            locals=2;
            op("loop\nlocal.get 4\nlocal.get 0\ni32.const 10\ni32.rem_u\ni32.const 48\ni32.add");
            arg!("i32.store8 offset=",scratch+14000);
            op("local.get 4\ni32.const 1\ni32.add\nlocal.set 4\nlocal.get 0\ni32.const 10\ni32.div_u\nlocal.tee 0\nbr_if 0\nend");
            op("local.get 3\ni32.load\nlocal.tee 5\nlocal.get 2\ni32.gt_u\nlocal.get 2\nlocal.get 5\ni32.sub\nlocal.get 4\ni32.lt_u\ni32.or\nif\nunreachable\nend");
            op("loop\nlocal.get 1\nlocal.get 5\ni32.add\nlocal.get 4\ni32.const 1\ni32.sub\nlocal.tee 4");
            arg!("i32.load8_u offset=",scratch+14000);
            op("i32.store8\nlocal.get 5\ni32.const 1\ni32.add\nlocal.set 5\nlocal.get 4\nbr_if 0\nend\nlocal.get 3\nlocal.get 5\ni32.store");
        } else if eq(name,"hexEncode") {
            let limit=num(g(rule,"maxBytes"))? as usize;
            locals=3;
            op("local.get 1");
            arg!("i32.const ",limit);
            op("i32.gt_u\nif\ni32.const 0\nreturn\nend\nblock\nloop\nlocal.get 2\nlocal.get 1\ni32.ge_u\nbr_if 1");
            op("local.get 0\nlocal.get 2\ni32.add\ni32.load8_u\nlocal.set 3");
            for j in 0..2 {
                op("local.get 2\ni32.const 2\ni32.mul\nlocal.get 3");
                op(if j==0 {"i32.const 4\ni32.shr_u"}else{"i32.const 15\ni32.and"});
                op("local.tee 4\ni32.const 48\ni32.const 87\nlocal.get 4\ni32.const 10\ni32.lt_u\nselect\ni32.add");
                arg!("i32.store8 offset=",scratch+14100+j);
            }
            op("local.get 2\ni32.const 1\ni32.add\nlocal.set 2\nbr 0\nend\nend");
            arg!("i32.const ",scratch+14100);
            op("local.get 1\ni32.const 2\ni32.mul\ncall 15");
        } else if eq(name,"formDecode") {
            let escape=span_character(g(rule,"escape"))? as usize;
            let space=span_character(g(rule,"space"))? as usize;
            if escape!=37||space!=43{return Err("INVALID_FORM_ALPHABET");}
            locals=5;
            op("block\nloop\nlocal.get 4\nlocal.get 1\ni32.ge_u\nlocal.get 5\nlocal.get 3\ni32.ge_u\ni32.or\nbr_if 1");
            op("local.get 0\nlocal.get 4\ni32.add\ni32.load8_u\nlocal.tee 6");
            arg!("i32.const ",space);
            op("i32.eq\nif\ni32.const 32\nlocal.set 6\nend\nblock\nlocal.get 6");
            arg!("i32.const ",escape);
            op("i32.ne\nbr_if 0\nlocal.get 1\nlocal.get 4\ni32.sub\ni32.const 3\ni32.lt_u\nbr_if 0");
            for j in 1..=2{
                op("local.get 0\nlocal.get 4\ni32.add");
                arg!("i32.load8_u offset=",j);
                op("local.tee 7\ni32.const 48\ni32.sub\ni32.const 10\ni32.lt_u\nif\nlocal.get 7\ni32.const 48\ni32.sub\nlocal.set 7\nelse");
                op("local.get 7\ni32.const 32\ni32.or\ni32.const 97\ni32.sub\nlocal.tee 7\ni32.const 6\ni32.ge_u\nbr_if 1\nlocal.get 7\ni32.const 10\ni32.add\nlocal.set 7\nend");
                if j==1 {op("local.get 7\ni32.const 4\ni32.shl\nlocal.set 8");}
            }
            op("local.get 8\nlocal.get 7\ni32.or\nlocal.set 6\nlocal.get 4\ni32.const 2\ni32.add\nlocal.set 4\nend");
            op("local.get 2\nlocal.get 5\ni32.add\nlocal.get 6\ni32.store8\nlocal.get 4\ni32.const 1\ni32.add\nlocal.set 4\nlocal.get 5\ni32.const 1\ni32.add\nlocal.set 5\nbr 0\nend\nend\nlocal.get 5");
        } else if eq(name,"findAscii") {
            op("local.get 4\ni32.eqz\nif\nlocal.get 0\ni64.const 0\ni64.store align=1\nreturn\nend\nlocal.get 0\nlocal.get 1\nlocal.get 2\nlocal.get 3\nlocal.get 4\ni32.const 1");
            call!("searchText");
        } else if eq(name,"textSuffix") {
            let cap=num(g(rule,"capacity"))? as usize;
            locals=1;
            op("local.get 0\ni32.eqz\nif\ni32.const 0\nreturn\nend\nlocal.get 0");
            arg!("i32.const ",scratch+9000);
            arg!("i32.const ",cap);
            op("call 0\nlocal.tee 3");
            arg!("i32.const ",cap);
            op("i32.gt_u\nif");
            arg!("i32.const ",cap);
            op("local.set 3\nend\nlocal.get 3\nlocal.get 2\ni32.lt_u\nif\ni32.const 0\nreturn\nend");
            arg!("i32.const ",scratch+9000);
            op("local.get 3\nlocal.get 2\ni32.sub\ni32.add\nlocal.get 2\nlocal.get 1\nlocal.get 2\ni32.const 0");
            call!("equal");
        } else if eq(name,"unsignedCounter") {
            let cap=num(g(rule,"capacity"))? as usize;
            locals=4;
            op("local.get 0\ni32.eqz\nif\ni64.const 0\nreturn\nend\nlocal.get 0\ni32.const 0\ncall 7\ni32.const 1265552");
            arg!("i32.const ",cap);
            op("call 0\nlocal.tee 1");
            arg!("i32.const ",cap);
            op("i32.gt_u\nif");
            arg!("i32.const ",cap);
            op("local.set 1\nend\nblock\nloop\nlocal.get 2\nlocal.get 1\ni32.ge_u\nbr_if 1\nlocal.get 2\ni32.load8_u offset=1265552\ni32.const 48\ni32.sub\nlocal.tee 3\ni32.const 10\ni32.lt_u\nif\nlocal.get 4\ni64.const 1844674407370955161\ni64.gt_u\nlocal.get 4\ni64.const 1844674407370955161\ni64.eq\nlocal.get 3\ni32.const 5\ni32.gt_u\ni32.and\ni32.or\nif\ni64.const -1\nreturn\nend\nlocal.get 4\ni64.const 10\ni64.mul\nlocal.get 3\ni64.extend_i32_u\ni64.add\nlocal.set 4\nend\nlocal.get 2\ni32.const 1\ni32.add\nlocal.set 2\nbr 0\nend\nend\nlocal.get 4");
        } else if eq(name,"replaceText") {
            let cap=num(g(rule,"capacity"))? as usize;
            locals=4;
            op("local.get 0\ni32.const 1265552");
            arg!("i32.const ",cap);
            op("call 0\nlocal.tee 5");
            arg!("i32.const ",cap);
            op("i32.gt_u\nif");
            arg!("i32.const ",cap);
            op("local.set 5\nend\nblock\nloop\nlocal.get 6\nlocal.get 5\ni32.ge_u\nbr_if 1\nlocal.get 7");
            arg!("i32.const ",cap);
            op("i32.ge_u\nbr_if 1\nlocal.get 2\ni32.eqz\ni32.eqz\nlocal.get 2\nlocal.get 5\nlocal.get 6\ni32.sub\ni32.le_u\ni32.and\nif\nlocal.get 6\ni32.const 1265552\ni32.add\nlocal.get 1\nlocal.get 2");
            call!("difference");
            op("i32.eqz\nif");
            arg!("i32.const ",cap);
            op("local.get 7\ni32.sub\nlocal.tee 8\nlocal.get 4\ni32.gt_u\nif\nlocal.get 4\nlocal.set 8\nend\nlocal.get 7\ni32.const 1363856\ni32.add\nlocal.get 3\nlocal.get 8\nmemory.copy\nlocal.get 7\nlocal.get 8\ni32.add\nlocal.set 7\nlocal.get 6\nlocal.get 2\ni32.add\nlocal.set 6\nbr 2\nend\nend\nlocal.get 7\nlocal.get 6\ni32.load8_u offset=1265552\ni32.store8 offset=1363856\nlocal.get 6\ni32.const 1\ni32.add\nlocal.set 6\nlocal.get 7\ni32.const 1\ni32.add\nlocal.set 7\nbr 0\nend\nend\ni32.const 1363856\nlocal.get 7\ncall 15");
        } else if eq(name,"patchAdvance") {
            locals=1;
            op("global.get 0\ni32.const 32\ni32.sub\nlocal.tee 2\nglobal.set 0\nlocal.get 2\nlocal.get 0");
            call!("releaseVersion");
            op("local.get 2\ni32.const 16\ni32.add\nlocal.get 1");
            call!("releaseVersion");
            op("local.get 2\ni32.load\ni32.const 0\ni32.ge_s\nlocal.get 2\ni32.load\nlocal.get 2\ni32.load offset=16\ni32.eq\ni32.and\nlocal.get 2\ni32.load offset=4\nlocal.get 2\ni32.load offset=20\ni32.eq\ni32.and\nlocal.get 2\ni32.load offset=24\nlocal.get 2\ni32.load offset=8\ni32.gt_s\ni32.and\nlocal.get 2\ni32.const 32\ni32.add\nglobal.set 0");
        } else if eq(name,"ordinal") {
            let cap=num(g(rule,"readLimit"))? as usize;
            locals=5;
            op("local.get 0\ni32.eqz\nif\ni32.const 0\nreturn\nend\nlocal.get 0\ncall 13\ni32.const 3\ni32.ne\nif\nlocal.get 0\ni32.const 0\ncall 7\nlocal.set 0\nend\nlocal.get 0\ni32.const 84560");
            arg!("i32.const ",cap);
            op("call 0\nlocal.set 2\nlocal.get 2");
            arg!("i32.const ",cap);
            op("i32.gt_s\nif");
            arg!("i32.const ",cap);
            op("local.set 2\nend\nblock\nloop\nlocal.get 3\nlocal.get 2\ni32.ge_s\nbr_if 1\nlocal.get 3\ni32.load8_u offset=84560\nlocal.set 4\nlocal.get 3\ni32.const 1\ni32.add\nlocal.set 3\nlocal.get 4\ni32.const 48\ni32.sub\ni32.const 10\ni32.ge_u\nbr_if 0\ni32.const 1\nlocal.set 6\nlocal.get 5\ni32.eqz\nlocal.get 4\ni32.const 48\ni32.eq\ni32.and\nbr_if 0\nlocal.get 1\nlocal.get 5\ni32.add\nlocal.get 4\ni32.store8\nlocal.get 5\ni32.const 1\ni32.add\nlocal.tee 5\ni32.const 32\ni32.lt_u\nbr_if 0\nend\nend\nlocal.get 5\ni32.eqz\nlocal.get 6\ni32.and\nif\nlocal.get 1\ni32.const 48\ni32.store8\ni32.const 1\nreturn\nend\nlocal.get 5");
        } else if eq(name,"compareOrdinal") {
            locals=4;
            op("global.get 0\ni32.const 64\ni32.sub\nlocal.tee 2\nglobal.set 0\nlocal.get 0\nlocal.get 2");
            call!("ordinal");
            op("local.set 3\nlocal.get 1\nlocal.get 2\ni32.const 32\ni32.add");
            call!("ordinal");
            op("local.set 4\nlocal.get 3\nlocal.get 4\ni32.sub\nlocal.tee 5\ni32.eqz\nif\nlocal.get 2\nlocal.get 2\ni32.const 32\ni32.add\nlocal.get 3");
            call!("difference");
            op("local.set 5\nend\nlocal.get 2\ni32.const 64\ni32.add\nglobal.set 0\nlocal.get 5\ni32.const 0\ni32.gt_s\nlocal.get 5\ni32.const 0\ni32.lt_s\ni32.sub");
        } else if eq(name,"readFrameLength") || eq(name,"readSectionLength") {
            let frame=eq(g(rule,"extent"),"frame");
            let limit=num(g(rule,"limit"))? as usize;
            // Locals 4..8 are the cursor, shift, accumulator, byte and success tag.
            locals=if frame {6}else{5};
            if frame {
                op("local.get 2\nlocal.set 3");
            }
            op("local.get 3\ni32.load\nlocal.set 4\nblock\nloop");
            if frame {
                op("local.get 4\nlocal.get 1\ni32.load\ni32.load\ni32.ge_u\nif\nlocal.get 0\ni32.const 1048678\ni32.store\nlocal.get 0\ni32.const 21\ni32.store offset=4\nreturn\nend\nlocal.get 4\nlocal.get 1\ni32.load offset=8\ni32.ge_u\nif\nlocal.get 4\nlocal.get 1\ni32.load offset=8\ni32.const 1048744");
                call!("boundsFailure");
                op("unreachable\nend\nlocal.get 1\ni32.load offset=4");
            } else {
                op("local.get 4\nlocal.get 2\ni32.ge_u\nbr_if 1\nlocal.get 1");
            }
            op("local.get 4\ni32.add\ni32.load8_u\nlocal.set 7\nlocal.get 3\nlocal.get 4\ni32.const 1\ni32.add\nlocal.tee 4\ni32.store\nlocal.get 6\nlocal.get 7\ni32.const 127\ni32.and\nlocal.get 5\ni32.shl\ni32.or\nlocal.set 6\nlocal.get 7\ni32.const 128\ni32.lt_u\nlocal.tee 8\nbr_if 1\nlocal.get 5\ni32.const 7\ni32.add\nlocal.tee 5");
            arg!("i32.const ",limit*7);
            op("i32.lt_u\nbr_if 0\nend\nend");
            if frame {
                op("local.get 8\ni32.eqz\nif\nlocal.get 0\ni32.const 1048760\ni32.store\nlocal.get 0\ni32.const 20\ni32.store offset=4\nreturn\nend\nlocal.get 0\ni32.const 0\ni32.store");
            } else {
                op("local.get 0\nlocal.get 8\ni32.store");
            }
            op("local.get 0\nlocal.get 6\ni32.store offset=4");
        } else if eq(name,"dottedOctets") {
            let sep=num(g(rule,"delimiter"))? as usize;
            if sep<33 || sep>126 || (48..=57).contains(&sep){return Err("INVALID_OCTET_SEPARATOR");}
            locals=5;
            op("local.get 0\ni32.const 0\ni32.store8\nblock\nloop\nlocal.get 2\ni32.eqz\nbr_if 1\nlocal.get 1\ni32.load8_u\nlocal.tee 6");
            arg!("i32.const ",sep);
            op("i32.eq\nif\nlocal.get 5\ni32.eqz\nlocal.get 3\ni32.const 3\ni32.ge_u\ni32.or\nif\nreturn\nend\nlocal.get 7\nlocal.get 4\nlocal.get 3\ni32.const 3\ni32.shl\ni32.shl\ni32.or\nlocal.set 7\nlocal.get 3\ni32.const 1\ni32.add\nlocal.set 3\ni32.const 0\nlocal.set 4\ni32.const 0\nlocal.set 5\nelse\nlocal.get 6\ni32.const 48\ni32.sub\nlocal.tee 6\ni32.const 10\ni32.ge_u\nif\nreturn\nend\nlocal.get 4\ni32.const 10\ni32.mul\nlocal.get 6\ni32.add\nlocal.tee 4\ni32.const 255\ni32.gt_u\nif\nreturn\nend\ni32.const 1\nlocal.set 5\nend\nlocal.get 1\ni32.const 1\ni32.add\nlocal.set 1\nlocal.get 2\ni32.const 1\ni32.sub\nlocal.set 2\nbr 0\nend\nend\nlocal.get 3\ni32.const 3\ni32.eq\nlocal.get 5\ni32.and\nif\nlocal.get 0\nlocal.get 7\nlocal.get 4\ni32.const 24\ni32.shl\ni32.or\ni32.store offset=1 align=1\nlocal.get 0\ni32.const 1\ni32.store8\nend");
        } else if eq(name,"containsAlternative") || eq(name,"matchesAlternative") {
            let search=eq(name,"containsAlternative");
            let base=if search {2}else{0};
            let separator=num(g(rule,"delimiter"))? as usize;
            locals=3;
            op("block\nloop\nlocal.get 5");
            arg!("local.get ",base+1);
            op("i32.ge_u\nbr_if 1");
            arg!("local.get ",base);
            op("local.get 5\ni32.add\nlocal.set 6\nlocal.get 6");
            arg!("local.get ",base+1);
            op("local.get 5\ni32.sub");
            arg!("i32.const ",separator);
            call!("locate");
            op("local.tee 7\nif");
            if search {
                op("global.get 0\ni32.const 16\ni32.sub\nlocal.get 0\nlocal.get 1\nlocal.get 6\nlocal.get 7\nlocal.get 4");
                call!("searchText");
                op("global.get 0\ni32.const 16\ni32.sub\ni32.load");
            }else{
                op("local.get 6\nlocal.get 7\nlocal.get 2\nlocal.get 3\nlocal.get 4");
                call!("equal");
            }
            op("if\ni32.const 1\nreturn\nend\nend\nlocal.get 5\nlocal.get 7\ni32.add\ni32.const 1\ni32.add\nlocal.set 5\nbr 0\nend\nend\ni32.const 0");
        } else if eq(name,"skipTrivia") {
            let separator=num(g(rule,"separator"))? as usize;
            let comment=num(g(rule,"comment"))? as usize;
            let through=num(g(rule,"through"))? as usize;
            if separator==comment||comment==through{return Err("AMBIGUOUS_TRIVIA");}
            locals=2;
            op("local.get 2\ni32.load\nlocal.set 3\nblock\nloop\nlocal.get 3\nlocal.get 1\ni32.ge_u\nbr_if 1\nlocal.get 0\nlocal.get 3\ni32.add\ni32.load8_u\nlocal.tee 4");
            arg!("i32.const ",comment);
            op("i32.eq\nif\nlocal.get 0\nlocal.get 3\ni32.add\nlocal.get 1\nlocal.get 3\ni32.sub");
            arg!("i32.const ",through);
            call!("locate");
            op("local.get 3\ni32.add\nlocal.tee 3\nlocal.get 1\ni32.ge_u\nbr_if 2\nelse\nlocal.get 4");
            call!("whitespace");
            op("local.get 4");
            arg!("i32.const ",separator);
            op("i32.eq\ni32.or\ni32.eqz\nbr_if 2\nend\nlocal.get 3\ni32.const 1\ni32.add\nlocal.set 3\nbr 0\nend\nend\nlocal.get 2\nlocal.get 3\ni32.store");
        } else if eq(name,"skipArguments") {
            locals=5;
            let (left,right,quote,escape)=(num(g(rule,"open"))? as usize,num(g(rule,"close"))? as usize,num(g(rule,"quote"))? as usize,num(g(rule,"escape"))? as usize);
            if left==right||left==quote||left==escape||right==quote||right==escape||quote==escape{return Err("AMBIGUOUS_GROUP");}
            op("local.get 2\ni32.load\nlocal.tee 3\nlocal.get 1\ni32.ge_u\nif\nreturn\nend\nlocal.get 0\nlocal.get 3\ni32.add\ni32.load8_u");
            arg!("i32.const ",left);
            op("i32.ne\nif\nreturn\nend\nblock\nloop\nlocal.get 3\nlocal.get 1\ni32.ge_u\nbr_if 1\nlocal.get 0\nlocal.get 3\ni32.add\ni32.load8_u\nlocal.set 7\nlocal.get 3\ni32.const 1\ni32.add\nlocal.set 3\nlocal.get 4\nif\nlocal.get 6\nif\ni32.const 0\nlocal.set 6\nelse\nlocal.get 7");
            arg!("i32.const ",escape);
            op("i32.eq\nlocal.set 6\nlocal.get 7");
            arg!("i32.const ",quote);
            op("i32.ne\nlocal.set 4\nend\nelse\nlocal.get 7");
            arg!("i32.const ",quote);
            op("i32.eq\nlocal.set 4\nlocal.get 5\nlocal.get 7");
            arg!("i32.const ",left);
            op("i32.eq\ni32.add\nlocal.get 7");
            arg!("i32.const ",right);
            op("i32.eq\ni32.sub\nlocal.tee 5\ni32.eqz\nbr_if 2\nend\nbr 0\nend\nend\nlocal.get 2\nlocal.get 3\ni32.store");
        } else if eq(name,"releaseVersion") {
            let max=num(g(rule,"maxDigits"))? as usize;
            let prefix=num(g(rule,"prefix"))? as usize;
            let delimiter=num(g(rule,"delimiter"))? as usize;
            if prefix==delimiter || (48..=57).contains(&prefix) || (48..=57).contains(&delimiter) {
                return Err("INVALID_VERSION_COMPONENT");
            }
            locals=7;
            op("global.get 0\ni32.const 32\ni32.sub\nlocal.tee 2\nglobal.set 0\nlocal.get 2\nlocal.get 1\ni32.const 84560\ni32.const 512");
            call!("boundedText");
            op("local.get 2\ni32.load offset=4\nlocal.set 3\nblock\nlocal.get 3\ni32.eqz\nbr_if 0\ni32.const 84560\ni32.load8_u");
            arg!("i32.const ",prefix);
            op("i32.eq\nlocal.set 4\nloop\nlocal.get 4\nlocal.set 6\ni32.const 0\nlocal.set 7\nblock\nloop\nlocal.get 4\nlocal.get 3\ni32.ge_u\nbr_if 1\nlocal.get 4\ni32.load8_u offset=84560\ni32.const 48\ni32.sub\nlocal.tee 8\ni32.const 10\ni32.ge_u\nbr_if 1\nlocal.get 4\nlocal.get 6\ni32.sub");
            arg!("i32.const ",max);
            op("i32.ge_u\nbr_if 3\nlocal.get 4\nlocal.get 6\ni32.ne\nlocal.get 7\ni32.eqz\ni32.and\nbr_if 3\nlocal.get 7\ni32.const 10\ni32.mul\nlocal.get 8\ni32.add\nlocal.set 7\nlocal.get 4\ni32.const 1\ni32.add\nlocal.set 4\nbr 0\nend\nend\nlocal.get 4\nlocal.get 6\ni32.eq\nbr_if 1\nlocal.get 0\nlocal.get 5\ni32.const 2\ni32.shl\ni32.add\nlocal.get 7\ni32.store\nlocal.get 5\ni32.const 2\ni32.eq\nif\nlocal.get 3\nlocal.get 4\ni32.ne\nbr_if 2\nlocal.get 2\ni32.const 32\ni32.add\nglobal.set 0\nreturn\nend\nlocal.get 4\nlocal.get 3\ni32.ge_u\nbr_if 1\nlocal.get 4\ni32.load8_u offset=84560");
            arg!("i32.const ",delimiter);
            op("i32.ne\nbr_if 1\nlocal.get 4\ni32.const 1\ni32.add\nlocal.set 4\nlocal.get 5\ni32.const 1\ni32.add\nlocal.set 5\nbr 0\nend\nend\nlocal.get 0\ni32.const 255\ni32.const 12\nmemory.fill\nlocal.get 2\ni32.const 32\ni32.add\nglobal.set 0");
        } else if eq(name,"nextToken") || eq(name,"readToken") {
            let next=eq(name,"nextToken");
            let mask=num(g(rule,"mask"))?;
            locals=2;
            macro_rules! token {()=>{{
                op("i32.load8_u");
                call!("class");
                arg!("i32.const ",mask as usize);
                op("i32.and");
            }}}
            op("local.get 2\ni32.load\nlocal.set 3");
            if next {
                op("block\nloop\nlocal.get 3\nlocal.get 1\ni32.ge_u\nbr_if 1\nlocal.get 0\nlocal.get 3\ni32.add");
                token!();
                op("if\nlocal.get 3\ni32.eqz\nbr_if 2\nlocal.get 0\nlocal.get 3\ni32.add\ni32.const 1\ni32.sub");
                token!();
                op("i32.eqz\nbr_if 2\nend\nlocal.get 3\ni32.const 1\ni32.add\nlocal.set 3\nbr 0\nend\nend");
            }
            op("local.get 3\nlocal.set 4\nblock\nloop\nlocal.get 4\nlocal.get 1\ni32.ge_u\nbr_if 1\nlocal.get 0\nlocal.get 4\ni32.add");
            token!();
            op("i32.eqz\nbr_if 1\nlocal.get 4\ni32.const 1\ni32.add\nlocal.set 4\nbr 0\nend\nend\nlocal.get 2\nlocal.get 4\ni32.store\nlocal.get 3\nlocal.get 4\ni32.eq\nif");
            op(if next {"i32.const -1\nreturn\nend\nlocal.get 3"} else {"i32.const 0\nreturn\nend\nlocal.get 0\nlocal.get 3\ni32.add\nlocal.get 4\nlocal.get 3\ni32.sub\ncall 15"});
        } else if eq(name,"componentName") {
            let mask=num(g(rule,"mask"))?;
            op("local.get 1\ni32.eqz\nif\ni32.const 0\nreturn\nend\nlocal.get 0\ni32.load8_u");
            call!("lowerOrDigit");
            op("i32.eqz\nif\ni32.const 0\nreturn\nend\nlocal.get 0\ni32.const 0\nlocal.get 1");
            arg!("i32.const ", mask as usize);
            call!("tail");
        } else if eq(name,"writeFrameLength") || eq(name,"writeConstant") || eq(name,"writeSection") {
            let section=eq(name,"writeSection");
            let signed=eq(g(rule,"encoding"),"sleb");
            let frame=eq(g(rule,"overflow"),"trap");
            let capacity=num(g(rule,"capacity"))? as usize;
            locals=if section {4}else if signed {5}else{6};
            if section {
                op("local.get 0\ni32.load\nlocal.tee 4");
                arg!("i32.const ",capacity);
                op("i32.lt_u\nif\nlocal.get 4\nlocal.get 1\ni32.store8 offset=1232784\nend\nlocal.get 4\ni32.const 1\ni32.add\nlocal.set 4\nlocal.get 3\nlocal.set 5");
            } else {
                op("local.get 1\ni32.load\nlocal.set 4");
                op(if frame {"local.get 0\nlocal.set 5"}else{"local.get 2\nlocal.set 5"});
            }
            op("loop\nlocal.get 5\ni32.const 7");
            op(if signed {"i32.shr_s"}else{"i32.shr_u"});
            op("local.set 6\nlocal.get 5\ni32.const 127\ni32.and\nlocal.set 7");
            if signed {
                op("local.get 6\nlocal.get 7\ni32.const 6\ni32.shr_u\ni32.const -1\ni32.mul\ni32.ne");
            } else {
                op("local.get 6");
            }
            op("if\nlocal.get 7\ni32.const 128\ni32.or\nlocal.set 7\nend\nlocal.get 4");
            arg!("i32.const ",capacity);
            op("i32.lt_u\nif");
            if signed {
                op("local.get 0\nlocal.get 4\ni32.add\nlocal.get 7\ni32.store8");
            } else if section {
                op("local.get 4\nlocal.get 7\ni32.store8 offset=1232784");
            } else {
                op("local.get 4\nlocal.get 7\ni32.store8 offset=1363856\nelse\nlocal.get 4");
                arg!("i32.const ",capacity);
                op("i32.const 1049180");
                call!("boundsFailure");
                op("unreachable");
            }
            op("end\nlocal.get 4\ni32.const 1\ni32.add\nlocal.set 4");
            if frame {op("local.get 1\nlocal.get 4\ni32.store");}
            op("local.get 6\nlocal.set 5\nlocal.get 7\ni32.const 128\ni32.and\nbr_if 0\nend");
            if signed {op("local.get 1\nlocal.get 4\ni32.store");}
            if section {
                op("local.get 4\nlocal.get 3\ni32.add\nlocal.tee 5");
                arg!("i32.const ",capacity);
                op("i32.le_u\nif\nlocal.get 5\nlocal.get 4\ni32.lt_u\nif\nlocal.get 4\nlocal.get 5");
                arg!("i32.const ",capacity);
                op("i32.const 1049884");
                call!("sliceFailure");
                op("unreachable\nend\nlocal.get 3\nif\nlocal.get 4\ni32.const 1232784\ni32.add\nlocal.get 2\nlocal.get 3\nmemory.copy\nend\nend\nlocal.get 0\nlocal.get 5\ni32.store");
            }
        } else if eq(name,"querySelection") {
            let cap=num(g(rule,"capacity"))? as usize;
            let (open,quote,escape)=(span_character(g(rule,"open"))? as usize,span_character(g(rule,"quote"))? as usize,span_character(g(rule,"escape"))? as usize);
            if open!=123 || quote!=34 || escape!=92 {return Err("INVALID_QUERY_SELECTION");}
            locals=5;
            // The top-level query and nested readers share one byte cursor.
            op("local.get 0\ncall 1\ni32.eqz\nif\ni32.const 0\nreturn\nend\nlocal.get 0\ni32.const 166992");
            arg!("i32.const ",cap);
            op("call 0\nlocal.tee 1");
            arg!("i32.const ",cap);
            op("i32.gt_u\nif\ni32.const -1\nreturn\nend");
            arg!("i32.const ",scratch+24000);
            op("local.tee 2\ni32.const 0\ni32.store\nloop");
            op("local.get 4\ni32.eqz\nif\ni32.const 166992\nlocal.get 1\nlocal.get 2");
            call!("skipTrivia");
            op("end\nlocal.get 2\ni32.load\nlocal.tee 3\nlocal.get 1\ni32.ge_u\nif\ni32.const -1\nreturn\nend");
            op("local.get 3\ni32.load8_u offset=166992\nlocal.set 5\nlocal.get 4\nif");
            op("local.get 5");
            arg!("i32.const ",escape);
            op("i32.eq\nif\nlocal.get 3\ni32.const 1\ni32.add\nlocal.set 3\nelse\nlocal.get 5");
            arg!("i32.const ",quote);
            op("i32.ne\nlocal.set 4\nend\nelse\nlocal.get 5");
            arg!("i32.const ",open);
            op("i32.eq\nif\ni32.const 166992\nlocal.get 1\nlocal.get 2\ni32.const 0");
            call!("selectionFields");
            op("local.tee 3\ncall 23\ncall 1\ni32.eqz\nif\ni32.const -1\nreturn\nend\ni32.const 166992\nlocal.get 1\nlocal.get 2");
            call!("skipTrivia");
            op("local.get 2\ni32.load\nlocal.get 1\ni32.ne\nif\ni32.const -1\nreturn\nend\nlocal.get 3\nreturn\nend\nlocal.get 5\ni32.const 40\ni32.eq\nif\ni32.const 166992\nlocal.get 1\nlocal.get 2");
            call!("skipArguments");
            op("br 2\nend\nlocal.get 5");
            arg!("i32.const ",quote);
            op("i32.eq\nlocal.set 4\nend\nlocal.get 2\nlocal.get 3\ni32.const 1\ni32.add\ni32.store\nbr 0\nend\ni32.const 0");
        } else if eq(name,"selectionFields") {
            let max=num(g(rule,"maxDepth"))? as usize;
            let (open,close,alias,fragment)=(span_character(g(rule,"open"))? as usize,span_character(g(rule,"close"))? as usize,span_character(g(rule,"alias"))? as usize,span_character(g(rule,"fragment"))? as usize);
            if open!=123 || close!=125 || alias!=58 || fragment!=46 {return Err("INVALID_SELECTION_FIELDS");}
            locals=7;
            let fail="if\ni32.const 0\nreturn\nend";
            let args="local.get 0\nlocal.get 1\nlocal.get 2";
            
            let advance="local.get 2\nlocal.get 5\ni32.const 1\ni32.add\ni32.store";
            
            
            op("local.get 3");arg!("i32.const ",max);op("i32.gt_u");op(fail);
            op("local.get 2\ni32.load\nlocal.tee 5\nlocal.get 1\ni32.ge_u");op(fail);
                op("local.get 0\nlocal.get 5\ni32.add\ni32.load8_u");arg!("i32.const ",open);op("i32.ne");op(fail);op(advance);
            op("call 4\nlocal.set 4\nloop");
            op(args);call!("skipTrivia");op("local.get 2\ni32.load\nlocal.tee 5\nlocal.get 1\ni32.ge_u");op(fail);
                op("local.get 0\nlocal.get 5\ni32.add\ni32.load8_u");arg!("i32.const ",close);
            op("i32.eq\nif");op(advance);op("local.get 4\nreturn\nend");
            op("local.get 2\ni32.load\nlocal.tee 5\nlocal.get 1\ni32.ge_u");op(fail);
                op("local.get 0\nlocal.get 5\ni32.add\ni32.load8_u");arg!("i32.const ",fragment);op("i32.eq\nif");op(advance);
            for _ in 0..2 {op("local.get 2\ni32.load\nlocal.tee 5\nlocal.get 1\ni32.ge_u");op(fail);
                op("local.get 0\nlocal.get 5\ni32.add\ni32.load8_u");arg!("i32.const ",fragment);op("i32.ne");op(fail);op(advance);}
            op(args);call!("skipTrivia");
            op("local.get 2\ni32.load\nlocal.tee 5\nlocal.get 1\ni32.ge_u");op(fail);
                op("local.get 0\nlocal.get 5\ni32.add\ni32.load8_u");arg!("i32.const ",open);op("i32.ne\nif");
            op("local.get 2\ni32.load\nlocal.tee 5\nlocal.get 1\ni32.ge_u");op(fail);
                op("local.get 0\nlocal.get 5\ni32.add\ni32.load8_u");op("i32.const 111\ni32.ne");op(fail);op(advance);
            op("local.get 2\ni32.load\nlocal.tee 5\nlocal.get 1\ni32.ge_u");op(fail);
                op("local.get 0\nlocal.get 5\ni32.add\ni32.load8_u");op("i32.const 110\ni32.ne");op(fail);op(advance);
            op("local.get 2\ni32.load\nlocal.tee 5\nlocal.get 1\ni32.ge_u");op(fail);
                op("local.get 0\nlocal.get 5\ni32.add\ni32.load8_u");call!("word");op(fail);
            op(args);call!("skipTrivia");op("local.get 2\ni32.load\nlocal.tee 5\nlocal.get 1\ni32.ge_u");op(fail);
                op("local.get 0\nlocal.get 5\ni32.add\ni32.load8_u");op("i32.const 48\ni32.sub\ni32.const 10\ni32.lt_u");op(fail);
                op(args);call!("readToken");op("local.tee 6\ni32.eqz");op(fail);
                op(args);call!("skipTrivia");op("end");
            op(args);op("local.get 3\ni32.const 1\ni32.add");call!("selectionFields");
                op("local.tee 7\ncall 23\ncall 1\ni32.eqz");op(fail);
            op("local.get 7\ncall 23\nlocal.set 8\ni32.const 0\nlocal.set 9\nblock\nloop\nlocal.get 9\nlocal.get 8\ncall 1\ni32.ge_u\nbr_if 1\nlocal.get 4\nlocal.get 8\nlocal.get 9\ncall 20\nlocal.tee 6\nlocal.get 7\nlocal.get 6\ncall 17\ncall 10\ndrop\nlocal.get 9\ni32.const 1\ni32.add\nlocal.set 9\nbr 0\nend\nend\nbr 1\nend");
            op("local.get 2\ni32.load\nlocal.tee 5\nlocal.get 1\ni32.ge_u");op(fail);
                op("local.get 0\nlocal.get 5\ni32.add\ni32.load8_u");op("i32.const 48\ni32.sub\ni32.const 10\ni32.lt_u");op(fail);
                op(args);call!("readToken");op("local.tee 6\ni32.eqz");op(fail);
                op(args);call!("skipTrivia");op("local.get 2\ni32.load\nlocal.tee 5\nlocal.get 1\ni32.ge_u");op(fail);
                op("local.get 0\nlocal.get 5\ni32.add\ni32.load8_u");arg!("i32.const ",alias);op("i32.eq\nif");op(advance);
            op(args);call!("skipTrivia");op("local.get 2\ni32.load\nlocal.tee 5\nlocal.get 1\ni32.ge_u");op(fail);
                op("local.get 0\nlocal.get 5\ni32.add\ni32.load8_u");op("i32.const 48\ni32.sub\ni32.const 10\ni32.lt_u");op(fail);
                op(args);call!("readToken");op("local.tee 6\ni32.eqz");op(fail);
                op(args);call!("skipTrivia");op("end");
            op(args);call!("skipArguments");op(args);call!("skipTrivia");
            op("local.get 2\ni32.load\nlocal.tee 5\nlocal.get 1\ni32.ge_u");op(fail);
                op("local.get 0\nlocal.get 5\ni32.add\ni32.load8_u");arg!("i32.const ",open);op("i32.eq\nif");op(args);op("local.get 3\ni32.const 1\ni32.add");call!("selectionFields");
                op("local.tee 7\ncall 23\ncall 1\ni32.eqz");op(fail);
            op("else\ni32.const 1\ncall 24\nlocal.set 7\nend\nlocal.get 4\nlocal.get 6\nlocal.get 7\ncall 10\ndrop\nbr 0\nend\ni32.const 0");
        } else if eq(name,"pageLimit") {
            let cap=num(g(rule,"capacity"))? as usize;
            let digits=num(g(rule,"digits"))? as usize;
            locals=8;
            let buffer=166992;
            let cursor=scratch+24000;
            let term=scratch+24700;
            op("local.get 0\nlocal.get 1");arg!("i32.const ",term);op("i32.const 5");
            call!("queryBinding");
            op("local.tee 2\nif\nlocal.get 2\ncall 12\nreturn\nend\nlocal.get 0");
            arg!("i32.const ",buffer);arg!("i32.const ",cap);
            op("call 0\nlocal.tee 3");arg!("i32.const ",cap);op("i32.gt_u\nif\ni32.const -1\nreturn\nend");
            
            
            
            arg!("i32.const ",cursor);op("i32.const 0\ni32.store\nloop\nlocal.get 8\ni32.eqz\nif");
            arg!("i32.const ",buffer);op("local.get 3");arg!("i32.const ",cursor);call!("skipTrivia");op("end");arg!("i32.const ",cursor);
                op("i32.load\nlocal.tee 4\nlocal.get 3\ni32.ge_u\nif\ni32.const -1\nreturn\nend\nlocal.get 4");
                arg!("i32.load8_u offset=",buffer);
            op("local.tee 5\ni32.const 34\ni32.eq\nif\nlocal.get 8\ni32.eqz\nlocal.set 8");arg!("i32.const ",cursor);op("local.get 4\ni32.const 1\ni32.add\ni32.store");op("br 1\nend");
            op("local.get 8\nif\nlocal.get 4\nlocal.get 5\ni32.const 92\ni32.eq\ni32.add\nlocal.set 4");arg!("i32.const ",cursor);op("local.get 4\ni32.const 1\ni32.add\ni32.store");op("br 1\nend");
            arg!("i32.const ",buffer);op("local.get 3");arg!("i32.const ",cursor);call!("readToken");
            op("local.tee 9\ni32.eqz\nif");arg!("i32.const ",cursor);op("local.get 4\ni32.const 1\ni32.add\ni32.store");op("br 1\nend\nlocal.get 9");arg!("i32.const ",term);
            op("i32.const 5\ncall 15\ncall 5\ni32.eqz\nbr_if 0");
            arg!("i32.const ",buffer);op("local.get 3");arg!("i32.const ",cursor);call!("skipTrivia");arg!("i32.const ",cursor);
                op("i32.load\nlocal.tee 4\nlocal.get 3\ni32.ge_u\nif\ni32.const -1\nreturn\nend\nlocal.get 4");
                arg!("i32.load8_u offset=",buffer);
            op("i32.const 58\ni32.ne\nbr_if 0");arg!("i32.const ",cursor);op("local.get 4\ni32.const 1\ni32.add\ni32.store");
            arg!("i32.const ",buffer);op("local.get 3");arg!("i32.const ",cursor);call!("skipTrivia");arg!("i32.const ",cursor);
                op("i32.load\nlocal.tee 4\nlocal.get 3\ni32.ge_u\nif\ni32.const -1\nreturn\nend\nlocal.get 4");
                arg!("i32.load8_u offset=",buffer);
            op("i32.const 48\ni32.sub\ni32.const 10\ni32.ge_u\nbr_if 0\nend");
            op("block\nloop\nlocal.get 4\nlocal.get 3\ni32.ge_u\nbr_if 1\nlocal.get 4");
            arg!("i32.load8_u offset=",buffer);
            op("i32.const 48\ni32.sub\nlocal.tee 5\ni32.const 10\ni32.ge_u\nbr_if 1\nlocal.get 6");
            arg!("i32.const ",digits);
            op("i32.ge_u\nbr_if 1\nlocal.get 7\ni32.const 10\ni32.mul\nlocal.get 5\ni32.add\nlocal.set 7\nlocal.get 6\ni32.const 1\ni32.add\nlocal.set 6\nlocal.get 4\ni32.const 1\ni32.add\nlocal.set 4\nbr 0\nend\nend\nlocal.get 7");
        } else if eq(name,"ownerHandle") {
            let cap=num(g(rule,"capacity"))? as usize;
            let max=num(g(rule,"maximum"))? as usize;
            let trim=span_character(g(rule,"trim"))? as usize;
            let optional=span_character(g(rule,"optional"))? as usize;
            let separator=span_character(g(rule,"separator"))? as usize;
            if trim!=32 || optional!=64 || separator!=47 {
                return Err("INVALID_OWNER_HANDLE");
            }
            locals=3;
            let fail="if\ni32.const 0\nreturn\nend";
            let buf=scratch+22000;
            op("local.get 0");
            arg!("i32.const ",buf);
            arg!("i32.const ",cap+1);
            op("call 0\nlocal.tee 2");
            arg!("i32.const ",cap);
            op("i32.gt_u");op(fail);
            arg!("i32.const ",buf);op("local.set 1");
            for trailing in [false,true] {
                op("block\nloop\nlocal.get 2\ni32.eqz");op(fail);
                op("local.get 1");
                if trailing {op("local.get 2\ni32.add\ni32.const 1\ni32.sub");}
                op("i32.load8_u");arg!("i32.const ",trim);
                op("i32.ne\nbr_if 1");
                if !trailing {op("local.get 1\ni32.const 1\ni32.add\nlocal.set 1");}
                op("local.get 2\ni32.const 1\ni32.sub\nlocal.set 2\nbr 0\nend\nend");
            }
            // Fold before recognizing the scheme and optional handle marker.
            op("block\nloop\nlocal.get 3\nlocal.get 2\ni32.ge_u\nbr_if 1\nlocal.get 1\nlocal.get 3\ni32.add\nlocal.get 1\nlocal.get 3\ni32.add\ni32.load8_u");
            call!("fold");
            op("i32.store8\nlocal.get 3\ni32.const 1\ni32.add\nlocal.set 3\nbr 0\nend\nend");
            for word in ["scheme","optional"] {
                let part=utf8(g(rule,word))?;
                op("block\nlocal.get 2");arg!("i32.const ",part.len());
                op("i32.lt_u\nbr_if 0");
                for (j,&b) in part.iter().enumerate() {
                    op("local.get 1");arg!("i32.load8_u offset=",j);arg!("i32.const ",b as usize);
                    op("i32.ne\nbr_if 0");
                }
                op("local.get 1");arg!("i32.const ",part.len());op("i32.add\nlocal.set 1\nlocal.get 2");
                arg!("i32.const ",part.len());op("i32.sub\nlocal.set 2\nend");
            }
            op("local.get 2\ni32.eqz");op(fail);
            op("local.get 1\nlocal.get 2");arg!("i32.const ",separator);call!("locate");
            op("local.tee 2\ni32.const 1\ni32.sub");arg!("i32.const ",max);op("i32.ge_u");op(fail);
            op("local.get 1\nlocal.get 2\ncall 15");
        } else if eq(name,"queryBinding") || eq(name,"queryVariable") || eq(name,"queryText") {
            let direct=eq(name,"queryBinding");
            let literal=eq(name,"queryText");
            let capacity=num(g(rule,"capacity"))? as usize;
            let base=if direct {166992}else{1265552};
            let delimiter=span_character(g(rule,"separator"))? as usize;
            let prefix=span_character(g(rule,"prefix"))? as usize;
            // Normalize the two call conventions before scanning the bounded input.
            locals=7;
            if direct {
                op("local.get 1\nlocal.set 4\nlocal.get 2\nlocal.set 1\nlocal.get 3\nlocal.set 2\nlocal.get 4\nlocal.set 3");
            }
            if literal {
                op("local.get 0\nlocal.get 1\nlocal.get 2\nlocal.get 3");
                call!("queryVariable");
                op("local.tee 8\ncall 1\ni32.const 0\ni32.gt_s\nif\nlocal.get 8\nreturn\nend");
            } else {
                op("local.get 3\ni32.eqz\nif\ni32.const 0\nreturn\nend");
                if direct {
                    op("local.get 3\nlocal.get 1\nlocal.get 2\ncall 15\ncall 17\nlocal.tee 8\nif\nlocal.get 8\nreturn\nend");
                }
            }
            op("block\nlocal.get 0\ni32.eqz\nbr_if 0\nlocal.get 2\ni32.eqz\nbr_if 0\nlocal.get 0");
            arg!("i32.const ",base);arg!("i32.const ",capacity);
            op("call 0\nlocal.tee 4\ni32.const 0\ni32.le_s\nbr_if 0\nlocal.get 4");
            arg!("i32.const ",capacity);op("i32.gt_u\nif");arg!("i32.const ",capacity);
            op("local.set 4\nend\nloop\nlocal.get 5\nlocal.get 2\ni32.add\nlocal.tee 6\nlocal.get 4\ni32.ge_u\nbr_if 1\nblock\nlocal.get 5\nif\nlocal.get 5");
            arg!("i32.load8_u offset=",base-1);
            call!("word");
            op("br_if 1\nend\nlocal.get 5");
            arg!("i32.const ",base);
            op("i32.add\nlocal.get 1\nlocal.get 2");
            call!("difference");
            op("br_if 0");
            for token in [delimiter,prefix] {
                op("block\nloop\nlocal.get 6\nlocal.get 4\ni32.ge_u\nbr_if 4\nlocal.get 6");
                arg!("i32.load8_u offset=",base);
                op("local.tee 9");
                if direct {call!("whitespace");} else {
                    op("i32.const 9\ni32.sub\nlocal.tee 10\ni32.const 23\ni32.gt_u\nbr_if 1\ni32.const 1\nlocal.get 10\ni32.shl\ni32.const 8388635\ni32.and");
                }
                op("i32.eqz\nbr_if 1\nlocal.get 6\ni32.const 1\ni32.add\nlocal.set 6\nbr 0\nend\nend\nlocal.get 9");
                arg!("i32.const ",token);
                op("i32.ne\nbr_if 0\nlocal.get 6\ni32.const 1\ni32.add\nlocal.set 6");
            }
            op("local.get 6\nlocal.set 7\nblock\nloop\nlocal.get 6\nlocal.get 4\ni32.ge_u");
            op(if literal{"br_if 4"}else{"br_if 1"});
            op("local.get 6");
            arg!("i32.load8_u offset=",base);
            if literal {
                arg!("i32.const ",prefix);
                op("i32.eq\nbr_if 1");
            } else {
                call!("word");
                op("i32.eqz\nbr_if 1");
            }
            op("local.get 6\ni32.const 1\ni32.add\nlocal.set 6\nbr 0\nend\nend\nlocal.get 6\nlocal.get 7\ni32.sub\nlocal.tee 10\ni32.eqz\nbr_if 0");
            if !direct && !literal {
                let bound=num(g(rule,"limit"))? as usize;
                op("local.get 10");arg!("i32.const ",bound);op("i32.gt_u\nif");arg!("i32.const ",bound);op("local.set 10\nend");
            }
            if !literal {op("local.get 3");}
            op("local.get 7");arg!("i32.const ",base);op("i32.add\nlocal.get 10\ncall 15");
            if literal {op("return");}else{op("call 17\nlocal.tee 8\nif\nlocal.get 8\nreturn\nend");}
            op("end\nlocal.get 5\ni32.const 1\ni32.add\nlocal.set 5\nbr 0\nend\nend");
            if direct||literal {op("i32.const 0");}
            else {op("local.get 3\nlocal.get 1\nlocal.get 2\ncall 15\ncall 17");}
        } else if eq(name,"textList") {
            locals = 1;
            op("call 14\nlocal.set 2\nblock\nloop\nlocal.get 1\ni32.eqz\nbr_if 1\nlocal.get 2\nlocal.get 0\ni32.load\nlocal.get 0\ni32.load offset=4\ncall 15\ncall 18\ndrop\nlocal.get 0\ni32.const 8\ni32.add\nlocal.set 0\nlocal.get 1\ni32.const 1\ni32.sub\nlocal.set 1\nbr 0\nend\nend\nlocal.get 2");
        } else if eq(name,"contains") || eq(name,"includes") {
            let first = eq(g(f, "order"), "byteSpan");
            op(if first {
                "local.get 1\nlocal.get 2\nlocal.get 0"
            } else {
                "local.get 0\nlocal.get 1\nlocal.get 2"
            });
            call!("locate");
            op(if first { "local.get 2" } else { "local.get 1" });
            op("i32.lt_u");
        } else if eq(name,"abort") {
            op("unreachable");
        } else if eq(name,"boundsFailure") || eq(name,"sliceFailure") || eq(name,"argumentFailure") || eq(name,"compilerBounds") || eq(name,"compilerSlice") || eq(name,"compilerText") || eq(name,"compilerFormat") || eq(name,"compilerMissing") || eq(name,"compilerPanic") || eq(name,"compilerBoundary") {
            call!("abort");
            op("unreachable");
        } else if eq(name,"operatorPath") || eq(name,"resourcePath") {
            let operator=eq(name,"operatorPath");
            let base=scratch+if operator {11000}else{10000};
            let cap=num(g(rule,"capacity"))? as usize;
            let width=num(g(rule,"width"))? as usize;
            let ptr=if operator {1}else{2};
            let len=ptr+1;
            let pos=len+1;
            locals=if operator {3}else{5};
            op("local.get 0");
            arg!("i32.const ",scratch+12000);
            arg!("i32.const ",cap+1);
            op("call 0");
            arg!("local.tee ",len);
            arg!("i32.const ",cap);
            op("i32.gt_u\nif\ni32.const 0\nreturn\nend");
            arg!("i32.const ",scratch+12000);
            arg!("local.tee ",ptr);
            arg!("local.get ",len);
            arg!("i32.const ",base);
            op("i32.const 6");
            call!("prefix");
            op("i32.eqz\nif\ni32.const 0\nreturn\nend");
            if operator {

                let suffix=num(g(rule,"suffix"))? as usize-6;
                let mask=num(g(rule,"mask"))?;
                op("local.get 1\nlocal.get 2");
                call!("operator");
                op("i32.eqz\nlocal.get 2");
                arg!("i32.const ",6+suffix);
                op("i32.le_u\ni32.or\nif\ni32.const 0\nreturn\nend");
                arg!("i32.const ",scratch+12006);
                op("local.tee 1\nlocal.get 2");
                arg!("i32.const ",6+suffix);
                op("i32.sub\nlocal.tee 2\ni32.const 47");
                call!("locate");
                op("local.tee 3\nlocal.get 2\ni32.ge_u\nif\ni32.const 0\nreturn\nend");
                arg!("i32.const ",base+8);
                arg!("i32.const ",width);
                op("local.get 1\nlocal.get 3\ni32.const 0");
                call!("matchesAlternative");
                op("i32.eqz\nif\ni32.const 0\nreturn\nend\nlocal.get 1\nlocal.get 3\ni32.const 1\ni32.add\nlocal.tee 3\ni32.add\nlocal.tee 1\nlocal.get 2\nlocal.get 3\ni32.sub\nlocal.tee 2");
                arg!("i32.const ",base+960);
                op("i32.const 7");
                call!("prefix");
                op("if\nlocal.get 1\ni32.const 7\ni32.add\nlocal.set 1\nlocal.get 2\ni32.const 7\ni32.sub\nlocal.set 2\nend\nlocal.get 1\ni32.const 0\nlocal.get 2");
                arg!("i32.const ",mask as usize);
                call!("tail");
            } else {

                let star=42;
                arg!("i32.const ",scratch+12006);
                op("local.set 2\nlocal.get 3\ni32.const 6\ni32.sub\nlocal.set 3");
                for root in [true,false] {
                    op("local.get 3\ni32.const 1\ni32.eq\nlocal.get 2\ni32.load8_u");
                    arg!("i32.const ",star);
                    op("i32.eq\ni32.and\nif\ni32.const 1\nreturn\nend\nlocal.get 2\nlocal.get 3\ni32.const 47");
                    call!("locate");
                    arg!("local.set ",pos);
                    if root {
                        op("local.get 2\nlocal.get 4");
                        call!("componentName");
                    }else{
                        op("local.get 1\nif");
                        arg!("i32.const ",scratch+13000);
                        op("local.set 5\nlocal.get 1\nlocal.get 5\ni32.const 513\ncall 0\nlocal.tee 6\ni32.const 512\ni32.gt_u\nif\ni32.const 0\nreturn\nend\nelse");
                        arg!("i32.const ",base+8);
                        op("local.set 5");
                        arg!("i32.const ",width);
                        op("local.set 6\nend\nlocal.get 5\nlocal.get 6\nlocal.get 2\nlocal.get 4\ni32.const 0");
                        call!("matchesAlternative");
                    }
                    op("i32.eqz\nif\ni32.const 0\nreturn\nend\nlocal.get 3\nlocal.get 4\ni32.eq\nif\ni32.const 1\nreturn\nend\nlocal.get 2\nlocal.get 4\ni32.const 1\ni32.add\nlocal.tee 4\ni32.add\nlocal.set 2\nlocal.get 3\nlocal.get 4\ni32.sub\nlocal.set 3");
                    op("local.get 3\ni32.eqz\nif\ni32.const 0\nreturn\nend");
                }
                op("block\nloop\nlocal.get 3\ni32.eqz\nif\ni32.const 0\nreturn\nend\nlocal.get 2\nlocal.get 2\nlocal.get 3\ni32.const 47");
                call!("locate");
                op("local.tee 4");
                call!("componentName");
                op("i32.eqz\nif\ni32.const 0\nreturn\nend\nlocal.get 4\nlocal.get 3\ni32.eq\nbr_if 1\nlocal.get 2\nlocal.get 4\ni32.const 1\ni32.add\nlocal.tee 4\ni32.add\nlocal.set 2\nlocal.get 3\nlocal.get 4\ni32.sub\nlocal.set 3\nbr 0\nend\nend\ni32.const 1");
            }
        } else if eq(name,"markupField") {
            locals=3;
            op("local.get 3\ni32.load\nlocal.tee 5\nlocal.set 6\nblock\nloop\nlocal.get 6\nlocal.get 2\ni32.ge_u\nbr_if 1\nlocal.get 1\nlocal.get 6\ni32.add\ni32.load8_u\nlocal.tee 7");
            call!("whitespace");
            op("br_if 1");
            for key in ["stops","nameStops"] {
                let chars=list(rule,key)?;
                for j in 0..val_len(chars) {
                    let byte=num(json_at(chars,j))? as usize;
                    op("local.get 7");
                    arg!("i32.const ", byte);
                    op("i32.eq");
                    if key=="nameStops"{op("local.get 4\ni32.eqz\ni32.eqz\ni32.and");}
                    op("br_if 1");
                }
            }
            op("local.get 6\ni32.const 1\ni32.add\nlocal.set 6\nbr 0\nend\nend\nlocal.get 3\nlocal.get 6\ni32.store\nlocal.get 0\nlocal.get 1\nlocal.get 5\ni32.add\ni32.store\nlocal.get 0\nlocal.get 6\nlocal.get 5\ni32.sub\ni32.store offset=4");
        } else if eq(name,"operator") {
            let n=num(g(rule,"width"))? as usize;
            op("local.get 1");
            arg!("i32.const ", n);
            op("i32.lt_u\nif\ni32.const 0\nreturn\nend\nlocal.get 0\nlocal.get 1\ni32.add");
            arg!("i32.const ", n);
            op("i32.sub");
            arg!("i32.const ", n);
            arg!("i32.const ", scratch);
            arg!("i32.const ", n);
            op("i32.const 0");
            call!("equal");
        } else if eq(name,"privateAuthority") {
            // Search every byte position, even after an allowed match. Fold the
            // scheme only. The authority is tested as one complete token.
            locals = 3;
            let mask=num(g(rule,"mask"))?;
            let n=num(g(rule,"width"))? as usize;
            let base=scratch+4224;
            let allowed=list(rule,"lengths")?;
            op("block\nloop\nlocal.get 2\nlocal.get 5\ni32.sub");
            arg!("i32.const ", n);
            op("i32.lt_u\nbr_if 1\nlocal.get 1\nlocal.get 5\ni32.add");
            arg!("i32.const ", n);
            arg!("i32.const ", base);
            arg!("i32.const ", n);
            op("i32.const 1");
            call!("equal");
            op("if\nlocal.get 5");
            arg!("i32.const ", n);
            op("i32.add\nlocal.set 6\nlocal.get 6\nlocal.set 7\nblock\nloop\nlocal.get 7\nlocal.get 2\ni32.ge_u\nbr_if 1\nlocal.get 1\nlocal.get 7\ni32.add\ni32.load8_u");
            call!("class");
            arg!("i32.const ", mask as usize);
            op("i32.and\ni32.eqz\nbr_if 1\nlocal.get 7\ni32.const 1\ni32.add\nlocal.set 7\nbr 0\nend\nend\nblock\nlocal.get 7\nlocal.get 6\ni32.eq\nbr_if 0");
            for j in 0..val_len(allowed) {
                let len=num(json_at(allowed,j))? as usize;
                let addr=base+32+j*64;
                op("local.get 1\nlocal.get 6\ni32.add\nlocal.get 7\nlocal.get 6\ni32.sub");
                arg!("i32.const ", addr);
                arg!("i32.const ", len);
                op("i32.const 0");
                call!("equal");
                op("br_if 0");
            }
            op("local.get 0\ni32.const 1\ni32.store\nlocal.get 0\nlocal.get 5\ni32.store offset=4\nreturn\nend\nend\nlocal.get 5\ni32.const 1\ni32.add\nlocal.set 5\nbr 0\nend\nend\nlocal.get 0\ni32.const 0\ni32.store\nlocal.get 0\ni32.const 0\ni32.store offset=4");
        } else {return Ok(out);}
        int(out,"locals",locals);
        put(out,"body",join(code,0,val_len(code)));
        Ok(out)
}
