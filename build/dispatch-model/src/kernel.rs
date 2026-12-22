// Extended Prism edge kernel. Source is always resolved by the host from its own bundle.
#![no_std]
#![allow(static_mut_refs)]
#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    core::arch::wasm32::unreachable()
}
#[link(wasm_import_module = "base")]
extern "C" {
    fn workspace_transition(state: i32, event: i32) -> i32;
    fn workspace_part_bytes() -> usize;
    fn digest_hex(out:*mut u8, data:*const u8, count:usize);
    fn edge_init(r: i32) -> i32;
    fn edge_step(r: i32) -> i32;
}
#[link(wasm_import_module = "uor_host")]
extern "C" {
    fn mem_to_str(p: *const u8, n: usize) -> i32;
    fn mem_to_bytes(p: *const u8, n: usize) -> i32;
    fn str_to_mem(h: i32, p: *mut u8, n: usize) -> usize;
    fn val_len(h: i32) -> usize;
    fn val_eq(a: i32, b: i32) -> i32;
    fn str_contains(a: i32, b: i32) -> i32;
    fn str_starts_with(a: i32, b: i32) -> i32;
    fn str_split_get(text:i32, sep:i32, index:i32)->i32;
    fn str_concat(a: i32, b: i32) -> i32;
    fn json_parse(h: i32) -> i32;
    fn json_clone(h: i32) -> i32;
    fn json_stringify(h: i32, c: i32) -> i32;
    fn json_new_obj() -> i32;
    fn json_new_arr() -> i32;
    fn json_push(a: i32, b: i32) -> i32;
    fn json_get(o: i32, k: i32) -> i32;
    fn json_set(o: i32, k: i32, v: i32) -> i32;
    fn json_del(o: i32, k: i32) -> i32;
    fn json_keys(o: i32) -> i32;
    fn json_at(a: i32, i: usize) -> i32;
    fn json_type(h: i32) -> i32;
    fn json_from_bool(v: i32) -> i32;
    fn json_from_i32(v: i32) -> i32;
    fn json_to_i32(h: i32) -> i32;
    fn bytes_to_mem(h: i32, p: *mut u8, n: usize) -> usize;
    fn b64_decode(h: i32, url: i32, text: i32) -> i32;
    fn b64_encode(h: i32, u: i32) -> i32;
    fn blake3_hex(h: i32) -> i32;
}
type R<T> = Result<T, &'static str>;
unsafe fn s(v: &str) -> i32 {
    mem_to_str(v.as_ptr(), v.len())
}
unsafe fn g(o: i32, k: &str) -> i32 {
    json_get(o, s(k))
}
unsafe fn put(o: i32, k: &str, v: i32) {
    json_set(o, s(k), v);
}
unsafe fn st(o: i32, k: &str, v: &str) {
    put(o, k, s(v))
}
unsafe fn int(o: i32, k: &str, v: usize) {
    put(o, k, json_from_i32(v as i32))
}
unsafe fn eq(h: i32, v: &str) -> bool {
    val_eq(h, s(v)) != 0
}
unsafe fn digest(h: i32) -> i32 {
    str_concat(s("blake3:"), blake3_hex(h))
}
unsafe fn num(h: i32) -> R<u32> {
    if json_type(h) != 2 || json_to_i32(h) < 0 || val_eq(h, json_from_i32(json_to_i32(h))) == 0 {
        return Err("EXPECTED_UNSIGNED_INTEGER");
    }
    Ok(json_to_i32(h) as u32)
}
unsafe fn list(o: i32, k: &str) -> R<i32> {
    let v = g(o, k);
    if json_type(v) != 4 {
        return Err("ARRAY_REQUIRED");
    }
    Ok(v)
}
include!("sha256.rs");
mod assemble;
mod draft;
mod workspace;
static mut ARGS: i32 = 0;
static mut ID: i32 = 0;
const LIBRARY: &str = "/artifacts/prism-runtime-library.json";
const SOURCE: &str = "/artifacts/prism-workspace-source.json";
unsafe fn response(result: R<i32>) -> i32 {
    match result {
        Ok(sc) => workspace_reply(ID, sc, 0),
        Err(code) => workspace_reply(ID, 0, s(code)),
    }
}
#[inline(never)]
unsafe fn workspace_reply(id:i32, data:i32, error:i32) -> i32 {
    let rpc = json_new_obj();
    st(rpc,"jsonrpc","2.0");
    put(rpc,"id",id);
    let envelope=json_new_obj();
    put(rpc,"result",envelope);
    let sc=if error!=0 {
        put(envelope,"isError",json_from_bool(1));
        let h=json_new_obj();
        put(h,"code",error);
        put(h,"generated",json_from_bool(0));
        h
    } else { data };
    let text = json_new_obj();
    st(text, "type", "text");
    // Keep binary bundle data in structuredContent only, so the string projection
    // does not duplicate a multi-megabyte object.
    if g(sc, "bundle") != 0 || g(sc, "uploads") != 0 {
        let summary = json_new_obj();
        for k in [
            "uploadCount",
            "bundleBlake3",
            "bundleBytes",
            "sourceBlake3",
            "releaseReady",
        ] {
            put(summary, k, g(sc, k));
        }
        put(text, "text", json_stringify(summary, 0));
    } else {
        put(text, "text", json_stringify(sc, 0));
    }
    let items = json_new_arr();
    json_push(items, text);
    put(envelope, "content", items);
    put(envelope, "structuredContent", sc);
    let out = json_new_obj();
    st(out, "op", "respond");
    int(out, "status", 200);
    let headers = json_new_obj();
    st(headers, "content-type", "application/json");
    st(headers, "cache-control", "no-store");
    put(out, "headers", headers);
    put(out, "body", json_stringify(rpc, 0));
    out
}
#[inline(never)]
unsafe fn workspace_call(req:i32) -> i32 {
    if eq(g(req, "method"), "POST") && eq(g(req, "pathname"), "/mcp") {
        let body = json_parse(g(req, "bodyText"));
        let params = g(body, "params");
        let args = g(params, "arguments");
        let action = g(args, "action");
        if eq(g(body, "jsonrpc"), "2.0")
            && eq(g(body, "method"), "tools/call")
            && eq(g(params, "name"), "prism_workspace_draft")
        {
            let call = json_new_obj();
            st(call,"kind","draft");
            put(call,"id",g(body,"id"));
            put(call,"args",args);
            return call;
        }
        if eq(g(body, "jsonrpc"), "2.0")
            && eq(g(body, "method"), "tools/call")
            && eq(g(params, "name"), "prism_compile")
            && (eq(action, "rebuild_workspace")
                || (eq(action, "assemble_kernel_bundle")
                    && eq(g(g(args, "context"), "source"), SOURCE)))
        {
            let call = json_new_obj();
            st(call,"kind","compile");
            put(call,"id",g(body,"id"));
            put(call,"args",args);
            let eff = json_new_obj();
            st(eff, "op", "batch");
            let ops = json_new_arr();
            for path in [SOURCE, LIBRARY] {
                let req = json_new_obj();
                st(req, "op", "fetch_cid");
                st(req, "path", path);
                json_push(ops, req);
            }
            put(eff, "ops", ops);
            put(call,"effect",eff);
            return call;
        }
    }
    0
}
#[no_mangle]
pub unsafe extern "C" fn workspace_init(req: i32) -> i32 {
    ARGS = 0;
    draft::reset();
    let call = workspace_call(req);
    if call != 0 {
        ID = g(call,"id");
        let args = g(call,"args");
        if eq(g(call,"kind"),"compile") {
            ARGS = args;
            return g(call,"effect");
        }
        if let Err(code) = draft::select(args) {
            return response(Err(code));
        }
    }
    draft::track(edge_init(req))
}
#[no_mangle]
pub unsafe extern "C" fn workspace_step(res: i32) -> i32 {
    if ARGS == 0 {
        return draft::next(res);
    }
    let args = ARGS;
    ARGS = 0;
    let results = g(res, "results");
    let source = json_at(results, 0);
    let lib = json_at(results, 1);
    if json_to_i32(g(source, "status")) != 200 || json_to_i32(g(lib, "status")) != 200 {
        return response(Err("WORKSPACE_SOURCE_UNAVAILABLE"));
    }
    response(workspace::generate(
        args,
        g(source, "bodyText"),
        g(lib, "bodyText"),
    ))
}

