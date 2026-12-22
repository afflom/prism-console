// Old encrypted revisions are addressable even after newer drafts have filled
// the inbox. Only narrow the ledger index returned for this authenticated request.
// Retrieval, owner checks and unsealing continue in the regular draft service.
use super::*;
static mut RECORD: i32 = 0;
static mut INDEX: bool = false;
pub(super) unsafe fn reset() {
    RECORD = 0;
    INDEX = false;
}
pub(super) unsafe fn select(args: i32) -> R<()> {
    let id = g(args, "recordUuid");
    if id == 0 {
        return Ok(());
    }
    if !eq(g(args, "action"), "get_artifact")
        || val_len(g(args, "draftId")) == 0
        || val_len(g(args, "path")) == 0
        || g(args, "chunkIndex") == 0
    {
        return Err("RECORD_REQUIRES_ARTIFACT_LOOKUP");
    }
    num(g(args, "chunkIndex"))?;
    let mut raw = [0u8; 129];
    let len = str_to_mem(id, raw.as_mut_ptr(), raw.len());
    if json_type(id) != 3
        || !(64..=128).contains(&len)
        || !raw[..len].iter().all(u8::is_ascii_hexdigit)
    {
        return Err("BAD_DRAFT_RECORD");
    }
    RECORD = id;
    Ok(())
}
pub(super) unsafe fn track(effect: i32) -> i32 {
    if RECORD != 0 && eq(g(effect, "op"), "batch") {
        let ops = g(effect, "ops");
        let n = val_len(ops);
        INDEX = n > 0
            && (0..n).all(|i| {
                let op = json_at(ops, i);
                eq(
                    g(op, "url"),
                    "https://rekor.sigstore.dev/api/v1/index/retrieve",
                ) && eq(g(op, "method"), "POST")
            });
    }
    effect
}
pub(super) unsafe fn next(res: i32) -> i32 {
    if INDEX {
        INDEX = false;
        let rows = g(res, "results");
        for i in 0..val_len(rows) {
            let row = json_at(rows, i);
            let items = json_parse(g(row, "bodyText"));
            if json_type(items) != 4 || json_to_i32(g(row, "status")) != 200 {
                continue;
            }
            let keep = json_new_arr();
            if (0..val_len(items)).any(|j| val_eq(json_at(items, j), RECORD) != 0) {
                json_push(keep, RECORD);
            }
            put(row, "bodyText", json_stringify(keep, 0));
        }
    }
    let result = edge_step(res);
    if RECORD != 0 && eq(g(result, "op"), "respond") {
        let rpc = json_parse(g(result, "body"));
        let row = g(g(rpc, "result"), "structuredContent");
        if json_to_i32(g(row, "found")) == 1 && val_eq(g(row, "rekorUuid"), RECORD) == 0 {
            return response(Err("DRAFT_RECORD_MISMATCH"));
        }
    }
    track(result)
}
