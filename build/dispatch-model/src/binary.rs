// This is an instruction and framing profile for the edge interpreter.
// The independent verifier also type-checks the complete module with two engines.
unsafe fn portable_tables(kernel: i32, rule: i32, scratch: usize) -> R<()> {
    let extensions = list(rule, "extensions")?;
    let mut bulk = false;
    let mut vector = false;
    for j in 0..val_len(extensions) {
        let extension = json_at(extensions, j);
        if eq(extension, "bulkMemory") && !bulk {
            bulk = true;
        } else if eq(extension, "integerVectors") && !vector {
            vector = true;
        } else {
            return Err("INVALID_PORTABLE_EXTENSION");
        }
    }
    // Dispatch by immediate format. Index 0 denotes a rejected instruction.
    let mut table = [0u8; 768];
    // Maximum alignment exponent by storage width, indexed by the lead byte.
    for (exp, ops) in [
        (1, &[46, 47, 50, 51, 59, 61][..]),
        (2, &[40, 52, 53, 54, 62][..]),
        (3, &[41, 55][..]),
        (4, &[253][..]),
    ] {
        for &op in ops {
            table[512 + op] = exp;
        }
    }
    for (start, end) in [
        (0, 1),
        (15, 15),
        (26, 27),
        (69, 90),
        (103, 138),
        (167, 167),
        (172, 173),
    ] {
        table[start..=end].fill(1);
    }
    table[2..=4].fill(2);
    table[5] = 3;
    table[11] = 4;
    table[12..=13].fill(5);
    table[14] = 6;
    table[16] = 7;
    table[32..=36].fill(7);
    for (start, end) in [(40, 41), (44, 55), (58, 62)] {
        table[start..=end].fill(8);
    }
    table[63..=64].fill(9);
    table[65..=66].fill(10);
    if bulk {
        table[252] = 11;
    }
    if vector {
        table[253] = 12;
        for n in [17, 55, 56, 78, 79, 80, 81, 83, 163, 214] {
            table[256 + n] = 1;
        }
        table[256] = 8;
        table[267] = 8;
        table[268] = 13;
        table[283] = 14;
        table[284] = 14;
    }
    let entry = json_new_arr();
    json_push(entry, json_from_i32((scratch + 16000) as i32));
    json_push(entry, mem_to_str(table.as_ptr(), table.len()));
    json_push(g(kernel, "data"), entry);
    Ok(())
}
#[inline(always)]
unsafe fn portable_scan(code: i32, rule: i32, scratch: usize) -> R<usize> {
    let max = num(g(rule, "maxNesting"))? as usize;
    let locals = num(g(rule, "maxLocals"))? as usize;
    let table = scratch + 16000;
    let stack = scratch + 17000;
    let cursor = scratch + 15900;
    let op = |text: &str| span_line(code,text);
    macro_rules! arg {($prefix:expr,$n:expr)=>{span_operand(code,$prefix,$n)}}
    let fail = "if\ni32.const 0\nreturn\nend";
    // 0 input, 1 size, 2 position, 3 section end, 4 function end.
    // Never let a nested length reader consume the following section.
    macro_rules! byte {($limit:expr,$target:expr)=>{{
        op("local.get 2");
        arg!("local.get ", $limit);
        op("i32.ge_u");
        op(fail);
        op("local.get 0\nlocal.get 2\ni32.add\ni32.load8_u");
        arg!("local.set ", $target);
        op("local.get 2\ni32.const 1\ni32.add\nlocal.set 2");
    }}}
    macro_rules! read {($limit:expr,$target:expr)=>{{
        arg!("i32.const ", cursor);
        op("local.get 2\ni32.store");
        arg!("i32.const ", cursor + 4);
        op("local.get 0");
        arg!("local.get ", $limit);
        arg!("i32.const ", cursor);
        op("call 288");
        arg!("i32.const ", cursor + 4);
        op("i32.load\ni32.eqz");
        op(fail);
        arg!("i32.const ", cursor);
        op("i32.load\nlocal.tee 17\nlocal.get 2\ni32.sub\nlocal.tee 16\ni32.const 5\ni32.gt_u");
        op(fail);
        op("local.get 16\ni32.const 5\ni32.eq\nif\nlocal.get 0\nlocal.get 17\ni32.add\ni32.const 1\ni32.sub\ni32.load8_u\ni32.const 15\ni32.gt_u");
        op(fail);
        op("end\nlocal.get 17\nlocal.set 2");
        arg!("i32.const ", cursor + 8);
        op("i32.load");
        arg!("local.set ", $target);
    }}}
    macro_rules! bound {($limit:expr,$end:expr)=>{{
        read!($limit, 13);
        op("local.get 13");
        arg!("local.get ", $limit);
        op("local.get 2\ni32.sub\ni32.gt_u");
        op(fail);
        op("local.get 2\nlocal.get 13\ni32.add");
        arg!("local.set ", $end);
    }}}
    macro_rules! class {($n:expr)=>{{
        op("local.get 12");
        arg!("i32.const ", $n);
        op("i32.eq\nif");
    }}}
    let ext = list(rule, "extensions")?;
    let vectors = (0..val_len(ext)).any(|i| eq(json_at(ext, i), "integerVectors"));
    macro_rules! value_type {()=>{{
        op("local.get 15\ni32.const 126\ni32.sub\ni32.const 1\ni32.gt_u");
        if vectors {
            op("local.get 15\ni32.const 123\ni32.ne\ni32.and");
        }
        op(fail);
    }}}
    op("local.get 1\ni32.const 8\ni32.lt_u");
    op(fail);
    op("local.get 0\ni32.load align=1");
    arg!("i32.const ", 0x6d736100);
    op("i32.ne\nlocal.get 0\ni32.load offset=4 align=1\ni32.const 1\ni32.ne\ni32.or");
    op(fail);
    op("i32.const 8\nlocal.set 2\nblock\nloop\nlocal.get 2\nlocal.get 1\ni32.ge_u\nbr_if 1");
    byte!(1, 5);
    op("local.get 5\ni32.const 12\ni32.gt_u");
    op(fail);
    // Data count precedes code, and custom sections can occur anywhere.
    op("local.get 5\nif\ni32.const 10\nlocal.get 5\nlocal.get 5\ni32.const 9\ni32.gt_u\ni32.add\nlocal.get 5\ni32.const 12\ni32.eq\nselect\nlocal.tee 13\nlocal.get 6\ni32.le_u");
    op(fail);
    op("local.get 13\nlocal.set 6\nend");
    bound!(1, 3);
    op("local.get 5\ni32.const 3\ni32.eq\nif");
    read!(3, 7);
    op("local.get 7\nlocal.set 8\nblock\nloop\nlocal.get 8\ni32.eqz\nbr_if 1");
    read!(3, 13);
    op("local.get 8\ni32.const 1\ni32.sub\nlocal.set 8\nbr 0\nend\nend\nlocal.get 2\nlocal.get 3\ni32.ne");
    op(fail);
    op("end\nlocal.get 5\ni32.const 10\ni32.eq\nif");
    read!(3, 8);
    op("local.get 8\nlocal.get 7\ni32.ne");
    op(fail);
    op("i32.const 0\nlocal.set 7\nblock\nloop\nlocal.get 8\ni32.eqz\nbr_if 1");
    bound!(3, 4);
    read!(4, 9);
    arg!("i32.const ", locals);
    op("local.set 14");
    op("block\nloop\nlocal.get 9\ni32.eqz\nbr_if 1");
    read!(4, 13);
    op("local.get 13\nlocal.get 14\ni32.gt_u");
    op(fail);
    op("local.get 14\nlocal.get 13\ni32.sub\nlocal.set 14");
    byte!(4, 15);
    value_type!();
    op("local.get 9\ni32.const 1\ni32.sub\nlocal.set 9\nbr 0\nend\nend\ni32.const 1\nlocal.set 10");
    op("block\nloop\nlocal.get 10\ni32.eqz\nbr_if 1");
    byte!(4, 11);
    op("local.get 11");
    arg!("i32.load8_u offset=", table);
    op("local.tee 12\ni32.const 12\ni32.eq\nif");
    read!(4, 13);
    op("local.get 13\ni32.const 255\ni32.gt_u");
    op(fail);
    op("local.get 13");
    arg!("i32.load8_u offset=", table + 256);
    op("local.set 12\nend\nlocal.get 12\ni32.eqz");
    op(fail);
    // Immediate-free operations return directly to the scan loop.
    op("local.get 12\ni32.const 1\ni32.eq\nbr_if 0");
    class!(2);
    op("local.get 10");
    arg!("i32.const ", max);
    op("i32.gt_u");
    op(fail);
    byte!(4, 15);
    op("local.get 15\ni32.const 64\ni32.ne\nif");
    value_type!();
    op("end");
    op("local.get 10\nlocal.get 11");
    arg!("i32.store8 offset=", stack);
    op("local.get 10\ni32.const 1\ni32.add\nlocal.set 10\nbr 1\nend");
    class!(3);
    op("local.get 10\ni32.const 1\ni32.le_u");
    op(fail);
    op("local.get 10");
    arg!("i32.load8_u offset=", stack - 1);
    op("i32.const 4\ni32.ne");
    op(fail);
    op("local.get 10\ni32.const 5");
    arg!("i32.store8 offset=", stack - 1);
    op("br 1\nend");
    class!(4);
    op("local.get 10\ni32.const 1\ni32.sub\nlocal.set 10\nbr 1\nend");
    class!(5);
    read!(4, 13);
    op("local.get 13\nlocal.get 10\ni32.ge_u");
    op(fail);
    op("br 1\nend");
    class!(6);
    read!(4, 14);
    op("local.get 14\nlocal.get 4\nlocal.get 2\ni32.sub\ni32.ge_u");
    op(fail);
    op("loop");
    read!(4, 13);
    op("local.get 13\nlocal.get 10\ni32.ge_u");
    op(fail);
    op("local.get 14\nlocal.get 14\ni32.const 1\ni32.sub\nlocal.set 14\nbr_if 0\nend\nbr 1\nend");
    class!(7);
    read!(4, 13);
    op("br 1\nend");
    class!(8);
    read!(4, 13);
    op("local.get 13\nlocal.get 11");
    arg!("i32.load8_u offset=", table + 512);
    op("i32.gt_u");
    op(fail);
    read!(4, 13);
    op("br 1\nend");
    class!(9);
    byte!(4, 15);
    op("local.get 15");
    op(fail);
    op("br 1\nend");
    class!(10);
    op("i32.const 5\ni32.const 10\nlocal.get 11\ni32.const 65\ni32.eq\nselect\nlocal.set 14\nloop");
    byte!(4, 15);
    op("local.get 14\ni32.const 1\ni32.sub\nlocal.tee 14\ni32.eqz\nif");
    op("i32.const 120\ni32.const 127\nlocal.get 11\ni32.const 65\ni32.eq\nselect\nlocal.tee 13\nlocal.get 15\ni32.and\nlocal.tee 16\nlocal.get 13\ni32.ne\nlocal.get 16\ni32.eqz\ni32.eqz\ni32.and");
    op(fail);
    op("local.get 15\ni32.const 127\ni32.gt_u");
    op(fail);
    op("end\nlocal.get 15\ni32.const 128\ni32.ge_u\nbr_if 0\nend\nbr 1\nend");
    class!(11);
    read!(4, 13);
    op("local.get 13\ni32.const 10\ni32.sub\ni32.const 1\ni32.gt_u");
    op(fail);
    byte!(4, 15);
    op("local.get 15");
    op(fail);
    op("local.get 13\ni32.const 10\ni32.eq\nif");
    byte!(4, 15);
    op("local.get 15");
    op(fail);
    op("end\nbr 1\nend");
    class!(13);
    op("local.get 4\nlocal.get 2\ni32.sub\ni32.const 16\ni32.lt_u");
    op(fail);
    op("local.get 2\ni32.const 16\ni32.add\nlocal.set 2\nbr 1\nend");
    class!(14);
    byte!(4, 15);
    op("local.get 15\ni32.const 4\ni32.ge_u");
    op(fail);
    op("br 1\nend\ni32.const 0\nreturn\nend\nend");
    op("local.get 2\nlocal.get 4\ni32.ne");
    op(fail);
    op("local.get 8\ni32.const 1\ni32.sub\nlocal.set 8\nbr 0\nend\nend\nlocal.get 2\nlocal.get 3\ni32.ne");
    op(fail);
    op("end\nlocal.get 3\nlocal.set 2\nbr 0\nend\nend\nlocal.get 7\ni32.eqz");
    Ok(16)
}
