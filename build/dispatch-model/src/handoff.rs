// Convert a replayable revision into private, content-bound workspace draft calls.
// The manifest is never accepted as a source of executable bytes or a verdict.
use super::*;
const EDIT: &str = "/workspace/edit.json";
const DRIVER: &str = "/manager-app.js";
#[inline(never)]
pub(super) unsafe fn validate(ctx: i32, edited: bool) -> R<i32> {
    if !eq(g(ctx, "view"), "handoff") {
        for k in ["operations", "summary", "includeUploads"] {
            if g(ctx, k) != 0 {
                return Err("HANDOFF_VIEW_REQUIRED");
            }
        }
        return Ok(json_from_bool(edited as i32));
    }
    if !edited {
        return Err("REVISION_REQUIRED");
    }
    let ops = list(ctx, "operations")?;
    if val_len(ops) == 0 || val_len(ops) > 128 || utf8(json_stringify(ops, 1))?.len() > 16000 {
        return Err("INVALID_HANDOFF_OPERATIONS");
    }
    for i in 0..val_len(ops) {
        let row = json_at(ops, i);
        if json_type(g(row, "op")) != 3 || val_len(g(row, "op")) == 0 {
            return Err("INVALID_HANDOFF_OPERATIONS");
        }
        if eq(g(row, "op"), "record_otel_signal")
            && (eq(g(row, "prism"), "testnet") || eq(g(g(row, "payload"), "prism"), "testnet"))
        {
            return Err("VERIFIER_OWNED_TELEMETRY");
        }
    }
    let text = utf8(g(ctx, "summary"))?;
    if text.is_empty() || text.len() > 256 || text.iter().any(u8::is_ascii_control) {
        return Err("INVALID_HANDOFF_SUMMARY");
    }
    if g(ctx, "includeUploads") != 0
        && (json_type(g(ctx, "includeUploads")) != 1 || g(ctx, "index") != 0)
    {
        return Err("INVALID_HANDOFF_RANGE");
    }
    Ok(json_from_bool(edited as i32))
}
#[inline(never)]
unsafe fn request(kind: i32, id: i32) -> i32 {
    let tool = json_new_obj();
    let args = json_new_obj();
    st(tool, "name", "prism_workspace_draft");
    put(tool, "arguments", args);
    put(args, "action", kind);
    put(args, "draftId", id);
    st(args, "visibility", "private");
    tool
}
#[inline(never)]
pub(super) unsafe fn emit(root: i32, ctx: i32, out: i32, assets: i32) -> R<i32> {
    let def = g(g(root, "graph"), "handoff");
    let files = list(def, "files")?;
    let limit = num(g(def, "chunkBytes"))? as usize;
    if !eq(g(def, "type"), "prism.workspace.handoff.v1")
        || !eq(g(def, "visibility"), "private")
        || !eq(g(def, "target"), "uor://uor/containers")
        || !eq(g(def, "publisher"), "uor://uor.foundation")
        || !(1024..=38500).contains(&limit)
        || val_len(files) != 3
    {
        return Err("INVALID_HANDOFF_POLICY");
    }
    let identity = json_new_obj();
    for k in [
        "parentRevision",
        "sourceBlake3",
        "baseSource",
        "libraryBlake3",
        "bundleBlake3",
        "checkpointBlake3",
        "reviewSubjectBlake3",
    ] {
        put(identity, k, g(out, k));
    }
    for k in ["type", "target", "publisher"] {
        put(identity, k, g(def, k))
    }
    for k in ["operations", "summary"] {
        put(identity, k, g(ctx, k))
    }
    put(identity, "targetVersion", g(root, "version"));
    put(identity, "kernelSha256", g(g(out, "kernel"), "sha256"));
    put(
        identity,
        "ruleTableKappa",
        g(g(out, "kernel"), "ruleTableKappa"),
    );
    let id = str_concat(s("release-"), blake3_hex(json_stringify(identity, 1)));
    let uploads = json_new_arr();
    let manifest = json_new_arr();
    let selected = g(ctx, "index");
    let index = if selected == 0 {
        0
    } else {
        num(selected)? as usize
    };
    let mut count = 0;
    let mut seen = 0;
    for i in 0..val_len(files) {
        let slot = json_at(files, i);
        let path = g(slot, "path");
        let role = g(slot, "role");
        let (body, mime, bit) = if eq(role, "revision") && eq(path, EDIT) {
            (json_stringify(g(out, "checkpoint"), 1), s(MIME), 1)
        } else {
            let item = json_get(assets, path);
            let bit = if eq(role, "interface") && eq(path, UI) {
                2
            } else if eq(role, "controller") && eq(path, DRIVER) {
                4
            } else {
                return Err("INVALID_HANDOFF_TARGET");
            };
            (g(item, "bodyText"), g(item, "contentType"), bit)
        };
        seen |= bit;
        let bytes = utf8(body)?;
        let mut from = 0;
        let chunks = json_new_arr();
        while from < bytes.len() {
            let mut to = bytes.len().min(from + limit);
            while to < bytes.len() && to > from && (bytes[to] & 192) == 128 {
                to -= 1;
            }
            if to == from {
                return Err("BAD_CHUNK_BOUNDARY");
            }
            let chunk = json_new_obj();
            int(chunk, "chunkIndex", val_len(chunks));
            int(chunk, "rawBytes", to - from);
            let raw = mem_to_bytes(bytes.as_ptr().add(from), to - from);
            put(chunk, "blake3", digest(raw));
            json_push(chunks, chunk);
            from = to;
        }
        let file = json_new_obj();
        put(file, "path", path);
        put(file, "contentType", mime);
        int(file, "rawBytes", bytes.len());
        put(file, "blake3", digest(body));
        put(file, "chunks", chunks);
        int(file, "chunkCount", val_len(chunks));
        json_push(manifest, file);
        from = 0;
        for j in 0..val_len(chunks) {
            let n = num(g(json_at(chunks, j), "rawBytes"))? as usize;
            if json_to_i32(g(ctx, "includeUploads")) == 1 || (selected != 0 && index == count) {
                let tool = request(s("put_artifact"), id);
                let args=g(tool,"arguments");
                put(args, "path", path);
                put(args, "contentType", mime);
                int(args, "chunkIndex", j);
                int(args, "chunkCount", val_len(chunks));
                put(
                    args,
                    "contentBase64",
                    b64_encode(mem_to_bytes(bytes.as_ptr().add(from), n), 0),
                );
                json_push(uploads, tool);
            }
            from += n;
            count += 1;
        }
    }
    if seen != 7 {
        return Err("INVALID_HANDOFF_TARGET");
    }
    if selected != 0 && index >= count {
        return Err("UNKNOWN_PART");
    }
    let finish = request(s("put"), id);
    let args=g(finish,"arguments");
    for k in ["operations", "summary", "targetVersion"] {
        put(args, k, g(identity, k));
    }
    st(args, "kind", "prism.workspace.handoff.v1");
    put(args, "bundleRebuild", json_from_bool(1));
    put(args, "releaseKappa", g(identity, "bundleBlake3"));
    put(args, "candidateRevision", g(identity, "sourceBlake3"));
    put(args, "expectedRevision", g(identity, "parentRevision"));
    put(args, "artifactManifest", manifest);
    put(out, "binding", identity);
    put(out, "finish", finish);
    put(out, "uploads", uploads);
    int(out, "uploadCount", count);
    Ok(out)
}
