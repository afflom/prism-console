// The writer owns a byte slice and cursor. Errors return through a separate
// result pair. The output capacity is always read from the active slice.
{
    macro_rules! number { ($v:expr) => {arg!("i32.const ",$v)} }
    macro_rules! error { ($offset:expr,$len:expr) => {{
        op("local.get 0");number!(scratch+25000+$offset);
        op("i32.store\nlocal.get 0");number!($len);
        op("i32.store offset=4\nreturn");
    }} }
    macro_rules! byte { ($expr:expr) => {{
        op("local.get 1\ni32.load offset=8\nlocal.tee 3\nlocal.get 1\ni32.load offset=4\ni32.ge_u\nif");
        error!(0,12);
        op("end\nlocal.get 1\ni32.load\nlocal.get 3\ni32.add");
        op($expr);
        op("i32.store8\nlocal.get 1\nlocal.get 3\ni32.const 1\ni32.add\ni32.store offset=8");
    }} }
    if eq(name,"emitBytes") {
        locals=1;
        op("local.get 1\ni32.load offset=8\nlocal.tee 4\nlocal.get 1\ni32.load offset=4\ni32.gt_u\nlocal.get 3\nlocal.get 1\ni32.load offset=4\nlocal.get 4\ni32.sub\ni32.gt_u\ni32.or\nif");
        error!(12,15);
        op("end\nlocal.get 1\ni32.load\nlocal.get 4\ni32.add\nlocal.get 2\nlocal.get 3\nmemory.copy\nlocal.get 1\nlocal.get 4\nlocal.get 3\ni32.add\ni32.store offset=8");
    } else if eq(name,"emitCount") {
        locals=1;
        op("block\nloop\nlocal.get 2\ni32.const 128\ni32.lt_u\nbr_if 1");
        byte!("local.get 2\ni32.const 128\ni32.or");
        op("local.get 2\ni32.const 7\ni32.shr_u\nlocal.set 2\nbr 0\nend\nend");
        byte!("local.get 2");
    } else if eq(name,"emitInteger") {
        locals=2;
        op("block\nloop\nlocal.get 2\ni32.wrap_i64\ni32.const 127\ni32.and\nlocal.set 4\nlocal.get 2\ni64.const 7\ni64.shr_s\nlocal.set 2");
        op("local.get 2\ni64.eqz\nlocal.get 4\ni32.const 64\ni32.lt_u\ni32.and\nlocal.get 2\ni64.const -1\ni64.eq\nlocal.get 4\ni32.const 64\ni32.ge_u\ni32.and\ni32.or\nbr_if 1");
        byte!("local.get 4\ni32.const 128\ni32.or");
        op("br 0\nend\nend");
        byte!("local.get 4");
    } else if eq(name,"emitSection") {
        locals=2;
        op("local.get 1\ni32.load offset=8\nlocal.tee 4\nlocal.get 1\ni32.load offset=4\ni32.gt_u\nlocal.get 1\ni32.load offset=4\nlocal.get 4\ni32.sub\ni32.const 6\ni32.lt_u\ni32.or\nif");
        error!(0,12);
        op("end\nlocal.get 1\ni32.load\nlocal.get 4\ni32.add\nlocal.tee 5\nlocal.get 2\ni32.store8\nlocal.get 5\ni32.const 1\ni32.add\ni32.const 0\ni32.const 5\nmemory.fill");
        op("local.get 1\nlocal.get 4\ni32.const 6\ni32.add\ni32.store offset=8\nlocal.get 0\nlocal.get 1\nlocal.get 3");
        call!("emitCount");
        op("local.get 0\ni32.load\nif\nreturn\nend\nlocal.get 0\nlocal.get 4\ni32.const 1\ni32.add\ni32.store offset=4");
    } else if eq(name,"emitSize") {
        locals=2;
        op("local.get 1\ni32.load offset=8\nlocal.tee 3\nlocal.get 1\ni32.load offset=4\ni32.gt_u\nlocal.get 2\nlocal.get 3\ni32.gt_u\ni32.or\nlocal.get 3\nlocal.get 2\ni32.sub\ni32.const 5\ni32.lt_u\ni32.or\nif");
        error!(0,12);
        op("end\nlocal.get 1\nlocal.get 2\ni32.store offset=8\nlocal.get 0\nlocal.get 1\nlocal.get 3\nlocal.get 2\ni32.sub\ni32.const 5\ni32.sub\nlocal.tee 4");
        call!("emitCount");
        op("local.get 0\ni32.load\nif\nreturn\nend\nlocal.get 1\ni32.load\nlocal.get 1\ni32.load offset=8\nlocal.tee 3\ni32.add\nlocal.get 1\ni32.load\nlocal.get 2\ni32.add\ni32.const 5\ni32.add\nlocal.get 4\nmemory.copy\nlocal.get 1\nlocal.get 3\nlocal.get 4\ni32.add\ni32.store offset=8");
    } else if eq(name,"emitName") {
        let limit=num(g(rule,"maximum"))? as usize;
        locals=2;
        op("local.get 2\ncall 13\ni32.const 3\ni32.ne\nlocal.get 2\ncall 1");number!(limit);
        op("i32.gt_u\ni32.or\nif");error!(27,13);
        op("end\nlocal.get 2");number!(scratch+25100);
        op("i32.const 1025\ncall 0\nlocal.tee 4\ni32.const 1024\ni32.gt_u\nif");
        error!(27,13);
        op("end\nlocal.get 0\nlocal.get 1\nlocal.get 4");
        call!("emitCount");
        op("local.get 0\ni32.load\nif\nreturn\nend\ni32.const 0\nlocal.set 2\nblock\nloop\nlocal.get 2\nlocal.get 4\ni32.ge_u\nbr_if 1");
        json_push(code,s("local.get 1\ni32.load offset=8\nlocal.tee 3\nlocal.get 1\ni32.load offset=4\ni32.ge_u\nif\n"));
        error!(0,12);
        op("end\nlocal.get 1\ni32.load\nlocal.get 3\ni32.add");number!(scratch+25100);
        op("local.get 2\ni32.add\ni32.load8_u\ni32.store8\nlocal.get 1\nlocal.get 3\ni32.const 1\ni32.add\ni32.store offset=8\nlocal.get 2\ni32.const 1\ni32.add\nlocal.set 2\nbr 0\nend\nend");
    } else if eq(name,"expectInteger") {
        locals=1;
        byte!("i32.const 65");
        op("local.get 0\nlocal.get 1\nlocal.get 2");
        call!("emitInteger");
        op("local.get 0\ni32.load\nif\nreturn\nend\nlocal.get 0\nlocal.get 1");
        number!(scratch+25040);number!(7);call!("emitBytes");
        op("return");
    } else {return Err("INVALID_WRITER_RULE");}
    op("local.get 0\ni32.const 0\ni32.store");
}
