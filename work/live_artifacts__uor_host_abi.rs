// AUTO-GENERATED from Prism model uor.edge.wasm-host.v2 (uor.wasm-host.abi.v2) — DO NOT HAND-EDIT
// Model Kappa: blake3:4ad5b477b45d88168ac2d84dde0df853cd6f94348fcab47a295aff3332ef90c1
#[link(wasm_import_module = "uor_host")]
extern "C" {
    fn mem_to_str(ptr: i32, len: i32) -> i32;
    fn str_to_mem(h: i32, ptr: i32, max: i32) -> i32;
    fn mem_to_bytes(ptr: i32, len: i32) -> i32;
    fn bytes_to_mem(h: i32, ptr: i32, max: i32) -> i32;
    fn val_len(h: i32) -> i32;
    fn val_eq(a: i32, b: i32) -> i32;
    fn str_concat(a: i32, b: i32) -> i32;
    fn str_contains(hay: i32, needle: i32) -> i32;
    fn str_starts_with(s: i32, pfx: i32) -> i32;
    fn str_slice(s: i32, start: i32, end: i32) -> i32;
    fn str_split_get(s: i32, sep: i32, idx: i32) -> i32;
    fn json_parse(h: i32) -> i32;
    fn json_stringify(h: i32, canonical: i32) -> i32;
    fn json_new_obj() -> i32;
    fn json_new_arr() -> i32;
    fn json_from_i32(n: i32) -> i32;
    fn json_from_bool(b: i32) -> i32;
    fn json_get(obj: i32, key: i32) -> i32;
    fn json_get_path(obj: i32, path: i32) -> i32;
    fn json_set(obj: i32, key: i32, val: i32) -> i32;
    fn json_del(obj: i32, key: i32) -> i32;
    fn json_clone(obj: i32) -> i32;
    fn json_push(arr: i32, val: i32) -> i32;
    fn json_at(arr: i32, idx: i32) -> i32;
    fn json_keys(obj: i32) -> i32;
    fn json_type(h: i32) -> i32;
    fn json_to_i32(h: i32) -> i32;
    fn b64_encode(h: i32, url_safe: i32) -> i32;
    fn b64_decode(h: i32, url_safe: i32, as_str: i32) -> i32;
    fn blake3_hex(h: i32) -> i32;
    fn now_sec() -> i32;
}
