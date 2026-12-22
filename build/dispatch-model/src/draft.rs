// Keep the requested record bound to this lookup across edge calls. The
// ordinary draft service still checks ownership and opens the sealed entry.
use super::*;
static mut RECORD: i32 = 0;
static mut INDEX: bool = false;
pub(super) unsafe fn reset() {
    RECORD = 0;
    INDEX = false;
}

#[inline(never)]
unsafe fn record_id(id: i32) -> bool {
    let mut raw = [0u8; 129];
    let len = str_to_mem(id, raw.as_mut_ptr(), raw.len());
    json_type(id) == 3 && (64..=128).contains(&len) && raw[..len].iter().all(u8::is_ascii_hexdigit)
}
#[inline(never)]
unsafe fn requested(args: i32) -> R<i32> {
    let id = g(args, "recordUuid");
    if id == 0 { return Ok(0); }
    if !eq(g(args, "action"), "get_artifact")
        || json_type(g(args,"draftId"))!=3 || val_len(g(args, "draftId")) == 0
        || json_type(g(args,"path"))!=3 || val_len(g(args, "path")) == 0
        || g(args, "chunkIndex") == 0
    {
        return Err("RECORD_REQUIRES_ARTIFACT_LOOKUP");
    }
    num(g(args, "chunkIndex"))?;
    if !record_id(id) { return Err("BAD_DRAFT_RECORD"); }
    Ok(id)
}
pub(super) unsafe fn select(args: i32) -> R<()> {
    RECORD = requested(args)?;
    Ok(())
}

#[inline(never)]
unsafe fn is_index(effect: i32) -> bool {
    let ops = g(effect, "ops");
    let n = val_len(ops);
    eq(g(effect,"op"),"batch") && json_type(ops)==4 && n > 0 && (0..n).all(|i| {
        let op = json_at(ops, i);
        eq(g(op, "url"), "https://rekor.sigstore.dev/api/v1/index/retrieve")
            && eq(g(op, "method"), "POST")
    })
}
pub(super) unsafe fn track(effect: i32) -> i32 {
    INDEX = RECORD != 0 && is_index(effect);
    effect
}

#[inline(never)]
unsafe fn narrow(res:i32, id:i32) -> i32 {
    let copy=json_clone(res);
    let rows = g(copy, "results");
    if json_type(rows)!=4 {return res;}
    for i in 0..val_len(rows) {
        let row = json_at(rows, i);
        let items = json_parse(g(row, "bodyText"));
        if json_type(items) != 4 || json_to_i32(g(row, "status")) != 200 { continue; }
        let keep = json_new_arr();
        if (0..val_len(items)).any(|j| val_eq(json_at(items, j), id) != 0) {
            json_push(keep, id);
        }
        put(row, "bodyText", json_stringify(keep, 0));
    }
    copy
}
#[inline(never)]
unsafe fn accepts(result:i32,id:i32) -> bool {
    if !eq(g(result,"op"),"respond") {return true;}
    let rpc = json_parse(g(result, "body"));
    let row = g(g(rpc, "result"), "structuredContent");
    json_to_i32(g(row, "found")) != 1 || val_eq(g(row, "rekorUuid"), id) != 0
}
pub(super) unsafe fn next(res: i32) -> i32 {
    let input = if INDEX { INDEX=false; narrow(res,RECORD) } else { res };
    let result = edge_step(input);
    if RECORD != 0 && !accepts(result, RECORD) {
        return response(Err("DRAFT_RECORD_MISMATCH"));
    }
    track(result)
}
