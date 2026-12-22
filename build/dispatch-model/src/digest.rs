// Standard SHA-256. A single entry for the compiler and application. Work
// buffers are private to the current instance. No host call can re-enter.
{
    macro_rules! word { ($n:expr) => {{arg!("i32.const ",$n)}} }
    macro_rules! load { ($n:expr) => {{arg!("local.get ",$n)}} }
    macro_rules! store { ($n:expr) => {{arg!("local.set ",$n)}} }
    let state=scratch+26000;
    let tail=state+32;
    let raw=tail+64;
    let schedule=raw+32;
    let table=schedule+256;
    macro_rules! swap { ($slot:expr) => {{{
        store!($slot);
        for (i,rotation) in [24,8].iter().enumerate(){
            load!($slot);word!(*rotation);op("i32.rotr");word!(0x00ff00ffusize<<(i*8));op("i32.and");
        }
        op("i32.or");
    }}} }
    if eq(name,"digestBlock") {
        locals=13;
        // 2 is a byte offset. 3..10 hold a..h. 11..14 are temporaries.
        macro_rules! at { ($start:expr) => {{{word!($start);load!(2);op("i32.add");}}} }
        macro_rules! step { ($limit:expr) => {{{
            load!(2);word!(4);op("i32.add\nlocal.tee 2");word!($limit);op("i32.lt_u\nbr_if 0\nend");
        }}} }
        macro_rules! sigma { ($n:expr,$x:expr,$y:expr,$z:expr,$shift:expr) => {{{
            load!($n);word!($x);op("i32.rotr");load!($n);word!($y);op("i32.rotr\ni32.xor");
            load!($n);word!($z);op(if $shift {"i32.shr_u"}else{"i32.rotr"});op("i32.xor");
        }}} }
        op("loop");at!(schedule);load!(1);load!(2);op("i32.add\ni32.load align=1");swap!(11);op("i32.store");step!(64);
        op("loop");at!(schedule);
        at!(schedule-64);op("i32.load");at!(schedule-28);op("i32.load\ni32.add");
        at!(schedule-60);op("i32.load");store!(11);sigma!(11,7,18,3,true);op("i32.add");
        at!(schedule-8);op("i32.load");store!(11);sigma!(11,17,19,10,true);op("i32.add\ni32.store");step!(256);
        for i in 0..8 {load!(0);word!(i*4);op("i32.add\ni32.load");store!(3+i);}
        word!(0);store!(2);op("loop");
        load!(10);sigma!(7,6,11,25,false);op("i32.add");
        load!(9);load!(7);load!(8);load!(9);op("i32.xor\ni32.and\ni32.xor\ni32.add");
        at!(table);op("i32.load\ni32.add");at!(schedule);op("i32.load\ni32.add");store!(12);
        sigma!(3,2,13,22,false);
        load!(3);load!(4);op("i32.and");load!(3);load!(4);op("i32.xor");load!(5);
        op("i32.and\ni32.xor\ni32.add");store!(13);
        for n in (4..=10).rev(){
            load!(n-1);if n==7 {load!(12);op("i32.add");}store!(n);
        }
        load!(12);load!(13);op("i32.add");store!(3);step!(256);
        for i in 0..8 {
            load!(0);word!(i*4);op("i32.add\nlocal.tee 14");load!(14);op("i32.load");
            load!(3+i);op("i32.add\ni32.store");
        }
    } else if eq(name,"digestBytes") {
        locals=2;
        word!(state);word!(table+256);word!(32);op("memory.copy");
        load!(2);store!(3);op("block\nloop");load!(2);word!(64);op("i32.lt_u\nbr_if 1");
        word!(state);load!(1);call!("digestBlock");
        load!(1);word!(64);op("i32.add");store!(1);load!(2);word!(64);op("i32.sub");store!(2);
        op("br 0\nend\nend");
        macro_rules! clear { () => {{{word!(tail);word!(0);word!(64);op("memory.fill");}}} }
        clear!();word!(tail);load!(1);load!(2);op("memory.copy");
        word!(tail);load!(2);op("i32.add");word!(128);op("i32.store8");
        load!(2);word!(56);op("i32.ge_u\nif");word!(state);word!(tail);call!("digestBlock");clear!();op("end");
        word!(tail+56);load!(3);word!(29);op("i32.shr_u");swap!(4);op("i32.store");
        word!(tail+60);load!(3);word!(3);op("i32.shl");swap!(4);op("i32.store");
        word!(state);word!(tail);call!("digestBlock");
        for n in 0..8 {
            load!(0);word!(n*4);op("i32.add");word!(state+n*4);op("i32.load");swap!(4);op("i32.store align=1");
        }
    } else {
        locals=2;
        word!(raw);load!(1);load!(2);call!("digestBytes");
        op("loop");word!(raw);load!(3);op("i32.add\ni32.load8_u");store!(4);
        for i in 0..2 {
            load!(0);load!(3);word!(2);op("i32.mul\ni32.add");word!(i);op("i32.add");
            word!(table+288);load!(4);
            if i==0 {word!(4);op("i32.shr_u");}else{word!(15);op("i32.and");}
            op("i32.add\ni32.load8_u\ni32.store8");
        }
        load!(3);word!(1);op("i32.add\nlocal.tee 3");word!(32);op("i32.lt_u\nbr_if 0\nend");
    }
}
