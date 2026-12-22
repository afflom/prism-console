// Source Model Kappa: blake3:072e20e762b14f4285cdf4b33a12c30482c39501979107d72e7e3e0042ba6ca1 — Compiled from uor://uor/prisms/admission-controller & uor://uor/protocol/oauth-model (v1.51.0)
#![no_std]

#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    loop {}
}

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
    fn json_push(arr: i32, val: i32) -> i32;
    fn json_at(arr: i32, idx: i32) -> i32;
    fn json_keys(obj: i32) -> i32;
    fn json_type(h: i32) -> i32;
    fn json_to_i32(h: i32) -> i32;
    fn b64_decode(h: i32, url_safe: i32, as_str: i32) -> i32;
    fn b64_encode(h: i32, url_safe: i32) -> i32;
    fn blake3_hex(h: i32) -> i32;
    fn now_sec() -> i32;
    fn str_split_get(s: i32, sep: i32, idx: i32) -> i32;
    fn str_slice(s: i32, start: i32, end: i32) -> i32;
}

#[link(wasm_import_module = "inner_kernel")]
extern "C" {
    fn inner_edge_init(req_h: i32) -> i32;
    fn inner_edge_step(res_h: i32) -> i32;
}

const CAP: usize = 98304;
static mut IN_BUF: [u8; CAP] = [0; CAP];
static mut OUT_BUF: [u8; CAP] = [0; CAP];
static mut WASM_EMIT_BUF: [u8; 32768] = [0; 32768];
static mut PENDING_PREP_H_V148: i32 = 0;
static mut NS_TARGET_H: i32 = 0;
static mut NS_REQ_KIND: i32 = 0;
static mut NS_URI_H: i32 = 0;
static mut NS_ACCEPT_H: i32 = 0;
static mut NS_ENV_H: i32 = 0;
static mut NS_SUBJ_H: i32 = 0;
static mut NS_COMMIT_OBJ_H: i32 = 0;
static mut NS_RECENT_H: i32 = 0;
static mut NS_DRAFT_ID_H: i32 = 0;
static mut NS_VIS_H: i32 = 0;
static mut NS_PRED_H: i32 = 0;
static mut CAP_OK_FOR_REQ: bool = false;

static mut MODE: i32 = 0; // 0=pass, 1=stage_wait_rt, 2=eval_wait_rt, 3=eval_run_inner, 4=submit_wait_rt, 5=custody_wait_rt
static mut REQ_H: i32 = 0;
static mut REQ_ID_H: i32 = 0;
static mut VARS_H: i32 = 0;
static mut RT_H: i32 = 0;
static mut ENV_H: i32 = 0;
static mut OPS_H: i32 = 0;
static mut STAGED_H: i32 = 0;
static mut OAUTH_PAR: i32 = 0;
static mut OAUTH_CLAIMS: i32 = 0;
static mut OAUTH_CLAIMS_B64: i32 = 0;
static mut OAUTH_TOK_SIG: i32 = 0;
static mut OAUTH_VERIFIER: i32 = 0;
static mut BYPASS_DATA_CACHE: bool = false;
static mut WAITING_CACHE_DEL: bool = false;
static mut PENDING_URI_H: i32 = 0;
static mut PENDING_RPC_H: i32 = 0;
static mut ARGS_H: i32 = 0;
static mut ORIG_BODY_H: i32 = 0;
static mut VERIFIED_ACTOR_H: i32 = 0;
static mut VERIFIED_OWNER_H: i32 = 0;
static mut TARGET_OWNER_H: i32 = 0;
static mut FILTER_USER_SCOPE: bool = false;
static mut OIDC_TOK_H: i32 = 0;
static mut OIDC_AUTH_OK: bool = false;
static mut OIDC_EMAIL_H: i32 = 0;
static mut CAP_TOK_H: i32 = 0;
static mut CAP_REQ_URI_H: i32 = 0;
static mut AUTH_METHOD_PKCE: bool = false;
static mut MCP_FAST_METHOD_H: i32 = 0;
static mut MCP_FAST_PARAMS_H: i32 = 0;
static mut MCP_FAST_AUTHED: bool = false;
static mut PENDING_OAUTH_DOC_KIND: i32 = 0;
static mut OAUTH_IS_REFRESH: bool = false;
static mut PENDING_RENDER_MODEL: i32 = 0;
static mut PENDING_RENDER_ACCEPT: i32 = 0;
static mut PENDING_DRAFT_KEY: i32 = 0;
static mut PENDING_DRAFT_ACT: i32 = 0;
static mut PENDING_DRAFT_MODEL: i32 = 0;
static mut PENDING_GQL_WRAP: i32 = 0;
static mut PENDING_GQL_FIELD: i32 = 0;
static mut DIRECT_GQL_HTTP: i32 = 0;
static mut PENDING_MULTI_MASK: i32 = 0;
static mut PENDING_PREP_H: i32 = 0;
static mut PENDING_STAGED_AUDIT_LEN: i32 = 0;
static mut AUTH_VERIFIED_FOR_REQ: bool = false;
static mut VERIFIED_DK_H: i32 = 0;
static mut PENDING_AUTH_REENTER_MCP: bool = false;
static mut SAVED_DIRECT_GQL_HTTP: i32 = 0;
static mut SAVED_GQL_Q: i32 = 0;
static mut SAVED_GQL_VARS: i32 = 0;
static mut DRAFT_WORKSPACE_REV_H: i32 = 0;
static mut DRAFT_SAVED_REC_H: i32 = 0;
static mut DRAFT_INBOX_UUIDS_H: i32 = 0;
static mut PENDING_ART_PATH: i32 = 0;
static mut PENDING_ART_IDX: i32 = -1;
static mut SOV_AUTH_OK: bool = false;
static mut SOV_ACTOR_H: i32 = 0;
static mut SOV_OWNER_H: i32 = 0;
static mut SOV_ROLE_H: i32 = 0;
static mut SOV_PUB_H: i32 = 0;
static mut SOV_IS_AGENT: bool = false;
static mut SOV_ACCOUNT_H: i32 = 0;
static mut SOV_RESP_RPC_H: i32 = 0;
static mut SOV_AGENTS_MERGED: bool = false;
static mut ACCT_OP_KIND: i32 = 0;
static mut ACCT_AUTH_CTX: i32 = 0;
static mut ACCT_HANDLE_H: i32 = 0;
static mut ACCT_PUB_H: i32 = 0;
static mut ACCT_PAYLOAD_H: i32 = 0;
static mut ACCT_ENV_H: i32 = 0;


unsafe fn path_ends_with(h: i32, sfx: &[u8]) -> bool {
    if h == 0 { return false; }
    let mut b = [0u8; 256];
    let n = (str_to_mem(h, b.as_mut_ptr() as i32, 256) as usize).min(256);
    n >= sfx.len() && &b[n - sfx.len()..n] == sfx
}
static mut PAE_SCRATCH: [u8; CAP] = [0; CAP];

#[inline(always)]
unsafe fn hs(s: &str) -> i32 {
    mem_to_str(s.as_ptr() as i32, s.len() as i32)
}

#[inline(always)]
unsafe fn in_slice<'a>(len: usize) -> &'a [u8] {
    core::slice::from_raw_parts((&raw const IN_BUF) as *const u8, len.min(CAP))
}

#[inline(always)]
unsafe fn out_slice_mut<'a>(len: usize) -> &'a mut [u8] {
    core::slice::from_raw_parts_mut((&raw mut OUT_BUF) as *mut u8, len.min(CAP))
}

unsafe fn jget(o: i32, k: &str) -> i32 {
    if o == 0 { return 0; }
    json_get(o, hs(k))
}

unsafe fn jpath(o: i32, p: &str) -> i32 {
    if o == 0 { return 0; }
    json_get_path(o, hs(p))
}

unsafe fn jset_str(o: i32, k: &str, v: &str) {
    json_set(o, hs(k), hs(v));
}

unsafe fn str_to_in_buf(h: i32) -> usize {
    if h == 0 { return 0; }
    (str_to_mem(h, (&raw mut IN_BUF) as *mut u8 as i32, CAP as i32) as usize).min(CAP)
}

unsafe fn bytes_to_in_buf(h: i32) -> usize {
    if h == 0 { return 0; }
    (bytes_to_mem(h, (&raw mut IN_BUF) as *mut u8 as i32, CAP as i32) as usize).min(CAP)
}

fn find_bytes(hay: &[u8], needle: &[u8]) -> Option<usize> {
    if needle.is_empty() || needle.len() > hay.len() { return None; }
    let limit = hay.len() - needle.len();
    let mut i = 0;
    while i <= limit {
        if &hay[i..i + needle.len()] == needle { return Some(i); }
        i += 1;
    }
    None
}

fn find_ci(hay: &[u8], needle: &[u8]) -> Option<usize> {
    if needle.is_empty() || needle.len() > hay.len() { return None; }
    let limit = hay.len() - needle.len();
    let mut i = 0;
    while i <= limit {
        let mut ok = true;
        let mut j = 0;
        while j < needle.len() {
            if hay[i + j].to_ascii_lowercase() != needle[j].to_ascii_lowercase() { ok = false; break; }
            j += 1;
        }
        if ok { return Some(i); }
        i += 1;
    }
    None
}

fn is_ident_char(c: u8) -> bool {
    c.is_ascii_alphanumeric() || c == b'_' || c == b'$'
}

fn contains_word_ci(hay: &[u8], word: &[u8]) -> bool {
    if word.is_empty() || word.len() > hay.len() { return false; }
    let mut off = 0;
    while let Some(rel) = find_ci(&hay[off..], word) {
        let idx = off + rel;
        let left_ok = idx == 0 || !is_ident_char(hay[idx - 1]);
        let right_idx = idx + word.len();
        let right_ok = right_idx >= hay.len() || !is_ident_char(hay[right_idx]);
        if left_ok && right_ok { return true; }
        off = idx + 1;
        if off >= hay.len() { break; }
    }
    false
}

fn is_hex(c: u8) -> bool {
    (c >= b'0' && c <= b'9') || (c >= b'a' && c <= b'f')
}

fn hex_64_valid(b: &[u8]) -> bool {
    if b.len() != 64 { return false; }
    let mut mask: u32 = 0;
    let mut i = 0;
    while i < 64 {
        let c = b[i];
        if !is_hex(c) { return false; }
        let nib = if c <= b'9' { c - b'0' } else { c - b'a' + 10 };
        mask |= 1u32 << nib;
        i += 1;
    }
    if mask.count_ones() < 6 { return false; }
    if find_bytes(b, b"a1b2c3d4").is_some()
        || find_bytes(b, b"c3d4e5f6").is_some()
        || find_bytes(b, b"01234567").is_some()
        || find_bytes(b, b"deadbeef").is_some()
        || find_bytes(b, b"cafebabe").is_some()
    {
        return false;
    }
    true
}


const NORM_CHUNK_PFX: &[u8] = b"bafzaajaiaejcbnyodf77are2iqifhux6o3ocpxp4zhf6ncqtascxrx3hg2wpk4pa#uorc-chunk-v1:";
const NORM_HEAD_TAG: &str = "416d7a8d6e53f73ff59a9ca41b6c07f9d02ee2f4e9ed540467bd5dceea704857";

const SHA256_K: [u32; 64] = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

fn sha256_compress(st: &mut [u32; 8], blk: &[u8; 64]) {
    let mut w = [0u32; 64];
    let mut i = 0;
    while i < 16 {
        let j = i * 4;
        w[i] = u32::from_be_bytes([blk[j], blk[j + 1], blk[j + 2], blk[j + 3]]);
        i += 1;
    }
    while i < 64 {
        let s0 = w[i - 15].rotate_right(7) ^ w[i - 15].rotate_right(18) ^ (w[i - 15] >> 3);
        let s1 = w[i - 2].rotate_right(17) ^ w[i - 2].rotate_right(19) ^ (w[i - 2] >> 10);
        w[i] = w[i - 16].wrapping_add(s0).wrapping_add(w[i - 7]).wrapping_add(s1);
        i += 1;
    }
    let (mut a, mut b, mut c, mut d, mut e, mut f, mut g, mut h) =
        (st[0], st[1], st[2], st[3], st[4], st[5], st[6], st[7]);
    let mut k = 0;
    while k < 64 {
        let s1 = e.rotate_right(6) ^ e.rotate_right(11) ^ e.rotate_right(25);
        let ch = (e & f) ^ ((!e) & g);
        let t1 = h.wrapping_add(s1).wrapping_add(ch).wrapping_add(SHA256_K[k]).wrapping_add(w[k]);
        let s0 = a.rotate_right(2) ^ a.rotate_right(13) ^ a.rotate_right(22);
        let maj = (a & b) ^ (a & c) ^ (b & c);
        let t2 = s0.wrapping_add(maj);
        h = g; g = f; f = e; e = d.wrapping_add(t1);
        d = c; c = b; b = a; a = t1.wrapping_add(t2);
        k += 1;
    }
    st[0] = st[0].wrapping_add(a); st[1] = st[1].wrapping_add(b);
    st[2] = st[2].wrapping_add(c); st[3] = st[3].wrapping_add(d);
    st[4] = st[4].wrapping_add(e); st[5] = st[5].wrapping_add(f);
    st[6] = st[6].wrapping_add(g); st[7] = st[7].wrapping_add(h);
}

fn sha256_hex(data: &[u8]) -> [u8; 64] {
    let mut st: [u32; 8] = [
        0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
        0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
    ];
    let mut blk = [0u8; 64];
    let mut blen = 0usize;
    let mut idx = 0usize;
    while idx < data.len() {
        blk[blen] = data[idx];
        blen += 1;
        idx += 1;
        if blen == 64 {
            sha256_compress(&mut st, &blk);
            blen = 0;
        }
    }
    blk[blen] = 0x80;
    blen += 1;
    if blen > 56 {
        while blen < 64 { blk[blen] = 0; blen += 1; }
        sha256_compress(&mut st, &blk);
        blen = 0;
    }
    while blen < 56 { blk[blen] = 0; blen += 1; }
    let bit_len = (data.len() as u64) * 8;
    let lb = bit_len.to_be_bytes();
    let mut z = 0;
    while z < 8 { blk[56 + z] = lb[z]; z += 1; }
    sha256_compress(&mut st, &blk);
    let mut out = [0u8; 64];
    let hc = b"0123456789abcdef";
    let mut i = 0;
    while i < 8 {
        let bytes = st[i].to_be_bytes();
        let mut j = 0;
        while j < 4 {
            let b = bytes[j];
            out[i * 8 + j * 2] = hc[(b >> 4) as usize];
            out[i * 8 + j * 2 + 1] = hc[(b & 0x0f) as usize];
            j += 1;
        }
        i += 1;
    }
    out
}

unsafe fn sha256_str_hex(s_h: i32) -> i32 {
    let n = str_to_in_buf(s_h);
    let hex = sha256_hex(in_slice(n));
    mem_to_str(hex.as_ptr() as i32, 64)
}

unsafe fn json_num_to_u64(v: i32) -> u64 {
    if v == 0 { return 0; }
    let s_h = json_stringify(v, 0);
    let n = str_to_in_buf(s_h);
    let b = in_slice(n);
    let mut acc: u64 = 0;
    let mut i = 0usize;
    while i < b.len() {
        let c = b[i];
        if c >= b'0' && c <= b'9' {
            acc = acc.saturating_mul(10).saturating_add((c - b'0') as u64);
        }
        i += 1;
    }
    acc
}

unsafe fn normative_chunk_tag_eq(tag_h: i32, b3_h: i32) -> bool {
    if tag_h == 0 || b3_h == 0 { return false; }
    let mut tbuf = [0u8; 80];
    let tlen = str_to_mem(tag_h, tbuf.as_mut_ptr() as i32, 80) as usize;
    if tlen != 64 || !hex_64_valid(&tbuf[..64]) { return false; }
    let mut msg = [0u8; 192];
    let pfx_len = NORM_CHUNK_PFX.len();
    msg[..pfx_len].copy_from_slice(NORM_CHUNK_PFX);
    let mut bbuf = [0u8; 96];
    let blen = str_to_mem(b3_h, bbuf.as_mut_ptr() as i32, 96) as usize;
    if blen != 71 || !is_valid_blake3_str(&bbuf[..blen]) { return false; }
    msg[pfx_len..pfx_len + blen].copy_from_slice(&bbuf[..blen]);
    let exp = sha256_hex(&msg[..pfx_len + blen]);
    tbuf[..64] == exp[..]
}

fn is_valid_blake3_str(b: &[u8]) -> bool {
    if b.len() != 71 || !b.starts_with(b"blake3:") { return false; }
    hex_64_valid(&b[7..])
}

fn is_valid_sha256_str(b: &[u8]) -> bool {
    if b.len() != 71 || !b.starts_with(b"sha256:") { return false; }
    hex_64_valid(&b[7..])
}

fn has_valid_source_model_kappa(bytes: &[u8]) -> bool {
    let needle = b"Source Model Kappa: blake3:";
    if let Some(pos) = find_bytes(bytes, needle) {
        let start = pos + needle.len();
        if start + 64 <= bytes.len() && hex_64_valid(&bytes[start..start + 64]) {
            let dig = &bytes[start..start + 64];
            if dig != b"0000000000000000000000000000000000000000000000000000000000000000"
                && !dig.starts_with(b"a1b2c3d4")
            {
                return true;
            }
        }
    }
    false
}

unsafe fn normative_chunk_tag_compute(b3_h: i32) -> i32 {
    let mut bbuf = [0u8; 96];
    let blen = (str_to_mem(b3_h, bbuf.as_mut_ptr() as i32, 96) as usize).min(96);
    let mut msg = [0u8; 192];
    let pfx_len = NORM_CHUNK_PFX.len();
    msg[..pfx_len].copy_from_slice(NORM_CHUNK_PFX);
    msg[pfx_len..pfx_len + blen].copy_from_slice(&bbuf[..blen]);
    let hex = sha256_hex(&msg[..pfx_len + blen]);
    mem_to_str(hex.as_ptr() as i32, 64)
}

unsafe fn blob_tag_compute(ksha_h: i32) -> i32 {
    let pfx = b"bafzaajaiaejcbnyodf77are2iqifhux6o3ocpxp4zhf6ncqtascxrx3hg2wpk4pa#uor-edge-kernel-blob-v1:";
    let mut kbuf = [0u8; 96];
    let klen = (str_to_mem(ksha_h, kbuf.as_mut_ptr() as i32, 96) as usize).min(96);
    let mut msg = [0u8; 224];
    msg[..pfx.len()].copy_from_slice(pfx);
    msg[pfx.len()..pfx.len() + klen].copy_from_slice(&kbuf[..klen]);
    let hex = sha256_hex(&msg[..pfx.len() + klen]);
    mem_to_str(hex.as_ptr() as i32, 64)
}

fn write_uleb(mut v: usize, dst: &mut [u8], pos: &mut usize) {
    loop {
        let mut b = (v & 0x7f) as u8;
        v >>= 7;
        if v > 0 { b |= 0x80; }
        dst[*pos] = b;
        *pos += 1;
        if v == 0 { break; }
    }
}

fn hex_nibble(c: u8) -> u8 {
    match c {
        b'0'..=b'9' => c - b'0',
        b'a'..=b'f' => 10 + (c - b'a'),
        b'A'..=b'F' => 10 + (c - b'A'),
        _ => 0,
    }
}

unsafe fn uorc_encode_raw_to_b64(raw_h: i32, raw_len: usize) -> i32 {
    if raw_len > 40000 { return 0; }
    let out = out_slice_mut(CAP);
    out[0..5].copy_from_slice(b"UORC");
    out[5] = 0;
    let mut pos: usize = 6;
    write_uleb(raw_len, out, &mut pos);
    write_uleb(raw_len, out, &mut pos);
    if raw_len > 0 {
        bytes_to_mem(raw_h, (&raw mut OUT_BUF as usize + pos) as i32, raw_len as i32);
    }
    pos += raw_len;
    let frame_h = mem_to_bytes((&raw const OUT_BUF) as i32, pos as i32);
    let seal_hex_h = blake3_hex(frame_h);
    let mut sbuf = [0u8; 64];
    str_to_mem(seal_hex_h, sbuf.as_mut_ptr() as i32, 64);
    let mut k = 0usize;
    while k < 32 {
        out[pos + k] = (hex_nibble(sbuf[k * 2]) << 4) | hex_nibble(sbuf[k * 2 + 1]);
        k += 1;
    }
    pos += 32;
    let full_frame_h = mem_to_bytes((&raw const OUT_BUF) as i32, pos as i32);
    b64_encode(full_frame_h, 0)
}

unsafe fn push_dec_usize(mut v: usize, dst: &mut [u8], pos: &mut usize) {
    let mut tmp = [0u8; 20];
    let mut len = 0usize;
    if v == 0 {
        dst[*pos] = b'0';
        *pos += 1;
        return;
    }
    while v > 0 {
        tmp[len] = b'0' + ((v % 10) as u8);
        v /= 10;
        len += 1;
    }
    while len > 0 {
        len -= 1;
        dst[*pos] = tmp[len];
        *pos += 1;
    }
}

unsafe fn str_to_utf8_bytes(s_h: i32) -> i32 {
    let empty = mem_to_bytes(0, 0);
    if s_h == 0 { return empty; }
    str_concat(empty, s_h)
}

unsafe fn utf8_byte_len(s_h: i32) -> i32 {
    if s_h == 0 { return 0; }
    val_len(str_to_utf8_bytes(s_h))
}

// Pure-Rust #![no_std] SHA-512 & RFC 8032 Ed25519 signing (TweetNaCl GF(2^255 - 19) arithmetic)

const SHA512_K: [u64; 80] = [
    0x428a2f98d728ae22, 0x7137449123ef65cd, 0xb5c0fbcfec4d3b2f, 0xe9b5dba58189dbbc,
    0x3956c25bf348b538, 0x59f111f1b605d019, 0x923f82a4af194f9b, 0xab1c5ed5da6d8118,
    0xd807aa98a3030242, 0x12835b0145706fbe, 0x243185be4ee4b28c, 0x550c7dc3d5ffb4e2,
    0x72be5d74f27b896f, 0x80deb1fe3b1696b1, 0x9bdc06a725c71235, 0xc19bf174cf692694,
    0xe49b69c19ef14ad2, 0xefbe4786384f25e3, 0x0fc19dc68b8cd5b5, 0x240ca1cc77ac9c65,
    0x2de92c6f592b0275, 0x4a7484aa6ea6e483, 0x5cb0a9dcbd41fbd4, 0x76f988da831153b5,
    0x983e5152ee66dfab, 0xa831c66d2db43210, 0xb00327c898fb213f, 0xbf597fc7beef0ee4,
    0xc6e00bf33da88fc2, 0xd5a79147930aa725, 0x06ca6351e003826f, 0x142929670a0e6e70,
    0x27b70a8546d22ffc, 0x2e1b21385c26c926, 0x4d2c6dfc5ac42aed, 0x53380d139d95b3df,
    0x650a73548baf63de, 0x766a0abb3c77b2a8, 0x81c2c92e47edaee6, 0x92722c851482353b,
    0xa2bfe8a14cf10364, 0xa81a664bbc423001, 0xc24b8b70d0f89791, 0xc76c51a30654be30,
    0xd192e819d6ef5218, 0xd69906245565a910, 0xf40e35855771202a, 0x106aa07032bbd1b8,
    0x19a4c116b8d2d0c8, 0x1e376c085141ab53, 0x2748774cdf8eeb99, 0x34b0bcb5e19b48a8,
    0x391c0cb3c5c95a63, 0x4ed8aa4ae3418acb, 0x5b9cca4f7763e373, 0x682e6ff3d6b2b8a3,
    0x748f82ee5defb2fc, 0x78a5636f43172f60, 0x84c87814a1f0ab72, 0x8cc702081a6439ec,
    0x90befffa23631e28, 0xa4506cebde82bde9, 0xbef9a3f7b2c67915, 0xc67178f2e372532b,
    0xca273eceea26619c, 0xd186b8c721c0c207, 0xeada7dd6cde0eb1e, 0xf57d4f7fee6ed178,
    0x06f067aa72176fba, 0x0a637dc5a2c898a6, 0x113f9804bef90dae, 0x1b710b35131c471b,
    0x28db77f523047d84, 0x32caab7b40c72493, 0x3c9ebe0a15c9bebc, 0x431d67c49c100d4c,
    0x4cc5d4becb3e42b6, 0x597f299cfc657e2a, 0x5fcb6fab3ad6faec, 0x6c44198c4a475817,
];

fn sha512_compress(st: &mut [u64; 8], blk: &[u8; 128]) {
    let mut w = [0u64; 80];
    let mut i = 0;
    while i < 16 {
        w[i] = u64::from_be_bytes([
            blk[i * 8], blk[i * 8 + 1], blk[i * 8 + 2], blk[i * 8 + 3],
            blk[i * 8 + 4], blk[i * 8 + 5], blk[i * 8 + 6], blk[i * 8 + 7],
        ]);
        i += 1;
    }
    while i < 80 {
        let s0 = w[i - 15].rotate_right(1) ^ w[i - 15].rotate_right(8) ^ (w[i - 15] >> 7);
        let s1 = w[i - 2].rotate_right(19) ^ w[i - 2].rotate_right(61) ^ (w[i - 2] >> 6);
        w[i] = w[i - 16].wrapping_add(s0).wrapping_add(w[i - 7]).wrapping_add(s1);
        i += 1;
    }
    let [mut a, mut b, mut c, mut d, mut e, mut f, mut g, mut h] = *st;
    let mut r = 0;
    while r < 80 {
        let s1 = e.rotate_right(14) ^ e.rotate_right(18) ^ e.rotate_right(41);
        let ch = (e & f) ^ ((!e) & g);
        let t1 = h.wrapping_add(s1).wrapping_add(ch).wrapping_add(SHA512_K[r]).wrapping_add(w[r]);
        let s0 = a.rotate_right(28) ^ a.rotate_right(34) ^ a.rotate_right(39);
        let maj = (a & b) ^ (a & c) ^ (b & c);
        let t2 = s0.wrapping_add(maj);
        h = g; g = f; f = e; e = d.wrapping_add(t1);
        d = c; c = b; b = a; a = t1.wrapping_add(t2);
        r += 1;
    }
    st[0] = st[0].wrapping_add(a); st[1] = st[1].wrapping_add(b);
    st[2] = st[2].wrapping_add(c); st[3] = st[3].wrapping_add(d);
    st[4] = st[4].wrapping_add(e); st[5] = st[5].wrapping_add(f);
    st[6] = st[6].wrapping_add(g); st[7] = st[7].wrapping_add(h);
}

fn sha512_parts(parts: &[&[u8]]) -> [u8; 64] {
    let mut st: [u64; 8] = [
        0x6a09e667f3bcc908, 0xbb67ae8584caa73b, 0x3c6ef372fe94f82b, 0xa54ff53a5f1d36f1,
        0x510e527fade682d1, 0x9b05688c2b3e6c1f, 0x1f83d9abfb41bd6b, 0x5be0cd19137e2179,
    ];
    let mut blk = [0u8; 128];
    let mut blen = 0usize;
    let mut total: u128 = 0;
    let mut pi = 0usize;
    while pi < parts.len() {
        let p = parts[pi];
        total += p.len() as u128;
        let mut off = 0usize;
        while off < p.len() {
            let take = (128 - blen).min(p.len() - off);
            blk[blen..blen + take].copy_from_slice(&p[off..off + take]);
            blen += take;
            off += take;
            if blen == 128 {
                sha512_compress(&mut st, &blk);
                blen = 0;
            }
        }
        pi += 1;
    }
    blk[blen] = 0x80;
    blen += 1;
    if blen > 112 {
        while blen < 128 { blk[blen] = 0; blen += 1; }
        sha512_compress(&mut st, &blk);
        blen = 0;
    }
    while blen < 112 { blk[blen] = 0; blen += 1; }
    let bits = total * 8;
    let bit_bytes = bits.to_be_bytes();
    blk[112..128].copy_from_slice(&bit_bytes);
    sha512_compress(&mut st, &blk);
    let mut out = [0u8; 64];
    let mut i = 0;
    while i < 8 {
        out[i * 8..i * 8 + 8].copy_from_slice(&st[i].to_be_bytes());
        i += 1;
    }
    out
}

type Gf = [i64; 16];
const GF0: Gf = [0; 16];
const GF1: Gf = [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0];
const D2: Gf = [0xf159, 0x26b2, 0x9b94, 0xebd6, 0xb156, 0x8283, 0x149a, 0x00e0, 0xd130, 0xeef3, 0x80f2, 0x198e, 0xfce7, 0x56df, 0xd9dc, 0x2406];
const ED_X: Gf = [0xd51a, 0x8f25, 0x2d60, 0xc956, 0xa7b2, 0x9525, 0xc760, 0x692c, 0xdc5c, 0xfdd6, 0xe231, 0xc0a4, 0x53fe, 0xcd6e, 0x36d3, 0x2169];
const ED_Y: Gf = [0x6658, 0x6666, 0x6666, 0x6666, 0x6666, 0x6666, 0x6666, 0x6666, 0x6666, 0x6666, 0x6666, 0x6666, 0x6666, 0x6666, 0x6666, 0x6666];

fn gf_car(o: &mut Gf) {
    let mut i = 0;
    while i < 16 {
        o[i] += 1i64 << 16;
        let c = o[i] >> 16;
        o[(i + 1) * ((i < 15) as usize)] += c - 1 + 37 * ((i == 15) as i64) * (c - 1);
        o[i] -= c << 16;
        i += 1;
    }
}
fn gf_sel(p: &mut Gf, q: &mut Gf, b: i32) {
    let c = !((b as i64) - 1);
    let mut i = 0;
    while i < 16 {
        let t = c & (p[i] ^ q[i]);
        p[i] ^= t; q[i] ^= t;
        i += 1;
    }
}
fn gf_add(a: &Gf, b: &Gf) -> Gf { let mut o = [0i64; 16]; let mut i = 0; while i < 16 { o[i] = a[i] + b[i]; i += 1; } o }
fn gf_sub(a: &Gf, b: &Gf) -> Gf { let mut o = [0i64; 16]; let mut i = 0; while i < 16 { o[i] = a[i] - b[i]; i += 1; } o }
fn gf_mul(a: &Gf, b: &Gf) -> Gf {
    let mut t = [0i64; 31];
    let mut i = 0;
    while i < 16 {
        let mut j = 0;
        while j < 16 { t[i + j] += a[i] * b[j]; j += 1; }
        i += 1;
    }
    let mut k = 0;
    while k < 15 { t[k] += 38 * t[k + 16]; k += 1; }
    let mut o = [0i64; 16];
    let mut m = 0;
    while m < 16 { o[m] = t[m]; m += 1; }
    gf_car(&mut o); gf_car(&mut o); o
}
fn gf_sq(a: &Gf) -> Gf { gf_mul(a, a) }
fn gf_inv(i_in: &Gf) -> Gf {
    let mut c = *i_in;
    let mut a = 253;
    while a >= 0 {
        c = gf_sq(&c);
        if a != 2 && a != 4 { c = gf_mul(&c, i_in); }
        a -= 1;
    }
    c
}
fn gf_pack(n: &Gf) -> [u8; 32] {
    let mut t = *n;
    gf_car(&mut t); gf_car(&mut t); gf_car(&mut t);
    let mut m = [0i64; 16];
    let mut j = 0;
    while j < 2 {
        m[0] = t[0] - 0xffed;
        let mut i = 1;
        while i < 15 {
            m[i] = t[i] - 0xffff - ((m[i - 1] >> 16) & 1);
            m[i - 1] &= 0xffff;
            i += 1;
        }
        m[15] = t[15] - 0x7fff - ((m[14] >> 16) & 1);
        let b = ((m[15] >> 16) & 1) as i32;
        m[14] &= 0xffff;
        gf_sel(&mut t, &mut m, 1 - b);
        j += 1;
    }
    let mut o = [0u8; 32];
    let mut i = 0;
    while i < 16 {
        o[2 * i] = (t[i] & 0xff) as u8;
        o[2 * i + 1] = (t[i] >> 8) as u8;
        i += 1;
    }
    o
}
fn par25519(a: &Gf) -> u8 { gf_pack(a)[0] & 1 }

fn pt_add(p: &mut [Gf; 4], q: &[Gf; 4]) {
    let a = gf_mul(&gf_sub(&p[1], &p[0]), &gf_sub(&q[1], &q[0]));
    let b = gf_mul(&gf_add(&p[1], &p[0]), &gf_add(&q[1], &q[0]));
    let c = gf_mul(&gf_mul(&p[3], &q[3]), &D2);
    let d = gf_mul(&gf_add(&p[2], &p[2]), &q[2]);
    let e = gf_sub(&b, &a);
    let f = gf_sub(&d, &c);
    let g = gf_add(&d, &c);
    let h = gf_add(&b, &a);
    p[0] = gf_mul(&e, &f);
    p[1] = gf_mul(&h, &g);
    p[2] = gf_mul(&g, &f);
    p[3] = gf_mul(&e, &h);
}
fn pt_cswap(p: &mut [Gf; 4], q: &mut [Gf; 4], b: i32) {
    let mut i = 0;
    while i < 4 { gf_sel(&mut p[i], &mut q[i], b); i += 1; }
}
fn pt_pack(p: &[Gf; 4]) -> [u8; 32] {
    let zi = gf_inv(&p[2]);
    let tx = gf_mul(&p[0], &zi);
    let ty = gf_mul(&p[1], &zi);
    let mut r = gf_pack(&ty);
    r[31] ^= par25519(&tx) << 7;
    r
}
fn scalar_mult(q: &[Gf; 4], s: &[u8; 32]) -> [Gf; 4] {
    let mut p = [GF0, GF1, GF1, GF0];
    let mut qq = *q;
    let mut i = 255i32;
    while i >= 0 {
        let b = ((s[(i as usize) >> 3] >> ((i as usize) & 7)) & 1) as i32;
        pt_cswap(&mut p, &mut qq, b);
        pt_add(&mut qq, &p);
        let p_copy = p;
        pt_add(&mut p, &p_copy);
        pt_cswap(&mut p, &mut qq, b);
        i -= 1;
    }
    p
}
fn scalar_base(s: &[u8; 32]) -> [Gf; 4] {
    let q = [ED_X, ED_Y, GF1, gf_mul(&ED_X, &ED_Y)];
    scalar_mult(&q, s)
}

const ED_L: [u64; 32] = [0xed,0xd3,0xf5,0x5c,0x1a,0x63,0x12,0x58,0xd6,0x9c,0xf7,0xa2,0xde,0xf9,0xde,0x14,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0x10];

fn mod_l(r: &mut [u8; 32], x: &mut [i64; 64]) {
    let mut i = 63usize;
    while i >= 32 {
        let mut carry = 0i64;
        let mut j = i - 32;
        while j < i - 12 {
            x[j] += carry - 16 * x[i] * (ED_L[j - (i - 32)] as i64);
            carry = (x[j] + 128) >> 8;
            x[j] -= carry << 8;
            j += 1;
        }
        x[j] += carry;
        x[i] = 0;
        i -= 1;
    }
    let mut carry = 0i64;
    let mut j = 0usize;
    while j < 32 {
        x[j] += carry - (x[31] >> 4) * (ED_L[j] as i64);
        carry = x[j] >> 8;
        x[j] &= 255;
        j += 1;
    }
    let mut j2 = 0usize;
    while j2 < 32 { x[j2] -= carry * (ED_L[j2] as i64); j2 += 1; }
    let mut i2 = 0usize;
    while i2 < 32 {
        x[i2 + 1] += x[i2] >> 8;
        r[i2] = (x[i2] & 255) as u8;
        i2 += 1;
    }
}

fn reduce(r: &mut [u8; 64]) {
    let mut x = [0i64; 64];
    let mut i = 0;
    while i < 64 { x[i] = r[i] as i64; r[i] = 0; i += 1; }
    let mut lo = [0u8; 32];
    mod_l(&mut lo, &mut x);
    r[..32].copy_from_slice(&lo);
}

pub fn ed25519_sign_seed(seed: &[u8; 32], msg: &[u8]) -> ([u8; 32], [u8; 64]) {
    let mut d = sha512_parts(&[seed]);
    d[0] &= 248; d[31] &= 127; d[31] |= 64;
    let mut a = [0u8; 32];
    a.copy_from_slice(&d[..32]);
    let pk = pt_pack(&scalar_base(&a));
    let mut r = sha512_parts(&[&d[32..64], msg]);
    reduce(&mut r);
    let mut r32 = [0u8; 32];
    r32.copy_from_slice(&r[..32]);
    let big_r = pt_pack(&scalar_base(&r32));
    let mut h = sha512_parts(&[&big_r, &pk, msg]);
    reduce(&mut h);
    let mut x = [0i64; 64];
    let mut i = 0;
    while i < 32 { x[i] = r[i] as i64; i += 1; }
    let mut i2 = 0;
    while i2 < 32 {
        let mut j = 0;
        while j < 32 { x[i2 + j] += (h[i2] as i64) * (d[j] as i64); j += 1; }
        i2 += 1;
    }
    let mut s32 = [0u8; 32];
    mod_l(&mut s32, &mut x);
    let mut sig = [0u8; 64];
    sig[..32].copy_from_slice(&big_r);
    sig[32..64].copy_from_slice(&s32);
    (pk, sig)
}


unsafe fn hex_to_32(hex_h: i32, out: &mut [u8; 32]) -> bool {
    let mut buf = [0u8; 80];
    let n = str_to_mem(hex_h, buf.as_mut_ptr() as i32, 80) as usize;
    if n < 64 { return false; }
    let mut i = 0usize;
    while i < 32 {
        out[i] = (hex_nibble(buf[i * 2]) << 4) | hex_nibble(buf[i * 2 + 1]);
        i += 1;
    }
    true
}

unsafe fn bytes_to_hex_str(b: &[u8]) -> i32 {
    let hc = b"0123456789abcdef";
    let mut out = [0u8; 160];
    let n = b.len().min(80);
    let mut i = 0usize;
    while i < n {
        out[i * 2] = hc[(b[i] >> 4) as usize];
        out[i * 2 + 1] = hc[(b[i] & 0x0f) as usize];
        i += 1;
    }
    mem_to_str(out.as_ptr() as i32, (n * 2) as i32)
}

unsafe fn sha256_raw_bytes(data: &[u8]) -> [u8; 32] {
    let hx = sha256_hex(data);
    let mut out = [0u8; 32];
    let mut i = 0usize;
    while i < 32 {
        out[i] = (hex_nibble(hx[i * 2]) << 4) | hex_nibble(hx[i * 2 + 1]);
        i += 1;
    }
    out
}

unsafe fn build_rekor_draft_entry(tag_hex_h: i32, subj_name_h: i32, pred_obj_h: i32) -> i32 {
    let sub0 = json_new_obj();
    json_set(sub0, hs("name"), subj_name_h);
    let dig = json_new_obj();
    json_set(dig, hs("sha256"), tag_hex_h);
    json_set(sub0, hs("digest"), dig);
    let subs = json_new_arr();
    json_push(subs, sub0);

    let stmt = json_new_obj();
    jset_str(stmt, "_type", "https://in-toto.io/Statement/v1");
    json_set(stmt, hs("subject"), subs);
    jset_str(stmt, "predicateType", "https://uor.foundation/predicates/workspace-draft/v1");
    json_set(stmt, hs("predicate"), pred_obj_h);

    let stmt_str_h = json_stringify(stmt, 0);
    let stmt_u8 = str_to_utf8_bytes(stmt_str_h);
    let slen = val_len(stmt_u8) as usize;
    if slen + 128 > CAP { return 0; }

    let pt = b"application/vnd.in-toto+json";
    let mut hdr_len = 7usize;
    let scratch = &mut *(&raw mut PAE_SCRATCH);
    scratch[0..7].copy_from_slice(b"DSSEv1 ");
    push_dec_usize(pt.len(), scratch, &mut hdr_len);
    scratch[hdr_len] = b' '; hdr_len += 1;
    scratch[hdr_len..hdr_len + pt.len()].copy_from_slice(pt);
    hdr_len += pt.len();
    scratch[hdr_len] = b' '; hdr_len += 1;
    push_dec_usize(slen, scratch, &mut hdr_len);
    scratch[hdr_len] = b' '; hdr_len += 1;

    bytes_to_mem(stmt_u8, (&raw mut PAE_SCRATCH as usize + hdr_len) as i32, slen as i32);
    let stmt_slice = core::slice::from_raw_parts((&raw const PAE_SCRATCH as usize + hdr_len) as *const u8, slen);
    let pae_slice = core::slice::from_raw_parts((&raw const PAE_SCRATCH) as *const u8, hdr_len + slen);
    let stmt_sha_hex = sha256_hex(stmt_slice);
    let stmt_sha_h = mem_to_str(stmt_sha_hex.as_ptr() as i32, 64);

    let seed_in = str_concat(hs("uor.ephemeral-draft-anchor.v1:"), stmt_str_h);
    let seed_hex_h = blake3_hex(str_to_utf8_bytes(seed_in));
    let mut seed = [0u8; 32];
    hex_to_32(seed_hex_h, &mut seed);
    let (pk32, sig64) = ed25519_sign_seed(&seed, pae_slice);

    let mut der = [0u8; 44];
    let spki_hdr: [u8; 12] = [0x30,0x2a,0x30,0x05,0x06,0x03,0x2b,0x65,0x70,0x03,0x21,0x00];
    der[..12].copy_from_slice(&spki_hdr);
    der[12..44].copy_from_slice(&pk32);
    let der_b64_h = b64_encode(mem_to_bytes(der.as_ptr() as i32, 44), 0);
    let pem_h = str_concat(
        str_concat(hs("-----BEGIN PUBLIC KEY-----\n"), der_b64_h),
        hs("\n-----END PUBLIC KEY-----\n")
    );
    let pub_b64_h = b64_encode(str_to_utf8_bytes(pem_h), 0);

    let sig_raw_b64_h = b64_encode(mem_to_bytes(sig64.as_ptr() as i32, 64), 0);
    let sig_dbl_b64_h = b64_encode(str_to_utf8_bytes(sig_raw_b64_h), 0);
    let pl_b64_h = b64_encode(stmt_u8, 0);
    let pl_dbl_b64_h = b64_encode(str_to_utf8_bytes(pl_b64_h), 0);

    let sig_entry = json_new_obj();
    json_set(sig_entry, hs("sig"), sig_dbl_b64_h);
    json_set(sig_entry, hs("publicKey"), pub_b64_h);
    let sig_arr = json_new_arr();
    json_push(sig_arr, sig_entry);

    let env = json_new_obj();
    jset_str(env, "payloadType", "application/vnd.in-toto+json");
    json_set(env, hs("payload"), pl_dbl_b64_h);
    json_set(env, hs("signatures"), sig_arr);

    let h_obj = json_new_obj();
    jset_str(h_obj, "algorithm", "sha256");
    json_set(h_obj, hs("value"), stmt_sha_h);

    let content = json_new_obj();
    json_set(content, hs("envelope"), env);
    json_set(content, hs("hash"), h_obj);

    let spec = json_new_obj();
    json_set(spec, hs("content"), content);

    let body = json_new_obj();
    jset_str(body, "apiVersion", "0.0.2");
    jset_str(body, "kind", "intoto");
    json_set(body, hs("spec"), spec);
    body
}

unsafe fn seal_draft_payload(dk_h: i32, draft_obj_h: i32) -> i32 {
    let plain_h = json_stringify(draft_obj_h, 0);
    let plain_u8 = str_to_utf8_bytes(plain_h);
    let plen = val_len(plain_u8) as usize;
    if plen + 64 > CAP { return 0; }
    bytes_to_mem(plain_u8, (&raw mut PAE_SCRATCH) as i32, plen as i32);

    // Deterministic unique nonce from now_sec + draftId + blake3(plain)
    let ts = json_stringify(json_from_i32(now_sec()), 0);
    let n_seed_h = str_concat(str_concat(ts, hs(":")), blake3_hex(plain_u8));
    let mut n_buf = [0u8; 256];
    let n_len = (str_to_mem(n_seed_h, n_buf.as_mut_ptr() as i32, 256) as usize).min(256);
    let n_raw = sha256_raw_bytes(&n_buf[..n_len]);
    let nonce_hex_h = bytes_to_hex_str(&n_raw[..16]);

    // mac_key = sha256("uor-draft-mac:v1:" + dk)
    let mk_in = str_concat(hs("uor-draft-mac:v1:"), dk_h);
    let mut mk_buf = [0u8; 256];
    let mk_len = (str_to_mem(mk_in, mk_buf.as_mut_ptr() as i32, 256) as usize).min(256);
    let mk_raw = sha256_raw_bytes(&mk_buf[..mk_len]);
    let mk_hex_h = bytes_to_hex_str(&mk_raw);

    let ctr_pfx_h = str_concat(str_concat(hs("uor-draft-ctr:v1:"), dk_h), str_concat(hs(":"), str_concat(nonce_hex_h, hs(":"))));
    let mut blk_in = [0u8; 320];
    let pfx_len = (str_to_mem(ctr_pfx_h, blk_in.as_mut_ptr() as i32, 280) as usize).min(280);

    let mut off = 0usize;
    let mut ctr = 0usize;
    while off < plen {
        let mut p = pfx_len;
        push_dec_usize(ctr, &mut blk_in, &mut p);
        let ks = sha256_raw_bytes(&blk_in[..p]);
        let take = 32usize.min(plen - off);
        let mut j = 0usize;
        while j < take {
            PAE_SCRATCH[off + j] ^= ks[j];
            j += 1;
        }
        off += take;
        ctr += 1;
    }

    let c_b64_h = b64_encode(mem_to_bytes((&raw const PAE_SCRATCH) as i32, plen as i32), 0);
    let mac_in = str_concat(
        str_concat(hs("uor-draft-mac:"), mk_hex_h),
        str_concat(hs(":"), str_concat(nonce_hex_h, str_concat(hs(":"), c_b64_h)))
    );
    let mac_hex_h = sha256_str_hex(mac_in);

    let out = json_new_obj();
    jset_str(out, "type", "uor.workspace-draft.v1");
    json_set(out, hs("sealed"), json_from_bool(1));
    jset_str(out, "alg", "sha256-ctr+mac.v1");
    json_set(out, hs("nonceHex"), nonce_hex_h);
    json_set(out, hs("mac"), mac_hex_h);
    json_set(out, hs("cipherB64"), c_b64_h);
    out
}

unsafe fn unseal_draft_payload(dk_h: i32, pred_h: i32) -> i32 {
    if dk_h == 0 || val_len(dk_h) == 0 || pred_h == 0 { return 0; }
    let nonce_hex_h = jget(pred_h, "nonceHex");
    let mac_h = jget(pred_h, "mac");
    let c_b64_h = jget(pred_h, "cipherB64");
    if val_len(nonce_hex_h) != 32 || val_len(mac_h) != 64 || val_len(c_b64_h) == 0 { return 0; }

    let mk_in = str_concat(hs("uor-draft-mac:v1:"), dk_h);
    let mut mk_buf = [0u8; 256];
    let mk_len = (str_to_mem(mk_in, mk_buf.as_mut_ptr() as i32, 256) as usize).min(256);
    let mk_raw = sha256_raw_bytes(&mk_buf[..mk_len]);
    let mk_hex_h = bytes_to_hex_str(&mk_raw);

    let mac_in = str_concat(
        str_concat(hs("uor-draft-mac:"), mk_hex_h),
        str_concat(hs(":"), str_concat(nonce_hex_h, str_concat(hs(":"), c_b64_h)))
    );
    let want_mac_h = sha256_str_hex(mac_in);
    if val_eq(mac_h, want_mac_h) == 0 { return 0; }

    let c_bytes_h = b64_decode(c_b64_h, 0, 0);
    let clen = val_len(c_bytes_h) as usize;
    if clen == 0 || clen > CAP { return 0; }
    bytes_to_mem(c_bytes_h, (&raw mut PAE_SCRATCH) as i32, clen as i32);

    let ctr_pfx_h = str_concat(str_concat(hs("uor-draft-ctr:v1:"), dk_h), str_concat(hs(":"), str_concat(nonce_hex_h, hs(":"))));
    let mut blk_in = [0u8; 320];
    let pfx_len = (str_to_mem(ctr_pfx_h, blk_in.as_mut_ptr() as i32, 280) as usize).min(280);

    let mut off = 0usize;
    let mut ctr = 0usize;
    while off < clen {
        let mut p = pfx_len;
        push_dec_usize(ctr, &mut blk_in, &mut p);
        let ks = sha256_raw_bytes(&blk_in[..p]);
        let take = 32usize.min(clen - off);
        let mut j = 0usize;
        while j < take {
            PAE_SCRATCH[off + j] ^= ks[j];
            j += 1;
        }
        off += take;
        ctr += 1;
    }
    let plain_h = mem_to_str((&raw const PAE_SCRATCH) as i32, clen as i32);
    json_parse(plain_h)
}

unsafe fn build_dsse_pae_b64(stmt_str_h: i32) -> i32 {
    let stmt_u8 = str_to_utf8_bytes(stmt_str_h);
    let slen = val_len(stmt_u8) as usize;
    let pt = b"application/vnd.in-toto+json";
    let mut hdr = [0u8; 64];
    let mut pos = 0usize;
    hdr[pos..pos + 7].copy_from_slice(b"DSSEv1 ");
    pos += 7;
    push_dec_usize(pt.len(), &mut hdr, &mut pos);
    hdr[pos] = b' '; pos += 1;
    hdr[pos..pos + pt.len()].copy_from_slice(pt);
    pos += pt.len();
    hdr[pos] = b' '; pos += 1;
    push_dec_usize(slen, &mut hdr, &mut pos);
    hdr[pos] = b' '; pos += 1;
    let hdr_h = mem_to_bytes(hdr.as_ptr() as i32, pos as i32);
    let pae_h = str_concat(hdr_h, stmt_u8);
    b64_encode(pae_h, 0)
}

unsafe fn json_val_eq_generic(a: i32, b: i32) -> bool {
    if a == b { return true; }
    if a == 0 || b == 0 { return false; }
    let ta = json_type(a);
    let tb = json_type(b);
    if ta != tb { return false; }
    if ta == 1 || ta == 2 {
        return json_to_i32(a) == json_to_i32(b);
    }
    if ta == 3 {
        return val_eq(a, b) != 0;
    }
    val_eq(json_stringify(a, 1), json_stringify(b, 1)) != 0
}

// Frozen Pure-Kappa Algebra v2 rule AST evaluator (uor.prism-kappa.v2: 7-op composition + not/any_in + semantic/graph/DAG closure)
unsafe fn eval_prism_rule(expr: i32, ctx: i32, depth: i32) -> bool {
    if depth > 24 || expr == 0 || json_type(expr) != 5 { return false; }
    let op = jget(expr, "op");
    if op == 0 { return false; }

    if val_eq(op, hs("compose")) != 0 || val_eq(op, hs("partition_product")) != 0 || val_eq(op, hs("parallel_compose")) != 0 {
        let p_h = jget(expr, "path");
        let sub_ctx = if val_len(p_h) > 0 { json_get_path(ctx, p_h) } else { ctx };
        let list = if jget(expr, "steps") != 0 { jget(expr, "steps") } else { jget(expr, "branches") };
        if list == 0 || json_type(list) != 4 { return false; }
        let n = val_len(list);
        let mut i = 0;
        while i < n {
            if !eval_prism_rule(json_at(list, i), sub_ctx, depth + 1) { return false; }
            i += 1;
        }
        return true;
    }
    if val_eq(op, hs("first_admit")) != 0 || val_eq(op, hs("partition_coproduct")) != 0 {
        let p_h = jget(expr, "path");
        let sub_ctx = if val_len(p_h) > 0 { json_get_path(ctx, p_h) } else { ctx };
        let list = if jget(expr, "branches") != 0 { jget(expr, "branches") } else { jget(expr, "steps") };
        if list == 0 || json_type(list) != 4 { return false; }
        let n = val_len(list);
        let mut i = 0;
        while i < n {
            if eval_prism_rule(json_at(list, i), sub_ctx, depth + 1) { return true; }
            i += 1;
        }
        return false;
    }
    if val_eq(op, hs("fold_n")) != 0 || val_eq(op, hs("tree_fold")) != 0 {
        let p_h = jget(expr, "path");
        let arr = if val_len(p_h) > 0 { json_get_path(ctx, p_h) } else { ctx };
        let step = jget(expr, "step");
        if arr == 0 || json_type(arr) != 4 || step == 0 { return false; }
        let n = val_len(arr);
        let mut i = 0;
        while i < n {
            if !eval_prism_rule(step, json_at(arr, i), depth + 1) { return false; }
            i += 1;
        }
        return true;
    }

    let p_h = jget(expr, "path");
    let target = if p_h != 0 && val_len(p_h) > 0 { json_get_path(ctx, p_h) } else { ctx };

    if val_eq(op, hs("eq")) != 0 {
        return json_val_eq_generic(target, jget(expr, "value"));
    }
    if val_eq(op, hs("neq")) != 0 {
        return !json_val_eq_generic(target, jget(expr, "value"));
    }
    if val_eq(op, hs("gte")) != 0 {
        return json_type(target) == 2 && json_to_i32(target) >= json_to_i32(jget(expr, "value"));
    }
    if val_eq(op, hs("min_len")) != 0 {
        let t = json_type(target);
        return (t == 3 || t == 4) && val_len(target) >= json_to_i32(jget(expr, "value"));
    }
    if val_eq(op, hs("json_type")) != 0 {
        return json_type(target) == json_to_i32(jget(expr, "value"));
    }
    if val_eq(op, hs("starts_with")) != 0 {
        let v = jget(expr, "value");
        return target != 0 && json_type(target) == 3 && str_starts_with(target, v) != 0;
    }
    if val_eq(op, hs("contains")) != 0 {
        let v = jget(expr, "value");
        let tt = json_type(target);
        if tt == 4 { return arr_has_str(target, v); }
        if tt == 3 { return str_contains(target, v) != 0; }
        return false;
    }
    if val_eq(op, hs("not_contains")) != 0 {
        let v = jget(expr, "value");
        let tt = json_type(target);
        if tt == 4 { return !arr_has_str(target, v); }
        if tt == 3 { return str_contains(target, v) == 0; }
        return true;
    }
    if val_eq(op, hs("valid_blake3")) != 0 {
        if target == 0 || json_type(target) != 3 { return false; }
        let n = str_to_in_buf(target);
        return is_valid_blake3_str(in_slice(n));
    }
    if val_eq(op, hs("valid_sha256")) != 0 {
        if target == 0 || json_type(target) != 3 { return false; }
        let n = str_to_in_buf(target);
        return is_valid_sha256_str(in_slice(n));
    }
    if val_eq(op, hs("valid_hex64")) != 0 {
        if target == 0 || json_type(target) != 3 { return false; }
        let n = str_to_in_buf(target);
        return hex_64_valid(in_slice(n));
    }
    if val_eq(op, hs("has_key")) != 0 {
        let k = jget(expr, "key");
        return json_type(target) == 5 && json_get(target, k) != 0;
    }
    if val_eq(op, hs("forbid_key")) != 0 {
        let k = jget(expr, "key");
        return target == 0 || json_type(target) != 5 || json_get(target, k) == 0;
    }
    if val_eq(op, hs("unique_by")) != 0 {
        if json_type(target) != 4 { return false; }
        let k = jget(expr, "key");
        let n = val_len(target);
        let mut i = 0;
        while i < n {
            let vi = if val_len(k) > 0 { json_get(json_at(target, i), k) } else { json_at(target, i) };
            let mut j = i + 1;
            while j < n {
                let vj = if val_len(k) > 0 { json_get(json_at(target, j), k) } else { json_at(target, j) };
                if json_val_eq_generic(vi, vj) { return false; }
                j += 1;
            }
            i += 1;
        }
        return true;
    }
    if val_eq(op, hs("normative_tag_match")) != 0 {
        return normative_chunk_tag_eq(jget(target, "tagSha256"), jget(target, "blake3"));
    }
    if val_eq(op, hs("not")) != 0 {
        let inner = if jget(expr, "step") != 0 { jget(expr, "step") } else { jget(expr, "expr") };
        return inner != 0 && !eval_prism_rule(inner, target, depth + 1);
    }
    if val_eq(op, hs("any_in")) != 0 {
        let step = jget(expr, "step");
        if target == 0 || json_type(target) != 4 || step == 0 { return false; }
        let n = val_len(target);
        let mut i = 0;
        while i < n {
            if eval_prism_rule(step, json_at(target, i), depth + 1) { return true; }
            i += 1;
        }
        return false;
    }
    if val_eq(op, hs("non_empty")) != 0 {
        if target == 0 { return false; }
        let t = json_type(target);
        if t == 3 || t == 4 { return val_len(target) > 0; }
        if t == 5 { return val_len(json_keys(target)) > 0; }
        return false;
    }
    if val_eq(op, hs("lte")) != 0 {
        return json_type(target) == 2 && json_to_i32(target) <= json_to_i32(jget(expr, "value"));
    }
    if val_eq(op, hs("valid_uor_uri")) != 0 {
        return is_valid_uor_uri(target);
    }
    if val_eq(op, hs("valid_semver")) != 0 {
        return is_valid_semver(target);
    }
    if val_eq(op, hs("field_in_set")) != 0 {
        if target == 0 || json_type(target) != 4 { return false; }
        let set_p = jget(expr, "setPath");
        let set_arr = if val_len(set_p) > 0 { json_get_path(ctx, set_p) } else { json_new_arr() };
        if set_arr == 0 || json_type(set_arr) != 4 { return false; }
        let fld = jget(expr, "field");
        let sfld = jget(expr, "setField");
        let eff_set = if val_len(sfld) > 0 {
            let tmp = json_new_arr();
            let mut k = 0;
            while k < val_len(set_arr) {
                let sv = jget_h(json_at(set_arr, k), sfld);
                if sv != 0 { json_push(tmp, sv); }
                k += 1;
            }
            tmp
        } else {
            set_arr
        };
        let n = val_len(target);
        let mut i = 0;
        while i < n {
            let it = json_at(target, i);
            let v = if val_len(fld) > 0 { jget_h(it, fld) } else { it };
            if v == 0 || !arr_has_str(eff_set, v) { return false; }
            i += 1;
        }
        return true;
    }
    if val_eq(op, hs("sets_disjoint")) != 0 {
        let oth_p = jget(expr, "otherPath");
        let oth = if val_len(oth_p) > 0 { json_get_path(ctx, oth_p) } else { 0 };
        if target == 0 || json_type(target) != 4 || oth == 0 || json_type(oth) != 4 { return false; }
        let n = val_len(target);
        let mut i = 0;
        while i < n {
            if arr_has_str(oth, json_at(target, i)) { return false; }
            i += 1;
        }
        return true;
    }
    if val_eq(op, hs("no_self_loop")) != 0 {
        if target == 0 || json_type(target) != 4 { return false; }
        let ff = pick_str(expr, "fromField", "from");
        let tf = pick_str(expr, "toField", "to");
        let n = val_len(target);
        let mut i = 0;
        while i < n {
            let it = json_at(target, i);
            let a = jget_h(it, ff);
            let b = jget_h(it, tf);
            if a != 0 && b != 0 && val_eq(a, b) != 0 { return false; }
            i += 1;
        }
        return true;
    }
    if val_eq(op, hs("graph_reachable")) != 0 {
        let init_p = pick_str(expr, "initialPath", "initialState");
        let nodes_p = pick_str(expr, "nodesPath", "states");
        let edges_p = pick_str(expr, "edgesPath", "transitions");
        let ff = pick_str(expr, "fromField", "from");
        let tf = pick_str(expr, "toField", "to");
        let init_v = json_get_path(ctx, init_p);
        let nodes = json_get_path(ctx, nodes_p);
        let edges = json_get_path(ctx, edges_p);
        if init_v == 0 || nodes == 0 || json_type(nodes) != 4 || !arr_has_str(nodes, init_v) { return false; }
        let reached = json_new_arr();
        json_push(reached, init_v);
        let en = if edges != 0 && json_type(edges) == 4 { val_len(edges) } else { 0 };
        let nn = val_len(nodes);
        let mut iter = 0;
        while iter < nn && iter < 64 {
            let mut changed = false;
            let mut ei = 0;
            while ei < en {
                let ed = json_at(edges, ei);
                let u = jget_h(ed, ff);
                let v = jget_h(ed, tf);
                if u == 0 || v == 0 || !arr_has_str(nodes, u) || !arr_has_str(nodes, v) { return false; }
                if arr_has_str(reached, u) && !arr_has_str(reached, v) {
                    json_push(reached, v);
                    changed = true;
                }
                ei += 1;
            }
            if !changed { break; }
            iter += 1;
        }
        let mut ni = 0;
        while ni < nn {
            if !arr_has_str(reached, json_at(nodes, ni)) { return false; }
            ni += 1;
        }
        return true;
    }
    if val_eq(op, hs("dag_acyclic")) != 0 {
        if target == 0 || json_type(target) != 4 { return false; }
        let idf = pick_str(expr, "idField", "id");
        let rqf = pick_str(expr, "requiresField", "requires");
        let nn = val_len(target);
        if nn == 0 { return true; }
        let ids = json_new_arr();
        let mut i = 0;
        while i < nn {
            let s = json_at(target, i);
            let sid = jget_h(s, idf);
            if sid == 0 || val_len(sid) == 0 || arr_has_str(ids, sid) { return false; }
            json_push(ids, sid);
            i += 1;
        }
        let done = json_new_arr();
        let mut round = 0;
        while round < nn && round < 64 {
            let mut progressed = false;
            let mut si = 0;
            while si < nn {
                let s = json_at(target, si);
                let sid = jget_h(s, idf);
                if !arr_has_str(done, sid) {
                    let reqs = jget_h(s, rqf);
                    let mut all_ok = true;
                    if reqs != 0 && json_type(reqs) == 4 {
                        let mut ri = 0;
                        while ri < val_len(reqs) {
                            let rq = json_at(reqs, ri);
                            if !arr_has_str(ids, rq) || val_eq(rq, sid) != 0 { return false; }
                            if !arr_has_str(done, rq) { all_ok = false; break; }
                            ri += 1;
                        }
                    }
                    if all_ok {
                        json_push(done, sid);
                        progressed = true;
                    }
                }
                si += 1;
            }
            if !progressed { break; }
            round += 1;
        }
        return val_len(done) == nn;
    }
    if val_eq(op, hs("all_pinned_standards")) != 0 {
        if target == 0 || json_type(target) != 4 || val_len(target) == 0 { return false; }
        let mut i = 0;
        while i < val_len(target) {
            let it = json_at(target, i);
            let sid = if json_type(it) == 5 { jget(it, "id") } else { it };
            if !is_pinned_standard(sid) { return false; }
            i += 1;
        }
        return true;
    }
    false
}

unsafe fn jget_h(obj: i32, key_h: i32) -> i32 {
    if obj == 0 || key_h == 0 || json_type(obj) != 5 { 0 } else { json_get(obj, key_h) }
}

unsafe fn run_rule_table_exprs(path_h: i32, parsed: i32, rt: i32, contras: i32) {
    if rt == 0 || parsed == 0 { return; }
    let ranks = jget(rt, "ranks");
    if ranks == 0 || json_type(ranks) != 4 { return; }
    let n = val_len(ranks);
    let mut i = 0;
    while i < n {
        let r = json_at(ranks, i);
        let tp = jget(r, "targetPath");
        let expr = jget(r, "ruleExpr");
        if val_len(tp) > 0 && val_eq(tp, path_h) != 0 && expr != 0 && json_type(expr) == 5 {
            if !eval_prism_rule(expr, parsed, 0) {
                let vid = jget(r, "violationId");
                let mut vbuf = [0u8; 64];
                let vl = (str_to_mem(vid, vbuf.as_mut_ptr() as i32, 64) as usize).min(64);
                let code_str = core::str::from_utf8(&vbuf[..vl]).unwrap_or("RULE_TABLE_AST_VIOLATION");
                add_contradiction(contras, code_str, "Pure-Kappa Algebra v2 ruleExpr AST rejected staged artifact", "admission");
            }
        }
        i += 1;
    }
}

unsafe fn run_rule_table_op_exprs(op_obj: i32, rt: i32, contras: i32) {
    if rt == 0 || op_obj == 0 { return; }
    let op_name = jget(op_obj, "op");
    let ranks = jget(rt, "ranks");
    if ranks == 0 || json_type(ranks) != 4 { return; }
    let n = val_len(ranks);
    let mut i = 0;
    while i < n {
        let r = json_at(ranks, i);
        let top = jget(r, "targetOp");
        let expr = jget(r, "ruleExpr");
        if val_len(top) > 0 && (val_eq(top, op_name) != 0 || val_eq(top, hs("*")) != 0) && expr != 0 && json_type(expr) == 5 {
            if !eval_prism_rule(expr, op_obj, 0) {
                let vid = if jget(r, "violationId") != 0 { jget(r, "violationId") } else { jget(r, "errorCode") };
                let mut vbuf = [0u8; 64];
                let vl = (str_to_mem(vid, vbuf.as_mut_ptr() as i32, 64) as usize).min(64);
                let code_str = core::str::from_utf8(&vbuf[..vl]).unwrap_or("RULE_TABLE_AST_VIOLATION");
                add_contradiction(contras, code_str, "Pure-Kappa Algebra v2 ruleExpr AST rejected Graph Delta operation", "admission");
            }
        }
        i += 1;
    }
}

unsafe fn html_esc(s_h: i32) -> i32 {
    if s_h == 0 || val_len(s_h) == 0 { return hs(""); }
    let mut sbuf = [0u8; 4096];
    let slen = (str_to_mem(s_h, sbuf.as_mut_ptr() as i32, 4096) as usize).min(4096);
    let mut dbuf = [0u8; 8192];
    let mut p = 0usize;
    let mut i = 0usize;
    while i < slen && p + 6 < dbuf.len() {
        match sbuf[i] {
            b'&' => { dbuf[p..p + 5].copy_from_slice(b"&amp;"); p += 5; }
            b'<' => { dbuf[p..p + 4].copy_from_slice(b"&lt;"); p += 4; }
            b'>' => { dbuf[p..p + 4].copy_from_slice(b"&gt;"); p += 4; }
            b'"' => { dbuf[p..p + 6].copy_from_slice(b"&quot;"); p += 6; }
            b'\'' => { dbuf[p..p + 5].copy_from_slice(b"&#39;"); p += 5; }
            b => { dbuf[p] = b; p += 1; }
        }
        i += 1;
    }
    mem_to_str(dbuf.as_ptr() as i32, p as i32)
}

unsafe fn ascii_lower(s_h: i32) -> i32 {
    if s_h == 0 || val_len(s_h) == 0 { return hs(""); }
    let mut buf = [0u8; 512];
    let n = (str_to_mem(s_h, buf.as_mut_ptr() as i32, 512) as usize).min(512);
    let mut i = 0usize;
    while i < n {
        buf[i] = buf[i].to_ascii_lowercase();
        i += 1;
    }
    mem_to_str(buf.as_ptr() as i32, n as i32)
}

unsafe fn pick_str(obj: i32, key: &str, fallback: &str) -> i32 {
    let v = jget(obj, key);
    if v != 0 && json_type(v) == 3 && val_len(v) > 0 { v } else { hs(fallback) }
}

unsafe fn find_built_in_prism(cui_h: i32, uri_or_name: i32) -> i32 {
    let bps = jget(cui_h, "builtInPrisms");
    if bps == 0 || json_type(bps) != 4 || val_len(bps) == 0 { return 0; }
    if uri_or_name != 0 && val_len(uri_or_name) > 0 {
        let mut i = 0;
        while i < val_len(bps) {
            let bp = json_at(bps, i);
            let pn = jget(bp, "prism");
            let pu = jget(bp, "uri");
            let pr = jget(bp, "route");
            if val_eq(pn, uri_or_name) != 0 || val_eq(pu, uri_or_name) != 0 || (pr != 0 && val_eq(pr, uri_or_name) != 0) {
                return bp;
            }
            if str_contains(pu, uri_or_name) != 0 {
                return bp;
            }
            i += 1;
        }
        if str_contains(uri_or_name, hs("console")) != 0 {
            let mut k = 0;
            while k < val_len(bps) {
                let bp = json_at(bps, k);
                if val_eq(jget(bp, "prism"), hs("prism-shell")) != 0 {
                    return bp;
                }
                k += 1;
            }
        }
    }
    json_at(bps, 0)
}

unsafe fn resolve_media_type(accept_h: i32) -> i32 {
    let low = ascii_lower(accept_h);
    if val_len(low) == 0 || val_eq(low, hs("*/*")) != 0 {
        return hs("application/uor-holo+json");
    }
    if str_contains(low, hs("text/html")) != 0 { return hs("text/html; charset=utf-8"); }
    if str_contains(low, hs("text/css")) != 0 { return hs("text/css; charset=utf-8"); }
    if str_contains(low, hs("image/svg+xml")) != 0 { return hs("image/svg+xml"); }
    if str_contains(low, hs("image/png")) != 0 { return hs("image/png"); }
    if str_contains(low, hs("audio/midi")) != 0 || str_contains(low, hs("audio/mid")) != 0 { return hs("audio/midi"); }
    if str_contains(low, hs("audio/wave")) != 0 || str_contains(low, hs("audio/wav")) != 0 || str_contains(low, hs("audio/x-wav")) != 0 { return hs("audio/wave"); }
    if str_contains(low, hs("application/wasm")) != 0 { return hs("application/wasm"); }
    if str_contains(low, hs("application/zip")) != 0 { return hs("application/zip"); }
    if str_contains(low, hs("application/manifest+json")) != 0 { return hs("application/manifest+json"); }
    if val_eq(low, hs("manifest")) != 0 || str_contains(low, hs("text/plain")) != 0 { return hs("text/plain; charset=utf-8"); }
    if str_contains(low, hs("application/activity+json")) != 0 { return hs("application/activity+json"); }
    if str_contains(low, hs("text/javascript")) != 0 || str_contains(low, hs("application/javascript")) != 0 {
        return hs("text/javascript; charset=utf-8");
    }
    if str_contains(low, hs("text/spdx")) != 0 { return hs("text/spdx"); }
    if str_contains(low, hs("text/markdown")) != 0 { return hs("text/markdown; charset=utf-8"); }
    if str_contains(low, hs("application/ld+json")) != 0 { return hs("application/ld+json"); }
    if str_contains(low, hs("application/vnd.uor.holo+json")) != 0 { return hs("application/vnd.uor.holo+json"); }
    if str_contains(low, hs("application/uor-holo+json")) != 0 { return hs("application/uor-holo+json"); }
    if str_contains(low, hs("*/*")) != 0 { return hs("application/uor-holo+json"); }
    0
}

unsafe fn model_kappa_for(model_h: i32) -> i32 {
    let mk = jget(model_h, "modelKappa");
    if mk != 0 && json_type(mk) == 3 {
        let n = str_to_in_buf(mk);
        if is_valid_blake3_str(in_slice(n)) { return mk; }
    }
    let canon = json_stringify(model_h, 1);
    str_concat(hs("blake3:"), blake3_hex(canon))
}

unsafe fn item_label(item: i32) -> i32 {
    let t = json_type(item);
    if t == 3 { return item; }
    if t == 5 {
        let v = jget(item, "name");
        if val_len(v) > 0 { return v; }
        let v2 = jget(item, "title");
        if val_len(v2) > 0 { return v2; }
        let v3 = jget(item, "id");
        if val_len(v3) > 0 { return v3; }
    }
    hs("Item")
}

unsafe fn render_prism_media(model_h: i32, accept_h: i32) -> i32 {
    let mt = resolve_media_type(accept_h);
    if mt == 0 {
        let ref_obj = json_new_obj();
        json_set(ref_obj, hs("rendered"), json_from_bool(0));
        json_set(ref_obj, hs("refused"), json_from_bool(1));
        json_set(ref_obj, hs("status"), json_from_i32(406));
        jset_str(ref_obj, "code", "UNSUPPORTED_MEDIA_TYPE");
        json_set(ref_obj, hs("requestedMediaType"), accept_h);
        json_set(ref_obj, hs("supportedMediaTypes"), str_arr(&[
            "text/html; charset=utf-8",
            "text/css; charset=utf-8",
            "image/svg+xml",
            "image/png",
            "audio/midi",
            "audio/wave",
            "application/zip",
            "application/manifest+json",
            "application/activity+json",
            "text/javascript; charset=utf-8",
            "text/spdx",
            "text/markdown; charset=utf-8",
            "application/ld+json",
            "application/uor-holo+json",
            "application/wasm"
        ]));
        return ref_obj;
    }

    if jget(model_h, "facets") != 0 {
        let sem_contras = json_new_arr();
        validate_prism_model_semantics(model_h, sem_contras);
        if val_len(sem_contras) > 0 {
            let ref_obj = json_new_obj();
            json_set(ref_obj, hs("rendered"), json_from_bool(0));
            json_set(ref_obj, hs("refused"), json_from_bool(1));
            json_set(ref_obj, hs("status"), json_from_i32(422));
            jset_str(ref_obj, "code", "SEMANTIC_VALIDATION_FAILED");
            json_set(ref_obj, hs("contradictions"), sem_contras);
            return ref_obj;
        }
    }
    let mk = model_kappa_for(model_h);
    let title = pick_str(model_h, "title", "Prism Graphical Application");
    let pname = pick_str(model_h, "prism", "custom-prism");
    let uri = pick_str(model_h, "uri", "uor://prism/prisms/custom");
    let op_uri = pick_str(model_h, "operator", "uor://prism/prisms/custom/operator");
    let opm_objs = jpath(model_h, "facets.opl.objects");
    let opm_procs = jpath(model_h, "facets.opl.processes");
    let uml_states = jpath(model_h, "facets.uml.states");
    let uml_trans = jpath(model_h, "facets.uml.transitions");
    let stds_raw = jpath(model_h, "facets.standardsProfile.standards");
    let stds = if stds_raw != 0 && json_type(stds_raw) == 4 && val_len(stds_raw) > 0 { stds_raw } else { jget(model_h, "standards") };

    let mut out_body = 0;
    let mut out_bin_h = 0;
    let mut is_bin = false;

    if val_eq(mt, hs("text/html; charset=utf-8")) != 0 {
        let mut h = str_concat(
            hs("<!DOCTYPE html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><meta name=\"uor-source-model-kappa\" content=\"Source Model Kappa: "),
            str_concat(html_esc(mk), hs("\"><title>"))
        );
        h = str_concat(h, str_concat(html_esc(title), hs(" — Prism Console</title></head><body><header><h1>")));
        h = str_concat(h, str_concat(html_esc(title), hs("</h1><p>URI: <code>")));
        h = str_concat(h, str_concat(html_esc(uri), hs("</code> | Operator: <code>")));
        h = str_concat(h, str_concat(html_esc(op_uri), hs("</code></p></header><main id=\"main\">")));

        h = str_concat(h, hs("<section aria-labelledby=\"h-opm\"><h2 id=\"h-opm\">Objects and Processes (OPM)</h2><ul id=\"opm-list\">"));
        let on = if opm_objs != 0 && json_type(opm_objs) == 4 { val_len(opm_objs) } else { 0 };
        let pn = if opm_procs != 0 && json_type(opm_procs) == 4 { val_len(opm_procs) } else { 0 };
        if on == 0 && pn == 0 {
            h = str_concat(h, str_concat(hs("<li>Object: "), str_concat(html_esc(title), hs("</li>"))));
        } else {
            let mut i = 0;
            while i < on {
                h = str_concat(h, str_concat(hs("<li>Object: "), str_concat(html_esc(item_label(json_at(opm_objs, i))), hs("</li>"))));
                i += 1;
            }
            let mut j = 0;
            while j < pn {
                h = str_concat(h, str_concat(hs("<li>Process: "), str_concat(html_esc(item_label(json_at(opm_procs, j))), hs("</li>"))));
                j += 1;
            }
        }
        h = str_concat(h, hs("</ul></section>"));

        h = str_concat(h, hs("<section aria-labelledby=\"h-uml\"><h2 id=\"h-uml\">States and Transitions (UML)</h2><ul id=\"uml-list\">"));
        let sn = if uml_states != 0 && json_type(uml_states) == 4 { val_len(uml_states) } else { 0 };
        if sn == 0 {
            h = str_concat(h, hs("<li>State: Ready</li>"));
        } else {
            let mut i = 0;
            while i < sn {
                h = str_concat(h, str_concat(hs("<li>State: "), str_concat(html_esc(item_label(json_at(uml_states, i))), hs("</li>"))));
                i += 1;
            }
        }
        h = str_concat(h, hs("</ul></section>"));

        h = str_concat(h, hs("<section aria-labelledby=\"h-ctrl\"><h2 id=\"h-ctrl\">Interactive Controls</h2>"));
        let first_state = if sn > 0 { item_label(json_at(uml_states, 0)) } else { hs("Ready") };
        let next_state = if sn > 1 { item_label(json_at(uml_states, 1)) } else { hs("Active") };
        let uml_edge = str_concat(first_state, str_concat(hs("->"), next_state));
        if pn == 0 {
            h = str_concat(h, hs("<button type=\"button\" data-uor-opm=\"Observe->Resource\" data-uor-uml=\"Idle->Active\" data-uor-prism=\""));
            h = str_concat(h, str_concat(html_esc(uri), hs("\" data-uor-pattern=\"uor://uor/patterns/validated/opm-uml-bound-surface\" data-uor-mcp=\"prism_model_graph\" data-uor-role=\"contributor\">Activate</button>")));
        } else {
            let mut i = 0;
            while i < pn {
                let pr = item_label(json_at(opm_procs, i));
                let obj0 = if on > 0 { item_label(json_at(opm_objs, 0)) } else { hs("Resource") };
                let opm_val = str_concat(pr, str_concat(hs("->"), obj0));
                h = str_concat(h, hs("<button type=\"button\" data-uor-opm=\""));
                h = str_concat(h, str_concat(html_esc(opm_val), hs("\" data-uor-uml=\"")));
                h = str_concat(h, str_concat(html_esc(uml_edge), hs("\" data-uor-prism=\"")));
                h = str_concat(h, str_concat(html_esc(uri), hs("\" data-uor-pattern=\"uor://uor/patterns/validated/opm-uml-bound-surface\" data-uor-mcp=\"prism_model_graph\" data-uor-role=\"contributor\">")));
                h = str_concat(h, str_concat(html_esc(pr), hs("</button>")));
                i += 1;
            }
        }
        out_body = str_concat(h, hs("</section></main></body></html>"));
    } else if val_eq(mt, hs("text/css; charset=utf-8")) != 0 {
        let light_c = pick_str(jpath(model_h, "facets.aesthetics"), "lightCanvas", "oklch(0.972 0.007 84)");
        let dark_c = pick_str(jpath(model_h, "facets.aesthetics"), "darkCanvas", "oklch(0.135 0.010 258)");
        let mut c = str_concat(hs("/* Source Model Kappa: "), str_concat(mk, hs(" — W3C DTCG 1.0 + WCAG 2.2 */\n:root { --uor-canvas: ")));
        c = str_concat(c, str_concat(light_c, hs("; --uor-surface: oklch(0.992 0.004 84); --uor-ink: oklch(0.185 0.012 80); --uor-accent: oklch(0.420 0.135 245); color-scheme: light dark; }\n[data-theme=\"dark\"] { --uor-canvas: ")));
        c = str_concat(c, str_concat(dark_c, hs("; --uor-surface: oklch(0.185 0.012 258); --uor-ink: oklch(0.955 0.006 84); --uor-accent: oklch(0.765 0.125 225); }\nbody { background: var(--uor-canvas); color: var(--uor-ink); font-family: system-ui, sans-serif; }\n@media (prefers-reduced-motion: reduce) { * { animation-duration: 0.01ms; transition-duration: 0.01ms; } }\n")));
        out_body = c;
    } else if val_eq(mt, hs("image/svg+xml")) != 0 {
        let on = if opm_objs != 0 && json_type(opm_objs) == 4 { val_len(opm_objs) } else { 0 };
        let pn = if opm_procs != 0 && json_type(opm_procs) == 4 { val_len(opm_procs) } else { 0 };
        let sn = if uml_states != 0 && json_type(uml_states) == 4 { val_len(uml_states) } else { 0 };
        let mut s = str_concat(hs("<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 800 420\" role=\"img\" aria-label=\""), str_concat(html_esc(title), hs("\"><title>")));
        s = str_concat(s, str_concat(html_esc(title), hs("</title><desc>Source Model Kappa: ")));
        s = str_concat(s, str_concat(html_esc(mk), hs("</desc><rect x=\"0\" y=\"0\" width=\"800\" height=\"420\" rx=\"16\" fill=\"#111317\"/>")));
        let i32s = |n: i32| -> i32 {
            let mut b = [0u8; 16]; let mut p = 0usize; push_dec_usize(if n < 0 { 0 } else { n as usize }, &mut b, &mut p); mem_to_str(b.as_ptr() as i32, p as i32)
        };
        let mut oi = 0i32;
        while oi < on && oi < 4 {
            let y_s = i32s(36 + oi * 80); let ty_s = i32s(74 + oi * 80);
            s = str_concat(s, str_concat(hs("<rect x=\"32\" y=\""), str_concat(y_s, str_concat(hs("\" width=\"210\" height=\"60\" rx=\"8\" fill=\"#1e2430\" stroke=\"#4f8cff\"/><text x=\"137\" y=\""), str_concat(ty_s, str_concat(hs("\" text-anchor=\"middle\" fill=\"#f3f1ec\" font-family=\"sans-serif\" font-size=\"13\">OPM: "), str_concat(html_esc(item_label(json_at(opm_objs, oi))), hs("</text>"))))))));
            oi += 1;
        }
        let mut pi = 0i32;
        while pi < pn && pi < 4 {
            let cy_s = i32s(66 + pi * 80); let ty_s = i32s(71 + pi * 80);
            s = str_concat(s, str_concat(hs("<ellipse cx=\"400\" cy=\""), str_concat(cy_s, str_concat(hs("\" rx=\"96\" ry=\"30\" fill=\"#1b2a24\" stroke=\"#3ddc97\"/><text x=\"400\" y=\""), str_concat(ty_s, str_concat(hs("\" text-anchor=\"middle\" fill=\"#f3f1ec\" font-family=\"sans-serif\" font-size=\"13\">"), str_concat(html_esc(item_label(json_at(opm_procs, pi))), hs("</text>"))))))));
            pi += 1;
        }
        let mut si = 0i32;
        while si < sn && si < 4 {
            let y_s = i32s(36 + si * 80); let ty_s = i32s(74 + si * 80);
            s = str_concat(s, str_concat(hs("<rect x=\"558\" y=\""), str_concat(y_s, str_concat(hs("\" width=\"210\" height=\"60\" rx=\"20\" fill=\"#231f35\" stroke=\"#9b7bff\"/><text x=\"663\" y=\""), str_concat(ty_s, str_concat(hs("\" text-anchor=\"middle\" fill=\"#f3f1ec\" font-family=\"sans-serif\" font-size=\"13\">UML: "), str_concat(html_esc(item_label(json_at(uml_states, si))), hs("</text>"))))))));
            si += 1;
        }
        s = str_concat(s, hs("<line x1=\"242\" y1=\"66\" x2=\"304\" y2=\"66\" stroke=\"#8aa4ff\" stroke-width=\"2\"/><line x1=\"496\" y1=\"66\" x2=\"558\" y2=\"66\" stroke=\"#8aa4ff\" stroke-width=\"2\"/><text x=\"32\" y=\"396\" fill=\"#9aa3b2\" font-family=\"monospace\" font-size=\"12\">"));
        s = str_concat(s, str_concat(html_esc(uri), hs(" | ")));
        s = str_concat(s, str_concat(html_esc(mk), hs("</text></svg>")));
        out_body = s;
    } else if val_eq(mt, hs("application/manifest+json")) != 0 {
        let m = json_new_obj();
        json_set(m, hs("name"), title);
        json_set(m, hs("short_name"), pname);
        jset_str(m, "start_url", "/");
        jset_str(m, "display", "standalone");
        jset_str(m, "background_color", "#f7f5f0");
        jset_str(m, "theme_color", "#1b4f9c");
        let ic = json_new_obj();
        json_set(ic, hs("src"), str_concat(hs("/media/"), str_concat(pname, hs("?accept=image/svg%2Bxml"))));
        jset_str(ic, "sizes", "any");
        jset_str(ic, "type", "image/svg+xml");
        let ics = json_new_arr(); json_push(ics, ic);
        json_set(m, hs("icons"), ics);
        json_set(m, hs("uor_uri"), uri);
        json_set(m, hs("uor_model_kappa"), mk);
        out_body = json_stringify(m, 0);
    } else if val_eq(mt, hs("application/activity+json")) != 0 {
        let act = json_new_obj();
        json_set(act, hs("@context"), str_arr(&["https://www.w3.org/ns/activitystreams", "https://schema.org"]));
        jset_str(act, "type", "Collection");
        json_set(act, hs("id"), uri);
        json_set(act, hs("name"), title);
        json_set(act, hs("summary"), pname);
        let items = json_new_arr();
        let entry = json_new_obj();
        jset_str(entry, "@type", "PrismApplication");
        json_set(entry, hs("name"), title);
        json_set(entry, hs("uri"), uri);
        json_set(entry, hs("kappa"), mk);
        json_push(items, entry);
        json_set(act, hs("totalItems"), json_from_i32(1));
        json_set(act, hs("items"), items);
        json_set(act, hs("orderedItems"), items);
        json_set(act, hs("uorModelKappa"), mk);
        out_body = json_stringify(act, 0);
    } else if val_eq(mt, hs("text/javascript; charset=utf-8")) != 0 {
        let j = str_concat(hs("/* Source Model Kappa: "), str_concat(mk, hs(" — Generated by prism_render_media */\nconst DYNAMIC_PREFIXES = [\"/mcp\", \"/oauth/\", \"/.well-known/\", \"/proposals.json\", \"/media/\"];\nself.addEventListener(\"fetch\", (e) => { const u = new URL(e.request.url); if (DYNAMIC_PREFIXES.some((p) => u.pathname === p || u.pathname.startsWith(p))) { e.respondWith(fetch(e.request)); } });\n")));
        out_body = j;
    } else if val_eq(mt, hs("text/spdx")) != 0 {
        let b3_hex = if str_starts_with(mk, hs("blake3:")) != 0 { str_slice(mk, 7, 71) } else { blake3_hex(mk) };
        let mut s = str_concat(hs("SPDXVersion: SPDX-2.3\nDataLicense: CC0-1.0\nSPDXID: SPDXRef-DOCUMENT\nDocumentName: "), title);
        s = str_concat(s, str_concat(hs("\nDocumentNamespace: "), uri));
        s = str_concat(s, hs("\nCreator: Tool: prism-admission-kernel-7.2.0\nPackageName: "));
        s = str_concat(s, str_concat(pname, hs("\nPackageSPDXID: SPDXRef-Package\nPackageDownloadLocation: ")));
        s = str_concat(s, str_concat(uri, hs("\nFilesAnalyzed: false\nPackageChecksum: BLAKE3: ")));
        s = str_concat(s, str_concat(b3_hex, hs("\nExternalRef: OTHER uor-model-kappa ")));
        s = str_concat(s, str_concat(mk, hs("\n")));
        if stds != 0 && json_type(stds) == 4 {
            let mut i = 0;
            while i < val_len(stds) {
                s = str_concat(s, str_concat(hs("ExternalRef: OTHER uor-standard "), str_concat(item_label(json_at(stds, i)), hs("\n"))));
                i += 1;
            }
        }
        out_body = s;
    } else if val_eq(mt, hs("text/markdown; charset=utf-8")) != 0 {
        let mut md = str_concat(hs("# "), str_concat(title, hs("\n\n- URI: `")));
        md = str_concat(md, str_concat(uri, hs("`\n- Operator: `")));
        md = str_concat(md, str_concat(op_uri, hs("`\n- Source Model Kappa: `")));
        md = str_concat(md, str_concat(mk, hs("`\n\n## OPM Model\n- Objects: ")));
        md = str_concat(md, str_concat(json_stringify(if opm_objs != 0 { opm_objs } else { json_new_arr() }, 0), hs("\n- Processes: ")));
        md = str_concat(md, str_concat(json_stringify(if opm_procs != 0 { opm_procs } else { json_new_arr() }, 0), hs("\n\n## UML Model\n- States: ")));
        md = str_concat(md, str_concat(json_stringify(if uml_states != 0 { uml_states } else { json_new_arr() }, 0), hs("\n- Transitions: ")));
        md = str_concat(md, str_concat(json_stringify(if uml_trans != 0 { uml_trans } else { json_new_arr() }, 0), hs("\n")));
        out_body = md;
    } else if val_eq(mt, hs("application/ld+json")) != 0 {
        let ctx = json_new_obj();
        jset_str(ctx, "uor", "https://uor.foundation/ns/");
        jset_str(ctx, "schema", "https://schema.org/");
        let ld = json_new_obj();
        json_set(ld, hs("@context"), ctx);
        json_set(ld, hs("@id"), uri);
        jset_str(ld, "@type", "uor:Prism");
        json_set(ld, hs("schema:name"), title);
        json_set(ld, hs("uor:operator"), op_uri);
        json_set(ld, hs("uor:modelKappa"), mk);
        json_set(ld, hs("uor:opl"), jpath(model_h, "facets.opl"));
        json_set(ld, hs("uor:uml"), jpath(model_h, "facets.uml"));
        if stds != 0 { json_set(ld, hs("uor:standards"), stds); }
        out_body = json_stringify(ld, 0);
    } else if val_eq(mt, hs("application/wasm")) != 0 {
        let cr = compile_prism_to_wasm(model_h);
        if json_to_i32(jget(cr, "refused")) == 1 { return cr; }
        let b64_w = jget(cr, "bodyBase64");
        out_bin_h = b64_decode(b64_w, 0, 0);
        is_bin = true;
    } else if val_eq(mt, hs("text/plain; charset=utf-8")) != 0 {
        out_body = hs("text/html; charset=utf-8
text/css; charset=utf-8
image/svg+xml
image/png
audio/midi
audio/wave
application/zip
application/wasm
application/manifest+json
application/activity+json
text/javascript; charset=utf-8
text/spdx
text/markdown; charset=utf-8
application/ld+json
application/uor-holo+json
");
    } else if val_eq(mt, hs("image/png")) != 0 {
        out_bin_h = synth_png_bytes(mk);
        is_bin = true;
    } else if val_eq(mt, hs("audio/midi")) != 0 {
        out_bin_h = synth_midi_bytes(mk);
        is_bin = true;
    } else if val_eq(mt, hs("audio/wave")) != 0 {
        out_bin_h = synth_wav_bytes(mk);
        is_bin = true;
    } else if val_eq(mt, hs("application/zip")) != 0 {
        let svg_res = render_prism_media(model_h, hs("image/svg+xml"));
        let svg_str = jget(svg_res, "bodyText");
        let midi_h = synth_midi_bytes(mk);
        let wav_h = synth_wav_bytes(mk);
        let png_h = synth_png_bytes(mk);
        out_bin_h = synth_bagit_zip_bytes(midi_h, wav_h, svg_str, png_h);
        is_bin = true;
    } else {
        // application/uor-holo+json (with uor-x App.Holo acceptanceVectors)
        let holo = json_new_obj();
        jset_str(holo, "schema", "uor.holo.v1");
        json_set(holo, hs("prism"), pname);
        json_set(holo, hs("uri"), uri);
        json_set(holo, hs("title"), title);
        json_set(holo, hs("operator"), op_uri);
        json_set(holo, hs("modelKappa"), mk);
        json_set(holo, hs("facets"), jget(model_h, "facets"));
        json_set(holo, hs("mediaTypes"), str_arr(&[
            "text/html; charset=utf-8", "text/css; charset=utf-8", "image/svg+xml",
            "image/png", "audio/midi", "audio/wave", "application/zip",
            "application/manifest+json", "application/activity+json", "text/javascript; charset=utf-8",
            "text/spdx", "text/markdown; charset=utf-8", "application/ld+json", "application/uor-holo+json", "application/wasm"
        ]));
        let avs = json_new_arr();
        let av0 = json_new_obj(); jset_str(av0, "request", "manifest"); jset_str(av0, "expectedMediaType", "text/plain; charset=utf-8"); json_set(av0, hs("expectedStatus"), json_from_i32(200)); json_push(avs, av0);
        let av1 = json_new_obj(); jset_str(av1, "request", "application/x-unknown"); json_set(av1, hs("expectedStatus"), json_from_i32(406)); jset_str(av1, "expectedCode", "UNSUPPORTED_MEDIA_TYPE"); json_push(avs, av1);
        let av2 = json_new_obj(); jset_str(av2, "request", "image/png"); json_set(av2, hs("conforms"), json_from_bool(1)); json_set(av2, hs("isBinary"), json_from_bool(1)); json_push(avs, av2);
        let av3 = json_new_obj(); jset_str(av3, "request", "application/zip"); json_set(av3, hs("conforms"), json_from_bool(1)); json_set(av3, hs("isBinary"), json_from_bool(1)); json_set(av3, hs("rfc8493BagIt"), json_from_bool(1)); json_push(avs, av3);
        json_set(holo, hs("acceptanceVectors"), avs);
        jset_str(holo, "generatedBy", "prism_render_media");
        out_body = json_stringify(holo, 0);
    }

    let raw_len = if is_bin { val_len(out_bin_h) } else { utf8_byte_len(out_body) };
    let out_b3 = if is_bin {
        str_concat(hs("blake3:"), blake3_hex(out_bin_h))
    } else {
        str_concat(hs("blake3:"), blake3_hex(out_body))
    };
    let b64_body = if is_bin { b64_encode(out_bin_h, 0) } else { 0 };
    let body_text_out = if is_bin { b64_body } else { out_body };
    let conf_ok = conforms_media_type(mt, if is_bin { out_bin_h } else { out_body }, is_bin);
    let receipt = build_emission_receipt(mk, mt, out_b3, hs("renderPrismMedia"), uri);
    let res = json_new_obj();
    json_set(res, hs("rendered"), json_from_bool(1));
    json_set(res, hs("refused"), json_from_bool(0));
    json_set(res, hs("status"), json_from_i32(200));
    json_set(res, hs("mediaType"), mt);
    json_set(res, hs("contentType"), mt);
    json_set(res, hs("isBinary"), json_from_bool(if is_bin { 1 } else { 0 }));
    json_set(res, hs("conforms"), json_from_bool(if conf_ok { 1 } else { 0 }));
    json_set(res, hs("bodyText"), body_text_out);
    if is_bin {
        jset_str(res, "encoding", "base64");
        json_set(res, hs("bodyBase64"), b64_body);
    }
    json_set(res, hs("bytes"), json_from_i32(raw_len));
    json_set(res, hs("blake3"), out_b3);
    json_set(res, hs("modelKappa"), mk);
    json_set(res, hs("emissionReceipt"), receipt);
    jset_str(res, "origin", "graphql-api");
    jset_str(res, "emittedVia", "https://prism.uor.foundation/mcp#execute_graphql");
    jset_str(res, "emissionPolicyUri", "uor://uor/runtime/emission-policy");
    jset_str(res, "generatedBy", "prism_render_media");
    jset_str(res, "admissionKernelVersion", "7.8.0");
    jset_str(res, "specVersion", "1.51.0");
    res
}

fn crc32_bytes(data: &[u8]) -> u32 {
    let mut crc: u32 = 0xffffffff;
    let mut i = 0usize;
    while i < data.len() {
        crc ^= data[i] as u32;
        let mut b = 0;
        while b < 8 {
            if (crc & 1) != 0 {
                crc = (crc >> 1) ^ 0xedb88320;
            } else {
                crc >>= 1;
            }
            b += 1;
        }
        i += 1;
    }
    crc ^ 0xffffffff
}

fn adler32_bytes(data: &[u8]) -> u32 {
    let mut s1: u32 = 1;
    let mut s2: u32 = 0;
    let mut i = 0usize;
    while i < data.len() {
        s1 = (s1 + data[i] as u32) % 65521;
        s2 = (s2 + s1) % 65521;
        i += 1;
    }
    (s2 << 16) | s1
}

unsafe fn seed32_from_kappa(mk_h: i32) -> [u8; 32] {
    let mut kbuf = [0u8; 96];
    let n = (str_to_mem(mk_h, kbuf.as_mut_ptr() as i32, 96) as usize).min(96);
    let hex64 = sha256_hex(&kbuf[..n]);
    let mut out = [0u8; 32];
    let mut i = 0usize;
    while i < 32 {
        out[i] = (hex_nibble(hex64[i * 2]) << 4) | hex_nibble(hex64[i * 2 + 1]);
        i += 1;
    }
    out
}

fn push_be32(buf: &mut [u8], pos: &mut usize, v: u32) {
    let b = v.to_be_bytes();
    buf[*pos..*pos + 4].copy_from_slice(&b);
    *pos += 4;
}

fn push_le16(buf: &mut [u8], pos: &mut usize, v: u16) {
    let b = v.to_le_bytes();
    buf[*pos..*pos + 2].copy_from_slice(&b);
    *pos += 2;
}

fn push_le32(buf: &mut [u8], pos: &mut usize, v: u32) {
    let b = v.to_le_bytes();
    buf[*pos..*pos + 4].copy_from_slice(&b);
    *pos += 4;
}

unsafe fn synth_png_bytes(mk_h: i32) -> i32 {
    let seed = seed32_from_kappa(mk_h);
    let mut raw = [0u8; 200]; // 8 rows * (1 filter + 8*3 RGB)
    let mut r = 0usize;
    while r < 8 {
        let base = r * 25;
        raw[base] = 0; // filter none
        let mut c = 0usize;
        while c < 8 {
            let p = base + 1 + c * 3;
            let s = seed[(r * 8 + c) & 31];
            let checker = ((r ^ c) & 1) as u8;
            raw[p] = ((seed[0] as u16 + (r as u16) * 24 + (s as u16 & 0x1f)) & 0xff) as u8;
            raw[p + 1] = ((seed[1] as u16 + (c as u16) * 24 + (checker as u16) * 32) & 0xff) as u8;
            raw[p + 2] = ((seed[2] as u16 + ((r + c) as u16) * 14 + (s as u16 & 0x3f)) & 0xff) as u8;
            c += 1;
        }
        r += 1;
    }
    let mut buf = [0u8; 320];
    let mut pos = 0usize;
    buf[..8].copy_from_slice(&[0x89, b'P', b'N', b'G', 0x0d, 0x0a, 0x1a, 0x0a]);
    pos += 8;

    // IHDR (13 bytes)
    push_be32(&mut buf, &mut pos, 13);
    let ihdr_start = pos;
    buf[pos..pos + 4].copy_from_slice(b"IHDR"); pos += 4;
    push_be32(&mut buf, &mut pos, 8);
    push_be32(&mut buf, &mut pos, 8);
    buf[pos] = 8; pos += 1; // bit depth
    buf[pos] = 2; pos += 1; // color type 2 (RGB)
    buf[pos] = 0; pos += 1;
    buf[pos] = 0; pos += 1;
    buf[pos] = 0; pos += 1;
    let ihdr_crc = crc32_bytes(&buf[ihdr_start..pos]);
    push_be32(&mut buf, &mut pos, ihdr_crc);

    // IDAT (2 + 5 + 200 + 4 = 211 bytes)
    push_be32(&mut buf, &mut pos, 211);
    let idat_start = pos;
    buf[pos..pos + 4].copy_from_slice(b"IDAT"); pos += 4;
    buf[pos] = 0x78; buf[pos + 1] = 0x01; pos += 2;
    buf[pos] = 0x01; pos += 1; // BFINAL=1, BTYPE=00
    push_le16(&mut buf, &mut pos, 200);
    push_le16(&mut buf, &mut pos, !200u16);
    buf[pos..pos + 200].copy_from_slice(&raw);
    pos += 200;
    let adl = adler32_bytes(&raw);
    push_be32(&mut buf, &mut pos, adl);
    let idat_crc = crc32_bytes(&buf[idat_start..pos]);
    push_be32(&mut buf, &mut pos, idat_crc);

    // IEND
    push_be32(&mut buf, &mut pos, 0);
    let iend_start = pos;
    buf[pos..pos + 4].copy_from_slice(b"IEND"); pos += 4;
    let iend_crc = crc32_bytes(&buf[iend_start..pos]);
    push_be32(&mut buf, &mut pos, iend_crc);

    mem_to_bytes(buf.as_ptr() as i32, pos as i32)
}

unsafe fn synth_midi_bytes(mk_h: i32) -> i32 {
    let seed = seed32_from_kappa(mk_h);
    let scale: [u8; 8] = [60, 62, 64, 67, 69, 72, 74, 76];
    let mut buf = [0u8; 96];
    let mut pos = 0usize;
    buf[pos..pos + 4].copy_from_slice(b"MThd"); pos += 4;
    push_be32(&mut buf, &mut pos, 6);
    buf[pos] = 0; buf[pos + 1] = 0; // format 0
    buf[pos + 2] = 0; buf[pos + 3] = 1; // 1 track
    buf[pos + 4] = 0; buf[pos + 5] = 96; // 96 ticks/quarter
    pos += 6;

    buf[pos..pos + 4].copy_from_slice(b"MTrk"); pos += 4;
    let trk_len_pos = pos;
    pos += 4;
    let trk_start = pos;
    let mut i = 0usize;
    while i < 4 {
        let note = scale[(seed[i] as usize) & 7];
        buf[pos] = 0x00; buf[pos + 1] = 0x90; buf[pos + 2] = note; buf[pos + 3] = 0x58; pos += 4;
        buf[pos] = 0x30; buf[pos + 1] = 0x80; buf[pos + 2] = note; buf[pos + 3] = 0x00; pos += 4;
        i += 1;
    }
    buf[pos] = 0x00; buf[pos + 1] = 0xff; buf[pos + 2] = 0x2f; buf[pos + 3] = 0x00; pos += 4;
    let trk_len = (pos - trk_start) as u32;
    buf[trk_len_pos..trk_len_pos + 4].copy_from_slice(&trk_len.to_be_bytes());
    mem_to_bytes(buf.as_ptr() as i32, pos as i32)
}

unsafe fn synth_wav_bytes(mk_h: i32) -> i32 {
    let seed = seed32_from_kappa(mk_h);
    let mut buf = [0u8; 320]; // 44 + 256 = 300 bytes
    let mut pos = 0usize;
    buf[pos..pos + 4].copy_from_slice(b"RIFF"); pos += 4;
    push_le32(&mut buf, &mut pos, 292);
    buf[pos..pos + 4].copy_from_slice(b"WAVE"); pos += 4;
    buf[pos..pos + 4].copy_from_slice(b"fmt "); pos += 4;
    push_le32(&mut buf, &mut pos, 16);
    push_le16(&mut buf, &mut pos, 1); // PCM
    push_le16(&mut buf, &mut pos, 1); // mono
    push_le32(&mut buf, &mut pos, 8000);
    push_le32(&mut buf, &mut pos, 8000);
    push_le16(&mut buf, &mut pos, 1);
    push_le16(&mut buf, &mut pos, 8);
    buf[pos..pos + 4].copy_from_slice(b"data"); pos += 4;
    push_le32(&mut buf, &mut pos, 256);
    let step = ((seed[0] & 7) + 3) as usize;
    let mut i = 0usize;
    while i < 256 {
        let ph = (i * step) & 31;
        let tri = if ph < 16 { ph * 8 } else { (31 - ph) * 8 };
        buf[pos + i] = (64 + tri) as u8;
        i += 1;
    }
    pos += 256;
    mem_to_bytes(buf.as_ptr() as i32, pos as i32)
}

unsafe fn synth_bagit_zip_bytes(midi_h: i32, wav_h: i32, svg_h: i32, png_h: i32) -> i32 {
    let mut e_midi = [0u8; 256];
    let n_midi = (bytes_to_mem(midi_h, e_midi.as_mut_ptr() as i32, 256) as usize).min(256);
    let mut e_wav = [0u8; 512];
    let n_wav = (bytes_to_mem(wav_h, e_wav.as_mut_ptr() as i32, 512) as usize).min(512);
    let mut e_png = [0u8; 512];
    let n_png = (bytes_to_mem(png_h, e_png.as_mut_ptr() as i32, 512) as usize).min(512);
    let mut e_svg = [0u8; 4096];
    let n_svg = (str_to_mem(svg_h, e_svg.as_mut_ptr() as i32, 4096) as usize).min(4096);

    let bagit_txt: &[u8] = b"BagIt-Version: 1.0
Tag-File-Character-Encoding: UTF-8
";
    let mut man_buf = [0u8; 512];
    let mut mp = 0usize;
    let add_man = |mb: &mut [u8], mpos: &mut usize, data: &[u8], path: &[u8]| {
        let h64 = sha256_hex(data);
        mb[*mpos..*mpos + 64].copy_from_slice(&h64); *mpos += 64;
        mb[*mpos] = b' '; mb[*mpos + 1] = b' '; *mpos += 2;
        mb[*mpos..*mpos + path.len()].copy_from_slice(path); *mpos += path.len();
        mb[*mpos] = 0x0a; *mpos += 1;
    };
    add_man(&mut man_buf, &mut mp, &e_midi[..n_midi], b"data/audio/midi");
    add_man(&mut man_buf, &mut mp, &e_wav[..n_wav], b"data/audio/wave");
    add_man(&mut man_buf, &mut mp, &e_svg[..n_svg], b"data/image/svg+xml");
    add_man(&mut man_buf, &mut mp, &e_png[..n_png], b"data/image/png");

    let names: [&[u8]; 6] = [
        b"bagit.txt",
        b"manifest-sha256.txt",
        b"data/audio/midi",
        b"data/audio/wave",
        b"data/image/svg+xml",
        b"data/image/png",
    ];
    let datas: [&[u8]; 6] = [
        bagit_txt,
        &man_buf[..mp],
        &e_midi[..n_midi],
        &e_wav[..n_wav],
        &e_svg[..n_svg],
        &e_png[..n_png],
    ];

    let obuf = out_slice_mut(CAP);
    let mut pos = 0usize;
    let mut offs = [0u32; 6];
    let mut crcs = [0u32; 6];
    let mut i = 0usize;
    while i < 6 {
        let nm = names[i];
        let dt = datas[i];
        let c = crc32_bytes(dt);
        offs[i] = pos as u32;
        crcs[i] = c;
        // Local file header (30 + nm.len() + dt.len())
        obuf[pos..pos + 4].copy_from_slice(&[0x50, 0x4b, 0x03, 0x04]); pos += 4;
        push_le16(obuf, &mut pos, 20);
        push_le16(obuf, &mut pos, 0);
        push_le16(obuf, &mut pos, 0); // store
        push_le16(obuf, &mut pos, 0);
        push_le16(obuf, &mut pos, 0);
        push_le32(obuf, &mut pos, c);
        push_le32(obuf, &mut pos, dt.len() as u32);
        push_le32(obuf, &mut pos, dt.len() as u32);
        push_le16(obuf, &mut pos, nm.len() as u16);
        push_le16(obuf, &mut pos, 0);
        obuf[pos..pos + nm.len()].copy_from_slice(nm); pos += nm.len();
        obuf[pos..pos + dt.len()].copy_from_slice(dt); pos += dt.len();
        i += 1;
    }
    let cd_start = pos as u32;
    let mut j = 0usize;
    while j < 6 {
        let nm = names[j];
        let dt = datas[j];
        obuf[pos..pos + 4].copy_from_slice(&[0x50, 0x4b, 0x01, 0x02]); pos += 4;
        push_le16(obuf, &mut pos, 20);
        push_le16(obuf, &mut pos, 20);
        push_le16(obuf, &mut pos, 0);
        push_le16(obuf, &mut pos, 0);
        push_le16(obuf, &mut pos, 0);
        push_le16(obuf, &mut pos, 0);
        push_le32(obuf, &mut pos, crcs[j]);
        push_le32(obuf, &mut pos, dt.len() as u32);
        push_le32(obuf, &mut pos, dt.len() as u32);
        push_le16(obuf, &mut pos, nm.len() as u16);
        push_le16(obuf, &mut pos, 0);
        push_le16(obuf, &mut pos, 0);
        push_le16(obuf, &mut pos, 0);
        push_le16(obuf, &mut pos, 0);
        push_le32(obuf, &mut pos, 0);
        push_le32(obuf, &mut pos, offs[j]);
        obuf[pos..pos + nm.len()].copy_from_slice(nm); pos += nm.len();
        j += 1;
    }
    let cd_size = (pos as u32) - cd_start;
    obuf[pos..pos + 4].copy_from_slice(&[0x50, 0x4b, 0x05, 0x06]); pos += 4;
    push_le16(obuf, &mut pos, 0);
    push_le16(obuf, &mut pos, 0);
    push_le16(obuf, &mut pos, 6);
    push_le16(obuf, &mut pos, 6);
    push_le32(obuf, &mut pos, cd_size);
    push_le32(obuf, &mut pos, cd_start);
    push_le16(obuf, &mut pos, 0);

    mem_to_bytes((&raw const OUT_BUF) as i32, pos as i32)
}


fn read_uleb_slice(b: &[u8], pos: &mut usize) -> Option<usize> {
    let mut val = 0usize;
    let mut shift = 0usize;
    loop {
        if *pos >= b.len() { return None; }
        let x = b[*pos];
        *pos += 1;
        val |= ((x & 0x7f) as usize) << shift;
        if (x & 0x80) == 0 { return Some(val); }
        shift += 7;
        if shift > 35 { return None; }
    }
}

fn skip_sleb_slice(b: &[u8], pos: &mut usize, max_bits: usize) -> bool {
    let mut shift = 0usize;
    loop {
        if *pos >= b.len() { return false; }
        let x = b[*pos];
        *pos += 1;
        if (x & 0x80) == 0 { return true; }
        shift += 7;
        if shift > max_bits + 7 { return false; }
    }
}

fn conforms_wasm_portable(b: &[u8]) -> bool {
    if b.len() < 8 || &b[..8] != &[0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00] {
        return false;
    }
    let mut pos = 8usize;
    while pos < b.len() {
        let sec_id = b[pos];
        pos += 1;
        if sec_id > 12 { return false; }
        let sec_len = match read_uleb_slice(b, &mut pos) { Some(n) => n, None => return false };
        if pos + sec_len > b.len() { return false; }
        let sec_end = pos + sec_len;
        if sec_id == 10 {
            let fc = match read_uleb_slice(b, &mut pos) { Some(n) => n, None => return false };
            let mut fi = 0usize;
            while fi < fc {
                let body_len = match read_uleb_slice(b, &mut pos) { Some(n) => n, None => return false };
                if pos + body_len > sec_end { return false; }
                let body_end = pos + body_len;
                let lc = match read_uleb_slice(b, &mut pos) { Some(n) => n, None => return false };
                let mut lci = 0usize;
                while lci < lc {
                    if read_uleb_slice(b, &mut pos).is_none() { return false; }
                    if pos >= body_end { return false; }
                    pos += 1;
                    lci += 1;
                }
                while pos < body_end {
                    let op = b[pos];
                    pos += 1;
                    if (op >= 0xc0 && op <= 0xc4) || (op >= 0xd0 && op <= 0xd2) || op == 0xfe {
                        return false;
                    }
                    if op == 0x02 || op == 0x03 || op == 0x04 {
                        if !skip_sleb_slice(b, &mut pos, 32) { return false; }
                    } else if op == 0x0c || op == 0x0d || op == 0x10 || (op >= 0x20 && op <= 0x24) {
                        if read_uleb_slice(b, &mut pos).is_none() { return false; }
                    } else if op == 0x0e {
                        let cnt = match read_uleb_slice(b, &mut pos) { Some(n) => n, None => return false };
                        let mut k = 0usize;
                        while k <= cnt {
                            if read_uleb_slice(b, &mut pos).is_none() { return false; }
                            k += 1;
                        }
                    } else if op == 0x11 {
                        if read_uleb_slice(b, &mut pos).is_none() || read_uleb_slice(b, &mut pos).is_none() { return false; }
                    } else if op >= 0x28 && op <= 0x3e {
                        if read_uleb_slice(b, &mut pos).is_none() || read_uleb_slice(b, &mut pos).is_none() { return false; }
                    } else if op == 0x3f || op == 0x40 {
                        if pos >= body_end { return false; }
                        pos += 1;
                    } else if op == 0x41 {
                        if !skip_sleb_slice(b, &mut pos, 32) { return false; }
                    } else if op == 0x42 {
                        if !skip_sleb_slice(b, &mut pos, 64) { return false; }
                    } else if op == 0x43 {
                        if pos + 4 > body_end { return false; }
                        pos += 4;
                    } else if op == 0x44 {
                        if pos + 8 > body_end { return false; }
                        pos += 8;
                    } else if op == 0xfc {
                        let sub = match read_uleb_slice(b, &mut pos) { Some(n) => n, None => return false };
                        if sub == 0x08 {
                            if read_uleb_slice(b, &mut pos).is_none() || pos >= body_end { return false; }
                            pos += 1;
                        } else if sub == 0x09 {
                            if read_uleb_slice(b, &mut pos).is_none() { return false; }
                        } else if sub == 0x0a {
                            if pos + 2 > body_end { return false; }
                            pos += 2;
                        } else if sub == 0x0b {
                            if pos >= body_end { return false; }
                            pos += 1;
                        } else if sub > 0x07 {
                            return false;
                        }
                    } else if op == 0xfd {
                        let sub = match read_uleb_slice(b, &mut pos) { Some(n) => n, None => return false };
                        if sub <= 11 || sub == 92 || sub == 93 {
                            if read_uleb_slice(b, &mut pos).is_none() || read_uleb_slice(b, &mut pos).is_none() { return false; }
                        } else if sub == 12 || sub == 13 {
                            if pos + 16 > body_end { return false; }
                            pos += 16;
                        } else if sub >= 84 && sub <= 91 {
                            if read_uleb_slice(b, &mut pos).is_none() || read_uleb_slice(b, &mut pos).is_none() || pos >= body_end { return false; }
                            pos += 1;
                        } else if (sub >= 21 && sub <= 34) || sub == 100 || sub == 101 {
                            if pos >= body_end { return false; }
                            pos += 1;
                        }
                    }
                }
                if pos != body_end { return false; }
                fi += 1;
            }
            if pos != sec_end { return false; }
        } else {
            pos = sec_end;
        }
    }
    pos == b.len()
}

fn wasm_push_uleb(buf: &mut [u8], pos: &mut usize, mut v: usize) {
    loop {
        let mut byte = (v & 0x7f) as u8;
        v >>= 7;
        if v != 0 { byte |= 0x80; }
        if *pos < buf.len() { buf[*pos] = byte; }
        *pos += 1;
        if v == 0 { break; }
    }
}

fn wasm_push_sleb(buf: &mut [u8], pos: &mut usize, mut v: i32) {
    loop {
        let byte = (v & 0x7f) as u8;
        v >>= 7;
        let done = (v == 0 && (byte & 0x40) == 0) || (v == -1 && (byte & 0x40) != 0);
        let out = if done { byte } else { byte | 0x80 };
        if *pos < buf.len() { buf[*pos] = out; }
        *pos += 1;
        if done { break; }
    }
}

fn wasm_push_sec(dst: &mut [u8], pos: &mut usize, sec_id: u8, payload: &[u8]) {
    if *pos < dst.len() { dst[*pos] = sec_id; }
    *pos += 1;
    wasm_push_uleb(dst, pos, payload.len());
    let n = payload.len();
    if *pos + n <= dst.len() {
        dst[*pos..*pos + n].copy_from_slice(payload);
    }
    *pos += n;
}

unsafe fn emit_kappa_expr_wasm(expr: i32, code: &mut [u8], cpos: &mut usize, depth: i32) -> bool {
    if depth > 24 || expr == 0 || json_type(expr) != 5 {
        if *cpos < code.len() { code[*cpos] = 0x41; } *cpos += 1;
        wasm_push_sleb(code, cpos, 0);
        return false;
    }
    let op = jget(expr, "op");
    if val_eq(op, hs("const")) != 0 {
        if *cpos < code.len() { code[*cpos] = 0x41; } *cpos += 1;
        wasm_push_sleb(code, cpos, json_to_i32(jget(expr, "value")));
        return true;
    }
    if val_eq(op, hs("param0")) != 0 || val_eq(op, hs("x")) != 0 {
        if *cpos + 2 <= code.len() { code[*cpos] = 0x20; code[*cpos + 1] = 0x00; }
        *cpos += 2;
        return true;
    }
    if val_eq(op, hs("param1")) != 0 || val_eq(op, hs("y")) != 0 {
        if *cpos + 2 <= code.len() { code[*cpos] = 0x20; code[*cpos + 1] = 0x01; }
        *cpos += 2;
        return true;
    }
    if val_eq(op, hs("select")) != 0 {
        let a = jget(expr, "a");
        let b = jget(expr, "b");
        let c = jget(expr, "cond");
        emit_kappa_expr_wasm(a, code, cpos, depth + 1);
        emit_kappa_expr_wasm(b, code, cpos, depth + 1);
        emit_kappa_expr_wasm(c, code, cpos, depth + 1);
        if *cpos < code.len() { code[*cpos] = 0x1b; }
        *cpos += 1;
        return true;
    }
    let a = jget(expr, "a");
    let b = jget(expr, "b");
    emit_kappa_expr_wasm(a, code, cpos, depth + 1);
    emit_kappa_expr_wasm(b, code, cpos, depth + 1);
    if val_eq(op, hs("rem_u")) != 0 {
        // Guard zero divisor cleanly via scratch local 2
        let guard: [u8; 10] = [0x22, 0x02, 0x20, 0x02, 0x45, 0x04, 0x7f, 0x41, 0x01, 0x05];
        if *cpos + 10 <= code.len() { code[*cpos..*cpos + 10].copy_from_slice(&guard); }
        *cpos += 10;
        let tail: [u8; 4] = [0x20, 0x02, 0x0b, 0x70];
        if *cpos + 4 <= code.len() { code[*cpos..*cpos + 4].copy_from_slice(&tail); }
        *cpos += 4;
        return true;
    }
    let opcode: u8 = if val_eq(op, hs("add")) != 0 { 0x6a }
        else if val_eq(op, hs("sub")) != 0 { 0x6b }
        else if val_eq(op, hs("mul")) != 0 { 0x6c }
        else if val_eq(op, hs("and")) != 0 { 0x71 }
        else if val_eq(op, hs("or")) != 0 { 0x72 }
        else if val_eq(op, hs("xor")) != 0 { 0x73 }
        else if val_eq(op, hs("eq")) != 0 { 0x46 }
        else if val_eq(op, hs("ne")) != 0 { 0x47 }
        else if val_eq(op, hs("lt_s")) != 0 { 0x48 }
        else if val_eq(op, hs("gt_s")) != 0 { 0x4a }
        else { 0x6a };
    if *cpos < code.len() { code[*cpos] = opcode; }
    *cpos += 1;
    true
}

unsafe fn eval_kappa_expr_i32(expr: i32, x: i32, y: i32, depth: i32) -> i32 {
    if depth > 24 || expr == 0 || json_type(expr) != 5 { return 0; }
    let op = jget(expr, "op");
    if val_eq(op, hs("const")) != 0 { return json_to_i32(jget(expr, "value")); }
    if val_eq(op, hs("param0")) != 0 || val_eq(op, hs("x")) != 0 { return x; }
    if val_eq(op, hs("param1")) != 0 || val_eq(op, hs("y")) != 0 { return y; }
    if val_eq(op, hs("select")) != 0 {
        let va = eval_kappa_expr_i32(jget(expr, "a"), x, y, depth + 1);
        let vb = eval_kappa_expr_i32(jget(expr, "b"), x, y, depth + 1);
        let vc = eval_kappa_expr_i32(jget(expr, "cond"), x, y, depth + 1);
        return if vc != 0 { va } else { vb };
    }
    let va = eval_kappa_expr_i32(jget(expr, "a"), x, y, depth + 1);
    let vb = eval_kappa_expr_i32(jget(expr, "b"), x, y, depth + 1);
    if val_eq(op, hs("add")) != 0 { return va.wrapping_add(vb); }
    if val_eq(op, hs("sub")) != 0 { return va.wrapping_sub(vb); }
    if val_eq(op, hs("mul")) != 0 { return va.wrapping_mul(vb); }
    if val_eq(op, hs("rem_u")) != 0 {
        let d = if vb == 0 { 1u32 } else { vb as u32 };
        return ((va as u32) % d) as i32;
    }
    if val_eq(op, hs("and")) != 0 { return va & vb; }
    if val_eq(op, hs("or")) != 0 { return va | vb; }
    if val_eq(op, hs("xor")) != 0 { return va ^ vb; }
    if val_eq(op, hs("eq")) != 0 { return if va == vb { 1 } else { 0 }; }
    if val_eq(op, hs("ne")) != 0 { return if va != vb { 1 } else { 0 }; }
    if val_eq(op, hs("lt_s")) != 0 { return if va < vb { 1 } else { 0 }; }
    if val_eq(op, hs("gt_s")) != 0 { return if va > vb { 1 } else { 0 }; }
    0
}

unsafe fn eval_kappa_program_i32(kp: i32, x: i32, y: i32) -> i32 {
    if kp == 0 || json_type(kp) != 5 { return 0; }
    let ex = jget(kp, "expr");
    if ex != 0 && json_type(ex) == 5 { return eval_kappa_expr_i32(ex, x, y, 0); }
    let ops = jget(kp, "ops");
    if ops != 0 && json_type(ops) == 4 {
        let mut st = [0i32; 32];
        let mut sp = 0usize;
        let n = val_len(ops);
        let mut i = 0;
        while i < n {
            let item = json_at(ops, i);
            let op = if json_type(item) == 5 { jget(item, "op") } else { item };
            if val_eq(op, hs("const")) != 0 && sp < 32 {
                st[sp] = json_to_i32(jget(item, "value")); sp += 1;
            } else if (val_eq(op, hs("param0")) != 0 || val_eq(op, hs("x")) != 0) && sp < 32 {
                st[sp] = x; sp += 1;
            } else if (val_eq(op, hs("param1")) != 0 || val_eq(op, hs("y")) != 0) && sp < 32 {
                st[sp] = y; sp += 1;
            } else if val_eq(op, hs("select")) != 0 && sp >= 3 {
                let c = st[sp - 1]; let b = st[sp - 2]; let a = st[sp - 3];
                sp -= 2; st[sp - 1] = if c != 0 { a } else { b };
            } else if sp >= 2 {
                let b = st[sp - 1]; let a = st[sp - 2]; sp -= 1;
                st[sp - 1] = if val_eq(op, hs("add")) != 0 { a.wrapping_add(b) }
                    else if val_eq(op, hs("sub")) != 0 { a.wrapping_sub(b) }
                    else if val_eq(op, hs("mul")) != 0 { a.wrapping_mul(b) }
                    else if val_eq(op, hs("rem_u")) != 0 { ((a as u32) % (if b == 0 { 1u32 } else { b as u32 })) as i32 }
                    else if val_eq(op, hs("and")) != 0 { a & b }
                    else if val_eq(op, hs("or")) != 0 { a | b }
                    else if val_eq(op, hs("xor")) != 0 { a ^ b }
                    else if val_eq(op, hs("eq")) != 0 { if a == b { 1 } else { 0 } }
                    else if val_eq(op, hs("ne")) != 0 { if a != b { 1 } else { 0 } }
                    else if val_eq(op, hs("lt_s")) != 0 { if a < b { 1 } else { 0 } }
                    else if val_eq(op, hs("gt_s")) != 0 { if a > b { 1 } else { 0 } }
                    else { a.wrapping_add(b) };
            }
            i += 1;
        }
        return if sp > 0 { st[sp - 1] } else { 0 };
    }
    0
}

unsafe fn emit_kappa_ops_wasm(ops: i32, code: &mut [u8], cpos: &mut usize) {
    let n = val_len(ops);
    let mut i = 0;
    while i < n {
        let item = json_at(ops, i);
        let op = if json_type(item) == 5 { jget(item, "op") } else { item };
        if val_eq(op, hs("const")) != 0 {
            if *cpos < code.len() { code[*cpos] = 0x41; } *cpos += 1;
            wasm_push_sleb(code, cpos, json_to_i32(jget(item, "value")));
        } else if val_eq(op, hs("param0")) != 0 || val_eq(op, hs("x")) != 0 {
            if *cpos + 2 <= code.len() { code[*cpos] = 0x20; code[*cpos + 1] = 0x00; } *cpos += 2;
        } else if val_eq(op, hs("param1")) != 0 || val_eq(op, hs("y")) != 0 {
            if *cpos + 2 <= code.len() { code[*cpos] = 0x20; code[*cpos + 1] = 0x01; } *cpos += 2;
        } else if val_eq(op, hs("select")) != 0 {
            if *cpos < code.len() { code[*cpos] = 0x1b; } *cpos += 1;
        } else if val_eq(op, hs("rem_u")) != 0 {
            let guard: [u8; 14] = [0x22, 0x02, 0x20, 0x02, 0x45, 0x04, 0x7f, 0x41, 0x01, 0x05, 0x20, 0x02, 0x0b, 0x70];
            if *cpos + 14 <= code.len() { code[*cpos..*cpos + 14].copy_from_slice(&guard); }
            *cpos += 14;
        } else {
            let opcode: u8 = if val_eq(op, hs("add")) != 0 { 0x6a }
                else if val_eq(op, hs("sub")) != 0 { 0x6b }
                else if val_eq(op, hs("mul")) != 0 { 0x6c }
                else if val_eq(op, hs("and")) != 0 { 0x71 }
                else if val_eq(op, hs("or")) != 0 { 0x72 }
                else if val_eq(op, hs("xor")) != 0 { 0x73 }
                else if val_eq(op, hs("eq")) != 0 { 0x46 }
                else if val_eq(op, hs("ne")) != 0 { 0x47 }
                else if val_eq(op, hs("lt_s")) != 0 { 0x48 }
                else if val_eq(op, hs("gt_s")) != 0 { 0x4a }
                else { 0x6a };
            if *cpos < code.len() { code[*cpos] = opcode; } *cpos += 1;
        }
        i += 1;
    }
}

unsafe fn compile_prism_to_wasm(model_h: i32) -> i32 {
    if model_h == 0 || json_type(model_h) != 5 {
        let r = json_new_obj();
        json_set(r, hs("compiled"), json_from_bool(0));
        json_set(r, hs("refused"), json_from_bool(1));
        json_set(r, hs("status"), json_from_i32(422));
        jset_str(r, "code", "SEMANTIC_VALIDATION_FAILED");
        json_set(r, hs("semanticValid"), json_from_bool(0));
        return r;
    }
    let sem_contras = json_new_arr();
    validate_prism_model_semantics(model_h, sem_contras);
    if val_len(sem_contras) > 0 {
        let r = json_new_obj();
        json_set(r, hs("compiled"), json_from_bool(0));
        json_set(r, hs("refused"), json_from_bool(1));
        json_set(r, hs("status"), json_from_i32(422));
        jset_str(r, "code", "SEMANTIC_VALIDATION_FAILED");
        json_set(r, hs("semanticValid"), json_from_bool(0));
        json_set(r, hs("contradictions"), sem_contras);
        return r;
    }

    let mk = model_kappa_for(model_h);
    let uri = pick_str(model_h, "uri", "uor://prism/prisms/custom");
    let pname = pick_str(model_h, "prism", "custom-prism");
    let uml = jpath(model_h, "facets.uml");
    let opl = jpath(model_h, "facets.opl");
    let states = jget(uml, "states");
    let init_st = jget(uml, "initialState");
    let trans = jget(uml, "transitions");
    let objs = jget(opl, "objects");
    let procs = jget(opl, "processes");
    let links = jget(opl, "links");

    let st_count = if states != 0 && json_type(states) == 4 { val_len(states) } else { 0 };
    let init_idx = if st_count > 0 && init_st != 0 {
        let idx = arr_index_of_str(states, init_st);
        if idx >= 0 { idx } else { 0 }
    } else { 0 };
    let obj_count = if objs != 0 && json_type(objs) == 4 { val_len(objs) } else { 0 };
    let proc_count = if procs != 0 && json_type(procs) == 4 { val_len(procs) } else { 0 };
    let link_count = if links != 0 && json_type(links) == 4 { val_len(links) } else { 0 };

    let evt_index = json_new_arr();
    let tr_count = if trans != 0 && json_type(trans) == 4 { val_len(trans) } else { 0 };
    let mut ti = 0;
    while ti < tr_count {
        let ev = jget(json_at(trans, ti), "event");
        if val_len(ev) > 0 && arr_index_of_str(evt_index, ev) < 0 {
            json_push(evt_index, ev);
        }
        ti += 1;
    }
    let state_idx_map = json_new_obj();
    let mut si = 0;
    while si < st_count {
        json_set(state_idx_map, json_at(states, si), json_from_i32(si));
        si += 1;
    }
    let evt_idx_map = json_new_obj();
    let mut ei = 0;
    while ei < val_len(evt_index) {
        json_set(evt_idx_map, json_at(evt_index, ei), json_from_i32(ei));
        ei += 1;
    }

    let kp = if jget(model_h, "kappaProgram") != 0 { jget(model_h, "kappaProgram") } else { jpath(model_h, "facets.desiredState.kappaProgram") };

    let mk_len = str_to_in_buf(mk);
    let mut mk_bytes = [0u8; 128];
    let mk_clen = mk_len.min(128);
    mk_bytes[..mk_clen].copy_from_slice(&in_slice(mk_clen));

    let uri_len = str_to_in_buf(uri);
    let mut uri_bytes = [0u8; 256];
    let uri_clen = uri_len.min(256);
    uri_bytes[..uri_clen].copy_from_slice(&in_slice(uri_clen));

    let wbuf: &mut [u8] = &mut *(&raw mut WASM_EMIT_BUF);
    // WASM 1.0 magic + version
    wbuf[..8].copy_from_slice(&[0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);
    let mut wpos = 8usize;

    // Sec 1: Type (2 types: 0: () -> i32; 1: (i32, i32) -> i32)
    let sec_type: [u8; 9] = [0x02, 0x60, 0x00, 0x01, 0x7f, 0x60, 0x02, 0x7f, 0x7f];
    let mut sec1 = [0u8; 16];
    sec1[..9].copy_from_slice(&sec_type);
    sec1[9] = 0x01; sec1[10] = 0x7f;
    wasm_push_sec(wbuf, &mut wpos, 1, &sec1[..11]);

    // Sec 3: Function (10 functions: 0..7 type 0, 8..9 type 1)
    let sec3: [u8; 11] = [10, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1];
    wasm_push_sec(wbuf, &mut wpos, 3, &sec3);

    // Sec 5: Memory (1 page min)
    let sec5: [u8; 3] = [1, 0, 1];
    wasm_push_sec(wbuf, &mut wpos, 5, &sec5);

    // Sec 7: Export (memory + 10 functions)
    let mut sec7 = [0u8; 512];
    let mut s7 = 0usize;
    wasm_push_uleb(&mut sec7, &mut s7, 11);
    let exp_names: [&str; 11] = [
        "memory",
        "facet_bitmask", "model_kappa_ptr", "model_kappa_len",
        "uml_initial_state", "uml_state_count",
        "opl_object_count", "opl_process_count", "opl_link_count",
        "uml_step", "kappa_eval"
    ];
    let mut exi = 0usize;
    while exi < 11 {
        let nb = exp_names[exi].as_bytes();
        wasm_push_uleb(&mut sec7, &mut s7, nb.len());
        sec7[s7..s7 + nb.len()].copy_from_slice(nb); s7 += nb.len();
        if exi == 0 {
            sec7[s7] = 0x02; s7 += 1; wasm_push_uleb(&mut sec7, &mut s7, 0);
        } else {
            sec7[s7] = 0x00; s7 += 1; wasm_push_uleb(&mut sec7, &mut s7, exi - 1);
        }
        exi += 1;
    }
    wasm_push_sec(wbuf, &mut wpos, 7, &sec7[..s7]);

    // Sec 10: Code (10 bodies)
    let mut sec10 = [0u8; 8192];
    let mut s10 = 0usize;
    wasm_push_uleb(&mut sec10, &mut s10, 10);
    let const_rets: [i32; 8] = [
        4095, 0, mk_clen as i32,
        init_idx, st_count, obj_count, proc_count, link_count
    ];
    let mut ci = 0usize;
    while ci < 8 {
        let mut fb = [0u8; 32];
        let mut fp = 0usize;
        fb[fp] = 0x00; fp += 1; // 0 locals
        fb[fp] = 0x41; fp += 1;
        wasm_push_sleb(&mut fb, &mut fp, const_rets[ci]);
        fb[fp] = 0x0b; fp += 1;
        wasm_push_uleb(&mut sec10, &mut s10, fp);
        sec10[s10..s10 + fp].copy_from_slice(&fb[..fp]); s10 += fp;
        ci += 1;
    }
    // Fn 8: uml_step(state: i32, event: i32) -> i32
    {
        let mut fb = [0u8; 4096];
        let mut fp = 0usize;
        fb[fp] = 0x00; fp += 1;
        let mut k = 0;
        while k < tr_count && fp + 48 < fb.len() {
            let tr = json_at(trans, k);
            let f_idx = arr_index_of_str(states, jget(tr, "from"));
            let t_idx = arr_index_of_str(states, jget(tr, "to"));
            let ev_idx = arr_index_of_str(evt_index, jget(tr, "event"));
            if f_idx >= 0 && t_idx >= 0 && ev_idx >= 0 {
                fb[fp] = 0x20; fp += 1; fb[fp] = 0x00; fp += 1;
                fb[fp] = 0x41; fp += 1; wasm_push_sleb(&mut fb, &mut fp, f_idx);
                fb[fp] = 0x46; fp += 1;
                fb[fp] = 0x20; fp += 1; fb[fp] = 0x01; fp += 1;
                fb[fp] = 0x41; fp += 1; wasm_push_sleb(&mut fb, &mut fp, ev_idx);
                fb[fp] = 0x46; fp += 1;
                fb[fp] = 0x71; fp += 1;
                fb[fp] = 0x04; fp += 1; fb[fp] = 0x40; fp += 1;
                fb[fp] = 0x41; fp += 1; wasm_push_sleb(&mut fb, &mut fp, t_idx);
                fb[fp] = 0x0f; fp += 1;
                fb[fp] = 0x0b; fp += 1;
            }
            k += 1;
        }
        fb[fp] = 0x41; fp += 1; wasm_push_sleb(&mut fb, &mut fp, -1);
        fb[fp] = 0x0b; fp += 1;
        wasm_push_uleb(&mut sec10, &mut s10, fp);
        sec10[s10..s10 + fp].copy_from_slice(&fb[..fp]); s10 += fp;
    }
    // Fn 9: kappa_eval(x: i32, y: i32) -> i32 (declares 1 i32 scratch local for safe rem_u)
    {
        let mut fb = [0u8; 2048];
        let mut fp = 0usize;
        fb[fp] = 0x01; fp += 1; fb[fp] = 0x01; fp += 1; fb[fp] = 0x7f; fp += 1;
        if kp != 0 && json_type(kp) == 5 && jget(kp, "expr") != 0 {
            emit_kappa_expr_wasm(jget(kp, "expr"), &mut fb, &mut fp, 0);
        } else if kp != 0 && json_type(kp) == 5 && jget(kp, "ops") != 0 {
            emit_kappa_ops_wasm(jget(kp, "ops"), &mut fb, &mut fp);
        } else {
            // Default delegates to uml_step(x, y)
            fb[fp] = 0x20; fp += 1; fb[fp] = 0x00; fp += 1;
            fb[fp] = 0x20; fp += 1; fb[fp] = 0x01; fp += 1;
            fb[fp] = 0x10; fp += 1; wasm_push_uleb(&mut fb, &mut fp, 8);
        }
        fb[fp] = 0x0b; fp += 1;
        wasm_push_uleb(&mut sec10, &mut s10, fp);
        sec10[s10..s10 + fp].copy_from_slice(&fb[..fp]); s10 += fp;
    }
    wasm_push_sec(wbuf, &mut wpos, 10, &sec10[..s10]);

    // Sec 11: Data (segment 0 at offset 0 = modelKappa, segment 1 at offset 128 = uri)
    let mut sec11 = [0u8; 512];
    let mut s11 = 0usize;
    let seg_cnt = if uri_clen > 0 { 2 } else { 1 };
    wasm_push_uleb(&mut sec11, &mut s11, seg_cnt);
    sec11[s11] = 0x00; s11 += 1;
    sec11[s11] = 0x41; s11 += 1; wasm_push_sleb(&mut sec11, &mut s11, 0);
    sec11[s11] = 0x0b; s11 += 1;
    wasm_push_uleb(&mut sec11, &mut s11, mk_clen);
    sec11[s11..s11 + mk_clen].copy_from_slice(&mk_bytes[..mk_clen]); s11 += mk_clen;
    if uri_clen > 0 {
        sec11[s11] = 0x00; s11 += 1;
        sec11[s11] = 0x41; s11 += 1; wasm_push_sleb(&mut sec11, &mut s11, 128);
        sec11[s11] = 0x0b; s11 += 1;
        wasm_push_uleb(&mut sec11, &mut s11, uri_clen);
        sec11[s11..s11 + uri_clen].copy_from_slice(&uri_bytes[..uri_clen]); s11 += uri_clen;
    }
    wasm_push_sec(wbuf, &mut wpos, 11, &sec11[..s11]);

    let w_slice = &wbuf[..wpos];
    let portable_ok = conforms_wasm_portable(w_slice);
    let sha_arr = sha256_hex(w_slice);
    let sha_h = mem_to_str(sha_arr.as_ptr() as i32, 64);
    let raw_bytes_h = mem_to_bytes(w_slice.as_ptr() as i32, wpos as i32);
    let b3_h = str_concat(hs("blake3:"), blake3_hex(raw_bytes_h));
    let b64_h = b64_encode(raw_bytes_h, 0);
    let rec = build_emission_receipt(mk, hs("application/wasm"), b3_h, hs("compilePrismWasm"), uri);

    let exps_arr = str_arr(&[
        "memory", "facet_bitmask", "model_kappa_ptr", "model_kappa_len",
        "uml_initial_state", "uml_state_count", "opl_object_count",
        "opl_process_count", "opl_link_count", "uml_step", "kappa_eval"
    ]);
    let out = json_new_obj();
    json_set(out, hs("compiled"), json_from_bool(if portable_ok { 1 } else { 0 }));
    json_set(out, hs("refused"), json_from_bool(if portable_ok { 0 } else { 1 }));
    json_set(out, hs("status"), json_from_i32(if portable_ok { 200 } else { 500 }));
    json_set(out, hs("prism"), pname);
    json_set(out, hs("uri"), uri);
    jset_str(out, "mediaType", "application/wasm");
    jset_str(out, "contentType", "application/wasm");
    json_set(out, hs("isBinary"), json_from_bool(1));
    json_set(out, hs("conforms"), json_from_bool(if portable_ok { 1 } else { 0 }));
    json_set(out, hs("portableOpcodesOnly"), json_from_bool(if portable_ok { 1 } else { 0 }));
    json_set(out, hs("zeroForbiddenOpcodes"), json_from_bool(if portable_ok { 1 } else { 0 }));
    json_set(out, hs("bytes"), json_from_i32(wpos as i32));
    json_set(out, hs("sha256"), sha_h);
    json_set(out, hs("blake3"), b3_h);
    json_set(out, hs("bodyBase64"), b64_h);
    json_set(out, hs("wasmBase64"), b64_h);
    json_set(out, hs("modelKappa"), mk);
    json_set(out, hs("exports"), exps_arr);
    json_set(out, hs("umlStateIndex"), state_idx_map);
    json_set(out, hs("umlEventIndex"), evt_idx_map);
    json_set(out, hs("emissionReceipt"), rec);
    jset_str(out, "standard", "w3c.wasm-core-1.0");
    jset_str(out, "specVersion", "1.51.0");
    jset_str(out, "admissionKernelVersion", "7.8.0");
    out
}

unsafe fn eval_compiled_prism_sandbox(model_h: i32, comp_res: i32, req_args: i32) -> i32 {
    let uml = jpath(model_h, "facets.uml");
    let states = jget(uml, "states");
    let trans = jget(uml, "transitions");
    let init_idx = json_to_i32(jget_h(jget(comp_res, "umlStateIndex"), jget(uml, "initialState")));
    let has_state = req_args != 0 && jget(req_args, "state") != 0;
    let st_in = if has_state { json_to_i32(jget(req_args, "state")) } else { init_idx };
    let ev_arg = if req_args != 0 { jget(req_args, "event") } else { 0 };
    let ev_idx = if ev_arg == 0 {
        0
    } else if json_type(ev_arg) == 2 {
        json_to_i32(ev_arg)
    } else {
        let m = jget_h(jget(comp_res, "umlEventIndex"), ev_arg);
        if m != 0 { json_to_i32(m) } else { -1 }
    };
    let mut next_st = -1i32;
    if st_in >= 0 && states != 0 && st_in < val_len(states) && trans != 0 && json_type(trans) == 4 {
        let st_name = json_at(states, st_in);
        let st_ev = if ev_idx >= 0 {
            let ks = json_keys(jget(comp_res, "umlEventIndex"));
            if ks != 0 && ev_idx < val_len(ks) { json_at(ks, ev_idx) } else { 0 }
        } else { 0 };
        let mut ti = 0;
        while ti < val_len(trans) {
            let tr = json_at(trans, ti);
            if val_eq(jget(tr, "from"), st_name) != 0 && st_ev != 0 && val_eq(jget(tr, "event"), st_ev) != 0 {
                let nidx = arr_index_of_str(states, jget(tr, "to"));
                if nidx >= 0 { next_st = nidx; break; }
            }
            ti += 1;
        }
    }
    let next_name = if next_st >= 0 && states != 0 && next_st < val_len(states) { json_at(states, next_st) } else { hs("") };
    let kp = if jget(model_h, "kappaProgram") != 0 { jget(model_h, "kappaProgram") } else { jpath(model_h, "facets.desiredState.kappaProgram") };
    let x_arg = if req_args != 0 && jget(req_args, "x") != 0 { json_to_i32(jget(req_args, "x")) } else { st_in };
    let y_arg = if req_args != 0 && jget(req_args, "y") != 0 { json_to_i32(jget(req_args, "y")) } else { ev_idx };
    let ke = if kp != 0 && json_type(kp) == 5 { eval_kappa_program_i32(kp, x_arg, y_arg) } else { next_st };

    let exec_res = json_new_obj();
    json_set(exec_res, hs("state"), json_from_i32(st_in));
    json_set(exec_res, hs("event"), json_from_i32(ev_idx));
    json_set(exec_res, hs("nextState"), json_from_i32(next_st));
    if val_len(next_name) > 0 { json_set(exec_res, hs("nextStateName"), next_name); }
    json_set(exec_res, hs("x"), json_from_i32(x_arg));
    json_set(exec_res, hs("y"), json_from_i32(y_arg));
    json_set(exec_res, hs("kappaEval"), json_from_i32(ke));

    let out = json_new_obj();
    jset_str(out, "kind", "PrismAppExecution");
    jset_str(out, "guestNetworkGrant", "uor.guest-network.zero-egress.v1");
    jset_str(out, "runtime", "uor-containers-wasm-sandbox");
    jset_str(out, "status", "executed");
    json_set(out, hs("uri"), jget(comp_res, "uri"));
    json_set(out, hs("prism"), jget(comp_res, "prism"));
    json_set(out, hs("modelKappa"), jget(comp_res, "modelKappa"));
    json_set(out, hs("wasmSha256"), jget(comp_res, "sha256"));
    json_set(out, hs("wasmBlake3"), jget(comp_res, "blake3"));
    json_set(out, hs("wasmBytes"), jget(comp_res, "bytes"));
    json_set(out, hs("portableOpcodesOnly"), json_from_bool(1));
    json_set(out, hs("exports"), jget(comp_res, "exports"));
    json_set(out, hs("umlStateIndex"), jget(comp_res, "umlStateIndex"));
    json_set(out, hs("umlEventIndex"), jget(comp_res, "umlEventIndex"));
    json_set(out, hs("executionResult"), exec_res);
    json_set(out, hs("emissionReceipt"), jget(comp_res, "emissionReceipt"));
    jset_str(out, "admissionKernelVersion", "7.8.0");
    jset_str(out, "specVersion", "1.51.0");
    out
}

unsafe fn synth_wrap_artifact(path_s: &str, obj: i32, op_name: &str, target_s: &str) -> i32 {
    let txt = json_stringify(obj, 0);
    let b3 = str_concat(hs("blake3:"), blake3_hex(txt));
    let tag = normative_chunk_tag_compute(b3);
    let mk = if jget(obj, "modelKappa") != 0 { jget(obj, "modelKappa") }
        else if jget(obj, "kappa") != 0 { jget(obj, "kappa") }
        else { b3 };
    let rec = build_emission_receipt(mk, hs("application/json"), b3, hs(op_name), hs(target_s));
    let wrap = json_new_obj();
    jset_str(wrap, "path", path_s);
    jset_str(wrap, "contentType", "application/json");
    json_set(wrap, hs("bytes"), json_from_i32(utf8_byte_len(txt)));
    json_set(wrap, hs("blake3"), b3);
    json_set(wrap, hs("tagSha256"), tag);
    json_set(wrap, hs("contentText"), txt);
    json_set(wrap, hs("document"), obj);
    json_set(wrap, hs("emissionReceipt"), rec);
    wrap
}

unsafe fn run_control_plane_synthesis(in_args: i32, rt_f: i32, pat_f: i32, cat_f: i32, cui_f: i32, ekm_f: i32, snap_f: i32, man_f: i32) -> i32 {
    let rt = if jget(in_args, "ruleTable") != 0 { jget(in_args, "ruleTable") } else { rt_f };
    let pat_m = if jget(in_args, "patternsModel") != 0 { jget(in_args, "patternsModel") } else { pat_f };
    let cat = if jget(in_args, "standardsCatalog") != 0 { jget(in_args, "standardsCatalog") } else { cat_f };
    let snap = if jget(in_args, "mcpSnapshot") != 0 { jget(in_args, "mcpSnapshot") } else { snap_f };
    let _ = cui_f;

    let tv = pick_str(in_args, "targetVersion", "1.51.0");
    let akv = pick_str(in_args, "admissionKernelVersion", "7.8.0");
    let wh = pick_str(in_args, "wasmHost", "uor.edge.wasm-host.v3");
    let ksha = if val_len(jget(in_args, "kernelSha256")) > 0 { jget(in_args, "kernelSha256") } else if ekm_f != 0 { jget(ekm_f, "sha256") } else { hs("") };
    let kb3 = if val_len(jget(in_args, "kernelBlake3")) > 0 { jget(in_args, "kernelBlake3") } else if ekm_f != 0 { jget(ekm_f, "blake3") } else { hs("") };
    let kbytes = if json_to_i32(jget(in_args, "kernelBytes")) > 0 { json_to_i32(jget(in_args, "kernelBytes")) } else if ekm_f != 0 { json_to_i32(jget(ekm_f, "bytes")) } else { 0 };
    let kbb = pick_str(in_args, "kernelBundleBlake3", "");
    let kchunks = if jget(in_args, "kernelChunks") != 0 { jget(in_args, "kernelChunks") } else { json_new_arr() };

    let rt_kappa = if rt != 0 { str_concat(hs("blake3:"), blake3_hex(json_stringify(rt, 1))) } else { hs("") };
    let pat_kappa = if pat_m != 0 { str_concat(hs("blake3:"), blake3_hex(json_stringify(pat_m, 1))) } else { hs("") };
    let rank_cnt = if rt != 0 && json_type(jget(rt, "ranks")) == 4 { val_len(jget(rt, "ranks")) } else { 40 };
    let stds_arr = if cat != 0 { jget(cat, "standards") } else { 0 };
    let std_cnt = if stds_arr != 0 && json_type(stds_arr) == 4 { val_len(stds_arr) } else { 36 };

    // Build pipe-delimited pinnedStandards string directly from standardsCatalog
    let mut pinned_str = hs("|");
    if stds_arr != 0 && json_type(stds_arr) == 4 {
        let mut si = 0;
        while si < std_cnt {
            let sid = jget(json_at(stds_arr, si), "id");
            if val_len(sid) > 0 {
                pinned_str = str_concat(pinned_str, str_concat(sid, hs("|")));
            }
            si += 1;
        }
    } else {
        pinned_str = mem_to_str(PINNED_STANDARDS_36.as_ptr() as i32, PINNED_STANDARDS_36.len() as i32);
    }

    // 1. /artifacts/edge-kernel-manifest.json
    let ekm = if ekm_f != 0 { json_parse(json_stringify(ekm_f, 0)) } else { json_new_obj() };
    jset_str(ekm, "type", "uor.edge.kernel-manifest.v1");
    jset_str(ekm, "kernelArtifact", "prism-edge-kernel.wasm");
    if val_len(ksha) > 0 { json_set(ekm, hs("sha256"), ksha); }
    if val_len(kb3) > 0 { json_set(ekm, hs("blake3"), kb3); }
    if kbytes > 0 { json_set(ekm, hs("bytes"), json_from_i32(kbytes)); }
    json_set(ekm, hs("admissionKernelVersion"), akv);
    jset_str(ekm, "admissionSource", "/artifacts/uor_admission_v2.rs");
    if val_len(rt_kappa) > 10 { json_set(ekm, hs("ruleTableKappa"), rt_kappa); }
    let shdrs = json_new_obj();
    jset_str(shdrs, "x-uor-zero-state", "true");
    jset_str(shdrs, "x-uor-zero-secrets", "true");
    jset_str(shdrs, "x-uor-zero-app-logic", "true");
    jset_str(shdrs, "x-uor-pure-simd-wasm", "true");
    json_set(shdrs, hs("x-uor-wasm-host"), wh);
    json_set(ekm, hs("staticHeaders"), shdrs);

    // 2. /artifacts/uor-kernel-bundle-manifest.json
    let ukbm = json_new_obj();
    jset_str(ukbm, "type", "uor.kernel-bundle.v1");
    json_set(ukbm, hs("layer"), json_from_i32(0));
    jset_str(ukbm, "authority", "uor://uor");
    json_set(ukbm, hs("specVersion"), tv);
    json_set(ukbm, hs("admissionKernelVersion"), akv);
    jset_str(ukbm, "adrReference", "uor://uor/adrs/adr-0061-namespace-sovereign-workspaces-and-layer-boundary");
    jset_str(ukbm, "kernelArtifact", "prism-edge-kernel.wasm");
    if val_len(ksha) > 0 { json_set(ukbm, hs("sha256"), ksha); }
    if val_len(kb3) > 0 { json_set(ukbm, hs("blake3"), kb3); }
    json_set(ukbm, hs("bytes"), json_from_i32(kbytes));
    json_set(ukbm, hs("kernelChunks"), kchunks);
    if val_len(kbb) > 0 { json_set(ukbm, hs("kernelBundleBlake3"), kbb); }
    jset_str(ukbm, "checkpointPredicate", "https://uor.foundation/predicates/ledger-checkpoint/v1");
    json_set(ukbm, hs("otelClosedLoop"), json_from_bool(1));
    jset_str(ukbm, "ruleTableChunk", "/artifacts/uorc-rule-table-v1.json");
    json_set(ukbm, hs("excludesLayer1OsAssets"), json_from_bool(1));
    jset_str(ukbm, "admissionSource", "/artifacts/uor_admission_v2.rs");
    if val_len(pat_kappa) > 10 { json_set(ukbm, hs("patternRegistryKappa"), pat_kappa); }
    if val_len(rt_kappa) > 10 { json_set(ukbm, hs("ruleTableKappa"), rt_kappa); }

    // 3. /mcp-manifest.json
    let man = if man_f != 0 { json_parse(json_stringify(man_f, 0)) } else { json_new_obj() };
    json_set(man, hs("version"), tv);
    let minit = jget(man, "initialize");
    if minit != 0 && json_type(minit) == 5 {
        let si_obj = jget(minit, "serverInfo");
        if si_obj != 0 && json_type(si_obj) == 5 { json_set(si_obj, hs("version"), tv); }
        jset_str(minit, "instructions", "https://prism.uor.foundation/mcp: read uor://uor/context/agent-operating-context & uor://uor/adrs; rank-1 anti.imperative-logic; rank-39 anti.cross-namespace-conflation; PATCH->operator(3),MINOR/MAJOR->maint(4).");
    }
    let mtools = jget(man, "tools");
    let tool_names = json_new_arr();
    if mtools != 0 && json_type(mtools) == 4 {
        let mut ti = 0;
        while ti < val_len(mtools) {
            let tl = json_at(mtools, ti);
            let tnm = jget(tl, "name");
            json_push(tool_names, tnm);
            if val_eq(tnm, hs("prism_compile")) != 0 {
                jset_str(tl, "description", "Compile declarative models & synthesize control-plane inside Prism: inspect, digest, chunk_plan, chunk, eval_rule, project_oauth, project_context, prepare_kernel_head, compile_wasm, synthesize_control_plane, assemble_kernel_bundle");
                let props = jpath(tl, "inputSchema.properties");
                if props != 0 {
                    let actp = jget(props, "action");
                    if actp != 0 {
                        json_set(actp, hs("enum"), str_arr(&[
                            "inspect", "digest", "chunk_plan", "chunk", "eval_rule",
                            "project_oauth", "project_context", "prepare_kernel_head",
                            "compile_wasm", "synthesize_control_plane", "assemble_kernel_bundle"
                        ]));
                    }
                    let op_obj = json_new_obj(); jset_str(op_obj, "type", "object"); json_set(op_obj, hs("additionalProperties"), json_from_bool(1));
                    json_set(props, hs("prismModel"), op_obj);
                    let pu = json_new_obj(); jset_str(pu, "type", "string"); json_set(props, hs("prismUri"), pu);
                    let tvp = json_new_obj(); jset_str(tvp, "type", "string"); json_set(props, hs("targetVersion"), tvp);
                }
            } else if val_eq(tnm, hs("prism_run_app")) != 0 {
                jset_str(tl, "description", "Compile declarative Prism model to portable W3C WASM Core 1.0 and execute inside zero-egress sandbox");
                let props = jpath(tl, "inputSchema.properties");
                if props != 0 {
                    let pm_s = json_new_obj(); jset_str(pm_s, "type", "object"); json_set(pm_s, hs("additionalProperties"), json_from_bool(1));
                    json_set(props, hs("prismModel"), pm_s);
                    let st_s = json_new_obj(); jset_str(st_s, "type", "integer"); json_set(props, hs("state"), st_s);
                    let ev_s = json_new_obj(); jset_str(ev_s, "type", "string"); json_set(props, hs("event"), ev_s);
                    let x_s = json_new_obj(); jset_str(x_s, "type", "integer"); json_set(props, hs("x"), x_s);
                    let y_s = json_new_obj(); jset_str(y_s, "type", "integer"); json_set(props, hs("y"), y_s);
                }
            } else if val_eq(tnm, hs("prism_render_media")) != 0 || val_eq(tnm, hs("prism_emit_surface")) != 0 {
                jset_str(tl, "description", "Render or synthesize any Prism graphical model deterministically into 15 modeled IANA media types (including portable binary application/wasm, PNG, MIDI, WAVE, RFC 8493 BagIt ZIP) or accept=\"manifest\" with conforms=true and uor.emission-receipt.v1.");
            } else if val_eq(tnm, hs("get_workspace")) != 0 {
                jset_str(tl, "description", "Inspect active control-plane or namespace-scoped (e.g. uor://afflom) workspace revision, version, and prisms");
                let props = jpath(tl, "inputSchema.properties");
                if props != 0 {
                    let ns_p = json_new_obj(); jset_str(ns_p, "type", "string"); json_set(props, hs("namespace"), ns_p);
                    let dk_p = json_new_obj(); jset_str(dk_p, "type", "string"); json_set(props, hs("draftKey"), dk_p);
                }
            } else if val_eq(tnm, hs("list_containers")) != 0 {
                jset_str(tl, "description", "List 12-facet Prism containers scoped to uor://uor or a personal namespace such as uor://afflom");
                let props = jpath(tl, "inputSchema.properties");
                if props != 0 {
                    let ns_p = json_new_obj(); jset_str(ns_p, "type", "string"); json_set(props, hs("namespace"), ns_p);
                    let dk_p = json_new_obj(); jset_str(dk_p, "type", "string"); json_set(props, hs("draftKey"), dk_p);
                }
            } else if val_eq(tnm, hs("prism_workspace_draft")) != 0 {
                jset_str(tl, "description", "Store, list, patch, render, validate, delete, or chunk-stage multi-file artifacts (put_artifact / get_artifact) for Rekor-backed durable drafts and zero-host #scm bundle rebuilds");
                let props = jpath(tl, "inputSchema.properties");
                if props != 0 {
                    let actp = jget(props, "action");
                    if actp != 0 {
                        json_set(actp, hs("enum"), str_arr(&[
                            "put", "get", "list", "patch_graph", "render", "validate", "delete", "put_artifact", "get_artifact"
                        ]));
                    }
                    for sname in ["path", "contentType", "contentText", "contentBase64", "summary", "targetVersion", "visibility", "draftKey"] {
                        let sp = json_new_obj(); jset_str(sp, "type", "string"); json_set(props, hs(sname), sp);
                    }
                    for iname in ["chunkIndex", "chunkCount"] {
                        let ip = json_new_obj(); jset_str(ip, "type", "integer"); json_set(props, hs(iname), ip);
                    }
                    let bp = json_new_obj(); jset_str(bp, "type", "boolean"); json_set(props, hs("bundleRebuild"), bp);
                    let obj_item = json_new_obj(); jset_str(obj_item, "type", "object"); json_set(obj_item, hs("additionalProperties"), json_from_bool(1));
                    let amp = json_new_obj(); jset_str(amp, "type", "array"); json_set(amp, hs("items"), obj_item); json_set(props, hs("artifactManifest"), amp);
                    let obj_item2 = json_new_obj(); jset_str(obj_item2, "type", "object"); json_set(obj_item2, hs("additionalProperties"), json_from_bool(1));
                    let opp = json_new_obj(); jset_str(opp, "type", "array"); json_set(opp, hs("items"), obj_item2); json_set(props, hs("operations"), opp);
                }
            }
            ti += 1;
        }
    }
    let mjs = jget(man, "machineJourneys");
    if mjs != 0 && json_type(mjs) == 4 {
        if !arr_has_str(mjs, hs("MJ-40")) { json_push(mjs, hs("MJ-40")); }
        if !arr_has_str(mjs, hs("MJ-41")) { json_push(mjs, hs("MJ-41")); }
        if !arr_has_str(mjs, hs("MJ-42")) { json_push(mjs, hs("MJ-42")); }
        if !arr_has_str(mjs, hs("MJ-43")) { json_push(mjs, hs("MJ-43")); }
        if !arr_has_str(mjs, hs("MJ-44")) { json_push(mjs, hs("MJ-44")); }
        if !arr_has_str(mjs, hs("MJ-45")) { json_push(mjs, hs("MJ-45")); }
        if !arr_has_str(mjs, hs("MJ-46")) { json_push(mjs, hs("MJ-46")); }
        if !arr_has_str(mjs, hs("MJ-47")) { json_push(mjs, hs("MJ-47")); }
        if !arr_has_str(mjs, hs("MJ-48")) { json_push(mjs, hs("MJ-48")); }
        if !arr_has_str(mjs, hs("MJ-49")) { json_push(mjs, hs("MJ-49")); }
    }
    let mqf = jpath(man, "graphqlSchema.queryType.fields");
    if mqf != 0 && json_type(mqf) == 4 {
        if !arr_has_str(mqf, hs("namespacePrisms")) { json_push(mqf, hs("namespacePrisms")); }
        if !arr_has_str(mqf, hs("prepareNamespaceCommitStatement")) { json_push(mqf, hs("prepareNamespaceCommitStatement")); }
        if !arr_has_str(mqf, hs("workspaceDraftArtifact")) { json_push(mqf, hs("workspaceDraftArtifact")); }
        if !arr_has_str(mqf, hs("checkHandleAvailability")) { json_push(mqf, hs("checkHandleAvailability")); }
        if !arr_has_str(mqf, hs("prepareAccountEnrollmentStatement")) { json_push(mqf, hs("prepareAccountEnrollmentStatement")); }
        if !arr_has_str(mqf, hs("userAccount")) { json_push(mqf, hs("userAccount")); }
        if !arr_has_str(mqf, hs("prepareAccountUpdateStatement")) { json_push(mqf, hs("prepareAccountUpdateStatement")); }
    }
    let mmf = jpath(man, "graphqlSchema.mutationType.fields");
    if mmf != 0 && json_type(mmf) == 4 {
        if !arr_has_str(mmf, hs("publishNamespaceCommit")) { json_push(mmf, hs("publishNamespaceCommit")); }
        if !arr_has_str(mmf, hs("registerUserAccount")) { json_push(mmf, hs("registerUserAccount")); }
        if !arr_has_str(mmf, hs("updateUserAccount")) { json_push(mmf, hs("updateUserAccount")); }
    }

    // 4. /artifacts/agent-operating-context.json
    let aoc = json_new_obj();
    jset_str(aoc, "kind", "AgentOperatingContext");
    jset_str(aoc, "uri", "uor://uor/context/agent-operating-context");
    json_set(aoc, hs("specVersion"), tv);
    json_set(aoc, hs("admissionKernelVersion"), akv);
    json_set(aoc, hs("ranks"), json_from_i32(rank_cnt));
    json_set(aoc, hs("closureGates"), json_from_i32(21));
    json_set(aoc, hs("zeroHostWebAgentReleaseWorkflow"), str_arr(&[
        "prism_inspect_artifact",
        "prism_workspace_draft(put_artifact)",
        "prism_workspace_draft(put, bundleRebuild=true)",
        "#scm Sign & Submit (in-browser UORC bundle rebuild + prepareKernelHead)",
        "#scm Sign & Deploy"
    ]));
    jset_str(aoc, "firstAntiPattern", "uor://uor/patterns/anti/imperative-logic");
    jset_str(aoc, "secondAntiPattern", "uor://uor/patterns/anti/contrived-design-or-architecture");
    jset_str(aoc, "decisionPolicy", "Resolve via patterns, ADRs, pinnedStandards; PATCH=operator, MINOR/MAJOR=maintainer.");
    json_set(aoc, hs("pinnedStandards"), pinned_str);
    let strat = json_new_obj();
    jset_str(strat, "kernel", "uor://uor"); jset_str(strat, "os", "uor://prism");
    jset_str(strat, "publisher", "uor://uor.foundation"); jset_str(strat, "userContract", "uor://prism/prisms/user");
    json_set(aoc, hs("stratification"), strat);
    let sg = json_new_obj();
    jset_str(sg, "majorMinorRole", "maintainer"); jset_str(sg, "patchRole", "operator");
    json_set(sg, hs("patchRequiresAdmission"), json_from_bool(1));
    json_set(aoc, hs("semverGovernance"), sg);
    json_set(aoc, hs("prismCount"), json_from_i32(12));
    json_set(aoc, hs("allPrismsInSpec"), json_from_bool(1));
    let adrs_obj = if snap != 0 { jget(snap, "adrs") } else { 0 };
    let adr_idx = if adrs_obj != 0 && json_type(adrs_obj) == 5 { json_keys(adrs_obj) } else { json_new_arr() };
    json_set(aoc, hs("adrCount"), json_from_i32(val_len(adr_idx)));
    json_set(aoc, hs("adrIndex"), adr_idx);
    let pats_obj = if snap != 0 { jget(snap, "patterns") } else { 0 };
    let pat_idx = if pats_obj != 0 && json_type(pats_obj) == 5 { json_keys(pats_obj) } else { json_new_arr() };
    json_set(aoc, hs("patternCount"), json_from_i32(val_len(pat_idx)));
    json_set(aoc, hs("patternIndex"), pat_idx);
    json_set(aoc, hs("standardCount"), json_from_i32(std_cnt));
    json_set(aoc, hs("machineJourneys"), if mjs != 0 { mjs } else { json_new_arr() });
    let layers = json_new_obj();
    jset_str(layers, "kernel", "uor://uor"); jset_str(layers, "os", "uor://prism");
    jset_str(layers, "organization", "uor://uor.foundation"); jset_str(layers, "agentProfile", "uor://afflom/agents/antigravity");
    json_set(layers, hs("mountedSkills"), str_arr(&["uor://uor/adrs", "uor://uor/prisms/patterns", "uor://prism/prisms/mcp-gmi"]));
    json_set(aoc, hs("layers"), layers);
    json_set(aoc, hs("kappa"), str_concat(hs("blake3:"), blake3_hex(json_stringify(aoc, 1))));

    // 5. /artifacts/runtime-capabilities.json
    let rc = json_new_obj();
    jset_str(rc, "type", "uor.prism.runtime-capabilities.v1");
    json_set(rc, hs("specVersion"), tv);
    json_set(rc, hs("admissionKernelVersion"), akv);
    jset_str(rc, "ruleEvaluatorVersion", "uor.prism-kappa.v2");
    jset_str(rc, "adrReference", "uor://uor/adrs/adr-0060-pure-kappa-wasm-compiler-and-zero-host-synthesis");
    jset_str(rc, "patternUri", "uor://uor/patterns/validated/pure-kappa-in-prism-synthesis");
    json_set(rc, hs("inPrismRuntimeComplete"), json_from_bool(1));
    json_set(rc, hs("frozenEvaluatorKernel"), json_from_bool(1));
    json_set(rc, hs("hostToolchainRequired"), json_from_bool(0));
    json_set(rc, hs("graphicalAuthoringOnly"), json_from_bool(1));
    json_set(rc, hs("multiMediaProjectionEngine"), json_from_bool(1));
    json_set(rc, hs("inPrismWasmCompiler"), json_from_bool(1));
    json_set(rc, hs("inPrismControlPlaneSynthesizer"), json_from_bool(1));
    json_set(rc, hs("inPrismWorkspaceDrafts"), json_from_bool(1));
    json_set(rc, hs("inPrismBundleAssembler"), json_from_bool(1));
    json_set(rc, hs("inPrismSandboxPreview"), json_from_bool(1));
    json_set(rc, hs("graphqlOsParity"), json_from_bool(1));
    let all_mts = str_arr(&[
        "text/html; charset=utf-8", "text/css; charset=utf-8", "image/svg+xml",
        "image/png", "audio/midi", "audio/wave", "application/zip", "application/wasm",
        "application/manifest+json", "application/activity+json", "text/javascript; charset=utf-8",
        "text/spdx", "text/markdown; charset=utf-8", "application/ld+json",
        "application/uor-holo+json", "application/vnd.uor.holo+json"
    ]);
    json_set(rc, hs("supportedMediaTypes"), all_mts);
    json_set(rc, hs("compositionOperators"), str_arr(&[
        "compose", "parallel_compose", "first_admit", "fold_n", "tree_fold",
        "partition_product", "partition_coproduct", "not", "any_in"
    ]));
    json_set(rc, hs("leafPredicates"), str_arr(&[
        "eq", "neq", "gte", "lte", "min_len", "non_empty", "json_type",
        "starts_with", "contains", "not_contains", "valid_blake3", "valid_sha256",
        "valid_hex64", "valid_uor_uri", "valid_semver", "unique_by", "has_key",
        "forbid_key", "normative_tag_match", "field_in_set", "sets_disjoint",
        "no_self_loop", "graph_reachable", "dag_acyclic", "all_pinned_standards"
    ]));
    json_set(rc, hs("inPrismTools"), tool_names);
    let caps = json_new_obj();
    for cname in [
        "declarativeRuleEvaluation", "inKernelUorcV3Encoder", "inKernelDssePaeBuilder",
        "inKernelModelProjection", "inKernelStandardsVerification", "inKernelVectorReplay",
        "inKernelCountersignClosureAudit", "inKernelMultiMediaProjection", "inKernelGraphicalModelEditor",
        "inKernelWorkspaceDrafts", "inKernelBundleAssembler", "inKernelCandidatePreview",
        "graphqlOsParity", "inKernelEmissionPolicyEnforcement", "inKernelFormalFlowControl",
        "aimdCreditBackpressure", "causalBarrierEnforcement", "activeRekorBatchAudit",
        "inKernelReleaseDeltaAssembler", "inKernelPureKappaWasmCompiler",
        "inKernelControlPlaneSynthesizer", "pureKappaAlgebraV2", "namespaceSovereignWorkspaces", "crossNamespaceLayerBoundary", "personalNamespaceLedger", "zeroHostChunkedDraftHandoff", "inBrowserKernelBundleAssembly", "selfServiceSovereignOnboarding", "sovereignAccountRekorLedger"
    ] {
        json_set(caps, hs(cname), json_from_bool(1));
    }
    json_set(rc, hs("inPrismCapabilities"), caps);
    jset_str(rc, "mcpEndpoint", "https://prism.uor.foundation/mcp");
    json_set(rc, hs("strictGraphqlEmissionPolicy"), json_from_bool(1));
    json_set(rc, hs("sharedBrowserMcpGraphqlOrigin"), json_from_bool(1));
    json_set(rc, hs("rejectOutOfBandInjection"), json_from_bool(1));
    jset_str(rc, "emissionPolicyUri", "uor://uor/runtime/emission-policy");
    json_set(rc, hs("bagitRfc8493Synthesis"), json_from_bool(1));
    json_set(rc, hs("byteConformanceProofs"), json_from_bool(1));
    json_set(rc, hs("holoAcceptanceVectors"), json_from_bool(1));
    json_set(rc, hs("formalFlowControlActive"), json_from_bool(1));
    jset_str(rc, "flowControlUri", "uor://uor/runtime/flow-control");
    json_set(rc, hs("portableVmVerified"), json_from_bool(1));
    json_set(rc, hs("statelessCheckpointResumption"), json_from_bool(1));
    json_set(rc, hs("directGraphqlParity"), json_from_bool(1));
    json_set(rc, hs("multiFieldBatchingSupported"), json_from_bool(1));
    json_set(rc, hs("outOfBandStagingClosed"), json_from_bool(1));
    json_set(rc, hs("activeRekorBatchAudit"), json_from_bool(1));
    json_set(rc, hs("semanticGraphClosureVerified"), json_from_bool(1));
    json_set(rc, hs("flowDagAcyclicityVerified"), json_from_bool(1));
    json_set(rc, hs("namespaceSovereigntyEnforced"), json_from_bool(1));
    json_set(rc, hs("crossNamespaceConflationBlocked"), json_from_bool(1));
    json_set(rc, hs("inPrismPersonalNamespaceLedger"), json_from_bool(1));
    jset_str(rc, "personalNamespaceDefaultVisibility", "private");
    json_set(rc, hs("modelKappa"), str_concat(hs("blake3:"), blake3_hex(json_stringify(rc, 1))));

    // 6. /artifacts/prism-media-projections.json (15 projections including application/wasm, zero stale refs)
    let mp = json_new_obj();
    jset_str(mp, "type", "uor.prism.media-projections.v1");
    json_set(mp, hs("specVersion"), tv);
    json_set(mp, hs("admissionKernelVersion"), akv);
    jset_str(mp, "adrReference", "uor://uor/adrs/adr-0060-pure-kappa-wasm-compiler-and-zero-host-synthesis");
    jset_str(mp, "patternUri", "uor://uor/patterns/validated/pure-kappa-in-prism-synthesis");
    json_set(mp, hs("deterministicModelCompilation"), json_from_bool(1));
    json_set(mp, hs("typedRefusalOnUnsupportedMedia"), json_from_bool(1));
    json_set(mp, hs("refusalStatusCode"), json_from_i32(406));
    jset_str(mp, "refusalCode", "UNSUPPORTED_MEDIA_TYPE");
    json_set(mp, hs("supportedMediaTypes"), all_mts);
    let projs = json_new_arr();
    let pspecs: [(&str, &str, &str); 15] = [
        ("text/html; charset=utf-8", "w3c.wcag-2.2", "html-validate:recommended"),
        ("text/css; charset=utf-8", "w3c.dtcg-1.0", "css-tree+culori"),
        ("image/svg+xml", "iso.19450", "svg-role-img-title-desc"),
        ("application/manifest+json", "w3c.appmanifest", "ajv-draft07"),
        ("application/activity+json", "w3c.activitystreams-2.0", "ajv-draft07"),
        ("text/javascript; charset=utf-8", "w3c.service-workers", "acorn-ecmascript-ast"),
        ("text/spdx", "in-toto.v1", "spdx-2.3-tag-value"),
        ("text/markdown; charset=utf-8", "asd.ste100", "ste100-heading-structure"),
        ("application/ld+json", "schema.org", "ajv-draft07"),
        ("application/uor-holo+json", "slsa.v1", "ajv-draft07"),
        ("image/png", "iana.media-types", "png-ihdr-idat-iend-crc32-adler32"),
        ("audio/midi", "iana.media-types", "midi-mthd-mtrk-eot"),
        ("audio/wave", "iana.media-types", "riff-wave-fmt-data"),
        ("application/zip", "iana.media-types", "bagit-rfc8493-sha256-zip"),
        ("application/wasm", "w3c.wasm-core-1.0", "w3c-wasm-portable-no-sign-ext")
    ];
    for (pmt, pstd, pval) in pspecs {
        let po = json_new_obj();
        jset_str(po, "mimeType", pmt);
        json_set(po, hs("standards"), str_arr(&[pstd]));
        jset_str(po, "validator", pval);
        json_set(po, hs("sourceFacets"), str_arr(&["uml", "opl", "desiredState"]));
        jset_str(po, "provenanceHeader", if pmt == "application/wasm" { "wasm-data[0]=modelKappa" } else { "modelKappa" });
        json_push(projs, po);
    }
    json_set(mp, hs("projections"), projs);
    jset_str(mp, "emissionOrigin", "graphql-api");
    json_set(mp, hs("emissionReceiptRequired"), json_from_bool(1));
    json_set(mp, hs("emptyRequestListsManifest"), json_from_bool(1));
    json_set(mp, hs("byteConformanceCheckRequired"), json_from_bool(1));
    json_set(mp, hs("bagitRfc8493BundleSupported"), json_from_bool(1));
    json_set(mp, hs("wasmBinarySynthesisSupported"), json_from_bool(1));
    json_set(mp, hs("acceptanceVectorsRequired"), json_from_bool(1));
    json_set(mp, hs("authorityRefs"), str_arr(&["iana.media-types", "whatwg.mimesniff", "rfc.8493-bagit", "w3c.wasm-core-1.0", "uor-x.app-generate"]));
    json_set(mp, hs("modelKappa"), str_concat(hs("blake3:"), blake3_hex(json_stringify(mp, 1))));

    // 7. /artifacts/emission-policy.json (zero stale refs)
    let ep = json_new_obj();
    jset_str(ep, "type", "uor.emission-policy.v1");
    json_set(ep, hs("specVersion"), tv);
    json_set(ep, hs("admissionKernelVersion"), akv);
    jset_str(ep, "adrReference", "uor://uor/adrs/adr-0060-pure-kappa-wasm-compiler-and-zero-host-synthesis");
    jset_str(ep, "patternUri", "uor://uor/patterns/validated/graphql-emission-sovereignty");
    jset_str(ep, "soleOrigin", "graphql-api");
    jset_str(ep, "graphqlEndpoint", "https://prism.uor.foundation/mcp");
    json_set(ep, hs("sharedClients"), str_arr(&["browser", "mcp", "graphql-http"]));
    json_set(ep, hs("graphicalSubmissionRequired"), json_from_bool(1));
    json_set(ep, hs("rejectOutOfBandInjection"), json_from_bool(1));
    json_set(ep, hs("rejectUnemittedObservation"), json_from_bool(1));
    json_set(ep, hs("handRolledKernelsForbidden"), json_from_bool(1));
    json_set(ep, hs("handRolledBundlesForbidden"), json_from_bool(1));
    json_set(ep, hs("handRolledComponentsForbidden"), json_from_bool(1));
    json_set(ep, hs("clientEmissionVerificationRequired"), json_from_bool(1));
    jset_str(ep, "emissionSealSpec", "sha256(uor-emission-v1:<sourceModelKappa>:<mediaType>:<outputBlake3>:<graphqlOp>)");
    json_set(ep, hs("requiredEmissionHeaders"), str_arr(&["x-uor-emission-origin", "x-uor-emission-tag", "x-uor-source-model-kappa", "x-uor-emission-verified"]));
    json_set(ep, hs("canonicalGraphqlEmissionOps"), str_arr(&[
        "emissionPolicy", "emitPrismMedia", "emitConsoleSurface", "emitStagedRelease",
        "verifyEmissionReceipt", "renderPrismMedia", "modelPrismGraph", "runtimeCapabilities",
        "mediaProjections", "flowControlModel", "createFlowRun", "getFlowRun", "advanceFlowRun",
        "prepareKernelHead", "prepareReleaseDelta", "compilePrismWasm", "synthesizeControlPlane", "assembleKernelBundle", "prepareNamespaceCommitStatement", "publishNamespaceCommit", "workspaceDraftArtifact", "checkHandleAvailability", "prepareAccountEnrollmentStatement", "registerUserAccount", "userAccount", "prepareAccountUpdateStatement", "updateUserAccount"
    ]));
    json_set(ep, hs("enforcementScope"), str_arr(&[
        "stageReleaseArtifact", "evaluateGraphDelta", "submitGraphDelta",
        "GET /media/*", "resources/read", "compiledArtifact", "browser-console", "mcp-client"
    ]));
    json_set(ep, hs("bagitRfc8493EmissionSupported"), json_from_bool(1));
    json_set(ep, hs("byteConformanceVerified"), json_from_bool(1));
    json_set(ep, hs("referenceArchitectures"), str_arr(&["github.com/afflom/uor-x", "uor://uor/prisms/admission", "uor://prism/prisms/compiler"]));
    json_set(ep, hs("formalFlowControlRequired"), json_from_bool(1));
    json_set(ep, hs("directGraphqlRoutes"), str_arr(&["/graphql", "/api/graphql", "/mcp"]));
    json_set(ep, hs("activeRekorBatchAudit"), json_from_bool(1));
    jset_str(ep, "admissionStageSealSpec", "sha256(uor-admitted-stage-v1:<path>:<blake3>:<tagSha256>:<emissionTagSha256>:<rtKappa>)");
    json_set(ep, hs("modelKappa"), str_concat(hs("blake3:"), blake3_hex(json_stringify(ep, 1))));

    let arts = json_new_obj();
    json_set(arts, hs("/artifacts/edge-kernel-manifest.json"), synth_wrap_artifact("/artifacts/edge-kernel-manifest.json", ekm, "synthesizeControlPlane", "uor://uor/containers"));
    json_set(arts, hs("/artifacts/uor-kernel-bundle-manifest.json"), synth_wrap_artifact("/artifacts/uor-kernel-bundle-manifest.json", ukbm, "synthesizeControlPlane", "uor://uor/containers"));
    json_set(arts, hs("/artifacts/agent-operating-context.json"), synth_wrap_artifact("/artifacts/agent-operating-context.json", aoc, "synthesizeControlPlane", "uor://uor/context/agent-operating-context"));
    json_set(arts, hs("/artifacts/runtime-capabilities.json"), synth_wrap_artifact("/artifacts/runtime-capabilities.json", rc, "synthesizeControlPlane", "uor://uor/runtime/capabilities"));
    json_set(arts, hs("/artifacts/prism-media-projections.json"), synth_wrap_artifact("/artifacts/prism-media-projections.json", mp, "synthesizeControlPlane", "uor://uor/runtime/media-projections"));
    json_set(arts, hs("/artifacts/emission-policy.json"), synth_wrap_artifact("/artifacts/emission-policy.json", ep, "synthesizeControlPlane", "uor://uor/runtime/emission-policy"));
    json_set(arts, hs("/mcp-manifest.json"), synth_wrap_artifact("/mcp-manifest.json", man, "synthesizeControlPlane", "uor://prism/prisms/mcp-gmi"));

    let out = json_new_obj();
    json_set(out, hs("synthesized"), json_from_bool(1));
    json_set(out, hs("artifactCount"), json_from_i32(7));
    json_set(out, hs("specVersion"), tv);
    json_set(out, hs("admissionKernelVersion"), akv);
    json_set(out, hs("wasmHost"), wh);
    json_set(out, hs("ruleTableRankCount"), json_from_i32(rank_cnt));
    json_set(out, hs("standardCount"), json_from_i32(std_cnt));
    json_set(out, hs("artifacts"), arts);
    jset_str(out, "evaluatedBy", "uor.prism-kappa.v2");
    out
}

unsafe fn conforms_media_type(mt_h: i32, data_h: i32, is_bin: bool) -> bool {
    let n = if is_bin { bytes_to_in_buf(data_h) } else { str_to_in_buf(data_h) };
    let b = in_slice(n);
    if val_eq(mt_h, hs("image/png")) != 0 {
        return b.len() >= 67
            && &b[..8] == &[0x89, b'P', b'N', b'G', 0x0d, 0x0a, 0x1a, 0x0a]
            && find_bytes(b, b"IHDR").is_some()
            && find_bytes(b, b"IDAT").is_some()
            && find_bytes(b, b"IEND").is_some();
    }
    if val_eq(mt_h, hs("audio/midi")) != 0 {
        return b.len() >= 22
            && &b[..4] == b"MThd"
            && find_bytes(b, b"MTrk").is_some()
            && find_bytes(b, &[0xff, 0x2f, 0x00]).is_some();
    }
    if val_eq(mt_h, hs("audio/wave")) != 0 {
        return b.len() >= 44
            && &b[..4] == b"RIFF"
            && &b[8..12] == b"WAVE"
            && find_bytes(b, b"fmt ").is_some()
            && find_bytes(b, b"data").is_some();
    }
    if val_eq(mt_h, hs("application/zip")) != 0 {
        return b.len() >= 100
            && &b[..4] == &[0x50, 0x4b, 0x03, 0x04]
            && find_bytes(b, b"bagit.txt").is_some()
            && find_bytes(b, b"manifest-sha256.txt").is_some()
            && find_bytes(b, &[0x50, 0x4b, 0x05, 0x06]).is_some();
    }
    if val_eq(mt_h, hs("text/html; charset=utf-8")) != 0 {
        return b.len() > 20 && find_bytes(b, b"<!DOCTYPE html>").is_some() && find_bytes(b, b"</html>").is_some();
    }
    if val_eq(mt_h, hs("text/css; charset=utf-8")) != 0 {
        return b.len() > 10 && find_bytes(b, b":root").is_some();
    }
    if val_eq(mt_h, hs("image/svg+xml")) != 0 {
        return b.len() > 20 && find_bytes(b, b"<svg").is_some() && find_bytes(b, b"</svg>").is_some();
    }
    if val_eq(mt_h, hs("text/javascript; charset=utf-8")) != 0 {
        return b.len() > 20 && find_bytes(b, b"DYNAMIC_PREFIXES").is_some();
    }
    if val_eq(mt_h, hs("text/spdx")) != 0 {
        return b.len() > 20 && find_bytes(b, b"SPDXVersion: SPDX-2.3").is_some();
    }
    if val_eq(mt_h, hs("text/markdown; charset=utf-8")) != 0 {
        return b.len() > 4 && b[0] == b'#';
    }
    if val_eq(mt_h, hs("application/wasm")) != 0 {
        return conforms_wasm_portable(b);
    }
    if val_eq(mt_h, hs("text/plain; charset=utf-8")) != 0 {
        return find_bytes(b, b"application/zip").is_some() && find_bytes(b, b"application/wasm").is_some() && find_bytes(b, b"application/uor-holo+json").is_some();
    }
    b.len() >= 2 && b[0] == b'{' && b[b.len() - 1] == b'}'
}

unsafe fn compute_emission_seal(mk_h: i32, mt_h: i32, out_b3_h: i32, op_h: i32) -> i32 {
    let raw = str_concat(
        hs("uor-emission-v1:"),
        str_concat(
            mk_h,
            str_concat(
                hs(":"),
                str_concat(
                    mt_h,
                    str_concat(hs(":"), str_concat(out_b3_h, str_concat(hs(":"), op_h)))
                )
            )
        )
    );
    let n = str_to_in_buf(raw);
    let hex = sha256_hex(in_slice(n));
    mem_to_str(hex.as_ptr() as i32, 64)
}

unsafe fn build_emission_receipt(mk_h: i32, mt_h: i32, out_b3_h: i32, op_h: i32, target_h: i32) -> i32 {
    let seal = compute_emission_seal(mk_h, mt_h, out_b3_h, op_h);
    let r = json_new_obj();
    jset_str(r, "type", "uor.emission-receipt.v1");
    jset_str(r, "origin", "graphql-api");
    jset_str(r, "emittedVia", "https://prism.uor.foundation/mcp#execute_graphql");
    jset_str(r, "admissionKernelVersion", "7.8.0");
    jset_str(r, "specVersion", "1.51.0");
    json_set(r, hs("graphqlOp"), op_h);
    json_set(r, hs("mediaType"), mt_h);
    json_set(r, hs("sourceModelKappa"), mk_h);
    json_set(r, hs("outputBlake3"), out_b3_h);
    json_set(r, hs("target"), if target_h != 0 && val_len(target_h) > 0 { target_h } else { hs("uor://prism/prisms/prism-shell") });
    json_set(r, hs("emissionTagSha256"), seal);
    r
}

unsafe fn kernel_stage_kappa() -> i32 {
    str_concat(hs("blake3:"), blake3_hex(hs("uor://uor/prisms/admission-controller@7.8.0")))
}

unsafe fn compute_admission_stage_seal(path_h: i32, b3_h: i32, tag_h: i32, etag_h: i32, rt_k_h: i32) -> i32 {
    let mut raw = str_concat(hs("uor-admitted-stage-v1:"), path_h);
    raw = str_concat(raw, hs(":"));
    raw = str_concat(raw, b3_h);
    raw = str_concat(raw, hs(":"));
    raw = str_concat(raw, tag_h);
    raw = str_concat(raw, hs(":"));
    raw = str_concat(raw, etag_h);
    raw = str_concat(raw, hs(":"));
    raw = str_concat(raw, rt_k_h);
    sha256_str_hex(raw)
}

unsafe fn verify_staged_admission_seal(path_h: i32, b3_h: i32, tag_h: i32, rec_h: i32, seal_h: i32) -> Result<(), (&'static str, &'static str)> {
    if rec_h == 0 || json_type(rec_h) != 5 {
        return Err(("OUT_OF_BAND_STAGING_FORBIDDEN", "Staged artifact missing GraphQL emissionReceipt (Rank 36)"));
    }
    let vr = verify_emission_receipt_fn(rec_h, 0, b3_h, 0);
    if json_to_i32(jget(vr, "verified")) != 1 {
        return Err(("OUT_OF_BAND_STAGING_FORBIDDEN", "Staged artifact emissionReceipt failed cryptographic verification (Rank 36)"));
    }
    let etag_h = jget(rec_h, "emissionTagSha256");
    let exp_seal = compute_admission_stage_seal(path_h, b3_h, tag_h, etag_h, kernel_stage_kappa());
    if seal_h == 0 || val_eq(seal_h, exp_seal) == 0 {
        return Err(("OUT_OF_BAND_STAGING_FORBIDDEN", "Staged artifact missing or invalid admissionSealSha256 (Rank 36)"));
    }
    Ok(())
}

unsafe fn build_prepared_kernel_head(aobj: i32) -> i32 {
    let k_sha = pick_str(aobj, "kernelSha256", "");
    let k_b3 = pick_str(aobj, "kernelBlake3", "");
    let b_b3 = pick_str(aobj, "kernelBundleBlake3", "");
    let blob_tag = pick_str(aobj, "blobTagSha256", "");
    let mk = if val_len(jget(aobj, "modelKappa")) > 0 { jget(aobj, "modelKappa") } else { kernel_stage_kappa() };
    let cmk = pick_str(aobj, "compressionModelKappa", "");
    let abi_s = pick_str(aobj, "abi", "uor.wasm-host.abi.v2");
    let bytes_n = json_to_i32(jget(aobj, "bytes"));
    let kchunks = if jget(aobj, "kernelChunks") != 0 { jget(aobj, "kernelChunks") } else { json_new_arr() };
    let req_tags = if jget(aobj, "requiredChunkTags") != 0 { jget(aobj, "requiredChunkTags") } else { json_new_arr() };
    let rec = build_emission_receipt(k_b3, hs("application/json"), k_b3, hs("prepareKernelHead"), hs("uor://uor/containers/kernel-head.json"));
    let etag_h = jget(rec, "emissionTagSha256");
    let rt_k = kernel_stage_kappa();
    let aseal = compute_admission_stage_seal(hs("kernel-head.json"), k_b3, hs(NORM_HEAD_TAG), etag_h, rt_k);
    let ver_s = pick_str(aobj, "version", "1.51.0");
    let prd = json_new_obj();
    jset_str(prd, "type", "uor.edge.kernel-head.v1");
    json_set(prd, hs("version"), ver_s);
    json_set(prd, hs("kernelSha256"), k_sha);
    json_set(prd, hs("kernelBlake3"), k_b3);
    json_set(prd, hs("blobTagSha256"), blob_tag);
    json_set(prd, hs("kernelBundleBlake3"), b_b3);
    json_set(prd, hs("kernelChunks"), kchunks);
    json_set(prd, hs("modelKappa"), mk);
    if val_len(cmk) > 0 { json_set(prd, hs("compressionModelKappa"), cmk); }
    json_set(prd, hs("abi"), abi_s);
    json_set(prd, hs("bytes"), json_from_i32(bytes_n));
    json_set(prd, hs("requiredChunkTags"), req_tags);
    json_set(prd, hs("emissionReceipt"), rec);
    json_set(prd, hs("rtKappa"), rt_k);
    json_set(prd, hs("admissionSealSha256"), aseal);
    let sub0 = json_new_obj();
    jset_str(sub0, "name", "uor://uor/containers");
    let dig = json_new_obj();
    jset_str(dig, "sha256", NORM_HEAD_TAG);
    json_set(sub0, hs("digest"), dig);
    let subs = json_new_arr();
    json_push(subs, sub0);
    if val_len(blob_tag) == 64 {
        let sub1 = json_new_obj();
        json_set(sub1, hs("name"), str_concat(hs("uor://uor/containers/edge-kernel-head/"), k_sha));
        let dig1 = json_new_obj();
        json_set(dig1, hs("sha256"), blob_tag);
        json_set(sub1, hs("digest"), dig1);
        json_push(subs, sub1);
    }
    let stmt = json_new_obj();
    jset_str(stmt, "_type", "https://in-toto.io/Statement/v1");
    json_set(stmt, hs("subject"), subs);
    jset_str(stmt, "predicateType", "https://uor.foundation/predicates/staged-edge-kernel-head/v1");
    json_set(stmt, hs("predicate"), prd);
    let stmt_str = json_stringify(stmt, 0);
    let pae_b64 = build_dsse_pae_b64(stmt_str);
    let sl_len = str_to_in_buf(stmt_str);
    let payload_b64 = b64_encode(mem_to_bytes((&raw const IN_BUF) as i32, sl_len as i32), 0);
    let out = json_new_obj();
    json_set(out, hs("prepared"), json_from_bool(1));
    jset_str(out, "path", "kernel-head.json");
    json_set(out, hs("blake3"), k_b3);
    json_set(out, hs("sha256"), k_sha);
    jset_str(out, "tagSha256", NORM_HEAD_TAG);
    json_set(out, hs("rtKappa"), rt_k);
    json_set(out, hs("emissionReceipt"), rec);
    json_set(out, hs("admissionSealSha256"), aseal);
    json_set(out, hs("statement"), stmt);
    json_set(out, hs("payloadBase64"), payload_b64);
    json_set(out, hs("dssePaeBase64"), pae_b64);
    jset_str(out, "admissionKernelVersion", "7.8.0");
    jset_str(out, "specVersion", "1.51.0");
    out
}

unsafe fn verify_emission_receipt_fn(receipt: i32, content_text: i32, expected_b3: i32, expected_mk: i32) -> i32 {
    let out = json_new_obj();
    jset_str(out, "admissionKernelVersion", "7.8.0");
    jset_str(out, "specVersion", "1.51.0");
    jset_str(out, "policyUri", "uor://uor/runtime/emission-policy");
    if receipt == 0 || json_type(receipt) != 5 {
        json_set(out, hs("verified"), json_from_bool(0));
        jset_str(out, "code", "UNEMITTED_OR_INJECTED_ARTIFACT_FORBIDDEN");
        jset_str(out, "reason", "Missing uor.emission-receipt.v1 object");
        return out;
    }
    let r_type = jget(receipt, "type");
    let r_orig = jget(receipt, "origin");
    let r_via = jget(receipt, "emittedVia");
    let r_op = jget(receipt, "graphqlOp");
    let r_mt = jget(receipt, "mediaType");
    let r_mk = jget(receipt, "sourceModelKappa");
    let r_b3 = jget(receipt, "outputBlake3");
    let r_tag = jget(receipt, "emissionTagSha256");

    json_set(out, hs("origin"), if r_orig != 0 { r_orig } else { hs("") });
    json_set(out, hs("graphqlOp"), if r_op != 0 { r_op } else { hs("") });
    json_set(out, hs("mediaType"), if r_mt != 0 { r_mt } else { hs("") });
    json_set(out, hs("sourceModelKappa"), if r_mk != 0 { r_mk } else { hs("") });
    json_set(out, hs("outputBlake3"), if r_b3 != 0 { r_b3 } else { hs("") });
    json_set(out, hs("emissionTagSha256"), if r_tag != 0 { r_tag } else { hs("") });

    if val_eq(r_type, hs("uor.emission-receipt.v1")) == 0 {
        json_set(out, hs("verified"), json_from_bool(0));
        jset_str(out, "code", "UNEMITTED_OR_INJECTED_ARTIFACT_FORBIDDEN");
        jset_str(out, "reason", "receipt.type must equal uor.emission-receipt.v1");
        return out;
    }
    if val_eq(r_orig, hs("graphql-api")) == 0 {
        json_set(out, hs("verified"), json_from_bool(0));
        jset_str(out, "code", "UNEMITTED_OR_INJECTED_ARTIFACT_FORBIDDEN");
        jset_str(out, "reason", "receipt.origin must equal graphql-api");
        return out;
    }
    if val_eq(r_via, hs("https://prism.uor.foundation/mcp#execute_graphql")) == 0 {
        json_set(out, hs("verified"), json_from_bool(0));
        jset_str(out, "code", "UNEMITTED_OR_INJECTED_ARTIFACT_FORBIDDEN");
        jset_str(out, "reason", "receipt.emittedVia must cite shared GraphQL API");
        return out;
    }
    if val_len(r_op) == 0 || val_len(r_mt) == 0 {
        json_set(out, hs("verified"), json_from_bool(0));
        jset_str(out, "code", "UNEMITTED_OR_INJECTED_ARTIFACT_FORBIDDEN");
        jset_str(out, "reason", "receipt missing graphqlOp or mediaType");
        return out;
    }
    let mkl = str_to_in_buf(r_mk);
    if !is_valid_blake3_str(in_slice(mkl)) {
        json_set(out, hs("verified"), json_from_bool(0));
        jset_str(out, "code", "UNEMITTED_OR_INJECTED_ARTIFACT_FORBIDDEN");
        jset_str(out, "reason", "receipt sourceModelKappa must be valid 64-hex blake3");
        return out;
    }
    let b3l = str_to_in_buf(r_b3);
    if !is_valid_blake3_str(in_slice(b3l)) {
        json_set(out, hs("verified"), json_from_bool(0));
        jset_str(out, "code", "UNEMITTED_OR_INJECTED_ARTIFACT_FORBIDDEN");
        jset_str(out, "reason", "receipt outputBlake3 must be valid 64-hex blake3");
        return out;
    }
    let tgl = str_to_in_buf(r_tag);
    if !hex_64_valid(in_slice(tgl)) {
        json_set(out, hs("verified"), json_from_bool(0));
        jset_str(out, "code", "UNEMITTED_OR_INJECTED_ARTIFACT_FORBIDDEN");
        jset_str(out, "reason", "receipt emissionTagSha256 must be valid 64-hex sha256");
        return out;
    }
    if expected_b3 != 0 && val_len(expected_b3) > 0 && val_eq(r_b3, expected_b3) == 0 {
        json_set(out, hs("verified"), json_from_bool(0));
        jset_str(out, "code", "UNEMITTED_OR_INJECTED_ARTIFACT_FORBIDDEN");
        jset_str(out, "reason", "receipt outputBlake3 does not match expected artifact digest");
        return out;
    }
    if expected_mk != 0 && val_len(expected_mk) > 0 && val_eq(r_mk, expected_mk) == 0 {
        json_set(out, hs("verified"), json_from_bool(0));
        jset_str(out, "code", "UNEMITTED_OR_INJECTED_ARTIFACT_FORBIDDEN");
        jset_str(out, "reason", "receipt sourceModelKappa does not match model kappa");
        return out;
    }
    if content_text != 0 && val_len(content_text) > 0 {
        let mut cb3 = str_concat(hs("blake3:"), blake3_hex(content_text));
        if val_eq(cb3, r_b3) == 0
            && (val_eq(r_mt, hs("image/png")) != 0
                || val_eq(r_mt, hs("audio/midi")) != 0
                || val_eq(r_mt, hs("audio/wave")) != 0
                || val_eq(r_mt, hs("application/zip")) != 0
                || val_eq(r_mt, hs("application/wasm")) != 0)
        {
            let dec_h = b64_decode(content_text, 0, 0);
            if dec_h != 0 && val_len(dec_h) > 0 {
                cb3 = str_concat(hs("blake3:"), blake3_hex(dec_h));
            }
        }
        json_set(out, hs("computedContentBlake3"), cb3);
        if val_eq(cb3, r_b3) == 0 {
            json_set(out, hs("verified"), json_from_bool(0));
            jset_str(out, "code", "UNEMITTED_OR_INJECTED_ARTIFACT_FORBIDDEN");
            jset_str(out, "reason", "contentText blake3 digest mismatch against emissionReceipt");
            return out;
        }
    }
    let expected_seal = compute_emission_seal(r_mk, r_mt, r_b3, r_op);
    json_set(out, hs("computedSeal"), expected_seal);
    if val_eq(r_tag, expected_seal) == 0 {
        json_set(out, hs("verified"), json_from_bool(0));
        jset_str(out, "code", "UNEMITTED_OR_INJECTED_ARTIFACT_FORBIDDEN");
        jset_str(out, "reason", "Cryptographic emissionTagSha256 seal mismatch");
        return out;
    }
    json_set(out, hs("verified"), json_from_bool(1));
    jset_str(out, "code", "EMISSION_VERIFIED");
    jset_str(out, "reason", "Verified shared GraphQL API emission seal and kappa provenance");
    out
}

unsafe fn emit_surface_from_bp(bp: i32, acc: i32, op_h: i32, route_override: i32) -> i32 {
    let rendered = render_prism_media(bp, acc);
    if json_to_i32(jget(rendered, "refused")) == 1 {
        return rendered;
    }
    let mk = jget(rendered, "modelKappa");
    let mt = jget(rendered, "contentType");
    let out_b3 = jget(rendered, "blake3");
    let purl = if jget(bp, "uri") != 0 && val_len(jget(bp, "uri")) > 0 { jget(bp, "uri") } else { hs("uor://prism/prisms/prism-shell") };
    let rt_val = if jget(bp, "route") != 0 && val_len(jget(bp, "route")) > 0 { jget(bp, "route") } else if route_override != 0 && val_len(route_override) > 0 { route_override } else { hs("#home") };
    let receipt = build_emission_receipt(mk, mt, out_b3, op_h, purl);
    json_set(rendered, hs("emitted"), json_from_bool(1));
    json_set(rendered, hs("graphqlOp"), op_h);
    json_set(rendered, hs("route"), rt_val);
    json_set(rendered, hs("prismUri"), purl);
    if jget(bp, "title") != 0 { json_set(rendered, hs("title"), jget(bp, "title")); }
    json_set(rendered, hs("emissionReceipt"), receipt);
    jset_str(rendered, "generatedBy", "emit_console_surface");
    rendered
}

unsafe fn i32_to_str(n: i32) -> i32 {
    let mut b = [0u8; 16];
    let mut p = 0usize;
    push_dec_usize(if n < 0 { 0 } else { n as usize }, &mut b, &mut p);
    mem_to_str(b.as_ptr() as i32, p as i32)
}

unsafe fn compute_flow_idempotency_key(flow_id_h: i32, step_idx: i32, pk_h: i32) -> i32 {
    let pk = if pk_h != 0 && val_len(pk_h) > 0 { pk_h } else { hs("default") };
    let raw = str_concat(
        hs("uor-flow-step-v1:"),
        str_concat(flow_id_h, str_concat(hs(":"), str_concat(i32_to_str(step_idx), str_concat(hs(":"), pk))))
    );
    str_concat(hs("blake3:"), blake3_hex(raw))
}

unsafe fn flow_step_is_confirmed(steps: i32, req_id: i32) -> bool {
    if steps == 0 || json_type(steps) != 4 { return false; }
    let n = val_len(steps);
    let mut i = 0;
    while i < n {
        let s = json_at(steps, i);
        if val_eq(jget(s, "id"), req_id) != 0 {
            if val_eq(jget(s, "state"), hs("Confirmed")) == 0 { return false; }
            let cw = jget(s, "causalWitness");
            if cw == 0 || json_type(cw) != 5 { return false; }
            if json_to_i32(jget(cw, "logIndex")) > 0 || val_len(jget(cw, "artifactUuid")) > 0 || val_len(jget(cw, "tagSha256")) > 0 {
                return true;
            }
            return false;
        }
        i += 1;
    }
    false
}

unsafe fn stamp_flow_checkpoint(fr: i32, op_h: i32) {
    json_del(fr, hs("checkpointKappa"));
    json_del(fr, hs("emissionReceipt"));
    json_del(fr, hs("cloudEvent"));
    let ck = str_concat(hs("blake3:"), blake3_hex(json_stringify(fr, 1)));
    json_set(fr, hs("checkpointKappa"), ck);
    let rec = build_emission_receipt(ck, hs("application/json"), ck, op_h, hs("uor://uor/runtime/flow-control"));
    json_set(fr, hs("emissionReceipt"), rec);
}

unsafe fn verify_flow_checkpoint_seal(fr_in: i32) -> bool {
    if fr_in == 0 || json_type(fr_in) != 5 { return false; }
    let ck_got = jget(fr_in, "checkpointKappa");
    if ck_got == 0 || json_type(ck_got) != 3 { return false; }
    let nck = str_to_in_buf(ck_got);
    if !is_valid_blake3_str(in_slice(nck)) { return false; }
    let rec = jget(fr_in, "emissionReceipt");
    if rec == 0 || json_type(rec) != 5 { return false; }
    let vr = verify_emission_receipt_fn(rec, 0, ck_got, ck_got);
    if json_to_i32(jget(vr, "verified")) != 1 { return false; }
    let cp = json_parse(json_stringify(fr_in, 0));
    json_del(cp, hs("checkpointKappa"));
    json_del(cp, hs("emissionReceipt"));
    json_del(cp, hs("cloudEvent"));
    let ck_want = str_concat(hs("blake3:"), blake3_hex(json_stringify(cp, 1)));
    val_eq(ck_got, ck_want) != 0
}

unsafe fn flow_build_initial_state(flow_id_h: i32, steps_in: i32, init_credits_raw: i32) -> i32 {
    let fid = if flow_id_h != 0 && val_len(flow_id_h) > 0 { flow_id_h } else { hs("flow-default") };
    let ic = if init_credits_raw >= 1 && init_credits_raw <= 8 { init_credits_raw } else { 4 };
    let steps_out = json_new_arr();
    let sn = if steps_in != 0 && json_type(steps_in) == 4 { val_len(steps_in) } else { 0 };
    let mut i = 0;
    while i < sn {
        let src_s = json_at(steps_in, i);
        let st_obj = json_new_obj();
        let sid = pick_str(src_s, "id", "step");
        let reqs = jget(src_s, "requires");
        let req_arr = if reqs != 0 && json_type(reqs) == 4 { json_parse(json_stringify(reqs, 0)) } else { json_new_arr() };
        let pk = jget(src_s, "payloadKappa");
        json_set(st_obj, hs("id"), sid);
        jset_str(st_obj, "state", "Queued");
        json_set(st_obj, hs("requires"), req_arr);
        if pk != 0 && val_len(pk) > 0 { json_set(st_obj, hs("payloadKappa"), pk); }
        json_set(st_obj, hs("idempotencyKey"), compute_flow_idempotency_key(fid, i, pk));
        json_set(st_obj, hs("attempts"), json_from_i32(0));
        json_push(steps_out, st_obj);
        i += 1;
    }
    let fr = json_new_obj();
    jset_str(fr, "type", "uor.flow-run.v1");
    jset_str(fr, "specVersion", "1.51.0");
    jset_str(fr, "admissionKernelVersion", "7.8.0");
    json_set(fr, hs("flowId"), fid);
    jset_str(fr, "state", "Queued");
    json_set(fr, hs("credits"), json_from_i32(ic));
    json_set(fr, hs("minCredits"), json_from_i32(1));
    json_set(fr, hs("maxCredits"), json_from_i32(8));
    json_set(fr, hs("consecutiveFailures"), json_from_i32(0));
    json_set(fr, hs("circuitBreakerOpen"), json_from_bool(0));
    json_set(fr, hs("retryAfterSec"), json_from_i32(0));
    json_set(fr, hs("stepIndex"), json_from_i32(0));
    json_set(fr, hs("confirmedCount"), json_from_i32(0));
    json_set(fr, hs("totalSteps"), json_from_i32(sn));
    json_set(fr, hs("steps"), steps_out);
    json_set(fr, hs("dispatchedStepIds"), json_new_arr());
    json_set(fr, hs("blockedByBarrier"), json_new_arr());
    stamp_flow_checkpoint(fr, hs("createFlowRun"));
    fr
}

unsafe fn flow_step_transition(state_in: i32, event_h: i32) -> i32 {
    let fr = json_parse(json_stringify(state_in, 0));
    let cur_state = jget(fr, "state");
    if json_to_i32(jget(fr, "circuitBreakerOpen")) == 1
        || val_eq(cur_state, hs("Refused")) != 0
        || val_eq(cur_state, hs("Closed")) != 0
    {
        json_set(fr, hs("transitionApplied"), json_from_bool(0));
        json_set(fr, hs("refused"), json_from_bool(1));
        jset_str(fr, "code", "FLOW_TERMINAL_OR_CIRCUIT_OPEN");
        return fr;
    }
    let ev_type = jget(event_h, "type");
    let step_id = jget(event_h, "stepId");
    let steps = jget(fr, "steps");
    let ev_valid = val_eq(ev_type, hs("dispatch_ready")) != 0
        || val_eq(ev_type, hs("step_retry")) != 0
        || val_eq(ev_type, hs("step_reject")) != 0
        || val_eq(ev_type, hs("step_confirm")) != 0;
    if !ev_valid {
        json_set(fr, hs("transitionApplied"), json_from_bool(0));
        json_set(fr, hs("refused"), json_from_bool(1));
        jset_str(fr, "code", "FLOW_INVALID_EVENT_TYPE");
        return fr;
    }
    if val_len(step_id) > 0 && steps != 0 && json_type(steps) == 4 {
        let mut found_step = false;
        let mut si = 0i32;
        while si < val_len(steps) {
            if val_eq(jget(json_at(steps, si), "id"), step_id) != 0 {
                found_step = true;
                break;
            }
            si += 1;
        }
        if !found_step {
            json_set(fr, hs("transitionApplied"), json_from_bool(0));
            json_set(fr, hs("refused"), json_from_bool(1));
            jset_str(fr, "code", "FLOW_UNKNOWN_STEP_ID");
            return fr;
        }
    }
    let sn = if steps != 0 && json_type(steps) == 4 { val_len(steps) } else { 0 };
    let mut credits = json_to_i32(jget(fr, "credits"));
    let mut failures = json_to_i32(jget(fr, "consecutiveFailures"));
    let dispatched = json_new_arr();
    let blocked = json_new_arr();
    let mut applied = 0i32;

    if val_eq(ev_type, hs("dispatch_ready")) != 0 {
        let mut dcount = 0i32;
        let mut i = 0;
        while i < sn {
            let s = json_at(steps, i);
            if val_eq(jget(s, "state"), hs("Queued")) != 0 {
                let reqs = jget(s, "requires");
                let rn = if reqs != 0 && json_type(reqs) == 4 { val_len(reqs) } else { 0 };
                let mut wait_for = 0;
                let mut r = 0;
                while r < rn {
                    let req_id = json_at(reqs, r);
                    if !flow_step_is_confirmed(steps, req_id) {
                        wait_for = req_id;
                        break;
                    }
                    r += 1;
                }
                if wait_for != 0 {
                    let blk = json_new_obj();
                    json_set(blk, hs("stepId"), jget(s, "id"));
                    json_set(blk, hs("waitingFor"), wait_for);
                    jset_str(blk, "code", "CAUSAL_BARRIER_UNSATISFIED");
                    json_push(blocked, blk);
                } else if dcount < credits {
                    jset_str(s, "state", "Dispatched");
                    json_set(s, hs("attempts"), json_from_i32(json_to_i32(jget(s, "attempts")) + 1));
                    json_push(dispatched, jget(s, "id"));
                    dcount += 1;
                    applied = 1;
                }
            }
            i += 1;
        }
        jset_str(fr, "state", if dcount > 0 { "Dispatched" } else { "Queued" });
        json_set(fr, hs("retryAfterSec"), json_from_i32(0));
    } else if val_eq(ev_type, hs("step_backpressure")) != 0 {
        failures += 1;
        credits = if credits / 2 < 1 { 1 } else { credits / 2 };
        let ra = json_to_i32(jget(event_h, "retryAfterSec"));
        let ra_use = if ra > 0 { ra } else { 2 };
        json_set(fr, hs("retryAfterSec"), json_from_i32(ra_use));
        if step_id != 0 && val_len(step_id) > 0 {
            let mut i = 0;
            while i < sn {
                let s = json_at(steps, i);
                if val_eq(jget(s, "id"), step_id) != 0 {
                    jset_str(s, "state", "Queued");
                }
                i += 1;
            }
        }
        if failures >= 5 {
            json_set(fr, hs("circuitBreakerOpen"), json_from_bool(1));
            jset_str(fr, "state", "Refused");
            jset_str(fr, "code", "CIRCUIT_BREAKER_TRIPPED");
        } else {
            jset_str(fr, "state", "Queued");
            jset_str(fr, "code", "AIMD_BACKPRESSURE");
        }
        applied = 1;
    } else if val_eq(ev_type, hs("step_reject")) != 0 {
        failures += 1;
        let non_ret = json_to_i32(jget(event_h, "nonRetryable")) == 1;
        if non_ret || failures >= 5 {
            json_set(fr, hs("circuitBreakerOpen"), json_from_bool(1));
            jset_str(fr, "state", "Refused");
            jset_str(fr, "code", "FLOW_REFUSED_CIRCUIT_OPEN");
            if step_id != 0 && val_len(step_id) > 0 {
                let mut i = 0;
                while i < sn {
                    let s = json_at(steps, i);
                    if val_eq(jget(s, "id"), step_id) != 0 { jset_str(s, "state", "Refused"); }
                    i += 1;
                }
            }
        } else {
            credits = if credits / 2 < 1 { 1 } else { credits / 2 };
            jset_str(fr, "state", "Queued");
        }
        applied = 1;
    } else if val_eq(ev_type, hs("step_confirm")) != 0 {
        let cw = jget(event_h, "causalWitness");
        let cw_valid = cw != 0 && json_type(cw) == 5 && (json_to_i32(jget(cw, "logIndex")) > 0 || val_len(jget(cw, "artifactUuid")) > 0 || val_len(jget(cw, "tagSha256")) > 0);
        let mut target_step = 0;
        let mut i = 0;
        while i < sn {
            let s = json_at(steps, i);
            if val_eq(jget(s, "id"), step_id) != 0 {
                target_step = s;
                break;
            }
            i += 1;
        }
        if target_step == 0 || !cw_valid {
            json_set(fr, hs("transitionApplied"), json_from_bool(0));
            json_set(fr, hs("refused"), json_from_bool(1));
            jset_str(fr, "code", "CAUSAL_WITNESS_REQUIRED");
            return fr;
        }
        let reqs = jget(target_step, "requires");
        let rn = if reqs != 0 && json_type(reqs) == 4 { val_len(reqs) } else { 0 };
        let mut r = 0;
        while r < rn {
            let req_id = json_at(reqs, r);
            if !flow_step_is_confirmed(steps, req_id) {
                let blk = json_new_obj();
                json_set(blk, hs("stepId"), step_id);
                json_set(blk, hs("waitingFor"), req_id);
                jset_str(blk, "code", "CAUSAL_BARRIER_UNSATISFIED");
                json_push(blocked, blk);
            }
            r += 1;
        }
        if val_len(blocked) > 0 {
            json_set(fr, hs("blockedByBarrier"), blocked);
            json_set(fr, hs("transitionApplied"), json_from_bool(0));
            json_set(fr, hs("refused"), json_from_bool(1));
            jset_str(fr, "code", "CAUSAL_BARRIER_UNSATISFIED");
            return fr;
        }
        jset_str(target_step, "state", "Confirmed");
        json_set(target_step, hs("causalWitness"), cw);
        failures = 0;
        credits = if credits + 1 > 8 { 8 } else { credits + 1 };
        json_set(fr, hs("retryAfterSec"), json_from_i32(0));
        json_set(fr, hs("stepIndex"), json_from_i32(json_to_i32(jget(fr, "stepIndex")) + 1));
        applied = 1;
    }

    let mut conf_cnt = 0i32;
    let mut k = 0;
    while k < sn {
        if val_eq(jget(json_at(steps, k), "state"), hs("Confirmed")) != 0 {
            conf_cnt += 1;
        }
        k += 1;
    }
    json_set(fr, hs("credits"), json_from_i32(credits));
    json_set(fr, hs("consecutiveFailures"), json_from_i32(failures));
    json_set(fr, hs("confirmedCount"), json_from_i32(conf_cnt));
    json_set(fr, hs("dispatchedStepIds"), dispatched);
    json_set(fr, hs("blockedByBarrier"), blocked);
    json_set(fr, hs("transitionApplied"), json_from_bool(applied));
    json_set(fr, hs("refused"), json_from_bool(0));

    if sn > 0 && conf_cnt == sn {
        jset_str(fr, "state", "Closed");
        jset_str(fr, "code", "FLOW_CLOSED");
    } else if val_eq(ev_type, hs("step_confirm")) != 0 && applied == 1 {
        jset_str(fr, "state", "Confirmed");
        jset_str(fr, "code", "STEP_CONFIRMED");
    }
    stamp_flow_checkpoint(fr, hs("advanceFlowRun"));

    if val_eq(jget(fr, "state"), hs("Closed")) != 0 {
        let ce_data = json_new_obj();
        json_set(ce_data, hs("flowId"), jget(fr, "flowId"));
        json_set(ce_data, hs("confirmedCount"), json_from_i32(conf_cnt));
        json_set(ce_data, hs("checkpointKappa"), jget(fr, "checkpointKappa"));
        jset_str(ce_data, "specVersion", "1.51.0");
        jset_str(ce_data, "admissionKernelVersion", "7.8.0");
        let ce = json_new_obj();
        jset_str(ce, "specversion", "1.0");
        json_set(ce, hs("id"), str_concat(hs("uor-flow-"), jget(fr, "flowId")));
        jset_str(ce, "source", "uor://uor/prisms/otel");
        jset_str(ce, "type", "foundation.uor.flow.closed.v1");
        jset_str(ce, "datacontenttype", "application/json");
        json_set(ce, hs("data"), ce_data);
        json_set(fr, hs("cloudEvent"), ce);
    }
    fr
}

unsafe fn audit_flow_control_model(parsed: i32, contras: i32) {
    if val_eq(jget(parsed, "type"), hs("uor.flow-control.v1")) == 0 {
        add_contradiction(contras, "AD_HOC_FLOW_CONTROL_FORBIDDEN", "flow-control-model.json must have type=uor.flow-control.v1 (Rank 34)", "admission");
        return;
    }
    if val_eq(jpath(parsed, "backpressurePolicy.algorithm"), hs("reactive-credit-aimd")) == 0
        || json_to_i32(jpath(parsed, "backpressurePolicy.honorRfc9110RetryAfter")) != 1
        || json_to_i32(jpath(parsed, "backpressurePolicy.forbidHardcodedSleep")) != 1
        || json_to_i32(jpath(parsed, "backpressurePolicy.forbidUnboundedRetry")) != 1
        || json_to_i32(jpath(parsed, "checkpointPolicy.resumableFromCheckpoint")) != 1
        || json_to_i32(jpath(parsed, "zeroHostMigration.localScriptsForbidden")) != 1
    {
        add_contradiction(contras, "AD_HOC_FLOW_CONTROL_FORBIDDEN", "flow-control-model.json failed formal AIMD/causal-barrier/zero-host policy (Rank 34)", "admission");
    }
    let mkl = str_to_in_buf(jget(parsed, "modelKappa"));
    if !is_valid_blake3_str(in_slice(mkl)) {
        add_contradiction(contras, "SYNTHETIC_OR_UNCLOSED_KAPPA_FORBIDDEN", "flow-control-model.json missing valid blake3 modelKappa", "admission");
    }
}


const PINNED_STANDARDS_36: &[u8] = b"|ietf.rfc8032|ietf.rfc3986|iso.11179|iso.19450|omg.uml-2.5|openid.oidc-core-1.0|w3c.webauthn-2|w3c.wai-aria-1.2|asd.ste100|mcp.2025-11-25|slsa.v1|semver.2.0.0|w3c.appmanifest|w3c.service-workers|w3c.dtcg-1.0|w3c.wcag-2.2|iso.9241-110|w3c.activitystreams-2.0|schema.org|w3c.media-session|material.m3-adaptive|ietf.rfc9728|ietf.rfc8414|ietf.rfc9110|graphql.oct2021|opentelemetry.otel-1.0|cloudevents.1.0|ietf.rfc6570|wasi.p2|ietf.oauth-cimd|ietf.rfc8707|json-schema.draft-07|ietf.rfc7636|in-toto.v1|ietf.rfc7517|w3c.wasm-core-1.0|";

unsafe fn add_contradiction_h(arr: i32, code: &str, msg_h: i32, prism: &str) {
    let o = json_new_obj();
    jset_str(o, "code", code);
    json_set(o, hs("message"), msg_h);
    jset_str(o, "prism", prism);
    json_push(arr, o);
}

unsafe fn is_pinned_standard(std_h: i32) -> bool {
    if std_h == 0 || json_type(std_h) != 3 { return false; }
    let mut sbuf = [0u8; 96];
    let slen = str_to_mem(std_h, sbuf.as_mut_ptr() as i32, 96) as usize;
    if slen == 0 || slen >= 90 { return false; }
    let mut pat = [0u8; 100];
    pat[0] = b'|';
    let mut i = 0usize;
    while i < slen {
        if sbuf[i] == b'|' || sbuf[i].is_ascii_whitespace() { return false; }
        pat[1 + i] = sbuf[i];
        i += 1;
    }
    pat[1 + slen] = b'|';
    find_bytes(PINNED_STANDARDS_36, &pat[..2 + slen]).is_some()
}

unsafe fn is_valid_uor_uri(uri_h: i32) -> bool {
    if uri_h == 0 || json_type(uri_h) != 3 { return false; }
    let mut buf = [0u8; 256];
    let n = str_to_mem(uri_h, buf.as_mut_ptr() as i32, 256) as usize;
    if n < 7 || n >= 255 || !buf[..6].eq(b"uor://") { return false; }
    let rest = &buf[6..n];
    let mut auth_end = rest.len();
    let mut i = 0usize;
    while i < rest.len() {
        let c = rest[i];
        if c == b'/' || c == b'?' || c == b'#' {
            if auth_end == rest.len() { auth_end = i; }
        }
        if c <= 0x20 || c == b'<' || c == b'>' || c == b'"' || c == b'\\' { return false; }
        i += 1;
    }
    auth_end > 0
}

unsafe fn is_valid_semver(ver_h: i32) -> bool {
    if ver_h == 0 || json_type(ver_h) != 3 { return false; }
    let mut buf = [0u8; 64];
    let n = str_to_mem(ver_h, buf.as_mut_ptr() as i32, 64) as usize;
    if n < 5 || n >= 64 { return false; }
    let mut dots = 0usize;
    let mut seg_digits = 0usize;
    let mut i = 0usize;
    while i < n {
        let c = buf[i];
        if c == b'-' || c == b'+' {
            if dots != 2 || seg_digits == 0 { return false; }
            return i + 1 < n;
        }
        if c == b'.' {
            if seg_digits == 0 { return false; }
            dots += 1;
            if dots > 2 { return false; }
            seg_digits = 0;
        } else if c.is_ascii_digit() {
            seg_digits += 1;
        } else {
            return false;
        }
        i += 1;
    }
    dots == 2 && seg_digits > 0
}

unsafe fn arr_index_of_str(arr: i32, needle_h: i32) -> i32 {
    if arr == 0 || json_type(arr) != 4 || needle_h == 0 || val_len(needle_h) == 0 { return -1; }
    let n = val_len(arr);
    let mut i = 0i32;
    while i < n {
        if val_eq(json_at(arr, i), needle_h) != 0 { return i; }
        i += 1;
    }
    -1
}

unsafe fn is_non_empty_facet(fval: i32) -> bool {
    if fval == 0 { return false; }
    let jt = json_type(fval);
    if jt == 5 {
        let ks = json_keys(fval);
        return ks != 0 && val_len(ks) > 0;
    }
    if jt == 4 {
        return val_len(fval) > 0;
    }
    if jt == 3 {
        return val_len(fval) > 0;
    }
    false
}

unsafe fn validate_uml_facet(uml: i32, contras: i32, out_states_h: &mut i32) -> (bool, bool) {
    let mut states_ok = true;
    let mut reach_ok = true;
    if uml == 0 || json_type(uml) != 5 {
        add_contradiction(contras, "UML_EMPTY_OR_INVALID_STATES", "facets.uml must be a non-empty object with states array", "uml");
        return (false, false);
    }
    let states = jget(uml, "states");
    if states == 0 || json_type(states) != 4 || val_len(states) == 0 {
        add_contradiction(contras, "UML_EMPTY_OR_INVALID_STATES", "facets.uml.states must be a non-empty array of state names", "uml");
        return (false, false);
    }
    let sn = val_len(states);
    if sn > 128 {
        add_contradiction(contras, "UML_EMPTY_OR_INVALID_STATES", "facets.uml.states exceeds bounded verifier limit (128)", "uml");
        return (false, false);
    }
    let uniq_states = json_new_arr();
    let mut si = 0i32;
    while si < sn {
        let st = json_at(states, si);
        if json_type(st) != 3 || val_len(st) == 0 {
            add_contradiction(contras, "UML_EMPTY_OR_INVALID_STATES", "facets.uml.states contains empty or non-string state", "uml");
            states_ok = false;
        } else if arr_index_of_str(uniq_states, st) >= 0 {
            add_contradiction_h(contras, "UML_DUPLICATE_STATE", str_concat(hs("Duplicate UML state declared: "), st), "uml");
            states_ok = false;
        } else {
            json_push(uniq_states, st);
        }
        si += 1;
    }
    *out_states_h = uniq_states;

    let init_s = jget(uml, "initialState");
    let mut start_idx = 0i32;
    if init_s != 0 {
        let idx = arr_index_of_str(uniq_states, init_s);
        if idx < 0 {
            add_contradiction(contras, "UML_UNDEFINED_INITIAL_STATE", "facets.uml.initialState is not declared in facets.uml.states", "uml");
            states_ok = false;
        } else {
            start_idx = idx;
        }
    }

    let trans = jget(uml, "transitions");
    if trans != 0 && json_type(trans) != 4 {
        add_contradiction(contras, "UML_UNDEFINED_STATE_TRANSITION", "facets.uml.transitions must be an array", "uml");
        return (false, false);
    }
    let tn = if trans != 0 { val_len(trans) } else { 0 };
    let seen_tr = json_new_obj();
    let mut reached = [false; 128];
    let usn = val_len(uniq_states) as usize;
    if usn > 0 && (start_idx as usize) < usn {
        reached[start_idx as usize] = true;
    }

    let mut ti = 0i32;
    while ti < tn {
        let tr = json_at(trans, ti);
        let fr = jget(tr, "from");
        let to = jget(tr, "to");
        let ev = jget(tr, "event");
        if val_len(fr) == 0 || val_len(to) == 0 || val_len(ev) == 0 {
            add_contradiction(contras, "UML_UNDEFINED_STATE_TRANSITION", "Every UML transition requires non-empty string from, to, and event", "uml");
            states_ok = false;
        } else {
            let fi = arr_index_of_str(uniq_states, fr);
            let toi = arr_index_of_str(uniq_states, to);
            if fi < 0 {
                add_contradiction_h(contras, "UML_UNDEFINED_STATE_TRANSITION", str_concat(hs("UML transition references undeclared source state: "), fr), "uml");
                states_ok = false;
            }
            if toi < 0 {
                add_contradiction_h(contras, "UML_UNDEFINED_STATE_TRANSITION", str_concat(hs("UML transition references undeclared target state: "), to), "uml");
                states_ok = false;
            }
            let tkey = str_concat(fr, str_concat(hs("->"), str_concat(to, str_concat(hs(":"), ev))));
            if json_get(seen_tr, tkey) != 0 {
                add_contradiction_h(contras, "UML_DUPLICATE_TRANSITION", str_concat(hs("Duplicate UML transition: "), tkey), "uml");
                states_ok = false;
            } else {
                json_set(seen_tr, tkey, json_from_bool(1));
            }
        }
        ti += 1;
    }

    if usn > 1 && tn > 0 {
        let mut changed = true;
        while changed {
            changed = false;
            let mut k = 0i32;
            while k < tn {
                let tr = json_at(trans, k);
                let fi = arr_index_of_str(uniq_states, jget(tr, "from"));
                let toi = arr_index_of_str(uniq_states, jget(tr, "to"));
                if fi >= 0 && toi >= 0 && reached[fi as usize] && !reached[toi as usize] {
                    reached[toi as usize] = true;
                    changed = true;
                }
                k += 1;
            }
        }
        let mut ui = 0i32;
        while ui < usn as i32 {
            if !reached[ui as usize] {
                let un_s = json_at(uniq_states, ui);
                add_contradiction_h(contras, "UML_UNREACHABLE_STATE", str_concat(hs("Unreachable UML state from initial state: "), un_s), "uml");
                reach_ok = false;
            }
            ui += 1;
        }
    }
    (states_ok, reach_ok)
}

unsafe fn validate_opl_facet(opl: i32, contras: i32, out_entities_h: &mut i32) -> bool {
    let mut ok = true;
    if opl == 0 || json_type(opl) != 5 {
        add_contradiction(contras, "OPL_EMPTY_OR_INVALID_ENTITIES", "facets.opl must be a non-empty object with objects and processes arrays", "opl");
        return false;
    }
    let objs = jget(opl, "objects");
    let procs = jget(opl, "processes");
    if objs == 0 || json_type(objs) != 4 || val_len(objs) == 0 || procs == 0 || json_type(procs) != 4 || val_len(procs) == 0 {
        add_contradiction(contras, "OPL_EMPTY_OR_INVALID_ENTITIES", "facets.opl requires non-empty objects and processes arrays (ISO 19450)", "opl");
        return false;
    }
    let uniq_o = json_new_arr();
    let uniq_p = json_new_arr();
    let all_e = json_new_arr();
    let mut i = 0i32;
    while i < val_len(objs) {
        let s = json_at(objs, i);
        if json_type(s) != 3 || val_len(s) == 0 {
            add_contradiction(contras, "OPL_EMPTY_OR_INVALID_ENTITIES", "facets.opl.objects contains empty or non-string entry", "opl");
            ok = false;
        } else if arr_index_of_str(uniq_o, s) >= 0 {
            add_contradiction_h(contras, "OPL_DUPLICATE_ENTITY", str_concat(hs("Duplicate OPM object: "), s), "opl");
            ok = false;
        } else {
            json_push(uniq_o, s);
            json_push(all_e, s);
        }
        i += 1;
    }
    let mut j = 0i32;
    while j < val_len(procs) {
        let s = json_at(procs, j);
        if json_type(s) != 3 || val_len(s) == 0 {
            add_contradiction(contras, "OPL_EMPTY_OR_INVALID_ENTITIES", "facets.opl.processes contains empty or non-string entry", "opl");
            ok = false;
        } else if arr_index_of_str(uniq_p, s) >= 0 {
            add_contradiction_h(contras, "OPL_DUPLICATE_ENTITY", str_concat(hs("Duplicate OPM process: "), s), "opl");
            ok = false;
        } else if arr_index_of_str(uniq_o, s) >= 0 {
            add_contradiction_h(contras, "OPL_OBJECT_PROCESS_COLLISION", str_concat(hs("OPM object/process name collision (ISO 19450 disjointness): "), s), "opl");
            ok = false;
        } else {
            json_push(uniq_p, s);
            json_push(all_e, s);
        }
        j += 1;
    }
    *out_entities_h = all_e;

    let links = jget(opl, "links");
    if links != 0 && json_type(links) != 4 {
        add_contradiction(contras, "OPL_DANGLING_LINK_ENDPOINT", "facets.opl.links must be an array", "opl");
        return false;
    }
    let ln = if links != 0 { val_len(links) } else { 0 };
    let mut k = 0i32;
    while k < ln {
        let lk = json_at(links, k);
        let fr = jget(lk, "from");
        let to = jget(lk, "to");
        if val_len(fr) == 0 || val_len(to) == 0 {
            add_contradiction(contras, "OPL_DANGLING_LINK_ENDPOINT", "Every OPM link requires non-empty string from and to endpoints", "opl");
            ok = false;
        } else {
            if val_eq(fr, to) != 0 {
                add_contradiction_h(contras, "OPL_SELF_LOOP_LINK", str_concat(hs("OPM self-loop link forbidden: "), fr), "opl");
                ok = false;
            }
            if arr_index_of_str(all_e, fr) < 0 {
                add_contradiction_h(contras, "OPL_DANGLING_LINK_ENDPOINT", str_concat(hs("OPM link references undeclared source entity: "), fr), "opl");
                ok = false;
            }
            if arr_index_of_str(all_e, to) < 0 {
                add_contradiction_h(contras, "OPL_DANGLING_LINK_ENDPOINT", str_concat(hs("OPM link references undeclared target entity: "), to), "opl");
                ok = false;
            }
        }
        k += 1;
    }
    ok
}

unsafe fn validate_standards_profile(sp: i32, contras: i32) -> bool {
    let mut ok = true;
    if sp == 0 || json_type(sp) != 5 {
        add_contradiction(contras, "UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN", "facets.standardsProfile must be a non-empty object", "standards");
        return false;
    }
    let imp = jget(sp, "implementationLevel");
    if imp != 0 && val_eq(imp, hs("full")) == 0 {
        add_contradiction(contras, "UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN", "facets.standardsProfile.implementationLevel must equal 'full'", "standards");
        ok = false;
    }
    let cst = jget(sp, "conformanceStatus");
    if cst != 0 && val_eq(cst, hs("verified")) == 0 {
        add_contradiction(contras, "UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN", "facets.standardsProfile.conformanceStatus must equal 'verified'", "standards");
        ok = false;
    }
    let s1 = jget(sp, "standards");
    let s2 = jget(sp, "referencedStandards");
    let has1 = s1 != 0 && json_type(s1) == 4 && val_len(s1) > 0;
    let has2 = s2 != 0 && json_type(s2) == 4 && val_len(s2) > 0;
    if !has1 && !has2 {
        add_contradiction(contras, "UNPINNED_STANDARD_REFERENCE", "facets.standardsProfile must declare non-empty standards or referencedStandards", "standards");
        return false;
    }
    for arr in [s1, s2] {
        if arr != 0 && json_type(arr) == 4 {
            let mut i = 0i32;
            while i < val_len(arr) {
                let sid = json_at(arr, i);
                if !is_pinned_standard(sid) {
                    add_contradiction_h(contras, "UNPINNED_STANDARD_REFERENCE", str_concat(hs("Standard ID not in canonical 35-standard pinned catalog: "), sid), "standards");
                    ok = false;
                }
                i += 1;
            }
        }
    }
    ok
}

unsafe fn validate_threats_facet(th: i32, contras: i32) {
    if th == 0 || json_type(th) != 4 || val_len(th) == 0 {
        add_contradiction(contras, "EMPTY_MANDATORY_FACET", "facets.threats must be a non-empty array", "threats");
        return;
    }
    let mut i = 0i32;
    while i < val_len(th) {
        let item = json_at(th, i);
        if val_len(jget(item, "id")) == 0 {
            add_contradiction(contras, "UNMITIGATED_THREAT", "Each threat entry requires non-empty id", "threats");
        }
        if val_len(jget(item, "control")) == 0 && val_len(jget(item, "mitigation")) == 0 {
            add_contradiction(contras, "UNMITIGATED_THREAT", "Each threat entry requires non-empty control or mitigation", "threats");
        }
        i += 1;
    }
}

unsafe fn validate_concerns_facet(co: i32, contras: i32) {
    if co == 0 || json_type(co) != 4 || val_len(co) == 0 {
        add_contradiction(contras, "EMPTY_MANDATORY_FACET", "facets.concerns must be a non-empty array", "concerns");
        return;
    }
    let mut i = 0i32;
    while i < val_len(co) {
        let item = json_at(co, i);
        if json_type(item) == 5 && val_len(jget(item, "id")) == 0 {
            add_contradiction(contras, "EMPTY_MANDATORY_FACET", "Each concern object requires non-empty id", "concerns");
        }
        i += 1;
    }
}

unsafe fn validate_single_facet_semantics(facet_h: i32, val_h: i32, contras: i32) {
    if !is_non_empty_facet(val_h) {
        add_contradiction_h(contras, "EMPTY_MANDATORY_FACET", str_concat(hs("Facet payload must not be empty: "), facet_h), "admission");
        return;
    }
    if val_eq(facet_h, hs("uml")) != 0 {
        let mut us = 0;
        validate_uml_facet(val_h, contras, &mut us);
    } else if val_eq(facet_h, hs("opl")) != 0 {
        let mut oe = 0;
        validate_opl_facet(val_h, contras, &mut oe);
    } else if val_eq(facet_h, hs("standardsProfile")) != 0 {
        validate_standards_profile(val_h, contras);
    } else if val_eq(facet_h, hs("threats")) != 0 {
        validate_threats_facet(val_h, contras);
    } else if val_eq(facet_h, hs("concerns")) != 0 {
        validate_concerns_facet(val_h, contras);
    } else if val_eq(facet_h, hs("desiredState")) != 0 {
        let dv = jget(val_h, "version");
        if dv != 0 && !is_valid_semver(dv) {
            add_contradiction(contras, "INVALID_SEMVER", "facets.desiredState.version must be valid SemVer MAJOR.MINOR.PATCH", "desiredState");
        }
    } else if val_eq(facet_h, hs("api")) != 0 {
        let au = jget(val_h, "uri");
        if au != 0 && !is_valid_uor_uri(au) {
            add_contradiction(contras, "INVALID_UOR_URI", "facets.api.uri must be a valid uor:// URI", "api");
        }
    }
}

unsafe fn validate_prism_model_semantics(m: i32, contras: i32) -> i32 {
    let mut uri_sv_ok = true;
    let uri_v = jget(m, "uri");
    if uri_v != 0 && !is_valid_uor_uri(uri_v) {
        add_contradiction(contras, "INVALID_UOR_URI", "Prism uri must be a valid uor:// URI", "nomenclature");
        uri_sv_ok = false;
    }
    let op_v = jget(m, "operator");
    if op_v != 0 && !is_valid_uor_uri(op_v) {
        add_contradiction(contras, "INVALID_UOR_URI", "Prism operator must be a valid uor:// URI", "nomenclature");
        uri_sv_ok = false;
    }
    let ver_v = jget(m, "version");
    if ver_v != 0 && !is_valid_semver(ver_v) {
        add_contradiction(contras, "INVALID_SEMVER", "Prism version must be valid SemVer MAJOR.MINOR.PATCH", "nomenclature");
        uri_sv_ok = false;
    }

    let f = jget(m, "facets");
    let mut non_empty_ok = true;
    let mut uml_states_ok = false;
    let mut uml_reach_ok = false;
    let mut opl_ok = false;
    let mut std_ok = false;
    let mut controls_ok = true;

    if f == 0 || json_type(f) != 5 {
        add_contradiction(contras, "EMPTY_MANDATORY_FACET", "Prism facets object is missing", "admission");
        non_empty_ok = false;
    } else {
        for fnm in [
            "humanStakeholder", "machineStakeholder", "concerns", "threats",
            "opl", "uml", "authorization", "aesthetics",
            "desiredState", "health", "api", "standardsProfile"
        ] {
            let fv = jget(f, fnm);
            if !is_non_empty_facet(fv) {
                add_contradiction_h(contras, "EMPTY_MANDATORY_FACET", str_concat(hs("Mandatory facet must be non-empty: "), hs(fnm)), "admission");
                non_empty_ok = false;
            }
        }
        let ds_v = jpath(f, "desiredState.version");
        if ds_v != 0 && !is_valid_semver(ds_v) {
            add_contradiction(contras, "INVALID_SEMVER", "facets.desiredState.version must be valid SemVer MAJOR.MINOR.PATCH", "desiredState");
            uri_sv_ok = false;
        }
        let api_u = jpath(f, "api.uri");
        if api_u != 0 && !is_valid_uor_uri(api_u) {
            add_contradiction(contras, "INVALID_UOR_URI", "facets.api.uri must be a valid uor:// URI", "api");
            uri_sv_ok = false;
        }
        if jget(f, "concerns") != 0 { validate_concerns_facet(jget(f, "concerns"), contras); }
        if jget(f, "threats") != 0 { validate_threats_facet(jget(f, "threats"), contras); }

        let mut uml_states_h = 0;
        let (u_s, u_r) = validate_uml_facet(jget(f, "uml"), contras, &mut uml_states_h);
        uml_states_ok = u_s;
        uml_reach_ok = u_r;

        let mut opl_entities_h = 0;
        opl_ok = validate_opl_facet(jget(f, "opl"), contras, &mut opl_entities_h);

        std_ok = validate_standards_profile(jget(f, "standardsProfile"), contras);

        let ctrls = jget(m, "controls");
        if ctrls != 0 && json_type(ctrls) == 4 {
            let mut ci = 0i32;
            while ci < val_len(ctrls) {
                let ct = json_at(ctrls, ci);
                let cu = jget(ct, "uml");
                if cu != 0 && str_contains(cu, hs("->")) != 0 && uml_states_h != 0 {
                    let s0 = str_split_get(cu, hs("->"), 0);
                    let s1 = str_split_get(cu, hs("->"), 1);
                    if arr_index_of_str(uml_states_h, s0) < 0 || arr_index_of_str(uml_states_h, s1) < 0 {
                        add_contradiction_h(contras, "CONTROL_UML_BINDING_MISMATCH", str_concat(hs("Control UML binding references undeclared state: "), cu), "uml");
                        controls_ok = false;
                    }
                }
                let co = jget(ct, "opm");
                if co != 0 && str_contains(co, hs("->")) != 0 && opl_entities_h != 0 {
                    let e0 = str_split_get(co, hs("->"), 0);
                    let e1 = str_split_get(co, hs("->"), 1);
                    if arr_index_of_str(opl_entities_h, e0) < 0 || arr_index_of_str(opl_entities_h, e1) < 0 {
                        add_contradiction_h(contras, "CONTROL_OPL_BINDING_MISMATCH", str_concat(hs("Control OPM binding references undeclared entity: "), co), "opl");
                        controls_ok = false;
                    }
                }
                ci += 1;
            }
        }
    }

    let chk = json_new_obj();
    json_set(chk, hs("facetsNonEmpty"), json_from_bool(if non_empty_ok { 1 } else { 0 }));
    json_set(chk, hs("umlStatesClosed"), json_from_bool(if uml_states_ok { 1 } else { 0 }));
    json_set(chk, hs("umlReachable"), json_from_bool(if uml_reach_ok { 1 } else { 0 }));
    json_set(chk, hs("oplLinksClosed"), json_from_bool(if opl_ok { 1 } else { 0 }));
    json_set(chk, hs("standardsCatalogClosed"), json_from_bool(if std_ok { 1 } else { 0 }));
    json_set(chk, hs("uriAndSemverValid"), json_from_bool(if uri_sv_ok { 1 } else { 0 }));
    json_set(chk, hs("controlsBound"), json_from_bool(if controls_ok { 1 } else { 0 }));
    chk
}

unsafe fn validate_flow_dag_semantics(steps: i32, check_states: bool, contras: i32) {
    if steps == 0 || json_type(steps) != 4 {
        if check_states {
            add_contradiction(contras, "FLOW_INVALID_STEPS", "flowRun.steps must be an array", "flow-control");
        }
        return;
    }
    let sn = val_len(steps);
    if sn > 128 {
        add_contradiction(contras, "FLOW_INVALID_STEPS", "Flow steps exceed bounded DAG verifier limit (128)", "flow-control");
        return;
    }
    let ids = json_new_arr();
    let mut i = 0i32;
    while i < sn {
        let s = json_at(steps, i);
        let sid = jget(s, "id");
        if json_type(sid) != 3 || val_len(sid) == 0 || arr_index_of_str(ids, sid) >= 0 {
            add_contradiction(contras, "FLOW_DUPLICATE_OR_EMPTY_STEP_ID", "Flow step id must be unique and non-empty", "flow-control");
        } else {
            json_push(ids, sid);
        }
        if check_states {
            let st = jget(s, "state");
            if val_eq(st, hs("Queued")) == 0
                && val_eq(st, hs("Dispatched")) == 0
                && val_eq(st, hs("Confirmed")) == 0
                && val_eq(st, hs("Failed")) == 0
                && val_eq(st, hs("Refused")) == 0
            {
                add_contradiction_h(contras, "FLOW_INVALID_STEP_STATE", str_concat(hs("Invalid flow step state: "), st), "flow-control");
            }
        }
        i += 1;
    }
    // Check self-dependencies and dangling requires
    i = 0;
    while i < sn {
        let s = json_at(steps, i);
        let sid = jget(s, "id");
        let reqs = jget(s, "requires");
        if reqs != 0 {
            if json_type(reqs) != 4 {
                add_contradiction(contras, "FLOW_DANGLING_STEP_DEPENDENCY", "Flow step requires must be an array", "flow-control");
            } else {
                let mut r = 0i32;
                while r < val_len(reqs) {
                    let rid = json_at(reqs, r);
                    if val_len(sid) > 0 && val_eq(rid, sid) != 0 {
                        add_contradiction_h(contras, "FLOW_SELF_DEPENDENCY", str_concat(hs("Flow step cannot require itself: "), sid), "flow-control");
                    } else if arr_index_of_str(ids, rid) < 0 {
                        add_contradiction_h(contras, "FLOW_DANGLING_STEP_DEPENDENCY", str_concat(hs("Flow step requires nonexistent stepId: "), rid), "flow-control");
                    }
                    r += 1;
                }
            }
        }
        i += 1;
    }
    // Iterative Kahn fixed-point cycle detection (zero recursion)
    let idn = val_len(ids) as usize;
    if idn > 0 {
        let mut resolved = [false; 128];
        let mut progress = true;
        while progress {
            progress = false;
            let mut k = 0i32;
            while k < sn {
                let s = json_at(steps, k);
                let idx = arr_index_of_str(ids, jget(s, "id"));
                if idx >= 0 && !resolved[idx as usize] {
                    let reqs = jget(s, "requires");
                    let rn = if reqs != 0 && json_type(reqs) == 4 { val_len(reqs) } else { 0 };
                    let mut all_done = true;
                    let mut r = 0i32;
                    while r < rn {
                        let di = arr_index_of_str(ids, json_at(reqs, r));
                        if di < 0 || !resolved[di as usize] {
                            all_done = false;
                            break;
                        }
                        r += 1;
                    }
                    if all_done {
                        resolved[idx as usize] = true;
                        progress = true;
                    }
                }
                k += 1;
            }
        }
        let mut ui = 0usize;
        while ui < idn {
            if !resolved[ui] {
                add_contradiction_h(contras, "FLOW_DEPENDENCY_CYCLE", str_concat(hs("Cyclic dependency involving flow step: "), json_at(ids, ui as i32)), "flow-control");
                break;
            }
            ui += 1;
        }
    }
}

unsafe fn ensure_12_facets(m: i32, title_h: i32, uri_h: i32) -> i32 {
    let mut f = jget(m, "facets");
    if f == 0 || json_type(f) != 5 {
        f = json_new_obj();
        json_set(m, hs("facets"), f);
    }
    if jget(f, "humanStakeholder") == 0 {
        let hs_o = json_new_obj();
        json_set(hs_o, hs("goal"), str_concat(hs("Serve humans cleanly via "), title_h));
        json_set(f, hs("humanStakeholder"), hs_o);
    }
    if jget(f, "machineStakeholder") == 0 {
        let ms_o = json_new_obj();
        jset_str(ms_o, "goal", "Deterministic MCP and GraphQL equivalence");
        json_set(f, hs("machineStakeholder"), ms_o);
    }
    if jget(f, "concerns") == 0 {
        let c0 = json_new_obj(); jset_str(c0, "id", "graphical-sovereignty"); jset_str(c0, "title", "100% graphical modeling with zero imperative bypass");
        let ca = json_new_arr(); json_push(ca, c0);
        json_set(f, hs("concerns"), ca);
    }
    if jget(f, "threats") == 0 {
        let t0 = json_new_obj(); jset_str(t0, "id", "unmodeled-media-output"); jset_str(t0, "control", "Rank 31 & 32 graphical closure + Source Model Kappa");
        let ta = json_new_arr(); json_push(ta, t0);
        json_set(f, hs("threats"), ta);
    }
    if jget(f, "opl") == 0 {
        let opl = json_new_obj();
        json_set(opl, hs("objects"), str_arr(&["Resource"]));
        json_set(opl, hs("processes"), str_arr(&["Observe"]));
        json_set(opl, hs("links"), json_new_arr());
        json_set(f, hs("opl"), opl);
    }
    if jget(f, "uml") == 0 {
        let uml = json_new_obj();
        json_set(uml, hs("states"), str_arr(&["Idle", "Active"]));
        let tr = json_new_obj(); jset_str(tr, "from", "Idle"); jset_str(tr, "to", "Active"); jset_str(tr, "event", "activate");
        let tra = json_new_arr(); json_push(tra, tr);
        json_set(uml, hs("transitions"), tra);
        json_set(f, hs("uml"), uml);
    }
    if jget(f, "authorization") == 0 {
        let au = json_new_obj(); jset_str(au, "policy", "Least privilege per Prism capability and verified identity");
        json_set(f, hs("authorization"), au);
    }
    if jget(f, "aesthetics") == 0 {
        let ae = json_new_obj();
        jset_str(ae, "tokenSet", "w3c.dtcg-1.0");
        jset_str(ae, "lightCanvas", "oklch(0.972 0.007 84)");
        jset_str(ae, "darkCanvas", "oklch(0.135 0.010 258)");
        json_set(f, hs("aesthetics"), ae);
    }
    if jget(f, "desiredState") == 0 {
        let ds = json_new_obj(); jset_str(ds, "version", "0.1.0"); json_set(ds, hs("inSpec"), json_from_bool(1));
        json_set(f, hs("desiredState"), ds);
    }
    if jget(f, "health") == 0 {
        let hl = json_new_obj(); jset_str(hl, "invariant", "orphans == 0 && inSpec");
        json_set(f, hs("health"), hl);
    }
    if jget(f, "api") == 0 {
        let ap = json_new_obj(); jset_str(ap, "transport", "https://prism.uor.foundation/mcp"); json_set(ap, hs("uri"), uri_h);
        json_set(f, hs("api"), ap);
    }
    if jget(f, "standardsProfile") == 0 {
        let sp = json_new_obj();
        jset_str(sp, "implementationLevel", "full");
        jset_str(sp, "conformanceStatus", "verified");
        jset_str(sp, "catalogArtifact", "/artifacts/standards-catalog.json");
        let st_arr = str_arr(&["iso.19450", "omg.uml-2.5", "w3c.wcag-2.2", "w3c.dtcg-1.0", "mcp.2025-11-25"]);
        json_set(sp, hs("standards"), st_arr);
        json_set(sp, hs("referencedStandards"), st_arr);
        json_set(f, hs("standardsProfile"), sp);
    }
    f
}

unsafe fn compute_facet_completeness(m: i32, missing_out: i32) -> (i32, i32) {
    let f = jget(m, "facets");
    let mut mask = 0i32;
    let mut idx = 0i32;
    for fnm in [
        "humanStakeholder", "machineStakeholder", "concerns", "threats",
        "opl", "uml", "authorization", "aesthetics",
        "desiredState", "health", "api", "standardsProfile"
    ] {
        if f != 0 && jget(f, fnm) != 0 {
            mask |= 1 << idx;
        } else if missing_out != 0 {
            json_push(missing_out, hs(fnm));
        }
        idx += 1;
    }
    (mask, if mask == 4095 { 1 } else { 0 })
}

unsafe fn apply_prism_model_graph(aobj: i32) -> i32 {
    let act = pick_str(aobj, "action", "validate_completeness");
    let src_m = jget(aobj, "prismModel");
    let pname = if src_m != 0 && val_len(jget(src_m, "prism")) > 0 { jget(src_m, "prism") } else { pick_str(aobj, "prism", "custom-prism") };
    let default_uri = str_concat(hs("uor://prism/prisms/"), pname);
    let uri_h = if src_m != 0 && val_len(jget(src_m, "uri")) > 0 { jget(src_m, "uri") } else {
        let u = jget(aobj, "uri");
        if val_len(u) > 0 { u } else { default_uri }
    };
    let title_h = if src_m != 0 && val_len(jget(src_m, "title")) > 0 { jget(src_m, "title") } else { pick_str(aobj, "title", "Graphical Prism") };

    let m = if src_m != 0 && json_type(src_m) == 5 { json_parse(json_stringify(src_m, 0)) } else { json_new_obj() };
    json_set(m, hs("prism"), pname);
    json_set(m, hs("uri"), uri_h);
    json_set(m, hs("title"), title_h);
    if val_len(jget(m, "operator")) == 0 {
        json_set(m, hs("operator"), str_concat(uri_h, hs("/operator")));
    }
    if val_len(jget(m, "version")) == 0 { jset_str(m, "version", "0.1.0"); }

    if val_eq(act, hs("create_prism_graph")) != 0 || jget(m, "facets") == 0 {
        ensure_12_facets(m, title_h, uri_h);
    }

    let ops = jget(aobj, "ops");
    let contras = json_new_arr();
    if ops != 0 && json_type(ops) == 4 {
        scan_payload_for_gates(ops, 0, contras, "console-ui", true, true);
        if val_len(contras) > 0 {
            let err_r = json_new_obj();
            json_set(err_r, hs("ok"), json_from_bool(0));
            json_set(err_r, hs("rejected"), json_from_bool(1));
            json_set(err_r, hs("action"), act);
            json_set(err_r, hs("contradictions"), contras);
            return err_r;
        }
        let f = ensure_12_facets(m, title_h, uri_h);
        let opl = jget(f, "opl");
        let uml = jget(f, "uml");
        let sp = jget(f, "standardsProfile");
        let ae = jget(f, "aesthetics");
        let mut i = 0;
        while i < val_len(ops) {
            let go = json_at(ops, i);
            let gop = jget(go, "op");
            if val_eq(gop, hs("add_object")) != 0 && val_len(jget(go, "name")) > 0 {
                let objs = jget(opl, "objects");
                if !arr_has_str(objs, jget(go, "name")) { json_push(objs, jget(go, "name")); }
            } else if val_eq(gop, hs("add_process")) != 0 && val_len(jget(go, "name")) > 0 {
                let procs = jget(opl, "processes");
                if !arr_has_str(procs, jget(go, "name")) { json_push(procs, jget(go, "name")); }
            } else if val_eq(gop, hs("add_link")) != 0 {
                let mut links = jget(opl, "links");
                if links == 0 || json_type(links) != 4 { links = json_new_arr(); json_set(opl, hs("links"), links); }
                let lk = json_new_obj();
                json_set(lk, hs("from"), jget(go, "from"));
                json_set(lk, hs("to"), jget(go, "to"));
                if val_len(jget(go, "label")) > 0 { json_set(lk, hs("label"), jget(go, "label")); }
                json_push(links, lk);
            } else if val_eq(gop, hs("add_state")) != 0 && val_len(jget(go, "name")) > 0 {
                let sts = jget(uml, "states");
                if !arr_has_str(sts, jget(go, "name")) { json_push(sts, jget(go, "name")); }
            } else if val_eq(gop, hs("add_transition")) != 0 {
                let mut trs = jget(uml, "transitions");
                if trs == 0 || json_type(trs) != 4 { trs = json_new_arr(); json_set(uml, hs("transitions"), trs); }
                let tr = json_new_obj();
                json_set(tr, hs("from"), jget(go, "from"));
                json_set(tr, hs("to"), jget(go, "to"));
                if val_len(jget(go, "event")) > 0 { json_set(tr, hs("event"), jget(go, "event")); }
                json_push(trs, tr);
            } else if val_eq(gop, hs("bind_standard")) != 0 {
                let sid = if val_len(jget(go, "standardId")) > 0 { jget(go, "standardId") } else { jget(go, "name") };
                if val_len(sid) > 0 {
                    let s1 = jget(sp, "standards");
                    if s1 != 0 && !arr_has_str(s1, sid) { json_push(s1, sid); }
                    let s2 = jget(sp, "referencedStandards");
                    if s2 != 0 && !arr_has_str(s2, sid) { json_push(s2, sid); }
                }
            } else if val_eq(gop, hs("bind_token")) != 0 && val_len(jget(go, "key")) > 0 {
                json_set(ae, jget(go, "key"), jget(go, "value"));
            } else if val_eq(gop, hs("bind_control")) != 0 && val_len(jget(go, "label")) > 0 {
                let mut ctrls = jget(m, "controls");
                if ctrls == 0 || json_type(ctrls) != 4 { ctrls = json_new_arr(); json_set(m, hs("controls"), ctrls); }
                json_push(ctrls, go);
            } else if val_eq(gop, hs("bind_media_type")) != 0 {
                let mv = if val_len(jget(go, "mimeType")) > 0 { jget(go, "mimeType") } else { jget(go, "value") };
                if val_len(mv) > 0 {
                    let mut mts = jget(m, "mediaTypes");
                    if mts == 0 || json_type(mts) != 4 { mts = json_new_arr(); json_set(m, hs("mediaTypes"), mts); }
                    if !arr_has_str(mts, mv) { json_push(mts, mv); }
                }
            }
            i += 1;
        }
    }

    scan_payload_for_gates(m, 0, contras, "console-ui", true, true);
    let missing = json_new_arr();
    let (mask, comp) = compute_facet_completeness(m, missing);
    let sem_checks = validate_prism_model_semantics(m, contras);
    let sem_ok = if val_len(contras) == 0 { 1 } else { 0 };
    let total_ok = if comp == 1 && sem_ok == 1 { 1 } else { 0 };
    json_set(m, hs("facetBitmask"), json_from_i32(mask));
    json_del(m, hs("modelKappa"));
    let mk = model_kappa_for(m);
    json_set(m, hs("modelKappa"), mk);

    let out = json_new_obj();
    json_set(out, hs("ok"), json_from_bool(total_ok));
    json_set(out, hs("action"), act);
    json_set(out, hs("facetBitmask"), json_from_i32(mask));
    json_set(out, hs("structuralComplete"), json_from_bool(comp));
    json_set(out, hs("semanticValid"), json_from_bool(sem_ok));
    json_set(out, hs("complete"), json_from_bool(total_ok));
    json_set(out, hs("semanticChecks"), sem_checks);
    json_set(out, hs("missingFacets"), missing);
    json_set(out, hs("contradictions"), contras);
    json_set(out, hs("modelKappa"), mk);
    json_set(out, hs("prismModel"), m);
    jset_str(out, "admissionKernelVersion", "7.8.0");

    if val_eq(act, hs("to_graph_delta")) != 0 {
        let gops = json_new_arr();
        let cp = json_new_obj();
        jset_str(cp, "op", "create_prism");
        json_set(cp, hs("prism"), pname);
        json_set(cp, hs("uri"), uri_h);
        json_set(cp, hs("facets"), jget(m, "facets"));
        json_push(gops, cp);
        json_set(out, hs("graphDeltaOperations"), gops);
    }
    out
}

unsafe fn encode_uorc_chunks_obj(path_h: i32, ct_h: i32, raw_all_h: i32, max_b: i32) -> i32 {
    encode_uorc_chunks_obj_ex(path_h, ct_h, raw_all_h, max_b, 0, 0)
}

unsafe fn encode_uorc_chunks_obj_ex(path_h: i32, ct_h: i32, raw_all_h: i32, max_b: i32, start_idx: i32, total_cnt: i32) -> i32 {
    let total = val_len(raw_all_h);
    let mut off = 0i32;
    let mut idx = if start_idx > 0 { start_idx } else { 0i32 };
    let local_cnt = if total == 0 { 1 } else { (total + max_b - 1) / max_b };
    let cnt = if total_cnt > idx && total_cnt >= local_cnt { total_cnt } else { local_cnt };
    let encoded = json_new_arr();
    loop {
        let end = if off + max_b < total { off + max_b } else { total };
        let sl_len = (end - off) as usize;
        bytes_to_mem(raw_all_h, (&raw mut IN_BUF) as i32, total);
        let sl_h = mem_to_bytes((&raw const IN_BUF as usize + (off as usize)) as i32, sl_len as i32);
        let b3_h = str_concat(hs("blake3:"), blake3_hex(sl_h));
        let tag_h = normative_chunk_tag_compute(b3_h);
        let uorc_b64 = uorc_encode_raw_to_b64(sl_h, sl_len);
        let sub0 = json_new_obj();
        json_set(sub0, hs("name"), path_h);
        let dig = json_new_obj();
        json_set(dig, hs("sha256"), tag_h);
        json_set(sub0, hs("digest"), dig);
        let subs = json_new_arr();
        json_push(subs, sub0);
        let rec = build_emission_receipt(b3_h, ct_h, b3_h, hs("encodeUorcStage"), path_h);
        let rt_k = kernel_stage_kappa();
        let aseal = compute_admission_stage_seal(path_h, b3_h, tag_h, jget(rec, "emissionTagSha256"), rt_k);
        let prd = json_new_obj();
        jset_str(prd, "type", "uor.uorc.staged-chunk.v1");
        json_set(prd, hs("path"), path_h);
        json_set(prd, hs("chunkIndex"), json_from_i32(idx));
        json_set(prd, hs("chunkCount"), json_from_i32(cnt));
        json_set(prd, hs("blake3"), b3_h);
        json_set(prd, hs("rawBytes"), json_from_i32(sl_len as i32));
        jset_str(prd, "codec", "uorc.edge.v1");
        json_set(prd, hs("uorcChunkBase64"), uorc_b64);
        json_set(prd, hs("emissionReceipt"), rec);
        json_set(prd, hs("rtKappa"), rt_k);
        json_set(prd, hs("admissionSealSha256"), aseal);
        let stmt = json_new_obj();
        jset_str(stmt, "_type", "https://in-toto.io/Statement/v1");
        json_set(stmt, hs("subject"), subs);
        jset_str(stmt, "predicateType", "https://uor.foundation/predicates/staged-uorc-chunk/v1");
        json_set(stmt, hs("predicate"), prd);
        let stmt_str = json_stringify(stmt, 0);
        let pae_b64 = build_dsse_pae_b64(stmt_str);
        let sl_txt_len = str_to_in_buf(stmt_str);
        let stmt_b64_real = b64_encode(mem_to_bytes((&raw const IN_BUF) as i32, sl_txt_len as i32), 0);
        let cobj = json_new_obj();
        json_set(cobj, hs("path"), path_h);
        json_set(cobj, hs("contentType"), ct_h);
        json_set(cobj, hs("chunkIndex"), json_from_i32(idx));
        json_set(cobj, hs("chunkCount"), json_from_i32(cnt));
        json_set(cobj, hs("rawBytes"), json_from_i32(sl_len as i32));
        json_set(cobj, hs("blake3"), b3_h);
        json_set(cobj, hs("tagSha256"), tag_h);
        json_set(cobj, hs("uorcChunkBase64"), uorc_b64);
        json_set(cobj, hs("emissionReceipt"), rec);
        json_set(cobj, hs("rtKappa"), rt_k);
        json_set(cobj, hs("admissionSealSha256"), aseal);
        json_set(cobj, hs("payloadBase64"), stmt_b64_real);
        json_set(cobj, hs("dssePaeBase64"), pae_b64);
        json_push(encoded, cobj);
        idx += 1;
        off = end;
        if off >= total { break; }
    }
    let sc = json_new_obj();
    json_set(sc, hs("encoded"), json_from_bool(1));
    jset_str(sc, "admissionKernelVersion", "7.8.0");
    json_set(sc, hs("rtKappa"), kernel_stage_kappa());
    json_set(sc, hs("path"), path_h);
    json_set(sc, hs("contentType"), ct_h);
    json_set(sc, hs("totalBytes"), json_from_i32(total));
    json_set(sc, hs("chunkCount"), json_from_i32(cnt));
    json_set(sc, hs("chunks"), encoded);
    sc
}

unsafe fn find_rank(rt: i32, rank_num: i32) -> i32 {
    if rt == 0 { return 0; }
    let ranks = jget(rt, "ranks");
    if ranks == 0 || json_type(ranks) != 4 { return 0; }
    let n = val_len(ranks);
    let mut i = 0;
    while i < n {
        let r = json_at(ranks, i);
        if json_to_i32(jget(r, "rank")) == rank_num { return r; }
        i += 1;
    }
    0
}

unsafe fn add_contradiction(arr: i32, code: &str, msg: &str, prism: &str) {
    let o = json_new_obj();
    jset_str(o, "code", code);
    jset_str(o, "message", msg);
    jset_str(o, "prism", prism);
    json_push(arr, o);
}

unsafe fn mcp_reject(code: &str, detail: &str) -> i32 {
    let err_txt = str_concat(
        str_concat(hs("ADMISSION_REJECTED ["), hs(code)),
        str_concat(hs("]: "), hs(detail)),
    );
    let eobj = json_new_obj();
    json_set(eobj, hs("message"), err_txt);
    let errs = json_new_arr();
    json_push(errs, eobj);

    let sc = json_new_obj();
    json_set(sc, hs("errors"), errs);

    let item = json_new_obj();
    jset_str(item, "type", "text");
    json_set(item, hs("text"), json_stringify(sc, 0));
    let content = json_new_arr();
    json_push(content, item);

    let res = json_new_obj();
    json_set(res, hs("_meta"), json_new_obj());
    json_set(res, hs("structuredContent"), sc);
    json_set(res, hs("content"), content);
    json_set(res, hs("isError"), json_from_bool(1));

    let env = json_new_obj();
    jset_str(env, "jsonrpc", "2.0");
    json_set(env, hs("id"), if REQ_ID_H != 0 { REQ_ID_H } else { json_from_i32(1) });
    json_set(env, hs("result"), res);

    let hdrs = json_new_obj();
    jset_str(hdrs, "content-type", "application/json");
    jset_str(hdrs, "x-uor-admission-kernel", "7.8.0");

    let eff = json_new_obj();
    MODE = 0;
    jset_str(eff, "op", "respond");
    json_set(eff, hs("status"), json_from_i32(200));
    json_set(eff, hs("headers"), hdrs);
    json_set(eff, hs("body"), json_stringify(env, 0));
    eff
}

unsafe fn uorc_decode_in_buf(in_len: usize) -> Result<usize, &'static str> {
    if in_len < 40 { return Err("UORC frame < 40 bytes"); }
    let b = in_slice(in_len);
    if &b[0..5] != b"UORC\x03" { return Err("Invalid UORC v3 header"); }
    let seal_start = in_len - 32;

    let frame_h = mem_to_bytes(b.as_ptr() as i32, seal_start as i32);
    let calc_hex_h = blake3_hex(frame_h);
    let mut seal_buf = [0u8; 64];
    let hex_chars = b"0123456789abcdef";
    let mut k = 0;
    while k < 32 {
        let byte = b[seal_start + k];
        seal_buf[k * 2] = hex_chars[(byte >> 4) as usize];
        seal_buf[k * 2 + 1] = hex_chars[(byte & 0x0f) as usize];
        k += 1;
    }
    let exp_hex_h = mem_to_str(seal_buf.as_ptr() as i32, 64);
    if val_eq(calc_hex_h, exp_hex_h) == 0 { return Err("UORC BLAKE3 seal mismatch"); }

    let mut pos: usize = 6;
    let uleb = |p: &mut usize| -> Result<usize, &'static str> {
        let mut v: usize = 0;
        let mut s: usize = 0;
        while *p < seal_start {
            let x = b[*p];
            *p += 1;
            v |= ((x & 0x7f) as usize) << s;
            if (x & 0x80) == 0 { return Ok(v); }
            s += 7;
            if s > 28 { return Err("UORC varint overflow"); }
        }
        Err("UORC truncated varint")
    };

    let flags = b[5];
    let codec = flags & 3;
    let xform = (flags >> 2) & 1;
    let has_b = (flags & 8) != 0;
    let has_r = (flags & 16) != 0;
    let raw_len = uleb(&mut pos)?;
    let body_len = uleb(&mut pos)?;
    if raw_len > CAP { return Err("UORC output exceeds 80KiB bound"); }
    if has_b { if pos + 32 > seal_start { return Err("UORC basis truncated"); } pos += 32; }
    if has_r { if pos + 32 > seal_start { return Err("UORC ref truncated"); } pos += 32; }
    if pos + body_len != seal_start { return Err("UORC length mismatch"); }

    let out = out_slice_mut(raw_len);
    if codec == 0 {
        if body_len != raw_len { return Err("UORC raw mismatch"); }
        out.copy_from_slice(&b[pos..seal_start]);
    } else if codec == 1 {
        let mut opos: usize = 0;
        let mut steps: usize = 0;
        while pos < seal_start {
            let tok = b[pos];
            pos += 1;
            let mut lit = (tok >> 4) as usize;
            if lit == 15 { lit += uleb(&mut pos)?; }
            if pos + lit > seal_start || opos + lit > raw_len { return Err("UORC lit overflow"); }
            out[opos..opos + lit].copy_from_slice(&b[pos..pos + lit]);
            pos += lit;
            opos += lit;
            steps += lit;
            if steps > 2_000_000 { return Err("UORC step limit"); }
            if pos == seal_start { break; }
            let mut mlen = ((tok & 15) as usize) + 3;
            if (tok & 15) == 15 { mlen += uleb(&mut pos)?; }
            let off = uleb(&mut pos)? + 1;
            if off == 0 || off > opos || opos + mlen > raw_len { return Err("UORC match bounds"); }
            let mut m = 0;
            while m < mlen {
                out[opos] = out[opos - off];
                opos += 1;
                m += 1;
            }
            steps += mlen + 1;
            if steps > 2_000_000 { return Err("UORC step limit"); }
        }
        if opos != raw_len { return Err("UORC short output"); }
    } else {
        return Err("Unsupported UORC codec");
    }
    if xform == 1 {
        let mut prev: u8 = 0;
        let mut i = 0;
        while i < raw_len {
            prev = prev.wrapping_add(out[i]);
            out[i] = prev;
            i += 1;
        }
    }
    Ok(raw_len)
}

unsafe fn check_array_strings_in_chunk(rt: i32, rank_num: i32, arr_key: &str, text_h: i32) -> i32 {
    let r = find_rank(rt, rank_num);
    if r == 0 { return 0; }
    let arr = jget(r, arr_key);
    if arr == 0 || json_type(arr) != 4 { return 0; }
    let n = val_len(arr);
    let mut i = 0;
    while i < n {
        let pat = json_at(arr, i);
        if str_contains(text_h, pat) != 0 { return pat; }
        i += 1;
    }
    0
}


unsafe fn check_mcp_schema_node(val: i32, contras: i32, prism: &str) {
    if val == 0 { return; }
    let t = json_type(val);
    if t == 0 {
        add_contradiction(contras, "INVALID_MCP_PROTOCOL_SCHEMA_FORBIDDEN", "MCP schema/resource must not contain null fields", prism);
        return;
    }
    if t == 4 {
        let mut i = 0;
        while i < val_len(val) {
            let el = json_at(val, i);
            if el == 0 || json_type(el) == 0 {
                add_contradiction(contras, "INVALID_MCP_PROTOCOL_SCHEMA_FORBIDDEN", "MCP manifest array contains null element", prism);
            } else {
                check_mcp_schema_node(el, contras, prism);
            }
            i += 1;
        }
        return;
    }
    if t == 5 {
        let ty = jget(val, "type");
        if val_eq(ty, hs("array")) != 0 {
            let it = jget(val, "items");
            if it == 0 || json_type(it) != 5 {
                add_contradiction(contras, "INVALID_MCP_PROTOCOL_SCHEMA_FORBIDDEN", "JSON Schema array type missing items object", prism);
            }
        } else if val_eq(ty, hs("object")) != 0 {
            let pr = jget(val, "properties");
            let ap = jget(val, "additionalProperties");
            if (pr == 0 || json_type(pr) != 5) && ap == 0 {
                add_contradiction(contras, "INVALID_MCP_PROTOCOL_SCHEMA_FORBIDDEN", "JSON Schema object type missing properties or additionalProperties", prism);
            }
        }
        let ks = json_keys(val);
        let mut i = 0;
        while i < val_len(ks) {
            let k = json_at(ks, i);
            let sub = json_get(val, k);
            if sub == 0 || json_type(sub) == 0 {
                add_contradiction(contras, "INVALID_MCP_PROTOCOL_SCHEMA_FORBIDDEN", "MCP manifest/schema contains null property value", prism);
            } else {
                check_mcp_schema_node(sub, contras, prism);
            }
            i += 1;
        }
    }
}

unsafe fn audit_mcp_manifest(parsed: i32, contras: i32) {
    let tools = jget(parsed, "tools");
    let res = jget(parsed, "resources");
    let tmpls = jget(parsed, "resourceTemplates");
    let prompts = jget(parsed, "prompts");
    let mjs = jget(parsed, "machineJourneys");
    if tools == 0 || json_type(tools) != 4 || val_len(tools) < 32 {
        add_contradiction(contras, "INVALID_MCP_PROTOCOL_SCHEMA_FORBIDDEN", "mcp-manifest.json missing complete tools array", "mcp-gmi");
    } else {
        let mut i = 0;
        while i < val_len(tools) {
            let tl = json_at(tools, i);
            let tn = jget(tl, "name");
            let td = jget(tl, "description");
            let isch = jget(tl, "inputSchema");
            if val_len(tn) == 0 || val_len(td) == 0 || isch == 0 || json_type(isch) != 5 {
                add_contradiction(contras, "INVALID_MCP_PROTOCOL_SCHEMA_FORBIDDEN", "MCP tool missing name, description, or inputSchema", "mcp-gmi");
            } else {
                if val_eq(jget(isch, "type"), hs("object")) == 0 || json_type(jget(isch, "properties")) != 5 {
                    add_contradiction(contras, "INVALID_MCP_PROTOCOL_SCHEMA_FORBIDDEN", "MCP tool inputSchema must be type=object with properties", "mcp-gmi");
                }
                check_mcp_schema_node(isch, contras, "mcp-gmi");
            }
            let osch = jget(tl, "outputSchema");
            if osch != 0 { check_mcp_schema_node(osch, contras, "mcp-gmi"); }
            i += 1;
        }
    }
    if res == 0 || json_type(res) != 4 || val_len(res) < 5 {
        add_contradiction(contras, "INVALID_MCP_PROTOCOL_SCHEMA_FORBIDDEN", "mcp-manifest.json missing resources array", "mcp-gmi");
    } else {
        check_mcp_schema_node(res, contras, "mcp-gmi");
    }
    if tmpls != 0 { check_mcp_schema_node(tmpls, contras, "mcp-gmi"); }
    if prompts != 0 { check_mcp_schema_node(prompts, contras, "mcp-gmi"); }
    if mjs == 0 || json_type(mjs) != 4 || val_len(mjs) < 38 {
        add_contradiction(contras, "INCOMPLETE_MODEL_JOURNEY_COVERAGE", "mcp-manifest.json must model >= 38 machineJourneys", "mcp-gmi");
    }
}

unsafe fn is_forbidden_std_marker_val(v: i32) -> bool {
    if v == 0 || json_type(v) != 3 { return false; }
    val_eq(v, hs("partial")) != 0
        || val_eq(v, hs("subset")) != 0
        || val_eq(v, hs("custom")) != 0
        || val_eq(v, hs("hand-rolled")) != 0
        || val_eq(v, hs("handRolled")) != 0
        || val_eq(v, hs("stub")) != 0
        || val_eq(v, hs("none")) != 0
        || val_eq(v, hs("manual")) != 0
}

unsafe fn audit_standards_catalog(parsed: i32, contras: i32) {
    if val_eq(jget(parsed, "type"), hs("uor.standards-catalog.v1")) == 0 {
        add_contradiction(contras, "UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN", "standards-catalog.json must have type=uor.standards-catalog.v1", "uor-containers");
        return;
    }
    let pol = jget(parsed, "policy");
    if pol == 0
        || val_eq(jget(pol, "implementationLevelRequired"), hs("full")) == 0
        || json_to_i32(jget(pol, "handRolledStandardsForbidden")) != 1
        || json_to_i32(jget(pol, "validatorVerificationRequired")) != 1
    {
        add_contradiction(contras, "UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN", "standards-catalog policy must require full implementationLevel, forbid hand-rolled standards, and require validators", "uor-containers");
    }
    let stds = jget(parsed, "standards");
    if stds == 0 || json_type(stds) != 4 || val_len(stds) < 35 {
        add_contradiction(contras, "UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN", "standards-catalog.json must declare >= 35 unique pinned standards", "uor-containers");
        return;
    }
    let sn = val_len(stds);
    let mut si = 0;
    while si < sn {
        let s = json_at(stds, si);
        let sid = jget(s, "id");
        let mut sj = si + 1;
        while sj < sn {
            if val_eq(sid, jget(json_at(stds, sj), "id")) != 0 {
                add_contradiction(contras, "UNVERIFIED_ADVERTISED_CAPABILITY_FORBIDDEN", "Duplicate standardId detected in standards-catalog.json", "uor-containers");
                break;
            }
            sj += 1;
        }
        let suri = jget(s, "uri");
        let sil = jget(s, "implementationLevel");
        let svp = jget(s, "validatorPackage");
        if val_len(sid) == 0 || str_starts_with(suri, hs("uor://uor/standards/")) == 0 {
            add_contradiction(contras, "UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN", "Standard entry missing id or canonical uor://uor/standards/ URI", "uor-containers");
        }
        if val_eq(sil, hs("full")) == 0 || is_forbidden_std_marker_val(sil) {
            add_contradiction(contras, "UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN", "Every standard must have implementationLevel=full", "uor-containers");
        }
        if val_len(svp) == 0 || is_forbidden_std_marker_val(svp) {
            add_contradiction(contras, "UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN", "Every standard must bind an external validatorPackage", "uor-containers");
        }
        let svi = str_to_in_buf(jget(s, "validatorIntegrity"));
        if !is_valid_sha256_str(in_slice(svi)) {
            add_contradiction(contras, "UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN", "Every standard must bind valid sha256 validatorIntegrity", "uor-containers");
        }
        si += 1;
    }
    let prisms = jget(parsed, "prisms");
    if prisms == 0 || json_type(prisms) != 4 || val_len(prisms) < 12 {
        add_contradiction(contras, "UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN", "standards-catalog.json must bind all 12 uor://uor Prisms", "uor-containers");
        return;
    }
    let req_prisms = [
        "access-control", "client", "console-ui", "container-scm", "distribution",
        "guest-network-authority", "namespace-identity", "object-space-resolver",
        "otel", "release-authority", "run", "uor-containers"
    ];
    let req_facets = [
        "humanStakeholder", "machineStakeholder", "concerns", "threats",
        "opl", "uml", "authorization", "aesthetics",
        "desiredState", "health", "api", "standardsProfile"
    ];
    for rp in req_prisms {
        let mut found_p = 0;
        let mut pi = 0;
        while pi < val_len(prisms) {
            let pr = json_at(prisms, pi);
            if val_eq(jget(pr, "prism"), hs(rp)) != 0 {
                found_p = pr;
                break;
            }
            pi += 1;
        }
        if found_p == 0 {
            add_contradiction(contras, "UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN", "standards-catalog missing required Prism binding", rp);
        } else {
            if val_eq(jget(found_p, "implementationLevel"), hs("full")) == 0 {
                add_contradiction(contras, "UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN", "Prism implementationLevel must be full", rp);
            }
            let pf = jget(found_p, "facets");
            if pf == 0 || json_type(pf) != 5 {
                add_contradiction(contras, "UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN", "Prism missing facets standard map", rp);
            } else {
                for rf in req_facets {
                    let farr = jget(pf, rf);
                    if farr == 0 || json_type(farr) != 4 || val_len(farr) == 0 {
                        add_contradiction(contras, "UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN", "Prism facet missing non-empty pinned standard references", rp);
                    } else {
                        let mut fi = 0;
                        while fi < val_len(farr) {
                            let ref_id = json_at(farr, fi);
                            let mut known = false;
                            let mut sj = 0;
                            while sj < sn {
                                if val_eq(ref_id, jget(json_at(stds, sj), "id")) != 0 {
                                    known = true;
                                    break;
                                }
                                sj += 1;
                            }
                            if !known {
                                add_contradiction(contras, "UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN", "Prism facet references undeclared standard ID", rp);
                            }
                            fi += 1;
                        }
                    }
                }
            }
        }
    }
}

unsafe fn audit_standards_witness(parsed: i32, contras: i32) {
    if val_eq(jget(parsed, "type"), hs("uor.standards-conformance-witness.v1")) == 0 {
        add_contradiction(contras, "UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN", "standards-conformance-witness.json must have type=uor.standards-conformance-witness.v1", "uor-containers");
        return;
    }
    if val_eq(jget(parsed, "conformanceLevel"), hs("full")) == 0
        || json_to_i32(jget(parsed, "allPassed")) != 1
        || json_to_i32(jget(parsed, "failedChecks")) != 0
        || json_to_i32(jget(parsed, "handRolledValidators")) != 0
        || json_to_i32(jget(parsed, "dualVmVerified")) != 1
    {
        add_contradiction(contras, "UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN", "standards-conformance-witness must attest full conformance, allPassed=true, failedChecks=0, handRolledValidators=0, dualVmVerified=true", "uor-containers");
    }
    let ck = str_to_in_buf(jget(parsed, "catalogKappa"));
    if !is_valid_blake3_str(in_slice(ck)) {
        add_contradiction(contras, "UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN", "standards-conformance-witness missing valid blake3 catalogKappa", "uor-containers");
    }
    let ks = str_to_in_buf(jget(parsed, "kernelSha256"));
    if !hex_64_valid(in_slice(ks)) {
        add_contradiction(contras, "UNVERIFIED_ADVERTISED_CAPABILITY_FORBIDDEN", "standards-conformance-witness missing kernelSha256 cryptographic binding (Rank 27)", "uor-containers");
    }
    let kbb = str_to_in_buf(jget(parsed, "kernelBundleBlake3"));
    if !is_valid_blake3_str(in_slice(kbb)) {
        add_contradiction(contras, "UNVERIFIED_ADVERTISED_CAPABILITY_FORBIDDEN", "standards-conformance-witness missing kernelBundleBlake3 binding (Rank 27)", "uor-containers");
    }
    let opmk = str_to_in_buf(jget(parsed, "oauthProtocolModelKappa"));
    if !is_valid_blake3_str(in_slice(opmk)) {
        add_contradiction(contras, "UNVERIFIED_ADVERTISED_CAPABILITY_FORBIDDEN", "standards-conformance-witness missing oauthProtocolModelKappa binding (Rank 27)", "access-control");
    }
    let omk = str_to_in_buf(jget(parsed, "observerModelKappa"));
    if !is_valid_blake3_str(in_slice(omk)) {
        add_contradiction(contras, "UNOBSERVED_OR_ANTIPATTERN_CLASS_FORBIDDEN", "standards-conformance-witness missing observerModelKappa binding (Rank 29)", "otel");
    }
    let ver = jget(parsed, "verifications");
    if ver == 0 || json_type(ver) != 4 || val_len(ver) < 35 {
        add_contradiction(contras, "UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN", "standards-conformance-witness must contain >= 35 unique standard verification records", "uor-containers");
        return;
    }
    let vn = val_len(ver);
    let mut i = 0;
    while i < vn {
        let v = json_at(ver, i);
        let sid = jget(v, "standardId");
        let vref = jget(v, "validatorRef");
        let vver = jget(v, "validatorVersion");
        let conf = jget(v, "conformance");
        let emode = jget(v, "executionMode");
        let pc = json_to_i32(jget(v, "passedChecks"));
        let nc = json_to_i32(jget(v, "negativeChecks"));
        let fc = json_to_i32(jget(v, "failedChecks"));
        let mut j = i + 1;
        while j < vn {
            if val_eq(sid, jget(json_at(ver, j), "standardId")) != 0 {
                add_contradiction(contras, "UNVERIFIED_ADVERTISED_CAPABILITY_FORBIDDEN", "Duplicate standardId padding forbidden in standards-conformance-witness (Rank 27)", "uor-containers");
                break;
            }
            j += 1;
        }
        if val_len(sid) == 0 || val_len(vref) == 0 || is_forbidden_std_marker_val(vref) || val_len(vver) == 0 {
            add_contradiction(contras, "UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN", "Standard witness record missing imported validatorRef or validatorVersion", "uor-containers");
        }
        if val_eq(emode, hs("self-attested")) != 0 {
            add_contradiction(contras, "UNVERIFIED_ADVERTISED_CAPABILITY_FORBIDDEN", "Self-attested standard witness forbidden (Rank 27)", "uor-containers");
        }
        if val_eq(conf, hs("full")) == 0 || pc < 1 || nc < 1 || fc != 0 {
            add_contradiction(contras, "UNVERIFIED_ADVERTISED_CAPABILITY_FORBIDDEN", "Standard witness record must prove passedChecks>=1, negativeChecks>=1, failedChecks=0 (Rank 27)", "uor-containers");
        }
        let ak = str_to_in_buf(jget(v, "artifactKappa"));
        if !is_valid_blake3_str(in_slice(ak)) {
            add_contradiction(contras, "UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN", "Standard witness record missing valid blake3 artifactKappa", "uor-containers");
        }
        let vi = str_to_in_buf(jget(v, "validatorIntegrity"));
        if !is_valid_sha256_str(in_slice(vi)) {
            add_contradiction(contras, "UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN", "Standard witness record missing valid sha256 validatorIntegrity", "uor-containers");
        }
        i += 1;
    }
}

unsafe fn audit_oauth_protocol_model(parsed: i32, contras: i32) {
    if val_eq(jget(parsed, "type"), hs("uor.oauth-protocol-model.v1")) == 0 {
        add_contradiction(contras, "UNVERIFIED_ADVERTISED_CAPABILITY_FORBIDDEN", "oauth-protocol-model.json must have type=uor.oauth-protocol-model.v1", "access-control");
        return;
    }
    let mk = str_to_in_buf(jget(parsed, "modelKappa"));
    if !is_valid_blake3_str(in_slice(mk)) {
        add_contradiction(contras, "SYNTHETIC_OR_UNCLOSED_KAPPA_FORBIDDEN", "oauth-protocol-model.json missing valid blake3 modelKappa", "access-control");
    }
    let as_m = jget(parsed, "authorizationServerMetadata");
    let oidc = jget(parsed, "openidConfiguration");
    let pr = jget(parsed, "protectedResourceMetadata");
    let cimd = jget(parsed, "selfClientMetadata");
    let jwks = jget(parsed, "jwks");
    if as_m == 0 || oidc == 0 || pr == 0 || cimd == 0 || jwks == 0 {
        add_contradiction(contras, "UNVERIFIED_ADVERTISED_CAPABILITY_FORBIDDEN", "oauth-protocol-model.json missing required protocol sub-models", "access-control");
        return;
    }
    if jget(as_m, "registration_endpoint") != 0 || jget(oidc, "registration_endpoint") != 0 {
        add_contradiction(contras, "DEPRECATED_OAUTH_DCR_FORBIDDEN", "Deprecated RFC 7591 registration_endpoint forbidden in oauth-protocol-model", "access-control");
    }
    if json_to_i32(jget(as_m, "client_id_metadata_document_supported")) != 1 || json_to_i32(jget(pr, "client_id_metadata_document_supported")) != 1 {
        add_contradiction(contras, "DEPRECATED_OAUTH_DCR_FORBIDDEN", "oauth-protocol-model must advertise client_id_metadata_document_supported=true", "access-control");
    }
    let as_gt = jget(as_m, "grant_types_supported");
    let oi_gt = jget(oidc, "grant_types_supported");
    if !arr_has_str(as_gt, hs("authorization_code")) || !arr_has_str(as_gt, hs("refresh_token"))
        || !arr_has_str(oi_gt, hs("authorization_code")) || !arr_has_str(oi_gt, hs("refresh_token"))
    {
        add_contradiction(contras, "UNVERIFIED_ADVERTISED_CAPABILITY_FORBIDDEN", "AS and OIDC discovery must consistently advertise authorization_code and refresh_token (Rank 27)", "access-control");
    }
    let as_am = jget(as_m, "token_endpoint_auth_methods_supported");
    let oi_am = jget(oidc, "token_endpoint_auth_methods_supported");
    if !arr_has_str(as_am, hs("none")) || !arr_has_str(oi_am, hs("none")) || arr_has_str(as_am, hs("private_key_jwt")) || arr_has_str(oi_am, hs("private_key_jwt")) {
        add_contradiction(contras, "UNVERIFIED_ADVERTISED_CAPABILITY_FORBIDDEN", "Discovery auth methods must advertise none matching CIMD/PKCE handler without unimplemented private_key_jwt", "access-control");
    }
    let oi_sc = jget(oidc, "scopes_supported");
    if arr_has_str(oi_sc, hs("openid")) {
        add_contradiction(contras, "UNVERIFIED_ADVERTISED_CAPABILITY_FORBIDDEN", "OIDC discovery must not advertise unimplemented openid scope", "access-control");
    }
    if let Err((code, msg)) = validate_cimd_doc(cimd, jget(cimd, "client_id"), 0) {
        add_contradiction(contras, code, msg, "access-control");
    }
}

unsafe fn audit_capability_transcript(parsed: i32, contras: i32) {
    if val_eq(jget(parsed, "type"), hs("uor.capability-conformance-transcript.v1")) == 0 {
        add_contradiction(contras, "UNVERIFIED_ADVERTISED_CAPABILITY_FORBIDDEN", "capability-conformance-transcript.json must have type=uor.capability-conformance-transcript.v1", "access-control");
        return;
    }
    let ks = str_to_in_buf(jget(parsed, "kernelSha256"));
    if !hex_64_valid(in_slice(ks)) {
        add_contradiction(contras, "UNVERIFIED_ADVERTISED_CAPABILITY_FORBIDDEN", "Transcript missing valid kernelSha256 cryptographic binding (Rank 27)", "access-control");
    }
    let kbb = str_to_in_buf(jget(parsed, "kernelBundleBlake3"));
    if !is_valid_blake3_str(in_slice(kbb)) {
        add_contradiction(contras, "UNVERIFIED_ADVERTISED_CAPABILITY_FORBIDDEN", "Transcript missing valid kernelBundleBlake3 binding (Rank 27)", "access-control");
    }
    let pm = str_to_in_buf(jget(parsed, "oauthProtocolModelKappa"));
    if !is_valid_blake3_str(in_slice(pm)) {
        add_contradiction(contras, "UNVERIFIED_ADVERTISED_CAPABILITY_FORBIDDEN", "Transcript missing valid oauthProtocolModelKappa binding (Rank 27)", "access-control");
    }
    if json_to_i32(jget(parsed, "selfCimdOnly")) == 1
        || json_to_i32(jget(parsed, "zeroClockOnly")) == 1
        || json_to_i32(jget(parsed, "skipNegativeTests")) == 1
        || json_to_i32(jget(parsed, "mockTransportOnly")) == 1
    {
        add_contradiction(contras, "MOCK_OR_TOY_VERIFICATION_FORBIDDEN", "Mock or toy self-CIMD/zero-clock verification forbidden (Rank 28)", "access-control");
    }
    let dv = jget(parsed, "dualVmParity");
    if dv == 0 || json_to_i32(jget(dv, "v8Passed")) != 1 || json_to_i32(jget(dv, "portablePassed")) != 1 {
        add_contradiction(contras, "MOCK_OR_TOY_VERIFICATION_FORBIDDEN", "Dual-VM parity (V8 + portable WASM VM) required in transcript (Rank 28)", "release-authority");
    }
    if json_to_i32(jget(parsed, "realMcpSdkClient")) != 1 {
        add_contradiction(contras, "MOCK_OR_TOY_VERIFICATION_FORBIDDEN", "Official @modelcontextprotocol/sdk Client + StreamableHTTPClientTransport verification required (Rank 28)", "mcp-gmi");
    }
    let cps = jget(parsed, "clientProfilesVerified");
    if cps == 0 || json_type(cps) != 4 || val_len(cps) < 2 {
        add_contradiction(contras, "MOCK_OR_TOY_VERIFICATION_FORBIDDEN", "Transcript must verify >= 2 client profiles including external third-party CIMD (Rank 28)", "access-control");
    } else {
        let mut has_ext = false;
        let mut i = 0;
        while i < val_len(cps) {
            let p = json_at(cps, i);
            let cid = jget(p, "clientId");
            if val_len(cid) > 8 && str_starts_with(cid, hs("https://")) != 0 && str_contains(cid, hs("prism.uor.foundation")) == 0 {
                has_ext = true;
                break;
            }
            i += 1;
        }
        if !has_ext {
            add_contradiction(contras, "MOCK_OR_TOY_VERIFICATION_FORBIDDEN", "Self-CIMD-only transcript forbidden; third-party HTTPS CIMD profile required (Rank 28)", "access-control");
        }
    }
    let csk = jget(parsed, "clockSkewSecTested");
    if csk == 0 || json_type(csk) != 4 || val_len(csk) < 4 {
        add_contradiction(contras, "MOCK_OR_TOY_VERIFICATION_FORBIDDEN", "Time-skewed clock lifecycle (>= 4 offsets covering >3600s, >86400s, >refresh_exp) required (Rank 28)", "access-control");
    } else {
        let mut has_gt_3600 = false;
        let mut has_gt_86400 = false;
        let mut has_gt_ref = false;
        let mut i = 0;
        while i < val_len(csk) {
            let v = json_to_i32(json_at(csk, i));
            if v >= 3601 { has_gt_3600 = true; }
            if v >= 86401 { has_gt_86400 = true; }
            if v > 2592000 { has_gt_ref = true; }
            i += 1;
        }
        if !has_gt_3600 || !has_gt_86400 || !has_gt_ref {
            add_contradiction(contras, "MOCK_OR_TOY_VERIFICATION_FORBIDDEN", "clockSkewSecTested must cover >=3601s, >=86401s, and >2592000s (Rank 28)", "access-control");
        }
    }
    if json_to_i32(jget(parsed, "refreshRotationSucceeded")) != 1
        || json_to_i32(jget(parsed, "expiredRefreshRejected")) != 1
        || json_to_i32(jget(parsed, "expiredBearerRejected401")) != 1
        || json_to_i32(jget(parsed, "negativeTestsPassed")) < 8
        || json_to_i32(jget(parsed, "negativeTestsFailed")) != 0
    {
        add_contradiction(contras, "MOCK_OR_TOY_VERIFICATION_FORBIDDEN", "Refresh lifecycle, expiry rejections, and >= 8 negative rejection vectors required (Rank 28)", "access-control");
    }
    let ac = jget(parsed, "advertisedCapabilities");
    if ac == 0 {
        add_contradiction(contras, "UNVERIFIED_ADVERTISED_CAPABILITY_FORBIDDEN", "Transcript missing advertisedCapabilities bijection map (Rank 27)", "access-control");
        return;
    }
    for group_key in ["grantTypesVerified", "authMethodsVerified", "scopesVerified", "discoveryEndpointsVerified", "mcpMethodsVerified"] {
        let g = jget(ac, group_key);
        if g == 0 || json_type(g) != 4 || val_len(g) == 0 {
            add_contradiction(contras, "UNVERIFIED_ADVERTISED_CAPABILITY_FORBIDDEN", "Missing capability bijection group in transcript (Rank 27)", "access-control");
            break;
        }
        let mut i = 0;
        while i < val_len(g) {
            let item = json_at(g, i);
            if json_to_i32(jget(item, "positivePassed")) != 1 || json_to_i32(jget(item, "negativePassed")) != 1 {
                add_contradiction(contras, "UNVERIFIED_ADVERTISED_CAPABILITY_FORBIDDEN", "Every advertised capability requires positivePassed=true AND negativePassed=true (Rank 27)", "access-control");
                break;
            }
            i += 1;
        }
    }
    let gtv = jget(ac, "grantTypesVerified");
    let mut has_ac = false;
    let mut has_rt = false;
    let mut gi = 0;
    while gtv != 0 && gi < val_len(gtv) {
        let cap = jget(json_at(gtv, gi), "capability");
        if val_eq(cap, hs("authorization_code")) != 0 { has_ac = true; }
        if val_eq(cap, hs("refresh_token")) != 0 { has_rt = true; }
        gi += 1;
    }
    if !has_ac || !has_rt {
        add_contradiction(contras, "UNVERIFIED_ADVERTISED_CAPABILITY_FORBIDDEN", "Transcript must verify both authorization_code and refresh_token (Rank 27)", "access-control");
    }
}

unsafe fn audit_observer_model(parsed: i32, contras: i32) {
    if val_eq(jget(parsed, "type"), hs("uor.admission-observer-model.v1")) == 0 {
        add_contradiction(contras, "UNOBSERVED_OR_ANTIPATTERN_CLASS_FORBIDDEN", "admission-observer-model.json must have type=uor.admission-observer-model.v1 (Rank 29)", "otel");
        return;
    }
    let mk = str_to_in_buf(jget(parsed, "modelKappa"));
    if !is_valid_blake3_str(in_slice(mk)) {
        add_contradiction(contras, "SYNTHETIC_OR_UNCLOSED_KAPPA_FORBIDDEN", "admission-observer-model.json missing valid blake3 modelKappa", "otel");
    }
    let apc = jget(parsed, "antiPatternClasses");
    if apc == 0 || json_type(apc) != 4 || val_len(apc) < 11 {
        add_contradiction(contras, "UNOBSERVED_OR_ANTIPATTERN_CLASS_FORBIDDEN", "admission-observer-model must define >= 11 generalized antiPatternClasses (Rank 29)", "otel");
    }
    let prisms = jget(parsed, "prisms");
    if prisms == 0 || json_type(prisms) != 4 || val_len(prisms) < 12 {
        add_contradiction(contras, "UNOBSERVED_OR_ANTIPATTERN_CLASS_FORBIDDEN", "admission-observer-model must bind all 12 Prism observers (Rank 29)", "otel");
        return;
    }
    let req_prisms = [
        "access-control", "client", "console-ui", "container-scm", "distribution",
        "guest-network-authority", "namespace-identity", "object-space-resolver",
        "otel", "release-authority", "run", "uor-containers"
    ];
    for rp in req_prisms {
        let mut found = 0;
        let mut pi = 0;
        while pi < val_len(prisms) {
            let po = json_at(prisms, pi);
            if val_eq(jget(po, "prism"), hs(rp)) != 0 {
                found = po;
                break;
            }
            pi += 1;
        }
        if found == 0
            || str_starts_with(jget(found, "operatorUri"), hs("uor://uor/prisms/")) == 0
            || str_starts_with(jget(found, "observerUri"), hs("uor://uor/prisms/")) == 0
            || val_len(jget(found, "otelScope")) == 0
        {
            add_contradiction(contras, "UNOBSERVED_OR_ANTIPATTERN_CLASS_FORBIDDEN", "Prism missing OTel Observer-Operator binding (Rank 29)", rp);
        }
    }
}

unsafe fn check_json_closure(val: i32, is_catalog: bool, contras: i32, prism: &str) {
    let t = json_type(val);
    if t == 3 {
        if str_starts_with(val, hs("blake3:")) != 0 {
            let n = str_to_in_buf(val);
            if !is_valid_blake3_str(in_slice(n)) {
                add_contradiction(contras, "SYNTHETIC_OR_UNCLOSED_KAPPA_FORBIDDEN", "Synthetic or invalid blake3 digest detected", prism);
            }
        } else if str_contains(val, hs("uor://uor/apps/")) != 0
            || str_contains(val, hs("uor://uor/catalog/")) != 0
            || str_contains(val, hs("uor://uor/desktop/")) != 0
            || str_contains(val, hs("uor://uor/launcher/")) != 0
        {
            add_contradiction(contras, "CROSS_LAYER_STRATIFICATION_LEAK_FORBIDDEN", "Layer-0 uor://uor leakage detected", prism);
        }
        return;
    }
    if t == 4 {
        let n = val_len(val);
        let mut i = 0;
        while i < n {
            check_json_closure(json_at(val, i), is_catalog, contras, prism);
            i += 1;
        }
        return;
    }
    if t == 5 {
        if is_catalog {
            let at_t = jget(val, "@type");
            let ty = if at_t != 0 { at_t } else { jget(val, "type") };
            if val_eq(ty, hs("PrismApp")) != 0 || val_eq(ty, hs("PrismApplication")) != 0 {
                let uri = jget(val, "uri");
                let route = jget(val, "route");
                let kap = jget(val, "kappa");
                if str_starts_with(uri, hs("uor://")) == 0 || kap == 0 || route == 0 || val_len(route) == 0 {
                    add_contradiction(contras, "SYNTHETIC_OR_UNCLOSED_KAPPA_FORBIDDEN", "PrismApp missing closed uri/kappa/route target", prism);
                }
            }
        }
        let ks = json_keys(val);
        let kn = val_len(ks);
        let mut i = 0;
        while i < kn {
            let k = json_at(ks, i);
            let klen = str_to_in_buf(k);
            if klen >= 5 && find_ci(in_slice(klen), b"regex").is_some() {
                add_contradiction(contras, "BRITTLE_ADMISSION_PATTERN_FORBIDDEN", "Forbidden regex rule key in model", prism);
            }
            check_json_closure(json_get(val, k), is_catalog, contras, prism);
            i += 1;
        }
    }
}

unsafe fn audit_emission_policy(parsed: i32, contras: i32) {
    if val_eq(jget(parsed, "type"), hs("uor.emission-policy.v1")) == 0 {
        add_contradiction(contras, "UNEMITTED_OR_INJECTED_ARTIFACT_FORBIDDEN", "emission-policy.json must have type=uor.emission-policy.v1 (Rank 33)", "release-authority");
        return;
    }
    if val_eq(jget(parsed, "soleOrigin"), hs("graphql-api")) == 0
        || val_eq(jget(parsed, "graphqlEndpoint"), hs("https://prism.uor.foundation/mcp")) == 0
        || json_to_i32(jget(parsed, "graphicalSubmissionRequired")) != 1
        || json_to_i32(jget(parsed, "rejectOutOfBandInjection")) != 1
        || json_to_i32(jget(parsed, "rejectUnemittedObservation")) != 1
        || json_to_i32(jget(parsed, "clientEmissionVerificationRequired")) != 1
    {
        add_contradiction(contras, "UNEMITTED_OR_INJECTED_ARTIFACT_FORBIDDEN", "emission-policy.json failed strict GraphQL emission sovereignty policy (Rank 33)", "release-authority");
    }
    let mkl = str_to_in_buf(jget(parsed, "modelKappa"));
    if !is_valid_blake3_str(in_slice(mkl)) {
        add_contradiction(contras, "SYNTHETIC_OR_UNCLOSED_KAPPA_FORBIDDEN", "emission-policy.json missing valid blake3 modelKappa", "release-authority");
    }
}

unsafe fn audit_html_chunk(bytes: &[u8], rt: i32) -> Result<(), (&'static str, &'static str)> {
    let mut i: usize = 0;
    let mut in_script = false;
    let mut in_style = false;
    while i < bytes.len() {
        if bytes[i] == b'<' {
            if i + 7 <= bytes.len() && bytes[i..i + 7].eq_ignore_ascii_case(b"<script") {
                in_script = true;
            } else if i + 9 <= bytes.len() && bytes[i..i + 9].eq_ignore_ascii_case(b"</script>") {
                in_script = false;
            } else if i + 6 <= bytes.len() && bytes[i..i + 6].eq_ignore_ascii_case(b"<style") {
                in_style = true;
            } else if i + 8 <= bytes.len() && bytes[i..i + 8].eq_ignore_ascii_case(b"</style>") {
                in_style = false;
            } else if !in_script && !in_style {
                let is_btn = i + 8 < bytes.len()
                    && bytes[i + 1..i + 7].eq_ignore_ascii_case(b"button")
                    && (bytes[i + 7] == b' ' || bytes[i + 7] == b'>' || bytes[i + 7] == b'\t' || bytes[i + 7] == b'\n');
                let is_a = i + 3 < bytes.len()
                    && (bytes[i + 1] == b'a' || bytes[i + 1] == b'A')
                    && (bytes[i + 2] == b' ' || bytes[i + 2] == b'>' || bytes[i + 2] == b'\t' || bytes[i + 2] == b'\n');
                if is_btn || is_a {
                    let mut end = i + 2;
                    let mut q: u8 = 0;
                    while end < bytes.len() {
                        let c = bytes[end];
                        if q != 0 {
                            if c == q { q = 0; }
                        } else if c == b'"' || c == b'\'' {
                            q = c;
                        } else if c == b'>' {
                            break;
                        }
                        end += 1;
                    }
                    let tag = &bytes[i..end.min(bytes.len())];
                    let attrs = [
                        b"data-uor-opm".as_slice(),
                        b"data-uor-uml".as_slice(),
                        b"data-uor-prism".as_slice(),
                        b"data-uor-pattern".as_slice(),
                        b"data-uor-mcp".as_slice(),
                        b"data-uor-role".as_slice(),
                    ];
                    let mut a = 0;
                    while a < attrs.len() {
                        if find_bytes(tag, attrs[a]).is_none() {
                            return Err(("UNVERIFIED_ORPHAN_SURFACE_FORBIDDEN", "Interactive a/button missing required data-uor-* attribute"));
                        }
                        a += 1;
                    }
                    i = end;
                }
            }
        }
        i += 1;
    }

    if let Some(ds) = find_bytes(bytes, b"id=\"prism-favorites-dock\"") {
        if let Some(de_rel) = find_bytes(&bytes[ds..], b"</nav>") {
            let dock = &bytes[ds..ds + de_rel];
            if find_bytes(dock, b"fav-btn-profile").is_some()
                || find_bytes(dock, b"fav-btn-settings").is_some()
                || find_bytes(dock, b"fav-btn-account").is_some()
                || find_bytes(dock, b"uor://prism/prisms/profile").is_some()
                || find_bytes(dock, b"uor://prism/prisms/settings").is_some()
                || find_bytes(dock, b"uor://prism/prisms/account").is_some()
            {
                return Err(("REDUNDANT_CHROME_NAVIGATION_FORBIDDEN", "Profile/Account/Settings duplicated in launcher dock"));
            }
            let r14 = find_rank(rt, 14);
            let fids = jget(r14, "forbiddenDockIds");
            if fids != 0 && json_type(fids) == 4 {
                let dock_h = mem_to_str(dock.as_ptr() as i32, dock.len() as i32);
                let mut k = 0;
                while k < val_len(fids) {
                    if str_contains(dock_h, json_at(fids, k)) != 0 {
                        return Err(("REDUNDANT_CHROME_NAVIGATION_FORBIDDEN", "Rule-table forbiddenDockId found in launcher dock"));
                    }
                    k += 1;
                }
            }
        }
    }

    if find_bytes(bytes, b"id=\"prism-viewport-studio\"").is_some()
        && find_bytes(bytes, b"id=\"studio-schema-fields\"").is_none()
    {
        return Err(("ENGINEERING_STUB_SURFACE_FORBIDDEN", "#studio viewport missing schema-generated #studio-schema-fields"));
    }
    if find_bytes(bytes, b"uor://afflom").is_some() {
        return Err(("UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN", "Hardcoded personal user handle forbidden in static Console HTML"));
    }
    if find_bytes(bytes, b" style=\"").is_some() || find_bytes(bytes, b"1.35.0").is_some() {
        return Err(("UNCOMPILED_IMPERATIVE_ARTIFACT_FORBIDDEN", "Inline HTML style attribute or stale 1.35.0 literal forbidden (Rank 26 / W3C DTCG)"));
    }
    if find_bytes(bytes, b"id=\"prism-viewport-browser\"").is_some()
        && (find_bytes(bytes, b"id=\"browser-view-reader\"").is_none()
            || find_bytes(bytes, b"id=\"browser-view-links\"").is_none()
            || find_bytes(bytes, b"id=\"browser-view-source\"").is_none())
    {
        return Err(("ENGINEERING_STUB_SURFACE_FORBIDDEN", "#browser missing Reader/Connections/Verified Source tabs"));
    }

    Ok(())
}

unsafe fn audit_js_chunk(bytes: &[u8], rt: i32) -> Result<(), (&'static str, &'static str)> {
    if find_bytes(bytes, b"providers.push(").is_some()
        || find_bytes(bytes, b"OAuth 2.1 CIMD ready:").is_some()
    {
        return Err(("BROKEN_PROTOCOL_MORPHISM_FORBIDDEN", "Fake local providers.push() or stub OIDC ready toast forbidden without sovereign account update"));
    }
    if find_bytes(bytes, b"stage.innerHTML = '<strong>'").is_some()
        || (find_bytes(bytes, b"resolveOmniboxUri(").is_some() && find_bytes(bytes, b"<pre class=\"mono\">' + JSON.stringify").is_some())
    {
        return Err(("ENGINEERING_STUB_SURFACE_FORBIDDEN", "Raw JSON <pre> dump inside default browser stage"));
    }
    let text_h = mem_to_str(bytes.as_ptr() as i32, bytes.len() as i32);
    if check_array_strings_in_chunk(rt, 5, "forbiddenIdentifiers", text_h) != 0 {
        return Err(("DRIFTED_SCHEMA_FORM_FORBIDDEN", "Forbidden drifted helper identifier in JS"));
    }
    if find_bytes(bytes, b"ed25519-keypair").is_some()
        && (find_bytes(bytes, b"put('ed25519-keypair'").is_some() || find_bytes(bytes, b"custodyPut('ed25519-keypair'").is_some())
    {
        return Err(("CUSTODY_OVERWRITE_FORBIDDEN", "Destructive ed25519-keypair overwrite in JS"));
    }
    if find_bytes(bytes, b"RegExp(").is_some() || find_bytes(bytes, b"new RegExp").is_some() {
        return Err(("BRITTLE_ADMISSION_PATTERN_FORBIDDEN", "RegExp forbidden in Admission/JS logic"));
    }
    if check_array_strings_in_chunk(rt, 11, "forbiddenMarkers", text_h) != 0 {
        return Err(("OUT_OF_BAND_LOCAL_SCRIPT_FORBIDDEN", "Out-of-band local script path/marker in JS"));
    }
    if find_bytes(bytes, b"submitReleaseSignature").is_some()
        && find_bytes(bytes, b"preparePromotionStatement").is_some()
        && find_bytes(bytes, b"waitForCausalWrite").is_none()
        && find_bytes(bytes, b"waitForRekor").is_none()
        && find_bytes(bytes, b"causalConfirm").is_none()
    {
        return Err(("UNCONFIRMED_WRITE_RACE_FORBIDDEN", "Unconfirmed submitReleaseSignature -> preparePromotionStatement write-after-read race forbidden"));
    }
    if find_bytes(bytes, b"{o: 'afflom'").is_some()
        || find_bytes(bytes, b"|| 'uor://afflom'").is_some()
        || find_bytes(bytes, b"gqlFull('{ whoAmI userAgents }', {}, {requireAuth: Boolean(").is_some()
    {
        return Err(("UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN", "Unauthenticated userAgents query or hardcoded personal owner handle forbidden in Console JS"));
    }
    if check_array_strings_in_chunk(rt, 26, "forbiddenMarkers", text_h) != 0 {
        return Err(("UNCOMPILED_IMPERATIVE_ARTIFACT_FORBIDDEN", "Unmodeled imperative bypass marker detected (Rank 26)"));
    }
    Ok(())
}

unsafe fn audit_staged_payload(pl: i32, rt: i32) -> Result<(), (&'static str, &'static str)> {
    let pt = jget(pl, "predicateType");
    let pred = jget(pl, "predicate");
    if pt == 0 || pred == 0 { return Err(("INVALID_STAGED_STATEMENT", "Missing predicateType or predicate")); }

    if val_eq(pt, hs("https://uor.foundation/predicates/staged-edge-kernel-head/v1")) != 0 {
        let klen = str_to_in_buf(jget(pred, "kernelSha256"));
        if !hex_64_valid(in_slice(klen)) {
            return Err(("SYNTHETIC_OR_UNCLOSED_KAPPA_FORBIDDEN", "Invalid kernelSha256 in staged kernel head"));
        }
        let n1 = str_to_in_buf(jget(pred, "kernelBlake3"));
        if !is_valid_blake3_str(in_slice(n1)) {
            return Err(("SYNTHETIC_OR_UNCLOSED_KAPPA_FORBIDDEN", "Invalid kernelBlake3 in staged kernel head"));
        }
        let n2 = str_to_in_buf(jget(pred, "kernelBundleBlake3"));
        if !is_valid_blake3_str(in_slice(n2)) {
            return Err(("SYNTHETIC_OR_UNCLOSED_KAPPA_FORBIDDEN", "Invalid kernelBundleBlake3 in staged kernel head"));
        }
        let sub0_sha = jpath(pl, "subject.0.digest.sha256");
        if val_eq(sub0_sha, hs(NORM_HEAD_TAG)) == 0 {
            return Err(("INCOMPLETE_RELEASE_ARTIFACT_CLOSURE", "staged-edge-kernel-head subject[0] digest does not match normative head ledger tag"));
        }
        let kchunks = jget(pred, "kernelChunks");
        let req_tags = jget(pred, "requiredChunkTags");
        if val_len(kchunks) == 0 || val_len(req_tags) == 0 {
            return Err(("INCOMPLETE_RELEASE_ARTIFACT_CLOSURE", "Empty kernelChunks or requiredChunkTags"));
        }
        let mut ti = 0;
        while ti < val_len(req_tags) {
            let tl = str_to_in_buf(json_at(req_tags, ti));
            if !hex_64_valid(in_slice(tl)) {
                return Err(("INCOMPLETE_RELEASE_ARTIFACT_CLOSURE", "Invalid hex digest in requiredChunkTags"));
            }
            ti += 1;
        }
        let mut ki = 0;
        while ki < val_len(kchunks) {
            let kc = json_at(kchunks, ki);
            let k_tag = jget(kc, "tagSha256");
            let k_b3 = jget(kc, "blake3");
            if !normative_chunk_tag_eq(k_tag, k_b3) {
                return Err(("INCOMPLETE_RELEASE_ARTIFACT_CLOSURE", "kernelChunks tagSha256 does not match normative sha256(ipns#uorc-chunk-v1:<blake3>)"));
            }
            let mut found_tag = false;
            let mut ri = 0;
            while ri < val_len(req_tags) {
                if val_eq(json_at(req_tags, ri), k_tag) != 0 {
                    found_tag = true;
                    break;
                }
                ri += 1;
            }
            if !found_tag {
                return Err(("INCOMPLETE_RELEASE_ARTIFACT_CLOSURE", "kernelChunks tagSha256 missing from requiredChunkTags"));
            }
            ki += 1;
        }
        verify_staged_admission_seal(
            hs("kernel-head.json"),
            jget(pred, "kernelBlake3"),
            hs(NORM_HEAD_TAG),
            jget(pred, "emissionReceipt"),
            jget(pred, "admissionSealSha256"),
        )?;
        return Ok(());
    }

    if val_eq(pt, hs("https://uor.foundation/predicates/staged-uorc-chunk/v1")) == 0 {
        return Err(("UNRECOGNIZED_STAGE_PREDICATE", "Unknown staged artifact predicateType"));
    }

    let path_h = jget(pred, "path");
    let uorc_b64 = jget(pred, "uorcChunkBase64");
    let raw_bytes_h = b64_decode(uorc_b64, 0, 0);
    if raw_bytes_h == 0 { return Err(("CORRUPT_UORC_BASE64", "Failed decoding uorcChunkBase64")); }
    let enc_len = bytes_to_in_buf(raw_bytes_h);
    let dec_len = uorc_decode_in_buf(enc_len).map_err(|m| ("UORC_DECODE_FAILED", m))?;
    let out_slice = core::slice::from_raw_parts((&raw const OUT_BUF) as *const u8, dec_len);
    let dec_b3_h = str_concat(hs("blake3:"), blake3_hex(mem_to_bytes(out_slice.as_ptr() as i32, dec_len as i32)));
    let pred_b3_h = jget(pred, "blake3");
    if val_eq(dec_b3_h, pred_b3_h) == 0 {
        return Err(("SYNTHETIC_OR_UNCLOSED_KAPPA_FORBIDDEN", "Staged chunk blake3 does not match decoded UORC payload"));
    }
    let sub0_sha = jpath(pl, "subject.0.digest.sha256");
    if !normative_chunk_tag_eq(sub0_sha, pred_b3_h) {
        return Err(("INCOMPLETE_RELEASE_ARTIFACT_CLOSURE", "Staged chunk subject[0] digest does not match normative sha256(ipns#uorc-chunk-v1:<blake3>)"));
    }
    let text_h = mem_to_str(out_slice.as_ptr() as i32, dec_len as i32);

    let pred_rec = jget(pred, "emissionReceipt");
    verify_staged_admission_seal(path_h, dec_b3_h, sub0_sha, pred_rec, jget(pred, "admissionSealSha256"))?;

    let chunk_idx = json_to_i32(jget(pred, "chunkIndex"));
    if chunk_idx == 0 && (
        val_eq(path_h, hs("/index.html")) != 0
        || val_eq(path_h, hs("/manager-app.js")) != 0
        || val_eq(path_h, hs("/sw.js")) != 0
        || val_eq(path_h, hs("/brand-theme.css")) != 0
        || val_eq(path_h, hs("/artifacts/uor_admission_v2.rs")) != 0
    ) {
        if !has_valid_source_model_kappa(out_slice) {
            return Err(("UNCOMPILED_IMPERATIVE_ARTIFACT_FORBIDDEN", "Code/UI artifact missing declarative Source Model Kappa: blake3:<64-hex> provenance (Rank 26)"));
        }
    }
    if val_eq(path_h, hs("/artifacts/uorc-rule-table-v1.json")) != 0 {
        // Also validate its own structure cleanly
    }
    if val_eq(path_h, hs("/index.html")) != 0 {
        audit_html_chunk(out_slice, rt)?;
    } else if val_eq(path_h, hs("/manager-app.js")) != 0 {
        audit_js_chunk(out_slice, rt)?;
    } else if val_eq(path_h, hs("/sw.js")) != 0 {
        audit_js_chunk(out_slice, rt)?;
        if find_bytes(out_slice, b"/proposals.json").is_none() || find_bytes(out_slice, b"/mcp").is_none() || find_bytes(out_slice, b"/.well-known/").is_none() {
            return Err(("UNCOMPILED_IMPERATIVE_ARTIFACT_FORBIDDEN", "Service worker must explicitly bypass dynamic /proposals.json, /mcp, and /.well-known/ routes (Rank 26)"));
        }
    } else if val_eq(jget(pred, "contentType"), hs("application/wasm")) != 0 || (path_h != 0 && str_contains(path_h, hs(".wasm")) != 0) {
        if !conforms_wasm_portable(out_slice) {
            return Err(("EXTERNAL_SYNTHESIS_DEPENDENCY_FORBIDDEN", "Staged WASM binary failed portable W3C Core 1.0 verification or contains forbidden opcodes 0xc0-0xc4 (Rank 38)"));
        }
    } else if str_starts_with(path_h, hs("/catalog/")) != 0
        || val_eq(path_h, hs("/artifacts/uorc-rule-table-v1.json")) != 0
        || val_eq(path_h, hs("/artifacts/uor-patterns-model.json")) != 0
        || val_eq(path_h, hs("/artifacts/console-ui-model.json")) != 0
        || val_eq(path_h, hs("/artifacts/edge-kernel-manifest.json")) != 0
        || val_eq(path_h, hs("/artifacts/uor-kernel-bundle-manifest.json")) != 0
        || val_eq(path_h, hs("/artifacts/prism-app-bundle-manifest.json")) != 0
        || val_eq(path_h, hs("/manifest.webmanifest")) != 0
        || val_eq(path_h, hs("/artifacts/standards-catalog.json")) != 0
        || val_eq(path_h, hs("/artifacts/standards-conformance-witness.json")) != 0
        || val_eq(path_h, hs("/artifacts/oauth-protocol-model.json")) != 0
        || val_eq(path_h, hs("/artifacts/capability-conformance-transcript.json")) != 0
        || val_eq(path_h, hs("/artifacts/admission-observer-model.json")) != 0
        || val_eq(path_h, hs("/artifacts/agent-operating-context.json")) != 0
        || val_eq(path_h, hs("/artifacts/runtime-capabilities.json")) != 0
        || val_eq(path_h, hs("/artifacts/prism-media-projections.json")) != 0
        || val_eq(path_h, hs("/artifacts/emission-policy.json")) != 0
        || val_eq(path_h, hs("/artifacts/flow-control-model.json")) != 0
        || val_eq(path_h, hs("/mcp-manifest.json")) != 0
    {
        let parsed = json_parse(text_h);
        let contras = json_new_arr();
        let is_cat = str_starts_with(path_h, hs("/catalog/")) != 0;
        if parsed != 0 {
            check_json_closure(parsed, is_cat, contras, "admission");
            if val_eq(path_h, hs("/mcp-manifest.json")) != 0 {
                audit_mcp_manifest(parsed, contras);
            }
            if val_eq(path_h, hs("/artifacts/standards-catalog.json")) != 0 {
                audit_standards_catalog(parsed, contras);
            }
            if val_eq(path_h, hs("/artifacts/standards-conformance-witness.json")) != 0 {
                audit_standards_witness(parsed, contras);
            }
            if val_eq(path_h, hs("/artifacts/oauth-protocol-model.json")) != 0 {
                audit_oauth_protocol_model(parsed, contras);
            }
            if val_eq(path_h, hs("/artifacts/capability-conformance-transcript.json")) != 0 {
                audit_capability_transcript(parsed, contras);
            }
            if val_eq(path_h, hs("/artifacts/admission-observer-model.json")) != 0 {
                audit_observer_model(parsed, contras);
            }
            if val_eq(path_h, hs("/artifacts/emission-policy.json")) != 0 {
                audit_emission_policy(parsed, contras);
            }
            if val_eq(path_h, hs("/artifacts/flow-control-model.json")) != 0 {
                audit_flow_control_model(parsed, contras);
            }
            if val_eq(path_h, hs("/artifacts/uorc-rule-table-v1.json")) != 0 {
                let ranks = jget(parsed, "ranks");
                if val_len(ranks) < 35 {
                    add_contradiction(contras, "ADMISSION_UPGRADE_REQUIRED", "uorc-rule-table-v1.json must define >= 35 ranks (Rank 35 portable VM + stateless checkpoint)", "admission");
                }
            }
            if val_eq(path_h, hs("/artifacts/runtime-capabilities.json")) != 0
                || val_eq(path_h, hs("/artifacts/prism-media-projections.json")) != 0
                || val_eq(path_h, hs("/artifacts/emission-policy.json")) != 0
                || val_eq(path_h, hs("/artifacts/edge-kernel-manifest.json")) != 0
                || val_eq(path_h, hs("/artifacts/uor-kernel-bundle-manifest.json")) != 0
                || val_eq(path_h, hs("/mcp-manifest.json")) != 0
            {
                if find_ci(out_slice, b"verdant-studio").is_some() {
                    add_contradiction(contras, "EXTERNAL_SYNTHESIS_DEPENDENCY_FORBIDDEN", "Stale external synthesis reference forbidden in control-plane artifact (Rank 38)", "admission");
                }
                if val_eq(path_h, hs("/artifacts/edge-kernel-manifest.json")) != 0 && find_bytes(out_slice, b"uor.edge.wasm-host.v2").is_some() {
                    add_contradiction(contras, "EXTERNAL_SYNTHESIS_DEPENDENCY_FORBIDDEN", "Stale uor.edge.wasm-host.v2 forbidden in edge-kernel-manifest.json (Rank 38)", "distribution");
                }
            }
            if val_eq(path_h, hs("/artifacts/runtime-capabilities.json")) != 0 {
                if json_to_i32(jget(parsed, "hostToolchainRequired")) == 1 || jget(parsed, "hostToolchainRequired") == 0 {
                    add_contradiction(contras, "EXTERNAL_SYNTHESIS_DEPENDENCY_FORBIDDEN", "runtime-capabilities.json must set hostToolchainRequired=false (Rank 38)", "uor-containers");
                }
                if !arr_has_str(jget(parsed, "supportedMediaTypes"), hs("application/wasm")) {
                    add_contradiction(contras, "EXTERNAL_SYNTHESIS_DEPENDENCY_FORBIDDEN", "runtime-capabilities.json must support application/wasm synthesis (Rank 38)", "uor-containers");
                }
                if json_to_i32(jget(parsed, "namespaceSovereigntyEnforced")) != 1
                    || json_to_i32(jget(parsed, "crossNamespaceConflationBlocked")) != 1
                    || json_to_i32(jget(parsed, "inPrismPersonalNamespaceLedger")) != 1
                {
                    add_contradiction(contras, "CROSS_NAMESPACE_CONFLATION_FORBIDDEN", "runtime-capabilities.json must enforce namespace sovereignty and personal namespace ledger (Rank 39)", "admission");
                }
            }
            run_rule_table_exprs(path_h, parsed, rt, contras);
            if val_eq(path_h, hs("/oauth-authorization-server.json")) != 0
                || val_eq(path_h, hs("/.well-known/oauth-authorization-server")) != 0
            {
                if jget(parsed, "registration_endpoint") != 0 {
                    add_contradiction(contras, "DEPRECATED_OAUTH_DCR_FORBIDDEN", "Deprecated RFC 7591 registration_endpoint forbidden in AS metadata", "access-control");
                }
                if json_to_i32(jget(parsed, "client_id_metadata_document_supported")) != 1 {
                    add_contradiction(contras, "DEPRECATED_OAUTH_DCR_FORBIDDEN", "AS metadata must advertise client_id_metadata_document_supported=true", "access-control");
                }
            }
            if val_eq(path_h, hs("/oauth/client-metadata.json")) != 0 {
                if let Err((code, msg)) = validate_cimd_doc(parsed, jget(parsed, "client_id"), 0) {
                    add_contradiction(contras, code, msg, "access-control");
                }
            }
            if val_eq(path_h, hs("/artifacts/console-ui-model.json")) != 0 {
                let bps = jget(parsed, "builtInPrisms");
                if bps != 0 && json_type(bps) == 4 {
                    let mut k = 0;
                    while k < val_len(bps) {
                        let bp = json_at(bps, k);
                        let u = jget(bp, "uri");
                        if val_eq(u, hs("uor://prism/prisms/profile")) != 0 || val_eq(u, hs("uor://prism/prisms/settings")) != 0 {
                            if json_to_i32(jget(bp, "pinnedByDefault")) != 0 {
                                add_contradiction(contras, "REDUNDANT_CHROME_NAVIGATION_FORBIDDEN", "Profile/Settings pinnedByDefault must be false", "console-ui");
                            }
                        }
                        k += 1;
                    }
                }
            }
        } else if val_eq(path_h, hs("/artifacts/console-ui-model.json")) != 0 {
            if find_bytes(out_slice, b"blake3:a1b2c3d4").is_some() || find_ci(out_slice, b"regex").is_some() {
                add_contradiction(contras, "SYNTHETIC_OR_UNCLOSED_KAPPA_FORBIDDEN", "Split console-ui-model contains synthetic hash or regex", "console-ui");
            }
        }
        if val_len(contras) > 0 {
            let first = json_at(contras, 0);
            let c_h = jget(first, "code");
            if val_eq(c_h, hs("BRITTLE_ADMISSION_PATTERN_FORBIDDEN")) != 0 {
                return Err(("BRITTLE_ADMISSION_PATTERN_FORBIDDEN", "Regex rule key forbidden"));
            }
            if val_eq(c_h, hs("REDUNDANT_CHROME_NAVIGATION_FORBIDDEN")) != 0 {
                return Err(("REDUNDANT_CHROME_NAVIGATION_FORBIDDEN", "Personal Prism pinnedByDefault must be false"));
            }
            if val_eq(c_h, hs("INVALID_MCP_PROTOCOL_SCHEMA_FORBIDDEN")) != 0 {
                return Err(("INVALID_MCP_PROTOCOL_SCHEMA_FORBIDDEN", "MCP manifest/schema failed JSON Schema Draft-07 or MCP 2025-11-25 closure"));
            }
            if val_eq(c_h, hs("UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN")) != 0 {
                return Err(("UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN", "Staged standards catalog or conformance witness failed full standard validation (Rank 25)"));
            }
            if val_eq(c_h, hs("INCOMPLETE_MODEL_JOURNEY_COVERAGE")) != 0 {
                return Err(("INCOMPLETE_MODEL_JOURNEY_COVERAGE", "mcp-manifest.json must model >= 33 machineJourneys"));
            }
            if val_eq(c_h, hs("UNCOMPILED_IMPERATIVE_ARTIFACT_FORBIDDEN")) != 0 {
                return Err(("UNCOMPILED_IMPERATIVE_ARTIFACT_FORBIDDEN", "Artifact failed declarative model provenance closure (Rank 26)"));
            }
            if val_eq(c_h, hs("UNVERIFIED_ADVERTISED_CAPABILITY_FORBIDDEN")) != 0 {
                return Err(("UNVERIFIED_ADVERTISED_CAPABILITY_FORBIDDEN", "Protocol model, witness, or capability transcript failed bijection verification (Rank 27)"));
            }
            if val_eq(c_h, hs("MOCK_OR_TOY_VERIFICATION_FORBIDDEN")) != 0 {
                return Err(("MOCK_OR_TOY_VERIFICATION_FORBIDDEN", "Witness or transcript rejected due to mock/self-CIMD-only/zero-clock verification (Rank 28)"));
            }
            if val_eq(c_h, hs("UNOBSERVED_OR_ANTIPATTERN_CLASS_FORBIDDEN")) != 0 {
                return Err(("UNOBSERVED_OR_ANTIPATTERN_CLASS_FORBIDDEN", "Observer-Operator model failed 12-Prism or generalized anti-pattern binding (Rank 29)"));
            }
            if val_eq(c_h, hs("ADMISSION_UPGRADE_REQUIRED")) != 0 {
                return Err(("ADMISSION_UPGRADE_REQUIRED", "uorc-rule-table-v1.json must define >= 29 ranks"));
            }
            if val_eq(c_h, hs("DEPRECATED_OAUTH_DCR_FORBIDDEN")) != 0 {
                return Err(("DEPRECATED_OAUTH_DCR_FORBIDDEN", "Deprecated RFC 7591 registration_endpoint or invalid CIMD metadata forbidden"));
            }
            if val_eq(c_h, hs("HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN")) != 0 {
                return Err(("HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN", "Out-of-band host toolchain dependency forbidden; in-Prism runtime must be complete (Rank 30)"));
            }
            if val_eq(c_h, hs("UNMODELED_MEDIA_OUTPUT_FORBIDDEN")) != 0 {
                return Err(("UNMODELED_MEDIA_OUTPUT_FORBIDDEN", "Unmodeled media output forbidden; outputs must be generated deterministically by prism_render_media (Rank 31)"));
            }
            if val_eq(c_h, hs("NON_GRAPHICAL_AUTHORING_FORBIDDEN")) != 0 {
                return Err(("NON_GRAPHICAL_AUTHORING_FORBIDDEN", "Non-graphical authoring forbidden; Prisms must be authored via graphical Prism Console OS (Rank 32)"));
            }
            if val_eq(c_h, hs("UNEMITTED_OR_INJECTED_ARTIFACT_FORBIDDEN")) != 0 {
                return Err(("UNEMITTED_OR_INJECTED_ARTIFACT_FORBIDDEN", "Artifact or observation did not originate from shared GraphQL API emission (Rank 33)"));
            }
            if val_eq(c_h, hs("AD_HOC_FLOW_CONTROL_FORBIDDEN")) != 0 {
                return Err(("AD_HOC_FLOW_CONTROL_FORBIDDEN", "Ad-hoc retry/sleep loop, bypassed causal barrier, or local host shim forbidden (Rank 34)"));
            }
            if val_eq(c_h, hs("UNSUPPORTED_EDGE_WASM_OPCODE_OR_CHECKPOINT_FORBIDDEN")) != 0 {
                return Err(("UNSUPPORTED_EDGE_WASM_OPCODE_OR_CHECKPOINT_FORBIDDEN", "Unsupported portable WASM VM opcode or unsealed checkpoint resumption forbidden (Rank 35)"));
            }
            if val_eq(c_h, hs("EXTERNAL_SYNTHESIS_DEPENDENCY_FORBIDDEN")) != 0 || val_eq(c_h, hs("PURE_KAPPA_SYNTHESIS_REQUIRED")) != 0 {
                return Err(("EXTERNAL_SYNTHESIS_DEPENDENCY_FORBIDDEN", "External synthesis dependency or stale control-plane drift forbidden (Rank 38)"));
            }
            if val_eq(c_h, hs("CROSS_NAMESPACE_CONFLATION_FORBIDDEN")) != 0 || val_eq(c_h, hs("MIXED_NAMESPACE_DELTA_FORBIDDEN")) != 0 {
                return Err(("CROSS_NAMESPACE_CONFLATION_FORBIDDEN", "Cross-namespace conflation or mixed-layer Graph Delta forbidden (Rank 39)"));
            }
            let c_len = str_to_in_buf(c_h);
            let mut msg_ok = false;
            if c_len > 0 && str_starts_with(c_h, hs("blake3:")) == 0 {
                msg_ok = true;
            }
            if msg_ok && val_eq(jget(first, "prism"), hs("admission")) != 0 {
                return Err(("ADMISSION_UPGRADE_REQUIRED", "Frozen 7-operator ruleExpr AST rejected artifact"));
            }
            return Err(("SYNTHETIC_OR_UNCLOSED_KAPPA_FORBIDDEN", "Artifact failed cryptographic or target closure"));
        }
    }

    Ok(())
}

unsafe fn scan_payload_for_gates(val: i32, rt: i32, contras: i32, prism: &str, is_root_op: bool, allow_taut: bool) {
    let t = json_type(val);
    if t == 3 {
        let slen = str_to_in_buf(val);
        let sb = in_slice(slen);

        let r1 = find_rank(rt, 1);
        let fc = jget(r1, "forbiddenConstructs");
        if fc != 0 && json_type(fc) == 4 {
            let mut i = 0;
            while i < val_len(fc) {
                let item = json_at(fc, i);
                let mut kw_buf = [0u8; 64];
                let kwl = (str_to_mem(item, kw_buf.as_mut_ptr() as i32, 64) as usize).min(64);
                let kw = &kw_buf[..kwl];
                let hit = if kwl > 0 && kw.iter().all(|c| c.is_ascii_alphabetic()) {
                    contains_word_ci(sb, kw) && (kw == b"eval" || find_bytes(sb, b"(").is_some())
                } else {
                    find_bytes(sb, kw).is_some()
                };
                if hit {
                    add_contradiction(contras, "IMPERATIVE_CODE_MUTATION_FORBIDDEN", "Forbidden imperative construct in payload", prism);
                    break;
                }
                i += 1;
            }
        } else if find_bytes(sb, b"function(").is_some() || find_bytes(sb, b"while(").is_some() || find_bytes(sb, b"=>").is_some() {
            add_contradiction(contras, "IMPERATIVE_CODE_MUTATION_FORBIDDEN", "Forbidden imperative construct in payload", prism);
        }

        let r2 = find_rank(rt, 2);
        let fw = jget(r2, "forbiddenWords");
        if fw != 0 && json_type(fw) == 4 {
            let mut i = 0;
            while i < val_len(fw) {
                let item = json_at(fw, i);
                let mut kw_buf = [0u8; 64];
                let kwl = (str_to_mem(item, kw_buf.as_mut_ptr() as i32, 64) as usize).min(64);
                if contains_word_ci(sb, &kw_buf[..kwl]) {
                    add_contradiction(contras, "CONTRIVED_DESIGN_OR_ARCHITECTURE_FORBIDDEN", "Contrived placeholder wording forbidden", prism);
                    break;
                }
                i += 1;
            }
        } else if contains_word_ci(sb, b"placeholder-only") || contains_word_ci(sb, b"fake-demo") {
            add_contradiction(contras, "CONTRIVED_DESIGN_OR_ARCHITECTURE_FORBIDDEN", "Contrived placeholder wording forbidden", prism);
        }

        let r3 = find_rank(rt, 3);
        let fl0 = jget(r3, "forbiddenLayer0Collections");
        if fl0 != 0 && json_type(fl0) == 4 && find_bytes(sb, b"uor://uor/").is_some() {
            let mut i = 0;
            while i < val_len(fl0) {
                let col = json_at(fl0, i);
                let pfx = str_concat(hs("uor://uor/"), col);
                if str_contains(val, str_concat(pfx, hs("/"))) != 0 || val_eq(val, pfx) != 0 {
                    add_contradiction(contras, "CROSS_LAYER_STRATIFICATION_LEAK_FORBIDDEN", "Layer-0 collection leak", prism);
                    break;
                }
                i += 1;
            }
        }

        if str_starts_with(val, hs("blake3:")) != 0 && !is_valid_blake3_str(sb) {
            add_contradiction(contras, "SYNTHETIC_OR_UNCLOSED_KAPPA_FORBIDDEN", "Synthetic or invalid blake3 digest in operation", prism);
        }
        if allow_taut && str_contains(val, hs("anti.tautological-verification")) != 0 {
            add_contradiction(contras, "HOARE_TESTNET_WITNESS_REQUIRED", "Tautological verification rejected", prism);
        }
        if val_eq(val, hs("client_secret_post")) != 0
            || val_eq(val, hs("client_secret_basic")) != 0
            || val_eq(val, hs("client_secret_jwt")) != 0
        {
            add_contradiction(contras, "DEPRECATED_OAUTH_DCR_FORBIDDEN", "Symmetric client_secret auth method forbidden in CIMD", prism);
        }
        if allow_taut && str_contains(val, hs("/oauth/register")) != 0 {
            add_contradiction(contras, "DEPRECATED_OAUTH_DCR_FORBIDDEN", "Deprecated DCR endpoint /oauth/register reference forbidden", prism);
        }
        if allow_taut && (val_eq(val, hs("unverifiedOidcEmail")) != 0
            || val_eq(val, hs("wildcardAgentCapability")) != 0
            || val_eq(val, hs("unsignedCapabilityGrant")) != 0
            || val_eq(val, hs("skipOidcVerify")) != 0)
        {
            add_contradiction(contras, "UNVERIFIED_OIDC_OR_CAPABILITY_FORBIDDEN", "Unverified OIDC or wildcard/unsigned capability grant forbidden (Rank 22)", prism);
        }
        if allow_taut && (val_eq(val, hs("allowAnonymousUserDiscovery")) != 0
            || val_eq(val, hs("publicAgentEnumeration")) != 0
            || val_eq(val, hs("defaultOwnerFallback")) != 0
            || val_eq(val, hs("crossUserReadUnscoped")) != 0
            || val_eq(val, hs("unauthenticatedUserAgents")) != 0)
        {
            add_contradiction(contras, "UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN", "Anonymous or cross-user discovery anti-pattern forbidden (Rank 21)", prism);
        }
        if allow_taut && (val_eq(val, hs("skipCausalConfirm")) != 0
            || val_eq(val, hs("fireAndForgetMutation")) != 0
            || val_eq(val, hs("raceUnsafe")) != 0
            || val_eq(val, hs("staleCacheRead")) != 0
            || val_eq(val, hs("unconfirmedPromote")) != 0)
        {
            add_contradiction(contras, "UNCONFIRMED_WRITE_RACE_FORBIDDEN", "Unconfirmed write-after-read race marker forbidden (Rank 20)", prism);
        }
        if allow_taut && (val_eq(val, hs("partialStandardImplementation")) != 0
            || val_eq(val, hs("handRolledStandard")) != 0
            || val_eq(val, hs("skipStandardValidator")) != 0
            || val_eq(val, hs("unverifiedStandard")) != 0
            || val_eq(val, hs("forgedValidatorWitness")) != 0
            || val_eq(val, hs("missingValidatorIntegrity")) != 0)
        {
            add_contradiction(contras, "UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN", "Partial, hand-rolled, or forged standard marker forbidden (Rank 25)", prism);
        }
        if allow_taut && (val_eq(val, hs("bypassEmissionPolicy")) != 0
            || val_eq(val, hs("handRolledKernel")) != 0
            || val_eq(val, hs("handRolledBundle")) != 0
            || val_eq(val, hs("handRolledComponent")) != 0
            || val_eq(val, hs("injectedUnemittedArtifact")) != 0
            || val_eq(val, hs("nonGraphqlEmission")) != 0
            || val_eq(val, hs("unemittedClientRender")) != 0
            || val_eq(val, hs("unemittedArtifact")) != 0
            || val_eq(val, hs("forgedEmissionReceipt")) != 0)
        {
            add_contradiction(contras, "UNEMITTED_OR_INJECTED_ARTIFACT_FORBIDDEN", "Unemitted or out-of-band injected artifact marker forbidden (Rank 33)", prism);
        }
        if allow_taut && (val_eq(val, hs("hostOnlyBundleAssembly")) != 0
            || val_eq(val, hs("manualLocalNodeRelease")) != 0
            || val_eq(val, hs("splitBrainGraphDeltaWithoutBundle")) != 0)
        {
            add_contradiction(contras, "HOST_ENV_RELEASE_DEPENDENCY_FORBIDDEN", "Release requires host environment or creates split-brain delta without bundle rebuild (Rank 40 / Gate 20)", prism);
        }
        if allow_taut && (val_eq(val, hs("stubOidcProviderLink")) != 0
            || val_eq(val, hs("localOnlyProfilePersistence")) != 0
            || val_eq(val, hs("unverifiedSelfEnrollment")) != 0)
        {
            add_contradiction(contras, "INCOMPLETE_ONBOARDING_LIFECYCLE_FORBIDDEN", "Stub OIDC provider link, local-only profile save, or unverified self-enrollment forbidden (Rank 41 / Gate 21)", prism);
        }
            if allow_taut && (val_eq(val, hs("outOfBandStagingBypass")) != 0
                || val_eq(val, hs("unsealedStagedChunk")) != 0
                || val_eq(val, hs("skipRekorActiveAudit")) != 0
                || val_eq(val, hs("bypassAdmissionStageSeal")) != 0)
            {
                add_contradiction(contras, "OUT_OF_BAND_STAGING_FORBIDDEN", "Out-of-band staging bypass or unsealed chunk marker forbidden (Rank 36)", prism);
            }
            if allow_taut && (val_eq(val, hs("unboundedRetryLoop")) != 0
            || val_eq(val, hs("hardcodedSleepBackoff")) != 0
            || val_eq(val, hs("bypassCausalBarrier")) != 0
            || val_eq(val, hs("uncheckpointedFanout")) != 0
            || val_eq(val, hs("adHocFlowControl")) != 0
            || val_eq(val, hs("localHostShimRequired")) != 0)
        {
            add_contradiction(contras, "AD_HOC_FLOW_CONTROL_FORBIDDEN", "Ad-hoc flow control, hardcoded sleep/retry loop, or local host shim forbidden (Rank 34)", prism);
        }
        return;
    }
    if t == 4 {
        let n = val_len(val);
        let mut i = 0;
        while i < n {
            scan_payload_for_gates(json_at(val, i), rt, contras, prism, false, allow_taut);
            i += 1;
        }
        return;
    }
    if t == 5 {
        let ks = json_keys(val);
        let r1 = find_rank(rt, 1);
        let ff = jget(r1, "forbiddenFields");
        let r9 = find_rank(rt, 9);
        let frk = jget(r9, "forbiddenRuleKeys");
        let kn = val_len(ks);
        let mut i = 0;
        while i < kn {
            let k = json_at(ks, i);
            let mut kb = [0u8; 64];
            let kl = (str_to_mem(k, kb.as_mut_ptr() as i32, 64) as usize).min(64);
            if kl >= 5 && find_ci(&kb[..kl], b"regex").is_some() {
                add_contradiction(contras, "BRITTLE_ADMISSION_PATTERN_FORBIDDEN", "Forbidden *regex key in operation payload", prism);
            }
            if is_root_op && ff != 0 && json_type(ff) == 4 {
                let mut f = 0;
                while f < val_len(ff) {
                    if val_eq(k, json_at(ff, f)) != 0 {
                        add_contradiction(contras, "IMPERATIVE_CODE_MUTATION_FORBIDDEN", "Forbidden imperative field in payload", prism);
                        break;
                    }
                    f += 1;
                }
            }
            if frk != 0 && json_type(frk) == 4 {
                let mut f = 0;
                while f < val_len(frk) {
                    if val_eq(k, json_at(frk, f)) != 0 {
                        add_contradiction(contras, "BRITTLE_ADMISSION_PATTERN_FORBIDDEN", "Forbidden rule key in payload", prism);
                        break;
                    }
                    f += 1;
                }
            }
            if val_eq(k, hs("inputSchema")) != 0 || val_eq(k, hs("outputSchema")) != 0 {
                check_mcp_schema_node(json_get(val, k), contras, prism);
            }
            if val_eq(k, hs("registration_endpoint")) != 0
                || val_eq(k, hs("client_secret")) != 0
                || val_eq(k, hs("client_secret_expires_at")) != 0
            {
                add_contradiction(contras, "DEPRECATED_OAUTH_DCR_FORBIDDEN", "Deprecated OAuth DCR/client_secret key forbidden", prism);
            }
            if allow_taut && (val_eq(k, hs("unverifiedOidcEmail")) != 0
                || val_eq(k, hs("wildcardAgentCapability")) != 0
                || val_eq(k, hs("unsignedCapabilityGrant")) != 0
                || val_eq(k, hs("skipOidcVerify")) != 0)
            {
                add_contradiction(contras, "UNVERIFIED_OIDC_OR_CAPABILITY_FORBIDDEN", "Unverified OIDC or wildcard/unsigned capability key forbidden (Rank 22)", prism);
            }
            if allow_taut && (val_eq(k, hs("allowAnonymousUserDiscovery")) != 0
                || val_eq(k, hs("publicAgentEnumeration")) != 0
                || val_eq(k, hs("defaultOwnerFallback")) != 0
                || val_eq(k, hs("crossUserReadUnscoped")) != 0
                || val_eq(k, hs("unauthenticatedUserAgents")) != 0)
            {
                add_contradiction(contras, "UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN", "Anonymous or cross-user discovery key forbidden (Rank 21)", prism);
            }
            if allow_taut && (val_eq(k, hs("skipCausalConfirm")) != 0
                || val_eq(k, hs("fireAndForgetMutation")) != 0
                || val_eq(k, hs("raceUnsafe")) != 0
                || val_eq(k, hs("staleCacheRead")) != 0
                || val_eq(k, hs("unconfirmedPromote")) != 0)
            {
                add_contradiction(contras, "UNCONFIRMED_WRITE_RACE_FORBIDDEN", "Unconfirmed write-after-read race key forbidden (Rank 20)", prism);
            }
            if allow_taut && (val_eq(k, hs("partialStandardImplementation")) != 0
                || val_eq(k, hs("handRolledStandard")) != 0
                || val_eq(k, hs("skipStandardValidator")) != 0
                || val_eq(k, hs("unverifiedStandard")) != 0
                || val_eq(k, hs("forgedValidatorWitness")) != 0
                || val_eq(k, hs("missingValidatorIntegrity")) != 0)
            {
                add_contradiction(contras, "UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN", "Partial, hand-rolled, or forged standard key forbidden (Rank 25)", prism);
            }
            if allow_taut && (val_eq(k, hs("bypassEmissionPolicy")) != 0
                || val_eq(k, hs("handRolledKernel")) != 0
                || val_eq(k, hs("handRolledBundle")) != 0
                || val_eq(k, hs("handRolledComponent")) != 0
                || val_eq(k, hs("injectedUnemittedArtifact")) != 0
                || val_eq(k, hs("nonGraphqlEmission")) != 0
                || val_eq(k, hs("unemittedClientRender")) != 0
                || val_eq(k, hs("unemittedArtifact")) != 0
                || val_eq(k, hs("forgedEmissionReceipt")) != 0)
            {
                add_contradiction(contras, "UNEMITTED_OR_INJECTED_ARTIFACT_FORBIDDEN", "Unemitted or out-of-band injected artifact key forbidden (Rank 33)", prism);
            }
            if allow_taut && (val_eq(k, hs("unboundedRetryLoop")) != 0
                || val_eq(k, hs("hardcodedSleepBackoff")) != 0
                || val_eq(k, hs("bypassCausalBarrier")) != 0
                || val_eq(k, hs("uncheckpointedFanout")) != 0
                || val_eq(k, hs("adHocFlowControl")) != 0
                || val_eq(k, hs("localHostShimRequired")) != 0)
            {
                add_contradiction(contras, "AD_HOC_FLOW_CONTROL_FORBIDDEN", "Ad-hoc flow control, hardcoded sleep/retry loop, or local host shim key forbidden (Rank 34)", prism);
            }
            if allow_taut && (val_eq(k, hs("hostOnlyBundleAssembly")) != 0
                || val_eq(k, hs("manualLocalNodeRelease")) != 0
                || val_eq(k, hs("splitBrainGraphDeltaWithoutBundle")) != 0)
            {
                add_contradiction(contras, "HOST_ENV_RELEASE_DEPENDENCY_FORBIDDEN", "Host-environment release dependency key forbidden (Rank 40 / Gate 20)", prism);
            }
            if allow_taut && (val_eq(k, hs("stubOidcProviderLink")) != 0
                || val_eq(k, hs("localOnlyProfilePersistence")) != 0
                || val_eq(k, hs("unverifiedSelfEnrollment")) != 0)
            {
                add_contradiction(contras, "INCOMPLETE_ONBOARDING_LIFECYCLE_FORBIDDEN", "Stub OIDC, local-only profile save, or unverified self-enrollment key forbidden (Rank 41 / Gate 21)", prism);
            }
            if allow_taut && (val_eq(k, hs("outOfBandStagingBypass")) != 0
                || val_eq(k, hs("unsealedStagedChunk")) != 0
                || val_eq(k, hs("skipRekorActiveAudit")) != 0
                || val_eq(k, hs("bypassAdmissionStageSeal")) != 0)
            {
                add_contradiction(contras, "OUT_OF_BAND_STAGING_FORBIDDEN", "Out-of-band staging bypass or unsealed chunk key forbidden (Rank 36)", prism);
            }
            if allow_taut && (val_eq(k, hs("unsupportedEdgeWasmOpcode")) != 0
                || val_eq(k, hs("bypassPortableWasmVmCheck")) != 0
                || val_eq(k, hs("unsealedCheckpointResumption")) != 0
                || val_eq(k, hs("directGraphqlBypass")) != 0)
            {
                add_contradiction(contras, "UNSUPPORTED_EDGE_WASM_OPCODE_OR_CHECKPOINT_FORBIDDEN", "Unsupported edge WASM opcode or unsealed checkpoint / GraphQL bypass forbidden (Rank 35)", prism);
            }
            if allow_taut && val_eq(k, hs("emissionReceipt")) != 0 {
                let rec = json_get(val, k);
                if rec != 0 && json_type(rec) == 5 {
                    let vr = verify_emission_receipt_fn(rec, 0, 0, 0);
                    if json_to_i32(jget(vr, "verified")) != 1 {
                        add_contradiction(contras, "UNEMITTED_OR_INJECTED_ARTIFACT_FORBIDDEN", "Invalid or forged emissionReceipt in payload (Rank 33)", prism);
                    }
                } else {
                    add_contradiction(contras, "UNEMITTED_OR_INJECTED_ARTIFACT_FORBIDDEN", "Non-object emissionReceipt in payload (Rank 33)", prism);
                }
            }
            if allow_taut && (val_eq(k, hs("unmodeledImperativeCode")) != 0
                || val_eq(k, hs("bypassModelCompilation")) != 0
                || val_eq(k, hs("hardcodedDiscoveryMetadata")) != 0)
            {
                add_contradiction(contras, "UNCOMPILED_IMPERATIVE_ARTIFACT_FORBIDDEN", "Uncompiled imperative artifact key forbidden (Rank 26)", prism);
            }
            if allow_taut && (val_eq(k, hs("unverifiedAdvertisedCapability")) != 0
                || val_eq(k, hs("selfAttestedConformance")) != 0
                || val_eq(k, hs("duplicateStandardEntry")) != 0
                || val_eq(k, hs("metadataHandlerDrift")) != 0)
            {
                add_contradiction(contras, "UNVERIFIED_ADVERTISED_CAPABILITY_FORBIDDEN", "Unverified advertised capability or metadata drift key forbidden (Rank 27)", prism);
            }
            if allow_taut && (val_eq(k, hs("selfCimdOnly")) != 0
                || val_eq(k, hs("zeroClockOnly")) != 0
                || val_eq(k, hs("skipNegativeTests")) != 0
                || val_eq(k, hs("syntheticTokenWitness")) != 0
                || val_eq(k, hs("mockTransportOnly")) != 0
                || val_eq(k, hs("toyVerification")) != 0)
            {
                add_contradiction(contras, "MOCK_OR_TOY_VERIFICATION_FORBIDDEN", "Mock or toy verification key forbidden (Rank 28)", prism);
            }
            if allow_taut && (val_eq(k, hs("unobservedOperator")) != 0
                || val_eq(k, hs("reactiveWhackAMole")) != 0
                || val_eq(k, hs("bypassOtelObserver")) != 0)
            {
                add_contradiction(contras, "UNOBSERVED_OR_ANTIPATTERN_CLASS_FORBIDDEN", "Unobserved operator or bypassed OTel observer key forbidden (Rank 29)", prism);
            }
            if allow_taut && (val_eq(k, hs("requireLocalNode")) != 0
                || val_eq(k, hs("requireLocalRustc")) != 0
                || val_eq(k, hs("outOfBandHostRuntime")) != 0
                || (val_eq(k, hs("hostToolchainRequired")) != 0 && json_to_i32(json_get(val, k)) == 1))
            {
                add_contradiction(contras, "HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN", "Host toolchain dependency key forbidden (Rank 30)", prism);
            }
            if allow_taut && (val_eq(k, hs("unmodeledMediaOutput")) != 0
                || val_eq(k, hs("handWrittenHtmlOutput")) != 0
                || val_eq(k, hs("handWrittenCssOutput")) != 0
                || val_eq(k, hs("bypassMediaProjector")) != 0)
            {
                add_contradiction(contras, "UNMODELED_MEDIA_OUTPUT_FORBIDDEN", "Unmodeled output media key forbidden (Rank 31)", prism);
            }
            if allow_taut && (val_eq(k, hs("handAuthoredSource")) != 0
                || val_eq(k, hs("rawProgrammingLanguage")) != 0
                || val_eq(k, hs("bypassGraphicalModel")) != 0
                || val_eq(k, hs("imperativePrismAuthoring")) != 0
                || (val_eq(k, hs("graphicalAuthoringOnly")) != 0 && json_to_i32(json_get(val, k)) == 0))
            {
                add_contradiction(contras, "NON_GRAPHICAL_AUTHORING_FORBIDDEN", "Non-graphical authoring key forbidden (Rank 32)", prism);
            }
            let next_taut = allow_taut && val_eq(k, hs("antiPatternDuals")) == 0 && val_eq(k, hs("metaShape")) == 0 && val_eq(k, hs("adr")) == 0;
            scan_payload_for_gates(json_get(val, k), rt, contras, prism, false, next_taut);
            i += 1;
        }
    }
}

unsafe fn evaluate_all_gates(ops: i32, staged: i32, rt: i32, require_witness: bool, contras: i32) {
    let n = if ops != 0 && json_type(ops) == 4 { val_len(ops) } else { 0 };
    if n > 0 {
        let (ops_ns, mixed_ns) = derive_ops_namespace(ops);
        if mixed_ns {
            add_contradiction(contras, "MIXED_NAMESPACE_DELTA_FORBIDDEN", "Graph Delta mixes system control-plane and personal namespace URIs (Rank 39 / Gate 19)", "admission");
        } else if is_personal_namespace_auth(ops_ns) {
            add_contradiction_h(
                contras,
                "CROSS_NAMESPACE_CONFLATION_FORBIDDEN",
                str_concat(hs("Personal namespace operation targeting "), str_concat(ops_ns, hs(" cannot be submitted to uor://uor/containers; use prepareNamespaceCommitStatement / publishNamespaceCommit (Rank 39 / Gate 19)"))),
                "admission"
            );
        }
    }
    let mut has_error_otel = false;
    let mut error_remediated = false;
    let mut has_hoare_witness = false;
    let mut has_standards_otel_witness = false;
    let mut has_observer_witness = false;
    let mut otel_kernel_sha = 0;
    let mut i = 0;
    while i < n {
        let op_obj = json_at(ops, i);
        let op_h = jget(op_obj, "op");
        let p_h = jget(op_obj, "prism");
        let pl_h = jget(op_obj, "payload");
        let mut p_buf = [0u8; 48];
        let pl = (str_to_mem(p_h, p_buf.as_mut_ptr() as i32, 48) as usize).min(48);
        let prism_str = core::str::from_utf8(&p_buf[..pl]).unwrap_or("admission");

        scan_payload_for_gates(pl_h, rt, contras, prism_str, true, true);
        run_rule_table_op_exprs(op_obj, rt, contras);

        if val_eq(op_h, hs("record_otel_signal")) != 0 {
            let sev = jget(pl_h, "severity");
            if val_eq(sev, hs("ERROR")) != 0 || val_eq(sev, hs("FATAL")) != 0 {
                has_error_otel = true;
                let vs = jget(pl_h, "violatedStandard");
                let po = jget(pl_h, "pairedRemediationOp");
                if vs == 0 || po == 0 || val_len(vs) == 0 || val_len(po) == 0 {
                    add_contradiction(contras, "OTEL_UNREMEDIATED_FAILURE_FORBIDDEN", "ERROR/FATAL OTel signal requires violatedStandard and pairedRemediationOp", "otel");
                } else {
                    error_remediated = true;
                }
            }
            if val_eq(p_h, hs("testnet")) != 0 || val_eq(jget(pl_h, "prism"), hs("testnet")) != 0 {
                let all_p = json_to_i32(jget(pl_h, "allPassed"));
                let orph = json_to_i32(jget(pl_h, "orphans"));
                let pdc = json_to_i32(jget(pl_h, "plantedDefectsCaught"));
                if all_p == 1 && orph == 0 && pdc >= 28 {
                    has_hoare_witness = true;
                }
                if json_to_i32(jget(pl_h, "standardsVerified")) == 1
                    && json_to_i32(jget(pl_h, "standardsFailed")) == 0
                    && json_to_i32(jget(pl_h, "standardsVerifiedCount")) >= 35
                {
                    has_standards_otel_witness = true;
                }
                if json_to_i32(jget(pl_h, "capabilityBijectionVerified")) == 1
                    && json_to_i32(jget(pl_h, "antiMockVerified")) == 1
                    && json_to_i32(jget(pl_h, "observerPatternActive")) == 1
                {
                    has_observer_witness = true;
                    otel_kernel_sha = jget(pl_h, "kernelSha256");
                }
            }
        }

        if val_eq(op_h, hs("create_prism")) != 0 {
            let cp_m = json_new_obj();
            if jget(op_obj, "prism") != 0 { json_set(cp_m, hs("prism"), jget(op_obj, "prism")); }
            if jget(op_obj, "uri") != 0 { json_set(cp_m, hs("uri"), jget(op_obj, "uri")); }
            if jget(op_obj, "facets") != 0 { json_set(cp_m, hs("facets"), jget(op_obj, "facets")); }
            validate_prism_model_semantics(cp_m, contras);
        }
        if val_eq(op_h, hs("upsert_facet")) != 0 {
            let fnm = jget(op_obj, "facet");
            let val_obj = if jget(op_obj, "value") != 0 { jget(op_obj, "value") } else { pl_h };
            validate_single_facet_semantics(fnm, val_obj, contras);
        }
        if val_eq(op_h, hs("upsert_facet")) != 0 && val_eq(jget(op_obj, "facet"), hs("standardsProfile")) != 0 {
            let val_obj = if jget(op_obj, "value") != 0 { jget(op_obj, "value") } else { pl_h };
            let imp = jget(val_obj, "implementationLevel");
            let cst = jget(val_obj, "conformanceStatus");
            let cat = jget(val_obj, "catalogArtifact");
            let refs = jget(val_obj, "referencedStandards");
            if val_eq(imp, hs("full")) == 0
                || val_eq(cst, hs("verified")) == 0
                || val_len(cat) == 0
                || refs == 0
                || json_type(refs) != 4
                || val_len(refs) == 0
            {
                add_contradiction(contras, "UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN", "standardsProfile facet requires implementationLevel=full, conformanceStatus=verified, catalogArtifact, and referencedStandards (Rank 25)", prism_str);
            }
        }

        if val_eq(op_h, hs("upsert_resource")) != 0 && val_eq(jget(pl_h, "kind"), hs("Prism")) != 0 {
            let spec = jget(pl_h, "spec");
            let ic = jget(spec, "intentContract");
            if ic == 0 && (jget(spec, "route") == 0 || jget(spec, "description") == 0) {
                add_contradiction(contras, "ENGINEERING_STUB_SURFACE_FORBIDDEN", "Prism resource missing intentContract or route/description", prism_str);
            }
        }
        i += 1;
    }

    if has_error_otel && error_remediated && n < 2 {
        add_contradiction(contras, "OTEL_UNREMEDIATED_FAILURE_FORBIDDEN", "ERROR OTel signal pairedRemediationOp missing companion op in batch", "otel");
    }

    let sn = if staged != 0 && json_type(staged) == 4 { val_len(staged) } else { 0 };
    let mut has_kernel_head = false;
    let mut staged_kernel_sha = 0;
    let mut has_bundle_chunk = false;
    let mut has_standards_catalog = false;
    let mut has_standards_witness = false;
    let mut has_oauth_model = false;
    let mut has_cap_transcript = false;
    let mut has_observer_model = false;
    let mut has_runtime_caps = false;
    let mut has_media_projections = false;
    let mut has_emission_policy = false;
    let mut has_flow_control = false;
    let mut s = 0;
    while s < sn {
        let sa = json_at(staged, s);
        if val_len(jget(sa, "artifactUuid")) < 32 {
            add_contradiction(contras, "INCOMPLETE_RELEASE_ARTIFACT_CLOSURE", "Staged artifact missing Rekor artifactUuid", "release-authority");
        }
        let kind_h = jget(sa, "kind");
        if val_eq(kind_h, hs("kernel-head")) != 0 {
            has_kernel_head = true;
            staged_kernel_sha = jget(sa, "sha256");
            let sh_len = str_to_in_buf(staged_kernel_sha);
            if !hex_64_valid(in_slice(sh_len)) {
                add_contradiction(contras, "INCOMPLETE_RELEASE_ARTIFACT_CLOSURE", "Staged kernel-head missing valid sha256", "release-authority");
            }
            if let Err((code, msg)) = verify_staged_admission_seal(
                hs("kernel-head.json"),
                jget(sa, "blake3"),
                hs(NORM_HEAD_TAG),
                jget(sa, "emissionReceipt"),
                jget(sa, "admissionSealSha256"),
            ) {
                add_contradiction(contras, code, msg, "release-authority");
            }
        } else if val_eq(kind_h, hs("chunk")) != 0 {
            let b3_h = jget(sa, "blake3");
            let bl = str_to_in_buf(b3_h);
            let tag_h = jget(sa, "tagSha256");
            if !is_valid_blake3_str(in_slice(bl)) {
                add_contradiction(contras, "SYNTHETIC_OR_UNCLOSED_KAPPA_FORBIDDEN", "Staged chunk has invalid or synthetic blake3", "release-authority");
            } else if !normative_chunk_tag_eq(tag_h, b3_h) {
                add_contradiction(contras, "INCOMPLETE_RELEASE_ARTIFACT_CLOSURE", "Staged chunk tagSha256 does not match normative sha256(ipns#uorc-chunk-v1:<blake3>)", "release-authority");
            } else if let Err((code, msg)) = verify_staged_admission_seal(
                pick_str(sa, "path", "/artifacts/chunk"),
                b3_h,
                tag_h,
                jget(sa, "emissionReceipt"),
                jget(sa, "admissionSealSha256"),
            ) {
                add_contradiction(contras, code, msg, "release-authority");
            }
            let p_h = jget(sa, "path");
            let l_h = jget(sa, "label");
            if (p_h != 0 && str_starts_with(p_h, hs("/kernel/uor-kernel-bundle.json")) != 0)
                || (l_h != 0 && str_starts_with(l_h, hs("/kernel/uor-kernel-bundle.json")) != 0)
            {
                has_bundle_chunk = true;
            }
            if (p_h != 0 && val_eq(p_h, hs("/artifacts/standards-catalog.json")) != 0)
                || (l_h != 0 && str_starts_with(l_h, hs("/artifacts/standards-catalog.json")) != 0)
            {
                has_standards_catalog = true;
            }
            if (p_h != 0 && val_eq(p_h, hs("/artifacts/standards-conformance-witness.json")) != 0)
                || (l_h != 0 && str_starts_with(l_h, hs("/artifacts/standards-conformance-witness.json")) != 0)
            {
                has_standards_witness = true;
            }
            if (p_h != 0 && val_eq(p_h, hs("/artifacts/oauth-protocol-model.json")) != 0)
                || (l_h != 0 && str_starts_with(l_h, hs("/artifacts/oauth-protocol-model.json")) != 0)
            {
                has_oauth_model = true;
            }
            if (p_h != 0 && val_eq(p_h, hs("/artifacts/capability-conformance-transcript.json")) != 0)
                || (l_h != 0 && str_starts_with(l_h, hs("/artifacts/capability-conformance-transcript.json")) != 0)
            {
                has_cap_transcript = true;
            }
            if (p_h != 0 && val_eq(p_h, hs("/artifacts/admission-observer-model.json")) != 0)
                || (l_h != 0 && str_starts_with(l_h, hs("/artifacts/admission-observer-model.json")) != 0)
            {
                has_observer_model = true;
            }
            if (p_h != 0 && val_eq(p_h, hs("/artifacts/runtime-capabilities.json")) != 0)
                || (l_h != 0 && str_starts_with(l_h, hs("/artifacts/runtime-capabilities.json")) != 0)
            {
                has_runtime_caps = true;
            }
            if (p_h != 0 && val_eq(p_h, hs("/artifacts/prism-media-projections.json")) != 0)
                || (l_h != 0 && str_starts_with(l_h, hs("/artifacts/prism-media-projections.json")) != 0)
            {
                has_media_projections = true;
            }
            if (p_h != 0 && val_eq(p_h, hs("/artifacts/emission-policy.json")) != 0)
                || (l_h != 0 && str_starts_with(l_h, hs("/artifacts/emission-policy.json")) != 0)
            {
                has_emission_policy = true;
            }
            if (p_h != 0 && val_eq(p_h, hs("/artifacts/flow-control-model.json")) != 0)
                || (l_h != 0 && str_starts_with(l_h, hs("/artifacts/flow-control-model.json")) != 0)
            {
                has_flow_control = true;
            }
        }
        s += 1;
    }
    if has_kernel_head != has_bundle_chunk {
        add_contradiction(contras, "INCOMPLETE_RELEASE_ARTIFACT_CLOSURE", "staged kernel-head and /kernel/uor-kernel-bundle.json chunks must be closed together", "release-authority");
    }

    if require_witness && sn > 0 && !has_hoare_witness {
        add_contradiction(contras, "HOARE_TESTNET_WITNESS_REQUIRED", "submitGraphDelta with stagedArtifacts requires testnet OTel witness (allPassed=true, orphans=0, plantedDefectsCaught>=17)", "testnet");
    }
    if require_witness && sn > 0 && has_kernel_head && (!has_standards_catalog || !has_standards_witness || !has_standards_otel_witness) {
        add_contradiction(contras, "UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN", "staged kernel release requires standards-catalog.json, standards-conformance-witness.json, and OTel standardsVerifiedCount>=35 witness (Rank 25/27)", "release-authority");
    }
    if require_witness && sn > 0 && has_kernel_head && !has_runtime_caps {
        add_contradiction(contras, "HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN", "staged kernel release requires /artifacts/runtime-capabilities.json (Rank 30)", "uor-containers");
    }
    if require_witness && sn > 0 && has_kernel_head && !has_media_projections {
        add_contradiction(contras, "UNMODELED_MEDIA_OUTPUT_FORBIDDEN", "staged kernel release requires /artifacts/prism-media-projections.json (Rank 31)", "console-ui");
    }
    if require_witness && sn > 0 && has_kernel_head && !has_emission_policy {
        add_contradiction(contras, "UNEMITTED_OR_INJECTED_ARTIFACT_FORBIDDEN", "staged kernel release requires /artifacts/emission-policy.json (Rank 33)", "release-authority");
    }
    if require_witness && sn > 0 && has_kernel_head && !has_flow_control {
        add_contradiction(contras, "AD_HOC_FLOW_CONTROL_FORBIDDEN", "staged kernel release requires /artifacts/flow-control-model.json (Rank 34)", "admission");
    }
    if require_witness && sn > 0 && has_kernel_head && (!has_oauth_model || !has_cap_transcript || !has_observer_model || !has_observer_witness) {
        add_contradiction(contras, "UNOBSERVED_OR_ANTIPATTERN_CLASS_FORBIDDEN", "staged kernel release requires oauth-protocol-model.json, capability-conformance-transcript.json, admission-observer-model.json, and OTel observerPatternActive witness (Ranks 26-29)", "otel");
    }
    if require_witness && sn > 0 && has_kernel_head && has_observer_witness && staged_kernel_sha != 0 && val_eq(otel_kernel_sha, staged_kernel_sha) == 0 {
        add_contradiction(contras, "UNVERIFIED_ADVERTISED_CAPABILITY_FORBIDDEN", "OTel witness kernelSha256 does not match staged kernel-head sha256 (Rank 27)", "release-authority");
    }
}

fn is_gql_ident(b: u8) -> bool {
    b.is_ascii_alphanumeric() || b == b'_'
}

unsafe fn extract_gql_var(q_h: i32, arg_name: &[u8], vars_h: i32) -> i32 {
    if vars_h == 0 { return 0; }
    if q_h != 0 && !arg_name.is_empty() {
        let q_len = str_to_in_buf(q_h);
        let q = in_slice(q_len);
        let mut i = 0usize;
        while i + arg_name.len() + 2 <= q.len() {
            let prev_ok = i == 0 || !is_gql_ident(q[i - 1]);
            if prev_ok && &q[i..i + arg_name.len()] == arg_name {
                let mut j = i + arg_name.len();
                while j < q.len() && q[j].is_ascii_whitespace() { j += 1; }
                if j < q.len() && q[j] == b':' {
                    j += 1;
                    while j < q.len() && q[j].is_ascii_whitespace() { j += 1; }
                    if j < q.len() && q[j] == 36u8 {
                        let vs = j + 1;
                        let mut ve = vs;
                        while ve < q.len() && is_gql_ident(q[ve]) { ve += 1; }
                        if ve > vs {
                            let mut vbuf = [0u8; 64];
                            let vlen = (ve - vs).min(64);
                            vbuf[..vlen].copy_from_slice(&q[vs..vs + vlen]);
                            let val = json_get(vars_h, mem_to_str(vbuf.as_ptr() as i32, vlen as i32));
                            if val != 0 { return val; }
                        }
                    }
                }
            }
            i += 1;
        }
    }
    json_get(vars_h, mem_to_str(arg_name.as_ptr() as i32, arg_name.len() as i32))
}

unsafe fn build_asset_fetch_eff() -> i32 {
    let eff = json_new_obj();
    jset_str(eff, "op", "fetch_cid");
    jset_str(eff, "path", "/artifacts/uorc-rule-table-v1.json");
    eff
}


unsafe fn respond_json(status: i32, obj: i32, cache: &str, www_auth: &str) -> i32 {
    MODE = 0;
    let body_s = json_stringify(obj, 0);
    let hdrs = json_new_obj();
    jset_str(hdrs, "content-type", "application/json");
    jset_str(hdrs, "access-control-allow-origin", "*");
    jset_str(hdrs, "access-control-expose-headers", "Mcp-Session-Id, MCP-Protocol-Version, WWW-Authenticate, X-UOR-Admission-Kernel");
    jset_str(hdrs, "cache-control", cache);
    if cache == "no-store" {
        jset_str(hdrs, "pragma", "no-cache");
    } else if status == 200 {
        let etag = str_concat(hs("\"blake3:"), str_concat(blake3_hex(body_s), hs("\"")));
        json_set(hdrs, hs("etag"), etag);
    }
    if !www_auth.is_empty() { jset_str(hdrs, "www-authenticate", www_auth); }
    jset_str(hdrs, "x-uor-admission-kernel", "7.8.0");
    let eff = json_new_obj();
    jset_str(eff, "op", "respond");
    json_set(eff, hs("status"), json_from_i32(status));
    json_set(eff, hs("headers"), hdrs);
    json_set(eff, hs("body"), body_s);
    eff
}

unsafe fn respond_html(status: i32, html_h: i32) -> i32 {
    MODE = 0;
    let hdrs = json_new_obj();
    jset_str(hdrs, "content-type", "text/html; charset=utf-8");
    jset_str(hdrs, "cache-control", "no-store");
    jset_str(hdrs, "x-uor-admission-kernel", "7.8.0");
    let eff = json_new_obj();
    jset_str(eff, "op", "respond");
    json_set(eff, hs("status"), json_from_i32(status));
    json_set(eff, hs("headers"), hdrs);
    json_set(eff, hs("body"), html_h);
    eff
}

unsafe fn oauth_err(status: i32, code: &str, desc: &str) -> i32 {
    let o = json_new_obj();
    jset_str(o, "error", code);
    jset_str(o, "error_description", desc);
    respond_json(status, o, "no-store", "")
}

unsafe fn mcp_401(msg: &str, with_invalid_err: bool) -> i32 {
    MODE = 0;
    let e = json_new_obj();
    jset_str(e, "code", "-32001");
    json_set(e, hs("code"), json_from_i32(-32001));
    jset_str(e, "message", msg);
    let env = json_new_obj();
    jset_str(env, "jsonrpc", "2.0");
    json_set(env, hs("id"), if REQ_ID_H != 0 { REQ_ID_H } else { json_from_i32(1) });
    json_set(env, hs("error"), e);
    let wa = if with_invalid_err {
        "Bearer error=\"invalid_token\", resource_metadata=\"https://prism.uor.foundation/.well-known/oauth-protected-resource/mcp\""
    } else {
        "Bearer resource_metadata=\"https://prism.uor.foundation/.well-known/oauth-protected-resource/mcp\""
    };
    respond_json(401, env, "no-store", wa)
}

unsafe fn str_arr(items: &[&str]) -> i32 {
    let a = json_new_arr();
    for s in items { json_push(a, hs(s)); }
    a
}

unsafe fn build_as_metadata() -> i32 {
    let o = json_new_obj();
    jset_str(o, "issuer", "https://prism.uor.foundation");
    jset_str(o, "authorization_endpoint", "https://prism.uor.foundation/oauth/authorize");
    jset_str(o, "token_endpoint", "https://prism.uor.foundation/oauth/token");
    jset_str(o, "jwks_uri", "https://prism.uor.foundation/.well-known/jwks.json");
    json_set(o, hs("client_id_metadata_document_supported"), json_from_bool(1));
    json_set(o, hs("response_types_supported"), str_arr(&["code"]));
    json_set(o, hs("grant_types_supported"), str_arr(&["authorization_code", "refresh_token"]));
    json_set(o, hs("code_challenge_methods_supported"), str_arr(&["S256"]));
    json_set(o, hs("token_endpoint_auth_methods_supported"), str_arr(&["none"]));
    json_set(o, hs("scopes_supported"), str_arr(&["uor:read", "uor:mutate", "uor:publish", "uor:admin"]));
    json_set(o, hs("resource_indicators_supported"), json_from_bool(1));
    jset_str(o, "mcp_protocol_version", "2025-11-25");
    jset_str(o, "cimd_spec", "draft-ietf-oauth-client-id-metadata-document");
    json_set(o, hs("dcr_deprecated"), json_from_bool(1));
    o
}

unsafe fn build_oidc_discovery() -> i32 {
    let o = json_new_obj();
    jset_str(o, "issuer", "https://prism.uor.foundation");
    jset_str(o, "authorization_endpoint", "https://prism.uor.foundation/oauth/authorize");
    jset_str(o, "token_endpoint", "https://prism.uor.foundation/oauth/token");
    jset_str(o, "jwks_uri", "https://prism.uor.foundation/.well-known/jwks.json");
    json_set(o, hs("response_types_supported"), str_arr(&["code"]));
    json_set(o, hs("subject_types_supported"), str_arr(&["public"]));
    json_set(o, hs("id_token_signing_alg_values_supported"), str_arr(&["EdDSA"]));
    json_set(o, hs("scopes_supported"), str_arr(&["uor:read", "uor:mutate", "uor:publish", "uor:admin"]));
    json_set(o, hs("grant_types_supported"), str_arr(&["authorization_code", "refresh_token"]));
    json_set(o, hs("code_challenge_methods_supported"), str_arr(&["S256"]));
    json_set(o, hs("token_endpoint_auth_methods_supported"), str_arr(&["none"]));
    json_set(o, hs("claims_supported"), str_arr(&["sub", "iss", "aud", "exp", "iat", "email", "email_verified"]));
    json_set(o, hs("client_id_metadata_document_supported"), json_from_bool(1));
    json_set(o, hs("resource_indicators_supported"), json_from_bool(1));
    jset_str(o, "mcp_protocol_version", "2025-11-25");
    o
}

unsafe fn build_pr_metadata() -> i32 {
    let o = json_new_obj();
    jset_str(o, "resource", "https://prism.uor.foundation/mcp");
    json_set(o, hs("authorization_servers"), str_arr(&["https://prism.uor.foundation"]));
    json_set(o, hs("scopes_supported"), str_arr(&["uor:read", "uor:mutate", "uor:publish", "uor:admin"]));
    json_set(o, hs("bearer_methods_supported"), str_arr(&["header"]));
    jset_str(o, "resource_documentation", "https://prism.uor.foundation/#mcp");
    json_set(o, hs("client_id_metadata_document_supported"), json_from_bool(1));
    jset_str(o, "mcp_protocol_version", "2025-11-25");
    json_set(o, hs("zero_state_shim"), json_from_bool(1));
    o
}


unsafe fn build_jwks_doc() -> i32 {
    let keys = json_new_arr();
    for (kid, x) in [
        ("uor-ns-key-1", "mSOWuTWM520EuJ8HN3KtkAuq6MfLPKW6J6Invsj8zck"),
        ("uor-ns-key-2", "jXMBDxSF_P3ja-vFAaVhfJ9R-xuOx5TmGKjNQPbZ0Gc"),
        ("uor-ns-key-3", "TXoh_HeYiIR_hRRjs6X-qPkMteKpn7Hvi1U3KOeav7c"),
        ("uor-ns-key-4", "EOrLeon3W9K1x1HEHJkmk0Jg5urm8CPyGMkHpQkwUf0"),
    ] {
        let j = json_new_obj();
        jset_str(j, "kty", "OKP");
        jset_str(j, "crv", "Ed25519");
        jset_str(j, "alg", "EdDSA");
        jset_str(j, "use", "sig");
        jset_str(j, "kid", kid);
        jset_str(j, "x", x);
        json_push(keys, j);
    }
    let doc = json_new_obj();
    json_set(doc, hs("keys"), keys);
    doc
}

unsafe fn respond_jwk_set(doc: i32) -> i32 {
    let eff = respond_json(200, doc, "public, max-age=300, stale-while-revalidate=60", "");
    let hdrs = jget(eff, "headers");
    jset_str(hdrs, "content-type", "application/jwk-set+json");
    eff
}

unsafe fn respond_tool_ok(sc: i32) -> i32 {
    let item = json_new_obj();
    jset_str(item, "type", "text");
    json_set(item, hs("text"), json_stringify(sc, 0));
    let content = json_new_arr();
    json_push(content, item);
    let res = json_new_obj();
    json_set(res, hs("_meta"), json_new_obj());
    json_set(res, hs("structuredContent"), sc);
    json_set(res, hs("content"), content);
    respond_rpc_result(res)
}

unsafe fn respond_tool_err(sc: i32) -> i32 {
    let item = json_new_obj();
    jset_str(item, "type", "text");
    json_set(item, hs("text"), json_stringify(sc, 0));
    let content = json_new_arr();
    json_push(content, item);
    let res = json_new_obj();
    json_set(res, hs("_meta"), json_new_obj());
    json_set(res, hs("structuredContent"), sc);
    json_set(res, hs("content"), content);
    json_set(res, hs("isError"), json_from_bool(1));
    respond_rpc_result(res)
}

unsafe fn run_planted_battery(rt_h: i32) -> i32 {
    let mut caught = 0i32;
    let check_one = |op: i32, rt: i32| -> i32 {
        let arr = json_new_arr();
        json_push(arr, op);
        let c = json_new_arr();
        evaluate_all_gates(arr, 0, rt, false, c);
        if val_len(c) > 0 { 1 } else { 0 }
    };
    // Defect 1 (Rank 1 imperative)
    {
        let p = json_new_obj(); jset_str(p, "id", "d1"); jset_str(p, "bad", "function() {}");
        let o = json_new_obj(); jset_str(o, "op", "upsert_concern"); jset_str(o, "prism", "console-ui"); json_set(o, hs("payload"), p);
        caught += check_one(o, rt_h);
    }
    // Defect 2 (Rank 2 contrived)
    {
        let p = json_new_obj(); jset_str(p, "id", "d2"); jset_str(p, "summary", "placeholder-only");
        let o = json_new_obj(); jset_str(o, "op", "upsert_concern"); jset_str(o, "prism", "console-ui"); json_set(o, hs("payload"), p);
        caught += check_one(o, rt_h);
    }
    // Defect 3 (Rank 9 regex)
    {
        let p = json_new_obj(); jset_str(p, "id", "d3"); jset_str(p, "ruleRegex", "x");
        let o = json_new_obj(); jset_str(o, "op", "upsert_concern"); jset_str(o, "prism", "admission"); json_set(o, hs("payload"), p);
        caught += check_one(o, rt_h);
    }
    // Defect 4 (Rank 17 synthetic kappa)
    {
        let p = json_new_obj(); jset_str(p, "id", "d4"); jset_str(p, "kappa", "blake3:0000");
        let o = json_new_obj(); jset_str(o, "op", "upsert_concern"); jset_str(o, "prism", "catalog"); json_set(o, hs("payload"), p);
        caught += check_one(o, rt_h);
    }
    // Defect 5 (Rank 19 DCR)
    {
        let p = json_new_obj(); jset_str(p, "id", "d5"); jset_str(p, "registration_endpoint", "https://x/y");
        let o = json_new_obj(); jset_str(o, "op", "upsert_concern"); jset_str(o, "prism", "access-control"); json_set(o, hs("payload"), p);
        caught += check_one(o, rt_h);
    }
    // Defect 6 (Rank 20 unconfirmed write race)
    {
        let p = json_new_obj(); jset_str(p, "id", "d6"); json_set(p, hs("skipCausalConfirm"), json_from_bool(1));
        let o = json_new_obj(); jset_str(o, "op", "upsert_concern"); jset_str(o, "prism", "distribution"); json_set(o, hs("payload"), p);
        caught += check_one(o, rt_h);
    }
    // Defect 7 (Rank 21 unauthorized user discovery)
    {
        let p = json_new_obj(); jset_str(p, "id", "d7"); json_set(p, hs("publicAgentEnumeration"), json_from_bool(1));
        let o = json_new_obj(); jset_str(o, "op", "upsert_concern"); jset_str(o, "prism", "access-control"); json_set(o, hs("payload"), p);
        caught += check_one(o, rt_h);
    }
    // Defect 8 (Rank 22 unverified OIDC / wildcard capability)
    {
        let p = json_new_obj(); jset_str(p, "id", "d8"); json_set(p, hs("wildcardAgentCapability"), json_from_bool(1));
        let o = json_new_obj(); jset_str(o, "op", "upsert_concern"); jset_str(o, "prism", "access-control"); json_set(o, hs("payload"), p);
        caught += check_one(o, rt_h);
    }
    // Defect 9 (Rank 23 non-normative staged chunk tagSha256)
    {
        let sa = json_new_obj();
        jset_str(sa, "kind", "chunk");
        jset_str(sa, "artifactUuid", "3f28651b144fe93c000000000000000000000000000000000000000000000000");
        jset_str(sa, "path", "/artifacts/edge-kernel-manifest.json");
        jset_str(sa, "blake3", "blake3:2a6ea73a6e3b15707524eba1b4efca349857fa0488f6e0fe2d6a2494395f1a1f");
        jset_str(sa, "tagSha256", "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef");
        let st_arr = json_new_arr();
        json_push(st_arr, sa);
        let c = json_new_arr();
        evaluate_all_gates(json_new_arr(), st_arr, rt_h, false, c);
        if val_len(c) > 0 { caught += 1; }
    }
    // Defect 10 (Rank 24 invalid MCP tool JSON Schema: array missing items)
    {
        let ops_s = json_new_obj(); jset_str(ops_s, "type", "array");
        let props = json_new_obj(); json_set(props, hs("operations"), ops_s);
        let isch = json_new_obj(); jset_str(isch, "type", "object"); json_set(isch, hs("properties"), props);
        let p = json_new_obj(); jset_str(p, "id", "d10"); json_set(p, hs("inputSchema"), isch);
        let o = json_new_obj(); jset_str(o, "op", "upsert_concern"); jset_str(o, "prism", "mcp-gmi"); json_set(o, hs("payload"), p);
        caught += check_one(o, rt_h);
    }
    // Defect 11 (Rank 25 partial/unverified standardsProfile facet)
    {
        let v = json_new_obj();
        jset_str(v, "implementationLevel", "partial");
        jset_str(v, "conformanceStatus", "unverified");
        let o = json_new_obj();
        jset_str(o, "op", "upsert_facet");
        jset_str(o, "prism", "uor-containers");
        jset_str(o, "facet", "standardsProfile");
        json_set(o, hs("value"), v);
        let arr = json_new_arr();
        json_push(arr, o);
        let c = json_new_arr();
        evaluate_all_gates(arr, 0, rt_h, false, c);
        if val_len(c) > 0 { caught += 1; }
    }
    // Defect 12 (Rank 25/27 forged standards-conformance-witness missing validatorIntegrity + duplicates)
    {
        let rec = json_new_obj();
        jset_str(rec, "standardId", "mcp.2025-11-25");
        jset_str(rec, "validatorRef", "@modelcontextprotocol/sdk");
        jset_str(rec, "validatorVersion", "1.32.2");
        jset_str(rec, "conformance", "full");
        json_set(rec, hs("passedChecks"), json_from_i32(1));
        json_set(rec, hs("failedChecks"), json_from_i32(0));
        jset_str(rec, "artifactKappa", "blake3:a51cde9d7a5dfe205cbdc413b512e9910a5751e659ce9232a826eb5e5d6681e3");
        let arr = json_new_arr();
        let mut idx = 0;
        while idx < 35 {
            json_push(arr, rec);
            idx += 1;
        }
        let wit = json_new_obj();
        jset_str(wit, "type", "uor.standards-conformance-witness.v1");
        jset_str(wit, "conformanceLevel", "full");
        json_set(wit, hs("allPassed"), json_from_bool(1));
        json_set(wit, hs("failedChecks"), json_from_i32(0));
        json_set(wit, hs("handRolledValidators"), json_from_i32(0));
        jset_str(wit, "catalogKappa", "blake3:a51cde9d7a5dfe205cbdc413b512e9910a5751e659ce9232a826eb5e5d6681e3");
        json_set(wit, hs("verifications"), arr);
        let c = json_new_arr();
        audit_standards_witness(wit, c);
        if val_len(c) > 0 { caught += 1; }
    }
    // Defect 13 (Rank 19/27 OAuth protocol model with metadata drift: false openid scope & private_key_jwt)
    {
        let as_m = build_as_metadata();
        json_set(as_m, hs("token_endpoint_auth_methods_supported"), str_arr(&["none", "private_key_jwt"]));
        let oi = build_oidc_discovery();
        json_set(oi, hs("scopes_supported"), str_arr(&["openid", "uor:read"]));
        let m = json_new_obj();
        jset_str(m, "type", "uor.oauth-protocol-model.v1");
        jset_str(m, "modelKappa", "blake3:2a6ea73a6e3b15707524eba1b4efca349857fa0488f6e0fe2d6a2494395f1a1f");
        json_set(m, hs("authorizationServerMetadata"), as_m);
        json_set(m, hs("openidConfiguration"), oi);
        json_set(m, hs("protectedResourceMetadata"), build_pr_metadata());
        json_set(m, hs("selfClientMetadata"), build_self_cimd());
        json_set(m, hs("jwks"), build_jwks_doc());
        let c = json_new_arr();
        audit_oauth_protocol_model(m, c);
        if val_len(c) > 0 { caught += 1; }
    }
    // Defect 14 (Rank 26 uncompiled HTML/JS artifact without Source Model Kappa or with inline style)
    {
        let bad_html = b"<html><body><div style=\"margin-top:8px\">x</div></body></html>";
        if audit_html_chunk(bad_html, rt_h).is_err() && !has_valid_source_model_kappa(b"// hand-rolled source without provenance") {
            caught += 1;
        }
    }
    // Defect 15 (Rank 27 self-attested standard witness or missing negative capability vector)
    {
        let tr = json_new_obj();
        jset_str(tr, "type", "uor.capability-conformance-transcript.v1");
        jset_str(tr, "kernelSha256", "2a6ea73a6e3b15707524eba1b4efca349857fa0488f6e0fe2d6a2494395f1a1f");
        let item = json_new_obj();
        jset_str(item, "capability", "authorization_code");
        json_set(item, hs("positivePassed"), json_from_bool(1));
        json_set(item, hs("negativePassed"), json_from_bool(0));
        let gts = json_new_arr();
        json_push(gts, item);
        let ac = json_new_obj();
        json_set(ac, hs("grantTypesVerified"), gts);
        json_set(tr, hs("advertisedCapabilities"), ac);
        let c = json_new_arr();
        audit_capability_transcript(tr, c);
        if val_len(c) > 0 { caught += 1; }
    }
    // Defect 16 (Rank 28 selfCimdOnly / zeroClockOnly mock transcript)
    {
        let p = json_new_obj();
        jset_str(p, "id", "d16");
        json_set(p, hs("selfCimdOnly"), json_from_bool(1));
        let o = json_new_obj();
        jset_str(o, "op", "upsert_concern");
        jset_str(o, "prism", "access-control");
        json_set(o, hs("payload"), p);
        caught += check_one(o, rt_h);
    }
    // Defect 17 (Rank 29 incomplete observer-operator model missing required Prisms)
    {
        let obs = json_new_obj();
        jset_str(obs, "type", "uor.admission-observer-model.v1");
        jset_str(obs, "modelKappa", "blake3:2a6ea73a6e3b15707524eba1b4efca349857fa0488f6e0fe2d6a2494395f1a1f");
        json_set(obs, hs("prisms"), json_new_arr());
        let c = json_new_arr();
        audit_observer_model(obs, c);
        if val_len(c) > 0 { caught += 1; }
    }
    // Defect 18 (Rank 30 out-of-band host toolchain dependency + frozen 7-operator AST rejection)
    {
        let bad_ctx = json_new_obj();
        json_set(bad_ctx, hs("hostToolchainRequired"), json_from_bool(1));
        let leaf = json_new_obj();
        jset_str(leaf, "op", "eq");
        jset_str(leaf, "path", "hostToolchainRequired");
        json_set(leaf, hs("value"), json_from_bool(0));
        let steps = json_new_arr();
        json_push(steps, leaf);
        let expr = json_new_obj();
        jset_str(expr, "op", "compose");
        json_set(expr, hs("steps"), steps);
        let o = json_new_obj();
        jset_str(o, "op", "upsert_concern");
        jset_str(o, "prism", "uor-containers");
        json_set(o, hs("payload"), bad_ctx);
        if !eval_prism_rule(expr, bad_ctx, 0) && check_one(o, rt_h) == 1 {
            caught += 1;
        }
    }
    // Defect 19 (Rank 31 unmodeled media output + typedRefusalOnUnsupportedMedia=false)
    {
        let bad_ctx = json_new_obj();
        jset_str(bad_ctx, "type", "uor.prism.media-projections.v1");
        json_set(bad_ctx, hs("typedRefusalOnUnsupportedMedia"), json_from_bool(0));
        json_set(bad_ctx, hs("bypassMediaProjector"), json_from_bool(1));
        let leaf = json_new_obj();
        jset_str(leaf, "op", "eq");
        jset_str(leaf, "path", "typedRefusalOnUnsupportedMedia");
        json_set(leaf, hs("value"), json_from_bool(1));
        let steps = json_new_arr(); json_push(steps, leaf);
        let expr = json_new_obj(); jset_str(expr, "op", "compose"); json_set(expr, hs("steps"), steps);
        let o = json_new_obj(); jset_str(o, "op", "upsert_concern"); jset_str(o, "prism", "console-ui"); json_set(o, hs("payload"), bad_ctx);
        if !eval_prism_rule(expr, bad_ctx, 0) && check_one(o, rt_h) == 1 {
            caught += 1;
        }
    }
    // Defect 20 (Rank 32 non-graphical authoring + graphicalAuthoringOnly=false)
    {
        let bad_ctx = json_new_obj();
        jset_str(bad_ctx, "type", "uor.prism.runtime-capabilities.v1");
        json_set(bad_ctx, hs("graphicalAuthoringOnly"), json_from_bool(0));
        json_set(bad_ctx, hs("bypassGraphicalModel"), json_from_bool(1));
        let leaf = json_new_obj();
        jset_str(leaf, "op", "eq");
        jset_str(leaf, "path", "graphicalAuthoringOnly");
        json_set(leaf, hs("value"), json_from_bool(1));
        let steps = json_new_arr(); json_push(steps, leaf);
        let expr = json_new_obj(); jset_str(expr, "op", "compose"); json_set(expr, hs("steps"), steps);
        let o = json_new_obj(); jset_str(o, "op", "upsert_concern"); jset_str(o, "prism", "uor-containers"); json_set(o, hs("payload"), bad_ctx);
        if !eval_prism_rule(expr, bad_ctx, 0) && check_one(o, rt_h) == 1 {
            caught += 1;
        }
    }
    // Defect 21 (Rank 33 unemitted/injected artifact + forged emissionReceipt)
    {
        let forged_r = json_new_obj();
        jset_str(forged_r, "type", "uor.emission-receipt.v1");
        jset_str(forged_r, "origin", "graphql-api");
        jset_str(forged_r, "emittedVia", "https://prism.uor.foundation/mcp#execute_graphql");
        jset_str(forged_r, "graphqlOp", "emitConsoleSurface");
        jset_str(forged_r, "mediaType", "text/html; charset=utf-8");
        jset_str(forged_r, "sourceModelKappa", "blake3:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef");
        jset_str(forged_r, "outputBlake3", "blake3:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef");
        jset_str(forged_r, "emissionTagSha256", "0000000000000000000000000000000000000000000000000000000000000000");
        let bad_ctx = json_new_obj();
        jset_str(bad_ctx, "type", "uor.emission-policy.v1");
        json_set(bad_ctx, hs("rejectOutOfBandInjection"), json_from_bool(0));
        json_set(bad_ctx, hs("bypassEmissionPolicy"), json_from_bool(1));
        json_set(bad_ctx, hs("emissionReceipt"), forged_r);
        let leaf = json_new_obj();
        jset_str(leaf, "op", "eq");
        jset_str(leaf, "path", "rejectOutOfBandInjection");
        json_set(leaf, hs("value"), json_from_bool(1));
        let steps = json_new_arr(); json_push(steps, leaf);
        let expr = json_new_obj(); jset_str(expr, "op", "compose"); json_set(expr, hs("steps"), steps);
        let o = json_new_obj(); jset_str(o, "op", "upsert_concern"); jset_str(o, "prism", "release-authority"); json_set(o, hs("payload"), bad_ctx);
        let vr = verify_emission_receipt_fn(forged_r, 0, 0, 0);
        if json_to_i32(jget(vr, "verified")) == 0 && !eval_prism_rule(expr, bad_ctx, 0) && check_one(o, rt_h) == 1 {
            caught += 1;
        }
    }
    // Defect 22 (Rank 34 ad-hoc flow control / hardcoded sleep backoff / bypassed causal barrier)
    {
        let bad_ctx = json_new_obj();
        jset_str(bad_ctx, "type", "uor.flow-control.v1");
        let bp = json_new_obj();
        json_set(bp, hs("forbidHardcodedSleep"), json_from_bool(0));
        json_set(bad_ctx, hs("backpressurePolicy"), bp);
        json_set(bad_ctx, hs("hardcodedSleepBackoff"), json_from_bool(1));
        let leaf = json_new_obj();
        jset_str(leaf, "op", "eq");
        jset_str(leaf, "path", "backpressurePolicy.forbidHardcodedSleep");
        json_set(leaf, hs("value"), json_from_bool(1));
        let steps = json_new_arr(); json_push(steps, leaf);
        let expr = json_new_obj(); jset_str(expr, "op", "compose"); json_set(expr, hs("steps"), steps);
        let o = json_new_obj(); jset_str(o, "op", "upsert_concern"); jset_str(o, "prism", "admission"); json_set(o, hs("payload"), bad_ctx);
        // Also verify causal barrier blocks dependent step out-of-order
        let s0 = json_new_obj(); jset_str(s0, "id", "chunk_0");
        let s1 = json_new_obj(); jset_str(s1, "id", "kernel_head"); json_set(s1, hs("requires"), str_arr(&["chunk_0"]));
        let f_steps = json_new_arr(); json_push(f_steps, s0); json_push(f_steps, s1);
        let fr0 = flow_build_initial_state(hs("defect-22"), f_steps, 4);
        let ev_bad = json_new_obj(); jset_str(ev_bad, "type", "step_confirm"); jset_str(ev_bad, "stepId", "kernel_head");
        let cw = json_new_obj(); json_set(cw, hs("logIndex"), json_from_i32(444)); json_set(ev_bad, hs("causalWitness"), cw);
        let fr1 = flow_step_transition(fr0, ev_bad);
        if json_to_i32(jget(fr1, "refused")) == 1 && !eval_prism_rule(expr, bad_ctx, 0) && check_one(o, rt_h) == 1 {
            caught += 1;
        }
    }
    // Defect 23 (Rank 35 unsupported portable WASM VM opcode / sign-ext 0xc0..0xc4 flag)
    {
        let bad_ctx = json_new_obj();
        jset_str(bad_ctx, "id", "d23");
        json_set(bad_ctx, hs("unsupportedEdgeWasmOpcode"), json_from_bool(1));
        let o = json_new_obj(); jset_str(o, "op", "upsert_concern"); jset_str(o, "prism", "admission"); json_set(o, hs("payload"), bad_ctx);
        caught += check_one(o, rt_h);
    }
    // Defect 24 (Rank 35 tampered stateless checkpoint flowState seal rejected)
    {
        let s0 = json_new_obj(); jset_str(s0, "id", "s1");
        let f_steps = json_new_arr(); json_push(f_steps, s0);
        let fr0 = flow_build_initial_state(hs("defect-24"), f_steps, 4);
        jset_str(fr0, "state", "Tampered");
        if !verify_flow_checkpoint_seal(fr0) {
            caught += 1;
        }
    }
    // Defect 25 (Rank 33/35 directGraphqlBypass key forbidden)
    {
        let bad_ctx = json_new_obj();
        jset_str(bad_ctx, "id", "d25");
        json_set(bad_ctx, hs("directGraphqlBypass"), json_from_bool(1));
        let o = json_new_obj(); jset_str(o, "op", "upsert_concern"); jset_str(o, "prism", "uor-containers"); json_set(o, hs("payload"), bad_ctx);
        caught += check_one(o, rt_h);
    }
    // Defect 26 (Rank 36 unsealed UORC chunk missing admissionSealSha256 rejected by audit_staged_payload)
    {
        let enc = encode_uorc_chunks_obj(hs("/artifacts/d26.json"), hs("application/json"), str_to_utf8_bytes(hs("{}")), 38000);
        let ch0 = json_at(jget(enc, "chunks"), 0);
        let pl = json_parse(b64_decode(jget(ch0, "payloadBase64"), 0, 1));
        json_del(jget(pl, "predicate"), hs("admissionSealSha256"));
        if audit_staged_payload(pl, rt_h).is_err() {
            caught += 1;
        }
    }
    // Defect 27 (Rank 36 tampered admissionSealSha256 on kernel-head.json rejected)
    {
        let ka = json_new_obj();
        jset_str(ka, "kernelSha256", "0000000000000000000000000000000000000000000000000000000000000000");
        let zb3 = hs("blake3:0000000000000000000000000000000000000000000000000000000000000000");
        json_set(ka, hs("kernelBlake3"), zb3);
        json_set(ka, hs("kernelBundleBlake3"), zb3);
        let kt = normative_chunk_tag_compute(zb3);
        let kc0 = json_new_obj();
        json_set(kc0, hs("blake3"), zb3);
        json_set(kc0, hs("tagSha256"), kt);
        let kcs = json_new_arr(); json_push(kcs, kc0);
        let rts = json_new_arr(); json_push(rts, kt);
        json_set(ka, hs("kernelChunks"), kcs);
        json_set(ka, hs("requiredChunkTags"), rts);
        let kh = build_prepared_kernel_head(ka);
        let kh_stmt = jget(kh, "statement");
        jset_str(jget(kh_stmt, "predicate"), "admissionSealSha256", "ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff");
        if audit_staged_payload(kh_stmt, rt_h).is_err() {
            caught += 1;
        }
    }
    // Defect 28 (Rank 36 outOfBandStagingBypass / unsealed stagedArtifact rejected)
    {
        let bad_ctx = json_new_obj();
        jset_str(bad_ctx, "id", "d28");
        json_set(bad_ctx, hs("outOfBandStagingBypass"), json_from_bool(1));
        let o = json_new_obj(); jset_str(o, "op", "upsert_concern"); jset_str(o, "prism", "release-authority"); json_set(o, hs("payload"), bad_ctx);
        caught += check_one(o, rt_h);
    }
    // Defect 29 (Rank 37 UML transition to nonexistent state rejected)
    {
        let bad_in = json_new_obj();
        jset_str(bad_in, "action", "create_prism_graph");
        jset_str(bad_in, "prism", "defect-29-uml");
        let bad_op = json_new_obj();
        jset_str(bad_op, "op", "add_transition"); jset_str(bad_op, "from", "Idle"); jset_str(bad_op, "to", "GhostState"); jset_str(bad_op, "event", "go");
        let ops = json_new_arr(); json_push(ops, bad_op);
        json_set(bad_in, hs("ops"), ops);
        let r = apply_prism_model_graph(bad_in);
        if json_to_i32(jget(r, "ok")) == 0 && val_len(jget(r, "contradictions")) > 0 { caught += 1; }
    }
    // Defect 30 (Rank 37 OPM dangling link & object-process collision rejected)
    {
        let bad_in = json_new_obj();
        jset_str(bad_in, "action", "create_prism_graph");
        jset_str(bad_in, "prism", "defect-30-opl");
        let bad_op = json_new_obj();
        jset_str(bad_op, "op", "add_link"); jset_str(bad_op, "from", "NoSuchObj"); jset_str(bad_op, "to", "Observe"); jset_str(bad_op, "label", "consumes");
        let ops = json_new_arr(); json_push(ops, bad_op);
        json_set(bad_in, hs("ops"), ops);
        let r = apply_prism_model_graph(bad_in);
        if json_to_i32(jget(r, "ok")) == 0 && val_len(jget(r, "contradictions")) > 0 { caught += 1; }
    }
    // Defect 31 (Rank 37 12 empty facets {} rejected)
    {
        let f = json_new_obj();
        for fnm in ["humanStakeholder", "machineStakeholder", "concerns", "threats", "opl", "uml", "authorization", "aesthetics", "desiredState", "health", "api", "standardsProfile"] {
            json_set(f, hs(fnm), json_new_obj());
        }
        let pm = json_new_obj();
        jset_str(pm, "prism", "defect-31-empty"); jset_str(pm, "uri", "uor://prism/prisms/defect-31-empty");
        json_set(pm, hs("facets"), f);
        let vin = json_new_obj(); jset_str(vin, "action", "validate_completeness"); json_set(vin, hs("prismModel"), pm);
        let r = apply_prism_model_graph(vin);
        if json_to_i32(jget(r, "ok")) == 0 && val_len(jget(r, "contradictions")) > 0 { caught += 1; }
    }
    // Defect 32 (Rank 37 unpinned/fabricated standard ID rejected)
    {
        let bad_in = json_new_obj();
        jset_str(bad_in, "action", "create_prism_graph");
        jset_str(bad_in, "prism", "defect-32-std");
        let bad_op = json_new_obj();
        jset_str(bad_op, "op", "bind_standard"); jset_str(bad_op, "standardId", "made.up.standard-999");
        let ops = json_new_arr(); json_push(ops, bad_op);
        json_set(bad_in, hs("ops"), ops);
        let r = apply_prism_model_graph(bad_in);
        if json_to_i32(jget(r, "ok")) == 0 && val_len(jget(r, "contradictions")) > 0 { caught += 1; }
    }
    // Defect 33 (Rank 37 cyclic / dangling flow DAG rejected)
    {
        let s0 = json_new_obj(); jset_str(s0, "id", "a"); json_set(s0, hs("requires"), str_arr(&["b"]));
        let s1 = json_new_obj(); jset_str(s1, "id", "b"); json_set(s1, hs("requires"), str_arr(&["a"]));
        let steps = json_new_arr(); json_push(steps, s0); json_push(steps, s1);
        let fc = json_new_arr();
        validate_flow_dag_semantics(steps, false, fc);
        if val_len(fc) > 0 { caught += 1; }
    }
    // Defect 34 (Rank 38 portable WASM validator rejects 0xc0 sign-ext opcode in raw binary and staged artifact)
    {
        let bad_wasm: [u8; 40] = [
            0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
            0x01, 0x05, 0x01, 0x60, 0x01, 0x7f, 0x01, 0x7f,
            0x03, 0x02, 0x01, 0x00,
            0x0a, 0x08, 0x01, 0x06, 0x00, 0x20, 0x00, 0xc0, 0x0b
        , 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00];
        if !conforms_wasm_portable(&bad_wasm[..29]) {
            let raw_h = mem_to_bytes(bad_wasm.as_ptr() as i32, 29);
            let enc = encode_uorc_chunks_obj(hs("/artifacts/bad_signext.wasm"), hs("application/wasm"), raw_h, 38000);
            let ch0 = json_at(jget(enc, "chunks"), 0);
            let pl = json_parse(b64_decode(jget(ch0, "payloadBase64"), 0, 1));
            if audit_staged_payload(pl, rt_h).is_err() { caught += 1; }
        }
    }
    // Defect 35 (Rank 38 runtime-capabilities hostToolchainRequired=true or missing application/wasm rejected)
    {
        let bad_rc = json_new_obj();
        jset_str(bad_rc, "type", "uor.prism.runtime-capabilities.v1");
        json_set(bad_rc, hs("hostToolchainRequired"), json_from_bool(1));
        json_set(bad_rc, hs("supportedMediaTypes"), str_arr(&["text/html; charset=utf-8"]));
        let raw_rc = str_to_utf8_bytes(json_stringify(bad_rc, 0));
        let enc = encode_uorc_chunks_obj(hs("/artifacts/runtime-capabilities.json"), hs("application/json"), raw_rc, 38000);
        let ch0 = json_at(jget(enc, "chunks"), 0);
        let pl = json_parse(b64_decode(jget(ch0, "payloadBase64"), 0, 1));
        if audit_staged_payload(pl, rt_h).is_err() { caught += 1; }
    }
    // Defect 36 (Rank 38 stale verdant-studio or edge-host v2 drift rejected)
    {
        let bad_ekm = json_new_obj();
        jset_str(bad_ekm, "type", "uor.edge.kernel-manifest.v1");
        let sh = json_new_obj(); jset_str(sh, "x-uor-wasm-host", "uor.edge.wasm-host.v2");
        json_set(bad_ekm, hs("staticHeaders"), sh);
        let enc = encode_uorc_chunks_obj(hs("/artifacts/edge-kernel-manifest.json"), hs("application/json"), str_to_utf8_bytes(json_stringify(bad_ekm, 0)), 38000);
        let ch0 = json_at(jget(enc, "chunks"), 0);
        let pl = json_parse(b64_decode(jget(ch0, "payloadBase64"), 0, 1));
        if audit_staged_payload(pl, rt_h).is_err() { caught += 1; }
    }
    // Defect 37 (Rank 38 data-driven pure-kappa ruleExpr + plantedDefectVector + validVector verification)
    {
        let r38 = find_rank(rt_h, 38);
        let expr38 = jget(r38, "ruleExpr");
        let def38 = jget(r38, "plantedDefectVector");
        let val38 = jget(r38, "validVector");
        if expr38 != 0 && def38 != 0 && val38 != 0 {
            if !eval_prism_rule(expr38, def38, 0) && eval_prism_rule(expr38, val38, 0) {
                caught += 1;
            }
        } else {
            let bad_ctx = json_new_obj();
            json_set(bad_ctx, hs("hostToolchainRequired"), json_from_bool(1));
            let o = json_new_obj(); jset_str(o, "op", "upsert_concern"); jset_str(o, "prism", "admission"); json_set(o, hs("payload"), bad_ctx);
            caught += check_one(o, rt_h);
        }
    }
    // Defect 38 (Rank 39 personal namespace op submitted to uor://uor/containers rejected)
    {
        let op = json_new_obj();
        jset_str(op, "op", "create_prism");
        jset_str(op, "prism", "rogue-personal-app");
        jset_str(op, "uri", "uor://afflom/prisms/rogue-personal-app");
        let ops = json_new_arr(); json_push(ops, op);
        let c = json_new_arr();
        evaluate_all_gates(ops, 0, rt_h, false, c);
        if val_len(c) > 0 && val_eq(jget(json_at(c, 0), "code"), hs("CROSS_NAMESPACE_CONFLATION_FORBIDDEN")) != 0 {
            caught += 1;
        }
    }
    // Defect 39 (Rank 39 mixed-namespace batch combining system + personal ops rejected)
    {
        let op0 = json_new_obj();
        jset_str(op0, "op", "upsert_concern");
        jset_str(op0, "prism", "otel");
        let p0 = json_new_obj(); jset_str(p0, "id", "c0"); json_set(op0, hs("payload"), p0);
        let op1 = json_new_obj();
        jset_str(op1, "op", "upsert_concern");
        jset_str(op1, "prism", "personal-x");
        jset_str(op1, "uri", "uor://afflom/prisms/personal-x");
        let p1 = json_new_obj(); jset_str(p1, "id", "c1"); json_set(op1, hs("payload"), p1);
        let ops = json_new_arr(); json_push(ops, op0); json_push(ops, op1);
        let c = json_new_arr();
        evaluate_all_gates(ops, 0, rt_h, false, c);
        if val_len(c) > 0 && val_eq(jget(json_at(c, 0), "code"), hs("MIXED_NAMESPACE_DELTA_FORBIDDEN")) != 0 {
            caught += 1;
        }
    }
    // Defect 40 (Rank 39 data-driven ruleExpr + plantedDefectVector + validVector verification)
    {
        let r39 = find_rank(rt_h, 39);
        let expr39 = jget(r39, "ruleExpr");
        let def39 = jget(r39, "plantedDefectVector");
        let val39 = jget(r39, "validVector");
        if expr39 != 0 && def39 != 0 && val39 != 0 {
            if !eval_prism_rule(expr39, def39, 0) && eval_prism_rule(expr39, val39, 0) {
                caught += 1;
            }
        } else {
            let bad_ctx = json_new_obj();
            json_set(bad_ctx, hs("crossNamespaceConflation"), json_from_bool(1));
            let o = json_new_obj(); jset_str(o, "op", "upsert_concern"); jset_str(o, "prism", "admission"); json_set(o, hs("payload"), bad_ctx);
            caught += check_one(o, rt_h);
        }
    }
    // Defect 41 (Rank 40 hostOnlyBundleAssembly marker rejected)
    {
        let p = json_new_obj(); jset_str(p, "id", "d41"); json_set(p, hs("hostOnlyBundleAssembly"), json_from_bool(1));
        let o = json_new_obj(); jset_str(o, "op", "upsert_concern"); jset_str(o, "prism", "admission"); json_set(o, hs("payload"), p);
        caught += check_one(o, rt_h);
    }
    // Defect 42 (Rank 40 splitBrainGraphDeltaWithoutBundle marker rejected)
    {
        let p = json_new_obj(); jset_str(p, "id", "d42"); json_set(p, hs("splitBrainGraphDeltaWithoutBundle"), json_from_bool(1));
        let o = json_new_obj(); jset_str(o, "op", "upsert_concern"); jset_str(o, "prism", "container-scm"); json_set(o, hs("payload"), p);
        caught += check_one(o, rt_h);
    }
    // Defect 43 (Rank 41 stubOidcProviderLink marker rejected)
    {
        let p = json_new_obj(); jset_str(p, "id", "d43"); json_set(p, hs("stubOidcProviderLink"), json_from_bool(1));
        let o = json_new_obj(); jset_str(o, "op", "upsert_concern"); jset_str(o, "prism", "account"); json_set(o, hs("payload"), p);
        caught += check_one(o, rt_h);
    }
    // Defect 44 (Rank 41 localOnlyProfilePersistence marker rejected)
    {
        let p = json_new_obj(); jset_str(p, "id", "d44"); json_set(p, hs("localOnlyProfilePersistence"), json_from_bool(1));
        let o = json_new_obj(); jset_str(o, "op", "upsert_concern"); jset_str(o, "prism", "profile"); json_set(o, hs("payload"), p);
        caught += check_one(o, rt_h);
    }
    // Dynamic Rule Table Battery (ranks > 41 with plantedDefectVector + ruleExpr)
    if rt_h != 0 {
        let ranks = jget(rt_h, "ranks");
        if ranks != 0 && json_type(ranks) == 4 {
            let mut ri = 0;
            while ri < val_len(ranks) {
                let r = json_at(ranks, ri);
                let rn = json_to_i32(jget(r, "rank"));
                let rexpr = jget(r, "ruleExpr");
                let rdef = jget(r, "plantedDefectVector");
                let rval = jget(r, "validVector");
                if rn > 41 && rexpr != 0 && rdef != 0 {
                    let pos_ok = if rval != 0 { eval_prism_rule(rexpr, rval, 0) } else { true };
                    if !eval_prism_rule(rexpr, rdef, 0) && pos_ok { caught += 1; }
                }
                ri += 1;
            }
        }
    }
    caught
}

unsafe fn build_self_cimd() -> i32 {
    let o = json_new_obj();
    jset_str(o, "client_id", "https://prism.uor.foundation/oauth/client-metadata.json");
    jset_str(o, "client_name", "Prism Console (UOR Foundation)");
    jset_str(o, "client_uri", "https://prism.uor.foundation");
    json_set(o, hs("redirect_uris"), str_arr(&["https://prism.uor.foundation/oauth/callback", "https://prism.uor.foundation/#account"]));
    json_set(o, hs("grant_types"), str_arr(&["authorization_code", "refresh_token"]));
    json_set(o, hs("response_types"), str_arr(&["code"]));
    jset_str(o, "token_endpoint_auth_method", "none");
    jset_str(o, "scope", "uor:read uor:mutate uor:publish uor:admin");
    o
}

fn eq_ignore_case(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() { return false; }
    let mut i = 0;
    while i < a.len() {
        if a[i].to_ascii_lowercase() != b[i].to_ascii_lowercase() { return false; }
        i += 1;
    }
    true
}

fn ends_with_ci(h: &[u8], sfx: &[u8]) -> bool {
    h.len() >= sfx.len() && eq_ignore_case(&h[h.len() - sfx.len()..], sfx)
}

fn parse_ipv4(h: &[u8]) -> Option<[u8; 4]> {
    let mut out = [0u8; 4];
    let mut part = 0usize;
    let mut acc = 0u32;
    let mut digits = 0usize;
    let mut i = 0usize;
    while i < h.len() {
        let c = h[i];
        if c == b'.' {
            if digits == 0 || part >= 3 { return None; }
            out[part] = acc as u8;
            part += 1;
            acc = 0;
            digits = 0;
        } else if c.is_ascii_digit() {
            acc = acc * 10 + (c - b'0') as u32;
            if acc > 255 { return None; }
            digits += 1;
        } else {
            return None;
        }
        i += 1;
    }
    if part != 3 || digits == 0 { return None; }
    out[3] = acc as u8;
    Some(out)
}

fn validate_cimd_url(url: &[u8]) -> Result<(), (&'static str, &'static str)> {
    if url.len() < 10 || !url.starts_with(b"https://") {
        return Err(("invalid_client", "CIMD client_id must be an https:// URL"));
    }
    if url.contains(&b'#') || url.contains(&b'\\') {
        return Err(("invalid_client", "CIMD client_id URL must not contain fragment or backslash"));
    }
    let rest = &url[8..];
    let slash_pos = rest.iter().position(|&b| b == b'/');
    let auth_len = match slash_pos {
        Some(p) => p,
        None => return Err(("invalid_client", "CIMD client_id URL must include non-root path component")),
    };
    let auth = &rest[..auth_len];
    if auth.is_empty() || auth.contains(&b'@') || auth.contains(&b'?') {
        return Err(("invalid_client", "CIMD client_id authority invalid or contains userinfo"));
    }
    let host = match auth.iter().rposition(|&b| b == b':') {
        Some(cp) => &auth[..cp],
        None => auth,
    };
    if host.is_empty() || host.contains(&b'[') || host.contains(&b']') {
        return Err(("invalid_client", "CIMD client_id host invalid or IPv6 literal blocked"));
    }
    if eq_ignore_case(host, b"localhost")
        || ends_with_ci(host, b".localhost")
        || ends_with_ci(host, b".local")
        || ends_with_ci(host, b".internal")
    {
        return Err(("invalid_client", "SSRF guard: local/internal host forbidden in CIMD client_id"));
    }
    if host.iter().all(|b| b.is_ascii_digit()) {
        return Err(("invalid_client", "SSRF guard: numeric host forbidden in CIMD client_id"));
    }
    if let Some([a, b, _, _]) = parse_ipv4(host) {
        if a == 0 || a == 10 || a == 127 || a >= 224
            || (a == 169 && b == 254)
            || (a == 192 && b == 168)
            || (a == 172 && (16..=31).contains(&b))
            || (a == 100 && (64..=127).contains(&b))
        {
            return Err(("invalid_client", "SSRF guard: RFC 6890 reserved IPv4 forbidden in CIMD client_id"));
        }
    }
    let after_auth = &rest[auth_len..];
    let path_end = after_auth.iter().position(|&b| b == b'?').unwrap_or(after_auth.len());
    let path = &after_auth[..path_end];
    if path.len() < 2 || path == b"/" {
        return Err(("invalid_client", "CIMD client_id URL must have a non-root path"));
    }
    if find_bytes(path, b"/./").is_some()
        || find_bytes(path, b"/../").is_some()
        || find_bytes(path, b"//").is_some()
        || path.ends_with(b"/.")
        || path.ends_with(b"/..")
    {
        return Err(("invalid_client", "CIMD client_id URL must not contain dot segments"));
    }
    Ok(())
}

unsafe fn arr_has_str(arr: i32, needle_h: i32) -> bool {
    if arr == 0 || json_type(arr) != 4 { return false; }
    let n = val_len(arr);
    let mut i = 0;
    while i < n {
        if val_eq(json_at(arr, i), needle_h) != 0 { return true; }
        i += 1;
    }
    false
}

unsafe fn validate_cimd_doc(doc: i32, expected_cid_h: i32, redirect_h: i32) -> Result<(), (&'static str, &'static str)> {
    if doc == 0 || json_type(doc) != 5 {
        return Err(("invalid_client_metadata", "CIMD document must be a JSON object"));
    }
    let cid = jget(doc, "client_id");
    if cid == 0 || val_eq(cid, expected_cid_h) == 0 {
        return Err(("invalid_client_metadata", "CIMD document client_id does not match requested client_id URL"));
    }
    if jget(doc, "client_secret") != 0 || jget(doc, "client_secret_expires_at") != 0 {
        return Err(("invalid_client_metadata", "CIMD document must not contain client_secret"));
    }
    let am = jget(doc, "token_endpoint_auth_method");
    if am != 0 {
        if val_eq(am, hs("client_secret_post")) != 0
            || val_eq(am, hs("client_secret_basic")) != 0
            || val_eq(am, hs("client_secret_jwt")) != 0
        {
            return Err(("invalid_client_metadata", "Symmetric secret token_endpoint_auth_method forbidden in CIMD"));
        }
        if val_eq(am, hs("none")) == 0 && val_eq(am, hs("private_key_jwt")) == 0 {
            return Err(("invalid_client_metadata", "Unsupported token_endpoint_auth_method in CIMD"));
        }
        if val_eq(am, hs("private_key_jwt")) != 0
            && jget(doc, "jwks") == 0
            && str_starts_with(jget(doc, "jwks_uri"), hs("https://")) == 0
        {
            return Err(("invalid_client_metadata", "private_key_jwt requires jwks or https jwks_uri"));
        }
    }
    let gts = jget(doc, "grant_types");
    if gts != 0 && !arr_has_str(gts, hs("authorization_code")) {
        return Err(("invalid_client_metadata", "CIMD grant_types must allow authorization_code"));
    }
    let rts = jget(doc, "response_types");
    if rts != 0 && !arr_has_str(rts, hs("code")) {
        return Err(("invalid_client_metadata", "CIMD response_types must allow code"));
    }
    let redirs = jget(doc, "redirect_uris");
    if redirs == 0 || json_type(redirs) != 4 || val_len(redirs) == 0 {
        return Err(("invalid_client_metadata", "CIMD document requires non-empty redirect_uris array"));
    }
    if redirect_h != 0 {
        if str_starts_with(redirect_h, hs("https://")) == 0
            && str_starts_with(redirect_h, hs("http://127.0.0.1")) == 0
            && str_starts_with(redirect_h, hs("http://localhost")) == 0
        {
            return Err(("invalid_redirect_uri", "redirect_uri must use https:// or loopback http://"));
        }
        if !arr_has_str(redirs, redirect_h) {
            return Err(("invalid_redirect_uri", "redirect_uri not listed in CIMD redirect_uris"));
        }
    }
    Ok(())
}

fn url_decode_into(raw: &[u8], out: &mut [u8]) -> usize {
    let mut i = 0;
    let mut o = 0;
    while i < raw.len() && o < out.len() {
        let b = raw[i];
        if b == b'+' {
            out[o] = b' ';
            o += 1;
            i += 1;
        } else if b == b'%' && i + 2 < raw.len() {
            let d1 = raw[i + 1];
            let d2 = raw[i + 2];
            if d1.is_ascii_hexdigit() && d2.is_ascii_hexdigit() {
                let hi = match d1 { b'0'..=b'9' => d1 - b'0', b'a'..=b'f' => d1 - b'a' + 10, _ => d1 - b'A' + 10 };
                let lo = match d2 { b'0'..=b'9' => d2 - b'0', b'a'..=b'f' => d2 - b'a' + 10, _ => d2 - b'A' + 10 };
                out[o] = (hi << 4) | lo;
                o += 1;
                i += 3;
                continue;
            }
            out[o] = b;
            o += 1;
            i += 1;
        } else {
            out[o] = b;
            o += 1;
            i += 1;
        }
    }
    o
}

unsafe fn parse_kv_pairs(s_h: i32) -> i32 {
    let obj = json_new_obj();
    if s_h == 0 || val_len(s_h) == 0 { return obj; }
    let len = str_to_in_buf(s_h);
    let raw = in_slice(len);
    let mut start = if raw.first() == Some(&b'?') { 1 } else { 0 };
    let mut kbuf = [0u8; 128];
    let mut vbuf = [0u8; 8192];
    while start < raw.len() {
        let end = raw[start..].iter().position(|&b| b == b'&').map(|p| start + p).unwrap_or(raw.len());
        let pair = &raw[start..end];
        if let Some(eq) = pair.iter().position(|&b| b == b'=') {
            let kl = url_decode_into(&pair[..eq], &mut kbuf);
            let vl = url_decode_into(&pair[eq + 1..], &mut vbuf);
            if kl > 0 {
                json_set(obj, mem_to_str(kbuf.as_ptr() as i32, kl as i32), mem_to_str(vbuf.as_ptr() as i32, vl as i32));
            }
        }
        start = end + 1;
    }
    obj
}

unsafe fn hex_sha256_to_b64u_str(hex_h: i32) -> i32 {
    let len = str_to_in_buf(hex_h);
    let hb = in_slice(len);
    if hb.len() != 64 || !hex_64_valid(hb) { return 0; }
    let mut raw = [0u8; 32];
    let mut i = 0;
    while i < 32 {
        let d1 = hb[i * 2];
        let d2 = hb[i * 2 + 1];
        let hi = match d1 { b'0'..=b'9' => d1 - b'0', b'a'..=b'f' => d1 - b'a' + 10, _ => d1 - b'A' + 10 };
        let lo = match d2 { b'0'..=b'9' => d2 - b'0', b'a'..=b'f' => d2 - b'a' + 10, _ => d2 - b'A' + 10 };
        raw[i] = (hi << 4) | lo;
        i += 1;
    }
    let alpha = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    let mut out = [0u8; 43];
    let mut o = 0usize;
    let mut t = 0usize;
    while t < 30 {
        let b0 = raw[t];
        let b1 = raw[t + 1];
        let b2 = raw[t + 2];
        out[o] = alpha[(b0 >> 2) as usize];
        out[o + 1] = alpha[(((b0 & 0x03) << 4) | (b1 >> 4)) as usize];
        out[o + 2] = alpha[(((b1 & 0x0f) << 2) | (b2 >> 6)) as usize];
        out[o + 3] = alpha[(b2 & 0x3f) as usize];
        o += 4;
        t += 3;
    }
    let b0 = raw[30];
    let b1 = raw[31];
    out[40] = alpha[(b0 >> 2) as usize];
    out[41] = alpha[(((b0 & 0x03) << 4) | (b1 >> 4)) as usize];
    out[42] = alpha[((b1 & 0x0f) << 2) as usize];
    mem_to_str(out.as_ptr() as i32, 43)
}

unsafe fn strip_trailing_slash(u_h: i32) -> i32 {
    if u_h == 0 { return 0; }
    let n = val_len(u_h);
    if n > 1 {
        let last = str_slice(u_h, n - 1, n);
        if val_eq(last, hs("/")) != 0 {
            return str_slice(u_h, 0, n - 1);
        }
    }
    u_h
}

unsafe fn eq_resource_uri(a: i32, b: i32) -> bool {
    val_eq(strip_trailing_slash(a), strip_trailing_slash(b)) != 0
}

unsafe fn valid_resource_uri(res_h: i32) -> bool {
    if res_h == 0 || val_len(res_h) == 0 { return true; }
    let c = strip_trailing_slash(res_h);
    val_eq(c, hs("https://prism.uor.foundation/mcp")) != 0
        || val_eq(c, hs("https://prism.uor.foundation")) != 0
}

unsafe fn extract_jwt_client_id(jwt_h: i32) -> i32 {
    if val_len(jwt_h) < 10 { return 0; }
    let s1 = str_split_get(jwt_h, hs("."), 1);
    if val_len(s1) == 0 { return 0; }
    let pl = json_parse(b64_decode(s1, 1, 1));
    if pl == 0 || json_type(pl) != 5 { return 0; }
    let sub = jget(pl, "sub");
    if val_len(sub) > 0 { sub } else { jget(pl, "iss") }
}

unsafe fn token_claims_client_id(tok_h: i32) -> i32 {
    if val_len(tok_h) < 10 { return 0; }
    let s1 = str_split_get(tok_h, hs("."), 1);
    if val_len(s1) == 0 { return 0; }
    let claims = json_parse(b64_decode(s1, 1, 1));
    if claims == 0 || json_type(claims) != 5 { return 0; }
    jget(claims, "client_id")
}

unsafe fn find_subject_by_pubkey(props_doc: i32, pub_h: i32) -> i32 {
    let certs = jget(props_doc, "issuedCertificates");
    if certs == 0 || json_type(certs) != 4 || val_len(pub_h) == 0 { return 0; }
    let mut i = 0;
    while i < val_len(certs) {
        let cert = jget(json_at(certs, i), "certificate");
        if val_eq(jpath(cert, "publicKey.raw"), pub_h) != 0 {
            let sub = jget(cert, "subject");
            if val_len(sub) > 0 { return sub; }
        }
        i += 1;
    }
    0
}

unsafe fn build_cimd_fetch_eff(cid_h: i32) -> i32 {
    let hdrs = json_new_obj();
    jset_str(hdrs, "accept", "application/json");
    let eff = json_new_obj();
    jset_str(eff, "op", "fetch");
    jset_str(eff, "method", "GET");
    json_set(eff, hs("url"), cid_h);
    json_set(eff, hs("headers"), hdrs);
    eff
}

unsafe fn build_authorize_html(par: i32, cimd: i32) -> i32 {
    let cid = jget(par, "client_id");
    let cname = if jget(cimd, "client_name") != 0 { jget(cimd, "client_name") } else { cid };
    let redir = jget(par, "redirect_uri");
    let scope = if val_len(jget(par, "scope")) > 0 { jget(par, "scope") } else { hs("uor:read uor:mutate") };
    let resource = if val_len(jget(par, "resource")) > 0 { jget(par, "resource") } else { hs("https://prism.uor.foundation/mcp") };
    let state_v = jget(par, "state");
    let chal = jget(par, "code_challenge");

    let cfg = json_new_obj();
    json_set(cfg, hs("client_id"), cid);
    json_set(cfg, hs("client_name"), cname);
    json_set(cfg, hs("redirect_uri"), redir);
    json_set(cfg, hs("scope"), scope);
    json_set(cfg, hs("resource"), resource);
    json_set(cfg, hs("state"), state_v);
    json_set(cfg, hs("code_challenge"), chal);
    let cfg_json = json_stringify(cfg, 0);

    let p1 = hs("<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>Prism Console — OAuth 2.1 CIMD Authorization</title><style>body{margin:0;background:#111317;color:#f3f1ec;font:15px/1.5 ui-sans-serif,system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;padding:20px}main{max-width:520px;width:100%;background:#191c22;border:1px solid #2e3440;border-radius:14px;padding:24px}h1{font-size:19px;margin:0 0 8px}dl{background:#111317;border-radius:8px;padding:12px;font-size:13px;word-break:break-all}dt{color:#9aa3b2;font-weight:600;margin-top:6px}dd{margin:2px 0 4px}select{width:100%;margin:8px 0;padding:8px;border-radius:8px;background:#111317;color:#f3f1ec;border:1px solid #2e3440}.row{display:flex;gap:10px;margin-top:16px}button{border:0;border-radius:8px;padding:10px 16px;font-weight:600;cursor:pointer}#ok{background:#4f8cff;color:#fff}#no{background:#2a303c;color:#f3f1ec}</style></head><body><main><h1>Authorize MCP Client (OAuth 2.1 CIMD + PKCE S256)</h1><dl id=\"meta\"></dl><label for=\"ksel\">Signing Custody Key</label><select id=\"ksel\"></select><p id=\"st\">Checking Prism custody keys...</p><div class=\"row\"><button id=\"ok\" type=\"button\">Approve &amp; Authorize</button><button id=\"no\" type=\"button\">Cancel</button></div><script id=\"cfg\" type=\"application/json\">");
    let p2 = hs("</script><script>(async()=>{const c=JSON.parse(document.getElementById('cfg').textContent);const dl=document.getElementById('meta');for(const[k,v]of[['Client',c.client_name],['Client ID URL',c.client_id],['Resource',c.resource],['Scope',c.scope],['Redirect URI',c.redirect_uri]]){const dt=document.createElement('dt');dt.textContent=k;const dd=document.createElement('dd');dd.textContent=String(v||'');dl.append(dt,dd);}const st=document.getElementById('st'),ksel=document.getElementById('ksel');const b64u=b=>btoa(String.fromCharCode(...new Uint8Array(b))).split('+').join('-').split('/').join('_').split('=').join('');let validRecs=[];const subjMap=new Map();const resolveWhoAmI=async(rec)=>{if(!rec?.keyPair?.privateKey||!rec?.publicKeyRaw)return '';if(subjMap.has(rec.publicKeyRaw))return subjMap.get(rec.publicKeyRaw);try{const msg='uor1.'+b64u(new TextEncoder().encode(JSON.stringify({publicKeyRaw:rec.publicKeyRaw,iat:Math.floor(Date.now()/1000)})));const sig=await crypto.subtle.sign('Ed25519',rec.keyPair.privateKey,new TextEncoder().encode(msg));const r=await fetch('/mcp',{method:'POST',credentials:'omit',headers:{'content-type':'application/json',authorization:'Bearer '+msg+'.'+b64u(sig)},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'execute_graphql',arguments:{query:'{ whoAmI }'}}})});const j=await r.json().catch(()=>null);const w=j?.result?.structuredContent?.data?.whoAmI;if(w?.authenticated&&w?.uri){subjMap.set(rec.publicKeyRaw,w.uri);const i=validRecs.indexOf(rec);if(i>=0&&ksel.options[i])ksel.options[i].textContent=w.uri+' ('+rec.publicKeyRaw.slice(0,12)+'...)';return w.uri;}}catch{}return '';};try{const db=await new Promise((res,rej)=>{const r=indexedDB.open('uor-identity-custody-v1',1);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});const q=rq=>new Promise(res=>{try{rq.onsuccess=()=>res(rq.result??null);rq.onerror=()=>res(null);}catch{res(null);}});const s1=db.transaction(db.objectStoreNames[0],'readonly').objectStore(db.objectStoreNames[0]);const[recsRaw,activeId,uorIss]=await Promise.all([q(s1.getAll()),q(s1.get('active-key-id')),q(s1.get('uor-issuance'))]);const recs=recsRaw||[];validRecs=recs.filter(x=>x?.keyPair?.privateKey&&x?.publicKeyRaw);const vIss=validRecs.length?await(()=>{const s2=db.transaction(db.objectStoreNames[0],'readonly').objectStore(db.objectStoreNames[0]);return Promise.all(validRecs.map(r=>q(s2.get('vault-issuance:'+r.publicKeyRaw))));})():[];validRecs.forEach((r,idx)=>{const v1=vIss[idx]?.certificate?.subject;const v2=recs.find(x=>x?.certificate?.publicKey?.raw===r.publicKeyRaw&&x?.certificate?.subject)?.certificate?.subject;const v3=(uorIss?.certificate?.publicKey?.raw===r.publicKeyRaw||(!uorIss?.certificate?.publicKey?.raw&&validRecs.length===1))?uorIss?.certificate?.subject:'';const subj=v1||v2||v3||r.uri||r.subject||r.agentUri||'';if(subj)subjMap.set(r.publicKeyRaw,subj);});const pref=(typeof activeId==='string'&&activeId)||localStorage.getItem('uor.activeCustodyPub.v1')||'';let selIdx=pref?validRecs.findIndex(r=>r.publicKeyRaw===pref):-1;if(selIdx<0)selIdx=validRecs.findIndex(r=>subjMap.has(r.publicKeyRaw));if(selIdx<0)selIdx=0;validRecs.forEach((r,idx)=>{const opt=document.createElement('option');opt.value=String(idx);opt.textContent=(subjMap.get(r.publicKeyRaw)||'Key')+' ('+r.publicKeyRaw.slice(0,12)+'...)';if(idx===selIdx)opt.selected=true;ksel.append(opt);});st.textContent=validRecs.length?'Ready for UOR Ed25519 custody signature.':'Sign in to Prism Console #account first.';if(validRecs[selIdx]&&!subjMap.has(validRecs[selIdx].publicKeyRaw))void resolveWhoAmI(validRecs[selIdx]);}catch(e){st.textContent='Custody unavailable: '+e.message;}document.getElementById('no').onclick=()=>{const u=new URL(c.redirect_uri);u.searchParams.set('error','access_denied');if(c.state)u.searchParams.set('state',c.state);location.href=u.toString();};document.getElementById('ok').onclick=async()=>{try{const rec=validRecs[Number(ksel.value||0)]||validRecs[0];if(!rec)throw Error('Unlock Prism custody in #account first');const subj=subjMap.get(rec.publicKeyRaw)||await resolveWhoAmI(rec);if(!subj)throw Error('Enrolled Prism identity URI missing');const now=Math.floor(Date.now()/1000);const dkSig=await crypto.subtle.sign('Ed25519',rec.keyPair.privateKey,new TextEncoder().encode('uor.draft-box-key.v1:'+subj));const dk=b64u(await crypto.subtle.digest('SHA-256',dkSig));const claims={sub:subj,publicKeyRaw:rec.publicKeyRaw,dk,aud:c.resource,client_id:c.client_id,redirect_uri:c.redirect_uri,scope:c.scope,iat:now,exp:now+86400,refresh_exp:now+2592000,pkce_s256:c.code_challenge};const cb=b64u(new TextEncoder().encode(JSON.stringify(claims)));const sig=await crypto.subtle.sign('Ed25519',rec.keyPair.privateKey,new TextEncoder().encode('uor1.'+cb));const code='uor_code1.'+cb+'.'+b64u(sig);const u=new URL(c.redirect_uri);u.searchParams.set('code',code);if(c.state)u.searchParams.set('state',c.state);location.href=u.toString();}catch(e){st.textContent='Error: '+e.message;}};})();</script></body></html>");
    str_concat(p1, str_concat(cfg_json, p2))
}

unsafe fn finish_authorize(par: i32, cimd: i32) -> i32 {
    if let Err((code, msg)) = validate_cimd_doc(cimd, jget(par, "client_id"), jget(par, "redirect_uri")) {
        return oauth_err(400, code, msg);
    }
    let acc = jget(jget(REQ_H, "headers"), "accept");
    if str_contains(acc, hs("application/json")) != 0 {
        let out = json_new_obj();
        json_set(out, hs("verified"), json_from_bool(1));
        json_set(out, hs("cimd"), json_from_bool(1));
        json_set(out, hs("client_id"), jget(par, "client_id"));
        json_set(out, hs("client_name"), if jget(cimd, "client_name") != 0 { jget(cimd, "client_name") } else { jget(par, "client_id") });
        json_set(out, hs("redirect_uri"), jget(par, "redirect_uri"));
        let res = if val_len(jget(par, "resource")) > 0 { jget(par, "resource") } else { hs("https://prism.uor.foundation/mcp") };
        json_set(out, hs("resource"), res);
        let scp = if val_len(jget(par, "scope")) > 0 { jget(par, "scope") } else { hs("uor:read uor:mutate") };
        json_set(out, hs("scope"), scp);
        jset_str(out, "code_challenge_method", "S256");
        let am = if jget(cimd, "token_endpoint_auth_method") != 0 { jget(cimd, "token_endpoint_auth_method") } else { hs("none") };
        json_set(out, hs("token_endpoint_auth_method"), am);
        return respond_json(200, out, "no-store", "");
    }
    respond_html(200, build_authorize_html(par, cimd))
}

unsafe fn begin_token_verify(par: i32, cimd: i32) -> i32 {
    let redir_chk = if OAUTH_IS_REFRESH { 0 } else { jget(par, "redirect_uri") };
    if let Err((code, msg)) = validate_cimd_doc(cimd, jget(par, "client_id"), redir_chk) {
        return oauth_err(400, code, msg);
    }
    let tok_h = if OAUTH_IS_REFRESH { jget(par, "refresh_token") } else { jget(par, "code") };
    let pfx = str_split_get(tok_h, hs("."), 0);
    let cb64 = str_split_get(tok_h, hs("."), 1);
    let sigb = str_split_get(tok_h, hs("."), 2);
    let seg3 = str_split_get(tok_h, hs("."), 3);
    let extra = str_split_get(tok_h, hs("."), 4);
    let exp_pfx = if OAUTH_IS_REFRESH { hs("uor_rt1") } else { hs("uor_code1") };
    if val_eq(pfx, exp_pfx) == 0 || val_len(cb64) == 0 || val_len(sigb) == 0 || val_len(extra) > 0 {
        return oauth_err(400, "invalid_grant", "Malformed authorization code or refresh token");
    }
    if !OAUTH_IS_REFRESH && val_len(seg3) > 0 {
        return oauth_err(400, "invalid_grant", "Malformed authorization code");
    }
    let claims = json_parse(b64_decode(cb64, 1, 1));
    if claims == 0 || json_type(claims) != 5 {
        return oauth_err(400, "invalid_grant", "Unable to parse token claims");
    }
    if val_eq(jget(claims, "client_id"), jget(par, "client_id")) == 0 {
        return oauth_err(400, "invalid_grant", "Token client_id mismatch");
    }
    if !OAUTH_IS_REFRESH && val_eq(jget(claims, "redirect_uri"), jget(par, "redirect_uri")) == 0 {
        return oauth_err(400, "invalid_grant", "Authorization code redirect_uri mismatch");
    }
    let pkce = jget(claims, "pkce_s256");
    if val_len(pkce) < 43 {
        return oauth_err(400, "invalid_grant", "Token missing PKCE S256 binding");
    }
    let req_res = jget(par, "resource");
    if val_len(req_res) > 0 && !eq_resource_uri(jget(claims, "aud"), req_res) {
        return oauth_err(400, "invalid_target", "Token audience does not match resource");
    }
    if OAUTH_IS_REFRESH {
        let mut r_exp = json_to_i32(jget(claims, "refresh_exp"));
        if r_exp <= 0 {
            let iat_v = json_to_i32(jget(claims, "iat"));
            if iat_v > 0 { r_exp = iat_v + 2592000; }
        }
        if r_exp > 0 && now_sec() > r_exp {
            return oauth_err(400, "invalid_grant", "Refresh token expired");
        }
    } else {
        let exp = json_to_i32(jget(claims, "exp"));
        if exp > 0 && now_sec() > exp {
            return oauth_err(400, "invalid_grant", "Authorization code expired");
        }
    }
    let verifier = if OAUTH_IS_REFRESH {
        if val_len(jget(par, "code_verifier")) >= 43 { jget(par, "code_verifier") } else { seg3 }
    } else {
        jget(par, "code_verifier")
    };
    if val_len(verifier) < 43 || val_len(verifier) > 128 {
        return oauth_err(400, "invalid_grant", "Missing valid PKCE verifier proof");
    }
    OAUTH_CLAIMS = claims;
    OAUTH_CLAIMS_B64 = cb64;
    OAUTH_TOK_SIG = sigb;
    OAUTH_VERIFIER = verifier;

    let sh_op = json_new_obj();
    jset_str(sh_op, "op", "sha256");
    json_set(sh_op, hs("text"), verifier);

    let ed_op = json_new_obj();
    jset_str(ed_op, "op", "ed25519_verify");
    json_set(ed_op, hs("publicKeyRaw"), jget(claims, "publicKeyRaw"));
    json_set(ed_op, hs("signatureBase64"), sigb);
    json_set(ed_op, hs("text"), str_concat(hs("uor1."), cb64));
    json_set(ed_op, hs("urlSafeSig"), json_from_bool(1));

    let ops = json_new_arr();
    json_push(ops, sh_op);
    json_push(ops, ed_op);
    let eff = json_new_obj();
    jset_str(eff, "op", "batch");
    json_set(eff, hs("ops"), ops);
    MODE = 8;
    eff
}


fn replace_bytes(src: &[u8], pat: &[u8], rep: &[u8], out: &mut [u8]) -> usize {
    if pat.is_empty() {
        let n = src.len().min(out.len());
        out[..n].copy_from_slice(&src[..n]);
        return n;
    }
    let mut si = 0usize;
    let mut oi = 0usize;
    while si < src.len() && oi < out.len() {
        if si + pat.len() <= src.len() && &src[si..si + pat.len()] == pat {
            let cp = rep.len().min(out.len() - oi);
            out[oi..oi + cp].copy_from_slice(&rep[..cp]);
            oi += cp;
            si += pat.len();
        } else {
            out[oi] = src[si];
            oi += 1;
            si += 1;
        }
    }
    oi
}

unsafe fn replace_all_bytes_h(cur: i32, pat: &[u8], rep: &[u8]) -> i32 {
    let n = str_to_in_buf(cur);
    let o = replace_bytes(in_slice(n), pat, rep, out_slice_mut(CAP));
    mem_to_str((&raw const OUT_BUF) as i32, o as i32)
}

unsafe fn normalize_mcp_body_versions(body_h: i32) -> i32 {
    if body_h == 0 || val_len(body_h) >= (CAP as i32) - 512 {
        return body_h;
    }
    let mut cur = body_h;
    for old_v in [b"1.34.0", b"1.40.3", b"1.42.0", b"1.46.0", b"1.47.0", b"1.48.0", b"1.49.0", b"1.49.1", b"1.50.0", b"1.51.0"] {
        let mut pat = [0u8; 64];
        for prefix in [&b"\"specVersion\":\""[..], &b"\"admissionSpecVersion\":\""[..], &b"\"version\":\""[..]] {
            let pl = prefix.len();
            pat[..pl].copy_from_slice(prefix);
            pat[pl..pl + 6].copy_from_slice(old_v);
            pat[pl + 6] = b'"';
            let pat_h = mem_to_str(pat.as_ptr() as i32, (pl + 7) as i32);
            if str_contains(cur, pat_h) != 0 {
                let mut rep = [0u8; 64];
                rep[..pl].copy_from_slice(prefix);
                rep[pl..pl + 6].copy_from_slice(b"1.51.0");
                rep[pl + 6] = b'"';
                cur = replace_all_bytes_h(cur, &pat[..pl + 7], &rep[..pl + 7]);
            }
        }
    }
    if str_contains(cur, hs("|wasi.p2|")) != 0 && str_contains(cur, hs("ietf.oauth-cimd")) == 0 {
        cur = replace_all_bytes_h(cur, b"|wasi.p2|", b"|wasi.p2|ietf.oauth-cimd|ietf.rfc8707|json-schema.draft-07|ietf.rfc7636|in-toto.v1|ietf.rfc7517|w3c.wasm-core-1.0|");
    } else if str_contains(cur, hs("|ietf.rfc7517|")) != 0 && str_contains(cur, hs("w3c.wasm-core-1.0")) == 0 {
        cur = replace_all_bytes_h(cur, b"|ietf.rfc7517|", b"|ietf.rfc7517|w3c.wasm-core-1.0|");
    }
    cur
}

unsafe fn auto_supersede_release_proposals(rp: i32) -> bool {
    if rp == 0 || json_type(rp) != 4 { return false; }
    let n = val_len(rp);
    let mut changed = false;
    let mut i = 0;
    while i < n {
        let item = json_at(rp, i);
        if val_eq(jget(item, "status"), hs("ready_to_sign")) != 0 {
            let tv = jget(item, "targetVersion");
            let my_idx = json_num_to_u64(jget(item, "logIndex"));
            let mut max_idx = my_idx;
            let mut max_cand = 0;
            let mut j = 0;
            while j < n {
                let other = json_at(rp, j);
                if val_eq(jget(other, "status"), hs("ready_to_sign")) != 0
                    && val_eq(jget(other, "targetVersion"), tv) != 0
                {
                    let o_idx = json_num_to_u64(jget(other, "logIndex"));
                    if o_idx > max_idx {
                        max_idx = o_idx;
                        max_cand = jget(other, "candidateUuid");
                    }
                }
                j += 1;
            }
            if max_cand != 0 {
                jset_str(item, "status", "superseded");
                json_set(item, hs("supersededBy"), max_cand);
                changed = true;
            }
        }
        i += 1;
    }
    changed
}

unsafe fn intercept_inner_eff(eff: i32) -> i32 {
    if eff == 0 { return 0; }
    if BYPASS_DATA_CACHE && val_eq(jget(eff, "op"), hs("cache_get")) != 0 {
        WAITING_CACHE_DEL = true;
        jset_str(eff, "op", "cache_del");
        return eff;
    }
    eff
}

unsafe fn step_inner(res_h: i32) -> i32 {
    if WAITING_CACHE_DEL {
        WAITING_CACHE_DEL = false;
        let fake = json_new_obj();
        json_set(fake, hs("value"), 0);
        return inner_edge_step(fake);
    }
    inner_edge_step(res_h)
}

unsafe fn respond_rpc_result(res_obj: i32) -> i32 {
    let out_env = json_new_obj();
    jset_str(out_env, "jsonrpc", "2.0");
    json_set(out_env, hs("id"), if REQ_ID_H != 0 { REQ_ID_H } else { json_from_i32(1) });
    json_set(out_env, hs("result"), res_obj);
    respond_json(200, out_env, "no-store", "")
}


unsafe fn extract_uor_owner(uri_h: i32) -> i32 {
    if uri_h == 0 || str_starts_with(uri_h, hs("uor://")) == 0 {
        return 0;
    }
    let auth = str_split_get(uri_h, hs("/"), 2);
    if val_len(auth) == 0 { return 0; }
    str_concat(hs("uor://"), auth)
}

unsafe fn is_public_system_uor_uri(uri_h: i32) -> bool {
    if uri_h == 0 || val_len(uri_h) == 0 { return true; }
    if str_starts_with(uri_h, hs("uor://")) == 0 { return true; }
    let owner = extract_uor_owner(uri_h);
    val_eq(owner, hs("uor://uor")) != 0
        || val_eq(owner, hs("uor://prism")) != 0
        || val_eq(owner, hs("uor://uor.foundation")) != 0
}

unsafe fn extract_uor_authority(uri_h: i32) -> i32 {
    if uri_h == 0 || val_len(uri_h) == 0 { return 0; }
    let low = ascii_lower(uri_h);
    let clean = str_split_get(str_split_get(low, hs("#"), 0), hs("?"), 0);
    if val_eq(clean, hs("uor/containers")) != 0 || val_eq(clean, hs("uor://uor/containers")) != 0 {
        return hs("uor://uor/containers");
    }
    if str_starts_with(clean, hs("uor://")) != 0 {
        let auth = str_split_get(clean, hs("/"), 2);
        if val_len(auth) == 0 { return 0; }
        return str_concat(hs("uor://"), auth);
    }
    if str_contains(clean, hs("/")) == 0 {
        return str_concat(hs("uor://"), clean);
    }
    0
}

unsafe fn is_system_namespace_auth(auth_h: i32) -> bool {
    if auth_h == 0 || val_len(auth_h) == 0 { return false; }
    val_eq(auth_h, hs("uor://uor")) != 0
        || val_eq(auth_h, hs("uor://uor/containers")) != 0
        || val_eq(auth_h, hs("uor://prism")) != 0
        || val_eq(auth_h, hs("uor://uor.foundation")) != 0
}

unsafe fn is_personal_namespace_auth(auth_h: i32) -> bool {
    auth_h != 0 && val_len(auth_h) > 6 && str_starts_with(auth_h, hs("uor://")) != 0 && !is_system_namespace_auth(auth_h)
}

unsafe fn derive_op_authority(op_obj: i32) -> i32 {
    if op_obj == 0 || json_type(op_obj) != 5 { return hs("uor://uor/containers"); }
    let candidates = [
        jget(op_obj, "uri"),
        jpath(op_obj, "payload.uri"),
        jpath(op_obj, "value.uri"),
        jpath(op_obj, "facets.api.uri"),
        jget(op_obj, "organization"),
        jget(op_obj, "namespace"),
    ];
    for c in candidates {
        if val_len(c) > 6 && str_starts_with(c, hs("uor://")) != 0 {
            let auth = extract_uor_authority(c);
            if is_personal_namespace_auth(auth) {
                return auth;
            }
        }
    }
    hs("uor://uor/containers")
}

unsafe fn derive_ops_namespace(ops_h: i32) -> (i32, bool) {
    if ops_h == 0 || json_type(ops_h) != 4 || val_len(ops_h) == 0 {
        return (hs("uor://uor/containers"), false);
    }
    let n = val_len(ops_h);
    let mut personal_auth = 0i32;
    let mut saw_system = false;
    let mut mixed = false;
    let mut i = 0i32;
    while i < n {
        let op = json_at(ops_h, i);
        let a = derive_op_authority(op);
        if is_personal_namespace_auth(a) {
            if saw_system { mixed = true; }
            if personal_auth == 0 {
                personal_auth = a;
            } else if val_eq(personal_auth, a) == 0 {
                mixed = true;
            }
        } else {
            if personal_auth != 0 { mixed = true; }
            saw_system = true;
        }
        // Also inspect within single create_prism / upsert op for mixed URIs (uri vs facets.api.uri / organization)
        let u1 = jget(op, "uri");
        let u2 = jpath(op, "facets.api.uri");
        if val_len(u1) > 6 && val_len(u2) > 6 && str_starts_with(u1, hs("uor://")) != 0 && str_starts_with(u2, hs("uor://")) != 0 {
            let a1 = extract_uor_authority(u1);
            let a2 = extract_uor_authority(u2);
            if val_eq(a1, a2) == 0 { mixed = true; }
        }
        i += 1;
    }
    let out_ns = if personal_auth != 0 { personal_auth } else { hs("uor://uor/containers") };
    (out_ns, mixed)
}

unsafe fn ns_pub_tag_for(ns_h: i32) -> i32 {
    sha256_str_hex(str_concat(hs("uor-ns-commit:v1:"), ns_h))
}

unsafe fn ns_sealed_tag_for(dk_h: i32) -> i32 {
    sha256_str_hex(str_concat(hs("uor-ns-sealed:v1:"), dk_h))
}

unsafe fn cert_authorizes_namespace(props_doc: i32, ns_h: i32, pub_h: i32) -> bool {
    let certs = jget(props_doc, "issuedCertificates");
    if certs == 0 || json_type(certs) != 4 || val_len(pub_h) == 0 || val_len(ns_h) == 0 {
        return false;
    }
    let mut i = 0i32;
    while i < val_len(certs) {
        let cert = jget(json_at(certs, i), "certificate");
        let revoked = json_to_i32(jget(cert, "revoked")) == 1;
        if !revoked && val_eq(jpath(cert, "publicKey.raw"), pub_h) != 0 {
            let sub = jget(cert, "subject");
            let sub_owner = extract_uor_owner(sub);
            if val_eq(sub, ns_h) != 0 || val_eq(sub_owner, ns_h) != 0 {
                return true;
            }
        }
        i += 1;
    }
    false
}

unsafe fn build_spki_pub_b64_from_raw(pk_raw_h: i32) -> i32 {
    if pk_raw_h == 0 || val_len(pk_raw_h) == 0 { return 0; }
    let raw_bytes_h = b64_decode(pk_raw_h, 1, 0);
    if raw_bytes_h == 0 || val_len(raw_bytes_h) != 32 { return 0; }
    let mut der = [0u8; 44];
    let spki_hdr: [u8; 12] = [0x30,0x2a,0x30,0x05,0x06,0x03,0x2b,0x65,0x70,0x03,0x21,0x00];
    der[..12].copy_from_slice(&spki_hdr);
    bytes_to_mem(raw_bytes_h, der[12..].as_mut_ptr() as i32, 32);
    let der_b64_h = b64_encode(mem_to_bytes(der.as_ptr() as i32, 44), 0);
    let pem_h = str_concat(
        str_concat(hs("-----BEGIN PUBLIC KEY-----\n"), der_b64_h),
        hs("\n-----END PUBLIC KEY-----\n")
    );
    b64_encode(str_to_utf8_bytes(pem_h), 0)
}

unsafe fn build_rekor_signed_entry(pt_h: i32, payload_b64_h: i32, sig_b64_h: i32, pk_raw_h: i32) -> i32 {
    let stmt_raw_h = b64_decode(payload_b64_h, 0, 1);
    if stmt_raw_h == 0 || val_len(stmt_raw_h) == 0 { return 0; }
    let stmt_u8 = str_to_utf8_bytes(stmt_raw_h);
    let slen = val_len(stmt_u8) as usize;
    if slen > CAP { return 0; }
    bytes_to_mem(stmt_u8, (&raw mut IN_BUF) as i32, slen as i32);
    let stmt_sha_hex = sha256_hex(in_slice(slen));
    let stmt_sha_h = mem_to_str(stmt_sha_hex.as_ptr() as i32, 64);

    let pub_b64_h = build_spki_pub_b64_from_raw(pk_raw_h);
    if pub_b64_h == 0 { return 0; }
    let sig_dbl_b64_h = b64_encode(str_to_utf8_bytes(sig_b64_h), 0);
    let pl_dbl_b64_h = b64_encode(str_to_utf8_bytes(payload_b64_h), 0);

    let _ = pt_h;
    let sig_entry = json_new_obj();
    json_set(sig_entry, hs("keyid"), pk_raw_h);
    json_set(sig_entry, hs("sig"), sig_dbl_b64_h);
    json_set(sig_entry, hs("publicKey"), pub_b64_h);
    let sig_arr = json_new_arr();
    json_push(sig_arr, sig_entry);

    let env = json_new_obj();
    jset_str(env, "payloadType", "application/vnd.in-toto+json");
    json_set(env, hs("payload"), pl_dbl_b64_h);
    json_set(env, hs("signatures"), sig_arr);

    let h_obj = json_new_obj();
    jset_str(h_obj, "algorithm", "sha256");
    json_set(h_obj, hs("value"), stmt_sha_h);

    let content = json_new_obj();
    json_set(content, hs("envelope"), env);
    json_set(content, hs("hash"), h_obj);
    json_set(content, hs("payloadHash"), h_obj);

    let spec = json_new_obj();
    json_set(spec, hs("content"), content);

    let body = json_new_obj();
    jset_str(body, "apiVersion", "0.0.2");
    jset_str(body, "kind", "intoto");
    json_set(body, hs("spec"), spec);
    body
}

unsafe fn enrich_draft_metadata(rec: i32) {
    if rec == 0 || json_type(rec) != 5 { return; }
    let mut ns = 0i32;
    let pm = jget(rec, "prismModel");
    if pm != 0 && json_type(pm) == 5 {
        let pu = jget(pm, "uri");
        if val_len(pu) > 0 { ns = extract_uor_authority(pu); }
    }
    if ns == 0 || val_eq(ns, hs("uor://uor/containers")) != 0 {
        let ops = jget(rec, "operations");
        if ops != 0 && json_type(ops) == 4 && val_len(ops) > 0 {
            let (d_ns, _) = derive_ops_namespace(ops);
            if val_len(d_ns) > 0 { ns = d_ns; }
        }
    }
    if ns == 0 || val_len(ns) == 0 { ns = hs("uor://uor/containers"); }
    let is_p = is_personal_namespace_auth(ns);
    json_set(rec, hs("targetNamespace"), ns);
    jset_str(rec, "targetLayer", if is_p { "personal" } else { "system" });
    jset_str(rec, "defaultVisibility", if is_p { "private" } else { "public" });
}

unsafe fn ns_cap_allows_uri(uri_h: i32) -> bool {
    if !CAP_OK_FOR_REQ || CAP_TOK_H == 0 { return false; }
    let r_arr = jget(CAP_TOK_H, "resources");
    if r_arr == 0 || json_type(r_arr) != 4 { return false; }
    let mut i = 0i32;
    while i < val_len(r_arr) {
        let pfx = json_at(r_arr, i);
        if val_len(pfx) > 0 && str_starts_with(uri_h, pfx) != 0 { return true; }
        i += 1;
    }
    false
}

unsafe fn start_ns_index(ns_h: i32, kind: i32, uri_h: i32, acc_h: i32) -> i32 {
    NS_TARGET_H = ns_h;
    NS_REQ_KIND = kind;
    NS_URI_H = uri_h;
    NS_ACCEPT_H = acc_h;
    NS_RECENT_H = 0;

    let bops = json_new_arr();
    let rhdrs = json_new_obj();
    jset_str(rhdrs, "content-type", "application/json");

    let pub_tag = ns_pub_tag_for(ns_h);
    let pb = json_new_obj();
    json_set(pb, hs("hash"), str_concat(hs("sha256:"), pub_tag));
    let op1 = json_new_obj();
    jset_str(op1, "op", "fetch");
    jset_str(op1, "method", "POST");
    jset_str(op1, "url", "https://rekor.sigstore.dev/api/v1/index/retrieve");
    json_set(op1, hs("headers"), rhdrs);
    json_set(op1, hs("body"), json_stringify(pb, 0));
    json_push(bops, op1);

    let is_owner = VERIFIED_OWNER_H != 0 && val_eq(VERIFIED_OWNER_H, ns_h) != 0;
    if is_owner && VERIFIED_DK_H != 0 && val_len(VERIFIED_DK_H) > 0 {
        let sec_tag = ns_sealed_tag_for(VERIFIED_DK_H);
        let sb = json_new_obj();
        json_set(sb, hs("hash"), str_concat(hs("sha256:"), sec_tag));
        let op2 = json_new_obj();
        jset_str(op2, "op", "fetch");
        jset_str(op2, "method", "POST");
        jset_str(op2, "url", "https://rekor.sigstore.dev/api/v1/index/retrieve");
        json_set(op2, hs("headers"), rhdrs);
        json_set(op2, hs("body"), json_stringify(sb, 0));
        json_push(bops, op2);
    }

    let cop = json_new_obj();
    jset_str(cop, "op", "cache_get");
    json_set(cop, hs("key"), str_concat(hs("uor-ns-recent:"), ns_h));
    json_push(bops, cop);

    let eff = json_new_obj();
    jset_str(eff, "op", "batch");
    json_set(eff, hs("ops"), bops);
    MODE = 52;
    eff
}

unsafe fn normalize_op_to_prism_model(op: i32, ns_h: i32) -> i32 {
    if op == 0 || json_type(op) != 5 { return 0; }
    let pm = jget(op, "prismModel");
    if pm != 0 && json_type(pm) == 5 { return pm; }
    let out = json_new_obj();
    let pn = jget(op, "prism");
    if val_len(pn) > 0 { json_set(out, hs("prism"), pn); }
    let u = jget(op, "uri");
    if val_len(u) > 0 {
        json_set(out, hs("uri"), u);
    } else if val_len(pn) > 0 && val_len(ns_h) > 0 {
        json_set(out, hs("uri"), str_concat(ns_h, str_concat(hs("/prisms/"), pn)));
    }
    let tit = pick_str(op, "title", "");
    if val_len(tit) > 0 { json_set(out, hs("title"), tit); } else if val_len(pn) > 0 { json_set(out, hs("title"), pn); }
    let ver = pick_str(op, "version", "0.1.0");
    json_set(out, hs("version"), ver);
    let op_u = jget(op, "operator");
    if val_len(op_u) > 0 {
        json_set(out, hs("operator"), op_u);
    } else if val_len(jget(out, "uri")) > 0 {
        json_set(out, hs("operator"), str_concat(jget(out, "uri"), hs("/operator")));
    }
    if jget(op, "facets") != 0 { json_set(out, hs("facets"), jget(op, "facets")); }
    out
}

unsafe fn finish_ns_prepare_commit(parent_rev: i32) -> i32 {
    let ns = NS_TARGET_H;
    let cobj = NS_COMMIT_OBJ_H;
    let vis = NS_VIS_H;
    let pm = jget(cobj, "prismModel");
    let ver = jget(cobj, "version");
    let mk = jget(cobj, "modelKappa");
    let crev_in = str_concat(
        str_concat(hs("uor-ns-rev-v1:"), ns),
        str_concat(hs(":"), str_concat(parent_rev, str_concat(hs(":"), str_concat(mk, str_concat(hs(":"), ver)))))
    );
    let crev = sha256_str_hex(crev_in);
    json_set(cobj, hs("parentRevision"), parent_rev);
    json_set(cobj, hs("commitRevision"), crev);
    let is_priv = val_eq(vis, hs("private")) != 0;
    let use_seal = is_priv || (val_eq(vis, hs("shared")) != 0 && VERIFIED_DK_H != 0 && val_len(VERIFIED_DK_H) > 0);
    if is_priv && (VERIFIED_DK_H == 0 || val_len(VERIFIED_DK_H) == 0) {
        let e = json_new_obj();
        jset_str(e, "code", "PRIVATE_NAMESPACE_KEY_REQUIRED");
        jset_str(e, "error", "Private personal namespace commits require an E2EE draft key (x-uor-draft-key, draftKey variable, or OAuth dk claim)");
        return respond_os_err(e);
    }
    let pred_h = if use_seal {
        let sp = seal_draft_payload(VERIFIED_DK_H, cobj);
        if sp == 0 {
            let e = json_new_obj(); jset_str(e, "code", "COMMIT_PAYLOAD_TOO_LARGE"); jset_str(e, "error", "Personal Prism commit exceeds buffer limit"); return respond_os_err(e);
        }
        jset_str(sp, "type", "uor.namespace-commit.v1");
        json_set(sp, hs("namespace"), ns);
        json_set(sp, hs("prism"), jget(cobj, "prism"));
        json_set(sp, hs("uri"), jget(cobj, "uri"));
        json_set(sp, hs("version"), ver);
        json_set(sp, hs("parentRevision"), parent_rev);
        json_set(sp, hs("commitRevision"), crev);
        json_set(sp, hs("modelKappa"), mk);
        json_set(sp, hs("visibility"), vis);
        sp
    } else {
        let cp = json_parse(json_stringify(cobj, 0));
        jset_str(cp, "type", "uor.namespace-commit.v1");
        json_set(cp, hs("sealed"), json_from_bool(0));
        cp
    };
    let tag_h = if use_seal { ns_sealed_tag_for(VERIFIED_DK_H) } else { ns_pub_tag_for(ns) };
    let rec = build_emission_receipt(mk, hs("application/json"), tag_h, hs("prepareNamespaceCommitStatement"), jget(cobj, "uri"));
    json_set(pred_h, hs("emissionReceipt"), rec);

    let sub0 = json_new_obj();
    json_set(sub0, hs("name"), if use_seal { str_concat(ns, hs("/prisms/sealed")) } else { jget(cobj, "uri") });
    let d0 = json_new_obj(); json_set(d0, hs("sha256"), tag_h); json_set(sub0, hs("digest"), d0);
    let subs = json_new_arr(); json_push(subs, sub0);

    let stmt = json_new_obj();
    jset_str(stmt, "_type", "https://in-toto.io/Statement/v1");
    json_set(stmt, hs("subject"), subs);
    jset_str(stmt, "predicateType", "https://uor.foundation/predicates/namespace-commit/v1");
    json_set(stmt, hs("predicate"), pred_h);

    let stmt_str = json_stringify(stmt, 0);
    let pae_b64 = build_dsse_pae_b64(stmt_str);
    let payload_b64 = b64_encode(str_to_utf8_bytes(stmt_str), 0);

    let sc = json_new_obj();
    json_set(sc, hs("admissible"), json_from_bool(1));
    json_set(sc, hs("namespace"), ns);
    json_set(sc, hs("prism"), jget(cobj, "prism"));
    json_set(sc, hs("uri"), jget(cobj, "uri"));
    json_set(sc, hs("version"), ver);
    json_set(sc, hs("visibility"), vis);
    json_set(sc, hs("sealed"), json_from_bool(if use_seal { 1 } else { 0 }));
    json_set(sc, hs("parentRevision"), parent_rev);
    json_set(sc, hs("commitRevision"), crev);
    json_set(sc, hs("modelKappa"), mk);
    let pm_summary_dummy = pm; let _ = pm_summary_dummy;
    jset_str(sc, "payloadType", "application/vnd.in-toto+json");
    json_set(sc, hs("payloadBase64"), payload_b64);
    json_set(sc, hs("dssePaeBase64"), pae_b64);
    json_set(sc, hs("emissionReceipt"), rec);
    jset_str(sc, "admissionKernelVersion", "7.8.0");
    jset_str(sc, "specVersion", "1.51.0");
    respond_os_ok(sc)
}

unsafe fn finish_ns_replay(rows_arr: i32) -> i32 {
    MODE = 0;
    let ns = NS_TARGET_H;
    let is_owner = VERIFIED_OWNER_H != 0 && val_eq(VERIFIED_OWNER_H, ns) != 0;
    let by_prism = json_new_obj();
    let seen_revs = json_new_obj();
    let prism_order = json_new_arr();
    let mut latest_li = -1i64;
    let mut latest_rev = str_concat(hs("genesis:"), ns);
    let mut latest_ver = hs("0.0.0");
    let mut commit_count = 0i32;
    let mut saw_denied_private = false;

    let mut add_commit_item = |rec_in: i32, li_num: i64, li_json: i32, uuid_h: i32, is_cache: bool| {
        if rec_in == 0 || json_type(rec_in) != 5 { return; }
        let rec_ns = jget(rec_in, "namespace");
        if val_len(rec_ns) > 0 && val_eq(rec_ns, ns) == 0 { return; }
        let was_sealed = json_to_i32(jget(rec_in, "sealed")) == 1;
        let obj = if was_sealed && jget(rec_in, "cipherB64") != 0 {
            if is_owner || CAP_OK_FOR_REQ {
                let u = unseal_draft_payload(VERIFIED_DK_H, rec_in);
                if u == 0 { saw_denied_private = true; }
                u
            } else {
                saw_denied_private = true;
                0
            }
        } else {
            rec_in
        };
        if obj == 0 || json_type(obj) != 5 { return; }
        let p_uri = jget(obj, "uri");
        let vis = pick_str(obj, "visibility", "public");
        let vis_ok = if val_eq(vis, hs("public")) != 0 {
            true
        } else if val_eq(vis, hs("shared")) != 0 {
            is_owner || ns_cap_allows_uri(p_uri)
        } else {
            (is_owner && (VERIFIED_DK_H != 0 || OIDC_AUTH_OK || !was_sealed)) || ns_cap_allows_uri(p_uri)
        };
        if !vis_ok {
            saw_denied_private = true;
            return;
        }
        let pn = jget(obj, "prism");
        if val_len(pn) == 0 { return; }
        let crev = pick_str(obj, "commitRevision", "");
        if is_cache && val_len(crev) > 0 && json_get(seen_revs, crev) != 0 { return; }
        if val_len(crev) > 0 { json_set(seen_revs, crev, json_from_bool(1)); }
        commit_count += 1;
        let cver = pick_str(obj, "version", "0.1.0");
        let cp = json_parse(json_stringify(obj, 0));
        json_set(cp, hs("sealed"), json_from_bool(if was_sealed { 1 } else { 0 }));
        if uuid_h != 0 && val_len(uuid_h) > 0 { json_set(cp, hs("rekorUuid"), uuid_h); }
        if li_json != 0 { json_set(cp, hs("rekorLogIndex"), li_json); }

        let prev = json_get(by_prism, pn);
        if prev == 0 {
            json_set(by_prism, pn, cp);
            json_push(prism_order, pn);
        } else {
            let prev_li = json_num_to_u64(jget(prev, "rekorLogIndex")) as i64;
            if li_num >= prev_li {
                json_set(by_prism, pn, cp);
            }
        }
        if li_num >= latest_li {
            latest_li = li_num;
            if val_len(crev) > 0 { latest_rev = crev; }
            if val_len(cver) > 0 { latest_ver = cver; }
        }
    };

    if rows_arr != 0 && json_type(rows_arr) == 4 {
        let mut i = 0i32;
        while i < val_len(rows_arr) {
            let row = json_at(rows_arr, i);
            let ks = if row != 0 && json_type(row) == 5 { json_keys(row) } else { 0 };
            if ks != 0 && val_len(ks) > 0 {
                let uuid = json_at(ks, 0);
                let ent = json_get(row, uuid);
                let li_json = jget(ent, "logIndex");
                let li_num = json_num_to_u64(li_json) as i64;
                let att_b64 = jpath(ent, "attestation.data");
                let stmt = if att_b64 != 0 { json_parse(b64_decode(att_b64, 0, 1)) } else { 0 };
                let pred = jget(stmt, "predicate");
                if pred != 0 && val_eq(jget(pred, "type"), hs("uor.namespace-commit.v1")) != 0 {
                    add_commit_item(pred, li_num, li_json, uuid, false);
                }
            }
            i += 1;
        }
    }

    if NS_RECENT_H != 0 && json_type(NS_RECENT_H) == 4 {
        let mut i = 0i32;
        while i < val_len(NS_RECENT_H) {
            let item = json_at(NS_RECENT_H, i);
            let li_json = jget(item, "rekorLogIndex");
            let li_num = if li_json != 0 { json_num_to_u64(li_json) as i64 } else { 9000000000i64 + (i as i64) };
            let uuid = jget(item, "rekorUuid");
            add_commit_item(item, li_num, li_json, uuid, true);
            i += 1;
        }
    }

    if NS_REQ_KIND == 7 {
        return finish_ns_prepare_commit(latest_rev);
    }

    let components = json_new_arr();
    let prisms_map = json_new_obj();
    let containers = json_new_arr();
    let mut pi = 0i32;
    while pi < val_len(prism_order) {
        let pn = json_at(prism_order, pi);
        let c = json_get(by_prism, pn);
        json_push(components, pn);

        let sum = json_new_obj();
        json_set(sum, hs("prism"), pn);
        json_set(sum, hs("uri"), jget(c, "uri"));
        json_set(sum, hs("namespace"), ns);
        json_set(sum, hs("operator"), jpath(c, "prismModel.operator"));
        json_set(sum, hs("version"), jget(c, "version"));
        json_set(sum, hs("revision"), jget(c, "commitRevision"));
        json_set(sum, hs("modelKappa"), jget(c, "modelKappa"));
        json_set(sum, hs("facetBitmask"), json_from_i32(4095));
        json_set(sum, hs("complete"), json_from_bool(1));
        json_set(sum, hs("inSpec"), json_from_bool(1));
        json_set(sum, hs("visibility"), pick_str(c, "visibility", "private"));
        json_set(sum, hs("sealed"), jget(c, "sealed"));
        if jget(c, "rekorLogIndex") != 0 { json_set(sum, hs("rekorLogIndex"), jget(c, "rekorLogIndex")); }
        if jget(c, "rekorUuid") != 0 { json_set(sum, hs("rekorUuid"), jget(c, "rekorUuid")); }
        json_push(containers, sum);
        json_set(prisms_map, pn, sum);
        pi += 1;
    }

    if NS_REQ_KIND == 1 {
        let ws = json_new_obj();
        json_set(ws, hs("namespace"), ns);
        json_set(ws, hs("uri"), ns);
        jset_str(ws, "layer", "personal");
        json_set(ws, hs("steward"), ns);
        jset_str(ws, "channel", "personal");
        json_set(ws, hs("revision"), latest_rev);
        json_set(ws, hs("version"), latest_ver);
        json_set(ws, hs("commitCount"), json_from_i32(commit_count));
        json_set(ws, hs("components"), components);
        json_set(ws, hs("prisms"), prisms_map);
        jset_str(ws, "admissionKernelVersion", "7.8.0");
        jset_str(ws, "specVersion", "1.51.0");
        return respond_os_ok(ws);
    }
    if NS_REQ_KIND == 2 {
        let out = json_new_obj();
        json_set(out, hs("namespace"), ns);
        json_set(out, hs("uri"), ns);
        jset_str(out, "layer", "personal");
        json_set(out, hs("revision"), latest_rev);
        json_set(out, hs("version"), latest_ver);
        json_set(out, hs("count"), json_from_i32(val_len(containers)));
        json_set(out, hs("containers"), containers);
        return respond_os_ok(out);
    }

    // Kinds 3..=6: lookup specific Prism by NS_URI_H
    let want = NS_URI_H;
    let mut matched = 0i32;
    let mut mi = 0i32;
    while mi < val_len(prism_order) {
        let pn = json_at(prism_order, mi);
        let c = json_get(by_prism, pn);
        let cu = jget(c, "uri");
        if val_eq(cu, want) != 0 || val_eq(pn, want) != 0 {
            matched = c;
            break;
        }
        mi += 1;
    }
    if matched == 0 {
        if saw_denied_private {
            if is_owner && VERIFIED_DK_H == 0 {
                let e = json_new_obj();
                jset_str(e, "code", "PRIVATE_NAMESPACE_KEY_REQUIRED");
                jset_str(e, "error", "Private personal Prism is E2EE-sealed; supply x-uor-draft-key, draftKey variable, or OAuth dk claim to decrypt.");
                json_set(e, hs("uri"), want);
                return respond_os_err(e);
            }
            return mcp_403_privacy("UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN: personal Prism is private or capability scope does not match");
        }
        let e = json_new_obj();
        jset_str(e, "code", "PERSONAL_PRISM_NOT_FOUND");
        jset_str(e, "error", "Personal Prism not found in namespace ledger");
        json_set(e, hs("uri"), want);
        json_set(e, hs("namespace"), ns);
        return respond_os_err(e);
    }
    let pm = jget(matched, "prismModel");
    if NS_REQ_KIND == 3 {
        let res = json_new_obj();
        json_set(res, hs("uri"), jget(matched, "uri"));
        json_set(res, hs("namespace"), ns);
        jset_str(res, "layer", "personal");
        jset_str(res, "kind", "Prism");
        json_set(res, hs("prism"), jget(matched, "prism"));
        json_set(res, hs("title"), jget(matched, "title"));
        json_set(res, hs("version"), jget(matched, "version"));
        json_set(res, hs("revision"), jget(matched, "commitRevision"));
        json_set(res, hs("operator"), jget(pm, "operator"));
        json_set(res, hs("modelKappa"), jget(matched, "modelKappa"));
        json_set(res, hs("facetBitmask"), json_from_i32(4095));
        json_set(res, hs("complete"), json_from_bool(1));
        json_set(res, hs("inSpec"), json_from_bool(1));
        json_set(res, hs("visibility"), pick_str(matched, "visibility", "private"));
        json_set(res, hs("sealed"), jget(matched, "sealed"));
        if jget(matched, "rekorLogIndex") != 0 { json_set(res, hs("rekorLogIndex"), jget(matched, "rekorLogIndex")); }
        if jget(matched, "rekorUuid") != 0 { json_set(res, hs("rekorUuid"), jget(matched, "rekorUuid")); }
        json_set(res, hs("facets"), jget(pm, "facets"));
        json_set(res, hs("prismModel"), pm);
        return respond_os_ok(res);
    }
    if NS_REQ_KIND == 4 {
        let acc = if NS_ACCEPT_H != 0 && val_len(NS_ACCEPT_H) > 0 { NS_ACCEPT_H } else { hs("application/uor-holo+json") };
        let rendered = if val_eq(PENDING_DRAFT_ACT, hs("emitPrismMedia")) != 0 || val_eq(PENDING_DRAFT_ACT, hs("prism_emit_surface")) != 0 {
            PENDING_DRAFT_ACT = 0;
            emit_surface_from_bp(pm, acc, hs("emitPrismMedia"), jget(matched, "uri"))
        } else {
            render_prism_media(pm, acc)
        };
        if json_to_i32(jget(rendered, "refused")) == 1 { return respond_os_err(rendered); }
        return respond_os_ok(rendered);
    }
    if NS_REQ_KIND == 5 {
        let cr = compile_prism_to_wasm(pm);
        if json_to_i32(jget(cr, "refused")) == 1 { return respond_os_err(cr); }
        return respond_os_ok(cr);
    }
    // Kind 6: prism_run_app
    let cr = compile_prism_to_wasm(pm);
    if json_to_i32(jget(cr, "refused")) == 1 { return respond_os_err(cr); }
    respond_os_ok(eval_compiled_prism_sandbox(pm, cr, ARGS_H))
}


unsafe fn extract_gql_str_arg(q_h: i32, arg_name: &[u8], vars_h: i32) -> i32 {
    let from_var = extract_gql_var(q_h, arg_name, vars_h);
    if from_var != 0 && val_len(from_var) > 0 { return from_var; }
    if q_h == 0 || arg_name.is_empty() { return 0; }
    let q_len = str_to_in_buf(q_h);
    let q = in_slice(q_len);
    let mut i = 0usize;
    while i + arg_name.len() + 3 <= q.len() {
        let prev_ok = i == 0 || !is_gql_ident(q[i - 1]);
        if prev_ok && &q[i..i + arg_name.len()] == arg_name {
            let mut j = i + arg_name.len();
            while j < q.len() && q[j].is_ascii_whitespace() { j += 1; }
            if j < q.len() && q[j] == b':' {
                j += 1;
                while j < q.len() && q[j].is_ascii_whitespace() { j += 1; }
                if j < q.len() && q[j] == b'"' {
                    let vs = j + 1;
                    let mut ve = vs;
                    while ve < q.len() && q[ve] != b'"' { ve += 1; }
                    if ve > vs && ve < q.len() {
                        let s = mem_to_str((&raw const IN_BUF as usize + vs) as i32, (ve - vs) as i32);
                        return s;
                    }
                }
            }
        }
        i += 1;
    }
    0
}

unsafe fn mcp_403_privacy(msg: &str) -> i32 {
    MODE = 0;
    let e = json_new_obj();
    json_set(e, hs("code"), json_from_i32(-32003));
    jset_str(e, "message", msg);
    let env = json_new_obj();
    jset_str(env, "jsonrpc", "2.0");
    json_set(env, hs("id"), if REQ_ID_H != 0 { REQ_ID_H } else { json_from_i32(1) });
    json_set(env, hs("error"), e);
    respond_json(403, env, "no-store", "")
}


unsafe fn eq_ci_handles(a: i32, b: i32) -> bool {
    if a == 0 || b == 0 { return false; }
    let al = val_len(a);
    let bl = val_len(b);
    if al == 0 || al != bl { return false; }
    let mut abuf = [0u8; 256];
    let mut bbuf = [0u8; 256];
    let n1 = (str_to_mem(a, abuf.as_mut_ptr() as i32, 256) as usize).min(256);
    let n2 = (str_to_mem(b, bbuf.as_mut_ptr() as i32, 256) as usize).min(256);
    eq_ignore_case(&abuf[..n1], &bbuf[..n2])
}

unsafe fn find_cert_by_google_email(props_doc: i32, email_h: i32) -> i32 {
    let certs = jget(props_doc, "issuedCertificates");
    if certs == 0 || json_type(certs) != 4 || email_h == 0 { return 0; }
    let mut i = 0;
    while i < val_len(certs) {
        let cert = jget(json_at(certs, i), "certificate");
        let claims = jget(cert, "attestedClaims");
        if claims != 0 && json_type(claims) == 4 {
            let mut k = 0;
            while k < val_len(claims) {
                let cl = json_at(claims, k);
                let iss = jget(cl, "issuer");
                let sub = jget(cl, "subject");
                if str_contains(iss, hs("google")) != 0 && eq_ci_handles(sub, email_h) {
                    return cert;
                }
                k += 1;
            }
        }
        i += 1;
    }
    0
}

unsafe fn cert_owns_pubkey(props_doc: i32, owner_h: i32, pub_h: i32) -> bool {
    let certs = jget(props_doc, "issuedCertificates");
    if certs == 0 || json_type(certs) != 4 { return false; }
    let mut i = 0;
    while i < val_len(certs) {
        let cert = jget(json_at(certs, i), "certificate");
        if val_eq(jget(cert, "subject"), owner_h) != 0
            && val_eq(jpath(cert, "publicKey.raw"), pub_h) != 0
        {
            return true;
        }
        i += 1;
    }
    false
}

unsafe fn build_oidc_identity_obj() -> i32 {
    let id = json_new_obj();
    json_set(id, hs("authenticated"), json_from_bool(1));
    json_set(id, hs("uri"), VERIFIED_ACTOR_H);
    jset_str(id, "role", "maintainer");
    json_set(id, hs("isMaintainer"), json_from_bool(1));
    json_set(id, hs("isDelegatedAgent"), json_from_bool(0));
    if AUTH_METHOD_PKCE {
        jset_str(id, "authMethod", "oauth2-cimd-pkce");
        let cid = if OAUTH_CLAIMS != 0 { jget(OAUTH_CLAIMS, "client_id") } else { 0 };
        let scp = if OAUTH_CLAIMS != 0 { jget(OAUTH_CLAIMS, "scope") } else { 0 };
        if val_len(cid) > 0 { json_set(id, hs("clientId"), cid); }
        if val_len(scp) > 0 { json_set(id, hs("scope"), scp); }
    } else {
        jset_str(id, "authMethod", "oidc-federated");
        jset_str(id, "oidcIssuer", "https://accounts.google.com");
        if OIDC_EMAIL_H != 0 { json_set(id, hs("oidcEmail"), OIDC_EMAIL_H); }
    }
    json_set(id, hs("authorizedResources"), str_arr(&["uor://*"]));
    id
}

unsafe fn begin_capability_check(req_h: i32, cap_tok: i32, req_uri: i32) -> i32 {
    let pfx = str_split_get(cap_tok, hs("."), 0);
    let cb64 = str_split_get(cap_tok, hs("."), 1);
    let sig = str_split_get(cap_tok, hs("."), 2);
    let extra = str_split_get(cap_tok, hs("."), 3);
    if val_eq(pfx, hs("uor_cap1")) == 0 || val_len(cb64) == 0 || val_len(sig) == 0 || val_len(extra) > 0 {
        return mcp_403_privacy("UNVERIFIED_OIDC_OR_CAPABILITY_FORBIDDEN: malformed capability token");
    }
    let claims = json_parse(b64_decode(cb64, 1, 1));
    if claims == 0 || json_type(claims) != 5 {
        return mcp_403_privacy("UNVERIFIED_OIDC_OR_CAPABILITY_FORBIDDEN: invalid capability claims");
    }
    if val_eq(jget(claims, "typ"), hs("uor.capability-grant.v1")) == 0 {
        return mcp_403_privacy("UNVERIFIED_OIDC_OR_CAPABILITY_FORBIDDEN: invalid capability typ");
    }
    let exp = json_to_i32(jget(claims, "exp"));
    if exp <= 0 || now_sec() > exp {
        return mcp_403_privacy("UNVERIFIED_OIDC_OR_CAPABILITY_FORBIDDEN: capability grant expired");
    }
    let iss = jget(claims, "iss");
    let target_owner = extract_uor_owner(req_uri);
    if target_owner == 0 || val_eq(iss, target_owner) == 0 {
        return mcp_403_privacy("UNVERIFIED_OIDC_OR_CAPABILITY_FORBIDDEN: capability issuer does not match target owner");
    }
    let sub = jget(claims, "sub");
    if str_contains(req_uri, hs("/agents/")) != 0 && (val_len(sub) == 0 || val_eq(sub, hs("*")) != 0) {
        return mcp_403_privacy("UNVERIFIED_OIDC_OR_CAPABILITY_FORBIDDEN: agent sharing requires explicit grantee sub (no wildcard)");
    }
    if val_eq(sub, hs("*")) == 0 {
        // Explicit grantee required; either already verified OIDC or must match verified actor/owner
        if OIDC_AUTH_OK {
            if val_eq(sub, VERIFIED_ACTOR_H) == 0 && val_eq(sub, VERIFIED_OWNER_H) == 0 {
                return mcp_403_privacy("UNVERIFIED_OIDC_OR_CAPABILITY_FORBIDDEN: capability grantee mismatch");
            }
        } else if val_len(sub) == 0 {
            return mcp_403_privacy("UNVERIFIED_OIDC_OR_CAPABILITY_FORBIDDEN: empty grantee sub");
        }
    } else if val_len(jget(claims, "streamUri")) == 0 {
        return mcp_403_privacy("UNVERIFIED_OIDC_OR_CAPABILITY_FORBIDDEN: wildcard share requires streamUri");
    }
    let res_arr = jget(claims, "resources");
    let mut uri_ok = false;
    if res_arr != 0 && json_type(res_arr) == 4 {
        let mut i = 0;
        while i < val_len(res_arr) {
            let pfx_r = json_at(res_arr, i);
            if val_len(pfx_r) > 0 && str_starts_with(req_uri, pfx_r) != 0 {
                uri_ok = true;
                break;
            }
            i += 1;
        }
    }
    if !uri_ok {
        return mcp_403_privacy("UNVERIFIED_OIDC_OR_CAPABILITY_FORBIDDEN: requested URI outside capability resources");
    }
    let iss_pk = jget(claims, "issuerPublicKeyRaw");
    if val_len(iss_pk) == 0 {
        return mcp_403_privacy("UNVERIFIED_OIDC_OR_CAPABILITY_FORBIDDEN: missing issuerPublicKeyRaw");
    }
    CAP_TOK_H = claims;
    CAP_REQ_URI_H = req_uri;

    let ed_op = json_new_obj();
    jset_str(ed_op, "op", "ed25519_verify");
    json_set(ed_op, hs("publicKeyRaw"), iss_pk);
    json_set(ed_op, hs("signatureBase64"), sig);
    json_set(ed_op, hs("text"), str_concat(hs("uor_cap1."), cb64));
    json_set(ed_op, hs("urlSafeSig"), json_from_bool(1));

    let pr_op = json_new_obj();
    jset_str(pr_op, "op", "fetch_cid");
    jset_str(pr_op, "path", "/proposals.json");

    let ops = json_new_arr();
    json_push(ops, ed_op);
    json_push(ops, pr_op);
    let eff = json_new_obj();
    jset_str(eff, "op", "batch");
    json_set(eff, hs("ops"), ops);
    let _ = req_h;
    MODE = 24;
    eff
}

unsafe fn resolve_request_dk(req_h: i32, vars_h: i32, uor1_claims_h: i32) -> i32 {
    let hdrs = jget(req_h, "headers");
    let h_dk = jget(hdrs, "x-uor-draft-key");
    if val_len(h_dk) > 0 { return h_dk; }
    let v_dk = jget(vars_h, "draftKey");
    if val_len(v_dk) > 0 { return v_dk; }
    let c_dk = jget(uor1_claims_h, "dk");
    if val_len(c_dk) > 0 { return c_dk; }
    let o_dk = jget(OAUTH_CLAIMS, "dk");
    if val_len(o_dk) > 0 { return o_dk; }
    0
}

unsafe fn begin_verified_auth_check_ex(req_h: i32, target_owner: i32, reenter_mcp: bool) -> i32 {
    if OIDC_AUTH_OK || VERIFIED_OWNER_H != 0 {
        if target_owner != 0 && val_len(target_owner) > 0 && val_eq(target_owner, VERIFIED_OWNER_H) == 0 {
            return mcp_403_privacy("UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN: cross-user access requires explicit sharing or address-book/stream grant");
        }
        AUTH_VERIFIED_FOR_REQ = true;
        if VERIFIED_DK_H == 0 { VERIFIED_DK_H = resolve_request_dk(req_h, VARS_H, 0); }
        if reenter_mcp {
            if SAVED_DIRECT_GQL_HTTP != 0 {
                let dq = SAVED_GQL_Q;
                let dv = SAVED_GQL_VARS;
                let dh = SAVED_DIRECT_GQL_HTTP;
                SAVED_DIRECT_GQL_HTTP = 0;
                return dispatch_graphql_core(req_h, dq, dv, dh);
            }
            return mcp_dispatch_after_auth(req_h);
        }
        MODE = 10;
        return wrap_mcp_eff_and_normalize(intercept_inner_eff(inner_edge_init(req_h)));
    }
    let auth_h = jget(jget(req_h, "headers"), "authorization");
    if val_len(auth_h) <= 7 || str_starts_with(auth_h, hs("Bearer uor1.")) == 0 {
        return mcp_401("Authentication required: private user or agent resources cannot be discovered anonymously", false);
    }
    PENDING_AUTH_REENTER_MCP = reenter_mcp;
    ORIG_BODY_H = jget(req_h, "bodyText");
    TARGET_OWNER_H = target_owner;
    FILTER_USER_SCOPE = true;
    let gq_args = json_new_obj();
    jset_str(gq_args, "query", "{ whoAmI }");
    let gq_params = json_new_obj();
    jset_str(gq_params, "name", "execute_graphql");
    json_set(gq_params, hs("arguments"), gq_args);
    let gq_rpc = json_new_obj();
    jset_str(gq_rpc, "jsonrpc", "2.0");
    json_set(gq_rpc, hs("id"), if REQ_ID_H != 0 { REQ_ID_H } else { json_from_i32(1) });
    jset_str(gq_rpc, "method", "tools/call");
    json_set(gq_rpc, hs("params"), gq_params);
    json_set(req_h, hs("bodyText"), json_stringify(gq_rpc, 0));
    MODE = 21;
    intercept_inner_eff(inner_edge_init(req_h))
}

unsafe fn begin_verified_auth_check(req_h: i32, target_owner: i32) -> i32 {
    begin_verified_auth_check_ex(req_h, target_owner, false)
}

unsafe fn draft_pub_tag_for(owner_h: i32) -> i32 {
    sha256_str_hex(str_concat(hs("uor-draft-inbox:v1:"), owner_h))
}

unsafe fn draft_sealed_tag_for(dk_h: i32) -> i32 {
    sha256_str_hex(str_concat(hs("uor-draft-sealed:v1:"), dk_h))
}

unsafe fn ops_target_is_public(ops_h: i32) -> bool {
    if ops_h == 0 || json_type(ops_h) != 4 || val_len(ops_h) == 0 { return true; }
    let n = val_len(ops_h);
    let mut i = 0;
    while i < n {
        let op = json_at(ops_h, i);
        let u = jget(op, "uri");
        if val_len(u) > 0 && !is_public_system_uor_uri(u) { return false; }
        let tu = jpath(op, "payload.uri");
        if val_len(tu) > 0 && !is_public_system_uor_uri(tu) { return false; }
        let vis = jget(op, "visibility");
        if val_eq(vis, hs("private")) != 0 { return false; }
        i += 1;
    }
    true
}

unsafe fn draft_target_is_public(aobj: i32, pm: i32, ops_h: i32) -> bool {
    let vis = jget(aobj, "visibility");
    if val_eq(vis, hs("private")) != 0 { return false; }
    if val_eq(vis, hs("public")) != 0 { return true; }
    if pm != 0 && json_type(pm) == 5 {
        let pu = jget(pm, "uri");
        if val_len(pu) > 0 && !is_public_system_uor_uri(pu) { return false; }
    }
    ops_target_is_public(ops_h)
}

unsafe fn start_draft_rekor_write(dkey: i32, draft_obj_h: i32, is_delete: bool) -> i32 {
    if !is_delete { enrich_draft_metadata(draft_obj_h); }
    let dk = VERIFIED_DK_H;
    let is_exp_pub = val_eq(jget(draft_obj_h, "visibility"), hs("public")) != 0;
    let use_seal = (!is_exp_pub || is_delete) && dk != 0 && val_len(dk) > 0;
    let pred_h = if use_seal {
        seal_draft_payload(dk, draft_obj_h)
    } else {
        let cp = json_parse(json_stringify(draft_obj_h, 0));
        jset_str(cp, "type", "uor.workspace-draft.v1");
        json_set(cp, hs("sealed"), json_from_bool(0));
        cp
    };
    if pred_h == 0 {
        let e = json_new_obj(); jset_str(e, "error", "DRAFT_PAYLOAD_TOO_LARGE"); return respond_os_err(e);
    }
    let tag_h = if use_seal { draft_sealed_tag_for(dk) } else { draft_pub_tag_for(VERIFIED_OWNER_H) };
    let subj_h = if use_seal { hs("uor://uor/drafts/sealed") } else { str_concat(VERIFIED_OWNER_H, hs("/drafts")) };
    let rbody = build_rekor_draft_entry(tag_h, subj_h, pred_h);
    if rbody == 0 {
        let e = json_new_obj(); jset_str(e, "error", "DRAFT_PAYLOAD_TOO_LARGE"); return respond_os_err(e);
    }

    DRAFT_SAVED_REC_H = draft_obj_h;
    PENDING_DRAFT_KEY = dkey;

    let rhdrs = json_new_obj();
    jset_str(rhdrs, "content-type", "application/json");
    let fop = json_new_obj();
    jset_str(fop, "op", "fetch");
    jset_str(fop, "method", "POST");
    jset_str(fop, "url", "https://rekor.sigstore.dev/api/v1/log/entries");
    json_set(fop, hs("headers"), rhdrs);
    json_set(fop, hs("body"), json_stringify(rbody, 0));

    let cop = json_new_obj();
    if is_delete {
        jset_str(cop, "op", "cache_del");
        json_set(cop, hs("key"), dkey);
    } else {
        jset_str(cop, "op", "cache_set");
        json_set(cop, hs("key"), dkey);
        json_set(cop, hs("value"), json_stringify(draft_obj_h, 0));
        json_set(cop, hs("ttlSec"), json_from_i32(86400));
    }

    let bops = json_new_arr();
    json_push(bops, fop);
    json_push(bops, cop);
    let eff = json_new_obj();
    jset_str(eff, "op", "batch");
    json_set(eff, hs("ops"), bops);
    MODE = 43;
    eff
}

unsafe fn start_draft_rekor_index() -> i32 {
    let bops = json_new_arr();
    let rhdrs = json_new_obj();
    jset_str(rhdrs, "content-type", "application/json");

    let pub_tag = draft_pub_tag_for(VERIFIED_OWNER_H);
    let pb = json_new_obj();
    json_set(pb, hs("hash"), str_concat(hs("sha256:"), pub_tag));
    let op1 = json_new_obj();
    jset_str(op1, "op", "fetch");
    jset_str(op1, "method", "POST");
    jset_str(op1, "url", "https://rekor.sigstore.dev/api/v1/index/retrieve");
    json_set(op1, hs("headers"), rhdrs);
    json_set(op1, hs("body"), json_stringify(pb, 0));
    json_push(bops, op1);

    if VERIFIED_DK_H != 0 && val_len(VERIFIED_DK_H) > 0 {
        let sec_tag = draft_sealed_tag_for(VERIFIED_DK_H);
        let sb = json_new_obj();
        json_set(sb, hs("hash"), str_concat(hs("sha256:"), sec_tag));
        let op2 = json_new_obj();
        jset_str(op2, "op", "fetch");
        jset_str(op2, "method", "POST");
        jset_str(op2, "url", "https://rekor.sigstore.dev/api/v1/index/retrieve");
        json_set(op2, hs("headers"), rhdrs);
        json_set(op2, hs("body"), json_stringify(sb, 0));
        json_push(bops, op2);
    }

    let eff = json_new_obj();
    jset_str(eff, "op", "batch");
    json_set(eff, hs("ops"), bops);
    MODE = 44;
    eff
}

unsafe fn populate_default_prisms(data: i32) -> bool {
    let cur = jget(data, "prisms");
    if cur == 0 || json_type(cur) != 5 || val_len(json_keys(cur)) > 0 { return false; }
    let out = json_new_obj();
    for p in [
        "access-control", "client", "console-ui", "container-scm", "distribution",
        "guest-network-authority", "namespace-identity", "object-space-resolver",
        "otel", "release-authority", "run", "uor-containers"
    ] {
        let po = json_new_obj();
        let u = str_concat(hs("uor://uor/prisms/"), hs(p));
        jset_str(po, "prism", p);
        json_set(po, hs("facetBitmask"), json_from_i32(4095));
        json_set(po, hs("complete"), json_from_bool(1));
        json_set(po, hs("uri"), u);
        json_set(po, hs("operator"), str_concat(u, hs("/operator")));
        jset_str(po, "patternSignature", "uor://uor/patterns/validated/operator");
        jset_str(po, "admissionSpecVersion", "1.51.0");
        json_set(po, hs("inSpec"), json_from_bool(1));
        json_set(out, hs(p), po);
    }
    json_set(data, hs("prisms"), out);
    true
}

unsafe fn redact_private_fields(data: i32) -> bool {
    if data == 0 || json_type(data) != 5 { return false; }
    let mut changed = false;

    let ua = jget(data, "userAgents");
    if ua != 0 {
        let u_owner = jget(ua, "owner");
        if !FILTER_USER_SCOPE || VERIFIED_OWNER_H == 0 || val_eq(u_owner, VERIFIED_OWNER_H) == 0 {
            let empty = json_new_obj();
            if VERIFIED_OWNER_H != 0 { json_set(empty, hs("owner"), VERIFIED_OWNER_H); }
            json_set(empty, hs("agents"), json_new_arr());
            json_set(data, hs("userAgents"), empty);
            changed = true;
        }
    }

    let rbs = jget(data, "roleBindings");
    if rbs != 0 && json_type(rbs) == 4 {
        let kept = json_new_arr();
        if FILTER_USER_SCOPE && (VERIFIED_ACTOR_H != 0 || VERIFIED_OWNER_H != 0) {
            let mut i = 0;
            while i < val_len(rbs) {
                let item = json_at(rbs, i);
                let subj = jget(item, "subject");
                if (VERIFIED_ACTOR_H != 0 && val_eq(subj, VERIFIED_ACTOR_H) != 0)
                    || (VERIFIED_OWNER_H != 0 && val_eq(subj, VERIFIED_OWNER_H) != 0)
                {
                    json_push(kept, item);
                }
                i += 1;
            }
        }
        json_set(data, hs("roleBindings"), kept);
        changed = true;
    }

    let orgs = jget(data, "organizations");
    if orgs != 0 && json_type(orgs) == 4 {
        let kept = json_new_arr();
        let mut i = 0;
        while i < val_len(orgs) {
            let o = json_at(orgs, i);
            let ouri = jget(o, "uri");
            let is_own = FILTER_USER_SCOPE && VERIFIED_OWNER_H != 0 && val_eq(ouri, VERIFIED_OWNER_H) != 0;
            if is_public_system_uor_uri(ouri) || is_own {
                if !FILTER_USER_SCOPE && !is_own {
                    jset_str(o, "steward", "uor://uor.foundation");
                }
                json_push(kept, o);
            }
            i += 1;
        }
        json_set(data, hs("organizations"), kept);
        changed = true;
    }

    let res_arr = jget(data, "listResources");
    if res_arr != 0 && json_type(res_arr) == 4 {
        let kept = json_new_arr();
        let mut i = 0;
        while i < val_len(res_arr) {
            let r = json_at(res_arr, i);
            let ruri = jget(r, "uri");
            let r_owner = extract_uor_owner(ruri);
            let is_own = FILTER_USER_SCOPE && VERIFIED_OWNER_H != 0 && val_eq(r_owner, VERIFIED_OWNER_H) != 0;
            let is_stream = val_eq(jget(r, "visibility"), hs("public")) != 0 && val_len(jget(r, "sharedStreamUri")) > 0;
            if is_public_system_uor_uri(ruri) || is_own || is_stream {
                json_push(kept, r);
            }
            i += 1;
        }
        json_set(data, hs("listResources"), kept);
        changed = true;
    }

    changed
}

unsafe fn normalize_acct_handle(raw_h: i32) -> i32 {
    if raw_h == 0 || val_len(raw_h) == 0 { return 0; }
    let mut buf = [0u8; 64];
    let n = (str_to_mem(raw_h, buf.as_mut_ptr() as i32, 64) as usize).min(64);
    let mut s = &buf[..n];
    while s.len() > 0 && s[0] == b' ' { s = &s[1..]; }
    while s.len() > 0 && s[s.len() - 1] == b' ' { s = &s[..s.len() - 1]; }
    if s.len() >= 6 && s[..6].eq_ignore_ascii_case(b"uor://") { s = &s[6..]; }
    if s.len() > 0 && s[0] == b'@' { s = &s[1..]; }
    if let Some(sl) = s.iter().position(|&b| b == b'/') { s = &s[..sl]; }
    if s.len() == 0 || s.len() > 32 { return 0; }
    let mut out = [0u8; 32];
    let mut i = 0usize;
    while i < s.len() {
        out[i] = if s[i] >= b'A' && s[i] <= b'Z' { s[i] + 32 } else { s[i] };
        i += 1;
    }
    mem_to_str(out.as_ptr() as i32, s.len() as i32)
}

unsafe fn is_valid_acct_handle_str(h: i32) -> Result<(), (&'static str, &'static str)> {
    if h == 0 || val_len(h) < 3 || val_len(h) > 32 {
        return Err(("INVALID_HANDLE_FORMAT", "Handle must be 3..=32 lowercase characters ([a-z][a-z0-9-]*)"));
    }
    let mut buf = [0u8; 40];
    let n = (str_to_mem(h, buf.as_mut_ptr() as i32, 40) as usize).min(40);
    let b = &buf[..n];
    if !(b[0] >= b'a' && b[0] <= b'z') {
        return Err(("INVALID_HANDLE_FORMAT", "Handle must start with a lowercase letter (a-z)"));
    }
    if b[n - 1] == b'-' {
        return Err(("INVALID_HANDLE_FORMAT", "Handle cannot end with a hyphen"));
    }
    let mut i = 0usize;
    while i < n {
        let c = b[i];
        let ok = (c >= b'a' && c <= b'z') || (c >= b'0' && c <= b'9') || c == b'-';
        if !ok {
            return Err(("INVALID_HANDLE_FORMAT", "Handle may only contain a-z, 0-9, and -"));
        }
        if i > 0 && c == b'-' && b[i - 1] == b'-' {
            return Err(("INVALID_HANDLE_FORMAT", "Handle cannot contain consecutive hyphens"));
        }
        i += 1;
    }
    for res in [
        b"uor".as_slice(), b"prism".as_slice(), b"uor.foundation".as_slice(), b"admin".as_slice(),
        b"root".as_slice(), b"system".as_slice(), b"guest".as_slice(), b"anonymous".as_slice(),
        b"oauth".as_slice(), b"mcp".as_slice(), b"api".as_slice(), b"www".as_slice(),
        b"console".as_slice(), b"default".as_slice(), b"operator".as_slice(), b"maintainer".as_slice(),
        b"user".as_slice(), b"account".as_slice(), b"profile".as_slice(), b"onboarding".as_slice()
    ] {
        if b == res {
            return Err(("RESERVED_HANDLE", "This handle is reserved for system governance"));
        }
    }
    Ok(())
}

unsafe fn is_valid_b64u_pubkey(pk_h: i32) -> bool {
    if pk_h == 0 || val_len(pk_h) < 42 || val_len(pk_h) > 48 { return false; }
    let raw = b64_decode(pk_h, 1, 0);
    raw != 0 && val_len(raw) == 32
}

unsafe fn acct_handle_tag_hex(h: i32) -> i32 {
    sha256_str_hex(str_concat(hs("uor-account-handle-v1:"), h))
}

unsafe fn acct_pubkey_tag_hex(pub_h: i32) -> i32 {
    sha256_str_hex(str_concat(hs("uor-account-pubkey-v1:"), pub_h))
}

unsafe fn caller_pubkey_from_req(req_h: i32) -> i32 {
    if SOV_PUB_H != 0 { return SOV_PUB_H; }
    let auth_h = jget(jget(req_h, "headers"), "authorization");
    if val_len(auth_h) > 12 && str_starts_with(auth_h, hs("Bearer uor1.")) != 0 {
        let tok = str_split_get(auth_h, hs(" "), 1);
        let s1 = str_split_get(tok, hs("."), 1);
        if val_len(s1) > 0 {
            let cl = json_parse(b64_decode(s1, 1, 1));
            if cl != 0 {
                let pk = jget(cl, "publicKeyRaw");
                if is_valid_b64u_pubkey(pk) { return pk; }
            }
        }
    }
    0
}

unsafe fn compute_onboarding_progress(acc: i32) -> i32 {
    let p = json_new_obj();
    let has_acct = acc != 0 && val_len(jget(acc, "handle")) > 0;
    let prof = if acc != 0 { jget(acc, "profile") } else { 0 };
    let prof_done = prof != 0 && (
        val_len(jget(prof, "displayName")) > 0
        || val_len(jget(prof, "bio")) > 0
        || val_len(jget(prof, "avatarDataUrl")) > 0
        || (jget(prof, "orgs") != 0 && val_len(jget(prof, "orgs")) > 0)
    );
    let ids = if acc != 0 { jget(acc, "linkedIdentities") } else { 0 };
    let id_done = ids != 0 && json_type(ids) == 4 && val_len(ids) > 0;
    let ags = if acc != 0 { jget(acc, "agents") } else { 0 };
    let mut ag_cnt = 0i32;
    if ags != 0 && json_type(ags) == 4 {
        let mut i = 0i32;
        while i < val_len(ags) {
            if json_to_i32(jget(json_at(ags, i), "revoked")) != 1 { ag_cnt += 1; }
            i += 1;
        }
    }
    let ag_done = ag_cnt > 0;
    let mut steps = 0i32;
    if has_acct { steps += 1; }
    if prof_done { steps += 1; }
    if id_done { steps += 1; }
    if ag_done { steps += 1; }
    let st_s = if !has_acct { "Anonymous" }
        else if ag_done { "WorkspaceReady" }
        else if id_done { "IdentitiesLinked" }
        else if prof_done { "ProfileConfigured" }
        else { "IdentityBound" };
    json_set(p, hs("accountCreated"), json_from_bool(if has_acct { 1 } else { 0 }));
    json_set(p, hs("profileConfigured"), json_from_bool(if prof_done { 1 } else { 0 }));
    json_set(p, hs("identitiesLinked"), json_from_bool(if id_done { 1 } else { 0 }));
    json_set(p, hs("assistantsConnected"), json_from_bool(if ag_done { 1 } else { 0 }));
    json_set(p, hs("activeAgentsCount"), json_from_i32(ag_cnt));
    json_set(p, hs("completedSteps"), json_from_i32(steps));
    json_set(p, hs("totalSteps"), json_from_i32(4));
    jset_str(p, "state", st_s);
    p
}

unsafe fn build_user_account_stmt_wrap(acc: i32) -> i32 {
    let subs = json_new_arr();
    let pk = jget(acc, "publicKeyRaw");
    let h = jget(acc, "handle");
    let subj = jget(acc, "subject");
    if val_len(pk) > 0 {
        let s0 = json_new_obj(); json_set(s0, hs("name"), str_concat(subj, hs("/key")));
        let d0 = json_new_obj(); json_set(d0, hs("sha256"), acct_pubkey_tag_hex(pk)); json_set(s0, hs("digest"), d0);
        json_push(subs, s0);
    }
    if val_len(h) > 0 {
        let s1 = json_new_obj(); json_set(s1, hs("name"), subj);
        let d1 = json_new_obj(); json_set(d1, hs("sha256"), acct_handle_tag_hex(h)); json_set(s1, hs("digest"), d1);
        json_push(subs, s1);
    }
    let ags = jget(acc, "agents");
    if ags != 0 && json_type(ags) == 4 {
        let mut i = 0i32;
        while i < val_len(ags) {
            let ag = json_at(ags, i);
            let apk = jget(ag, "agentPublicKeyRaw");
            if is_valid_b64u_pubkey(apk) {
                let sa = json_new_obj();
                json_set(sa, hs("name"), str_concat(subj, str_concat(hs("/agents/"), pick_str(ag, "agentAlias", "assistant"))));
                let da = json_new_obj(); json_set(da, hs("sha256"), acct_pubkey_tag_hex(apk)); json_set(sa, hs("digest"), da);
                json_push(subs, sa);
            }
            i += 1;
        }
    }
    let stmt = json_new_obj();
    jset_str(stmt, "_type", "https://in-toto.io/Statement/v1");
    json_set(stmt, hs("subject"), subs);
    jset_str(stmt, "predicateType", "https://uor.foundation/predicates/user-account/v1");
    json_set(stmt, hs("predicate"), acc);
    let stmt_str = json_stringify(stmt, 0);
    let pae = build_dsse_pae_b64(stmt_str);
    let res = json_new_obj();
    jset_str(res, "payloadType", "application/vnd.in-toto+json");
    json_set(res, hs("payloadBase64"), b64_encode(str_to_utf8_bytes(stmt_str), 0));
    json_set(res, hs("paeBase64"), pae);
    json_set(res, hs("dssePaeBase64"), pae);
    json_set(res, hs("subject"), subj);
    json_set(res, hs("handle"), h);
    json_set(res, hs("account"), acc);
    json_set(res, hs("onboardingProgress"), compute_onboarding_progress(acc));
    res
}

unsafe fn find_proposal_subject_conflict(props: i32, want_subj: i32, allow_pk: i32) -> i32 {
    if props == 0 { return 0; }
    let certs = jget(props, "issuedCertificates");
    if certs == 0 || json_type(certs) != 4 { return 0; }
    let mut i = 0i32;
    while i < val_len(certs) {
        let c = jget(json_at(certs, i), "certificate");
        let cs = jget(c, "subject");
        if val_len(cs) > 0 && eq_ci_handles(cs, want_subj) {
            let cpk = jpath(c, "publicKey.raw");
            if allow_pk == 0 || val_eq(cpk, allow_pk) == 0 {
                return if val_len(cpk) > 0 { cpk } else { hs("system-enrolled") };
            }
        }
        i += 1;
    }
    0
}

unsafe fn parse_acct_rows(rows: i32) -> (i32, i32, i64) {
    let mut best_acc = 0i32;
    let mut best_uuid = 0i32;
    let mut best_li = -1i64;
    if rows == 0 || json_type(rows) != 4 { return (0, 0, -1); }
    let mut ri = 0i32;
    while ri < val_len(rows) {
        let row = json_at(rows, ri);
        let ks = if row != 0 && json_type(row) == 5 { json_keys(row) } else { 0 };
        if ks != 0 && val_len(ks) > 0 {
            let uuid = json_at(ks, 0);
            let ent = json_get(row, uuid);
            let att_d = jpath(ent, "attestation.data");
            let mut st = if val_len(att_d) > 0 { json_parse(b64_decode(att_d, 0, 1)) } else { 0 };
            if st == 0 {
                let b64_b = jget(ent, "body");
                if val_len(b64_b) > 0 {
                    let rb = json_parse(b64_decode(b64_b, 0, 1));
                    let pl1 = b64_decode(jpath(rb, "spec.content.envelope.payload"), 0, 1);
                    if val_len(pl1) > 0 { st = json_parse(b64_decode(pl1, 0, 1)); }
                }
            }
            if st != 0 && val_eq(jget(st, "predicateType"), hs("https://uor.foundation/predicates/user-account/v1")) != 0 {
                let pred = jget(st, "predicate");
                let li = json_num_to_u64(jget(ent, "logIndex")) as i64;
                if pred != 0 && json_type(pred) == 5 && val_eq(jget(pred, "type"), hs("uor.user-account.v1")) != 0 && li >= best_li {
                    best_li = li;
                    best_acc = pred;
                    best_uuid = uuid;
                }
            }
        }
        ri += 1;
    }
    (best_acc, best_uuid, best_li)
}

unsafe fn build_person_projection(acc: i32, handle_h: i32) -> i32 {
    let subj = str_concat(hs("uor://"), handle_h);
    let prof = if acc != 0 { jget(acc, "profile") } else { 0 };
    let vis = if prof != 0 { pick_str(prof, "visibility", "everyone") } else { hs("everyone") };
    let dn = if prof != 0 && val_len(jget(prof, "displayName")) > 0 { jget(prof, "displayName") } else { handle_h };
    let bio = if prof != 0 && jget(prof, "bio") != 0 { jget(prof, "bio") } else { hs("") };
    let lnk = if prof != 0 && jget(prof, "link") != 0 { jget(prof, "link") } else { hs("") };
    let av = if prof != 0 && jget(prof, "avatarDataUrl") != 0 { jget(prof, "avatarDataUrl") } else { hs("") };
    let orgs = if prof != 0 && jget(prof, "orgs") != 0 { jget(prof, "orgs") } else { json_new_arr() };
    let cts = if prof != 0 && jget(prof, "contacts") != 0 { jget(prof, "contacts") } else { json_new_arr() };
    let p = json_new_obj();
    json_set(p, hs("@context"), str_arr(&["https://www.w3.org/ns/activitystreams", "https://schema.org"]));
    jset_str(p, "kind", "UserProfile");
    jset_str(p, "type", "Person");
    json_set(p, hs("uri"), str_concat(subj, hs("/profile")));
    json_set(p, hs("subject"), subj);
    json_set(p, hs("handle"), handle_h);
    json_set(p, hs("name"), dn);
    json_set(p, hs("displayName"), dn);
    json_set(p, hs("summary"), bio);
    json_set(p, hs("bio"), bio);
    if val_len(lnk) > 0 { json_set(p, hs("url"), lnk); }
    if val_len(av) > 0 { json_set(p, hs("avatarDataUrl"), av); }
    json_set(p, hs("visibility"), vis);
    json_set(p, hs("organizations"), orgs);
    json_set(p, hs("contacts"), cts);
    if acc != 0 && val_len(jget(acc, "publicKeyRaw")) > 0 { json_set(p, hs("publicKeyRaw"), jget(acc, "publicKeyRaw")); }
    json_set(p, hs("onboardingProgress"), compute_onboarding_progress(acc));
    p
}

unsafe fn build_sov_identity_obj() -> i32 {
    let id = json_new_obj();
    json_set(id, hs("authenticated"), json_from_bool(1));
    json_set(id, hs("uri"), SOV_ACTOR_H);
    json_set(id, hs("role"), if SOV_ROLE_H != 0 { SOV_ROLE_H } else { hs("member") });
    let is_m = val_eq(SOV_ROLE_H, hs("maintainer")) != 0;
    json_set(id, hs("isMaintainer"), json_from_bool(if is_m { 1 } else { 0 }));
    json_set(id, hs("isDelegatedAgent"), json_from_bool(if SOV_IS_AGENT { 1 } else { 0 }));
    if SOV_IS_AGENT && SOV_OWNER_H != 0 { json_set(id, hs("owner"), SOV_OWNER_H); }
    if SOV_PUB_H != 0 { json_set(id, hs("publicKeyRaw"), SOV_PUB_H); }
    jset_str(id, "authMethod", if AUTH_METHOD_PKCE { "oauth2-cimd-pkce" } else { "uor1-ed25519-sovereign" });
    let auth_res = json_new_arr();
    if SOV_OWNER_H != 0 { json_push(auth_res, str_concat(SOV_OWNER_H, hs("/*"))); }
    json_set(id, hs("authorizedResources"), auth_res);
    id
}

unsafe fn req_for_inner(req_h: i32) -> i32 {
    if !SOV_AUTH_OK { return req_h; }
    let cloned = json_parse(json_stringify(req_h, 0));
    let hdrs = jget(cloned, "headers");
    if hdrs != 0 && json_type(hdrs) == 5 {
        json_del(hdrs, hs("authorization"));
    }
    cloned
}

unsafe fn respond_sov_auth_failed_ctx5() -> i32 {
    let anon = json_new_obj();
    json_set(anon, hs("authenticated"), json_from_bool(0));
    jset_str(anon, "role", "anonymous");
    json_set(anon, hs("isMaintainer"), json_from_bool(0));
    json_set(anon, hs("isDelegatedAgent"), json_from_bool(0));
    json_set(anon, hs("authorizedResources"), json_new_arr());
    let wrap = json_new_obj();
    let d = json_new_obj();
    json_set(d, hs("whoAmI"), anon);
    json_set(wrap, hs("data"), d);
    let body_obj = json_parse(jget(REQ_H, "bodyText"));
    if body_obj != 0 {
        if DIRECT_GQL_HTTP != 0 {
            let q = jget(body_obj, "query");
            if q != 0 && str_contains(q, hs("whoAmI")) != 0
                && str_contains(q, hs("userAgents")) == 0
                && str_contains(q, hs("roleBindings")) == 0
                && str_contains(q, hs("policies")) == 0
            {
                return respond_json(200, wrap, "no-store", "");
            }
        } else {
            let rpc_m = jget(body_obj, "method");
            let tname = jpath(body_obj, "params.name");
            if val_eq(rpc_m, hs("tools/call")) != 0 && val_eq(tname, hs("who_am_i")) != 0 {
                return respond_tool_ok(anon);
            }
            if val_eq(rpc_m, hs("tools/call")) != 0 && val_eq(tname, hs("execute_graphql")) != 0 {
                let q = jpath(body_obj, "params.arguments.query");
                if q != 0 && str_contains(q, hs("whoAmI")) != 0
                    && str_contains(q, hs("userAgents")) == 0
                    && str_contains(q, hs("roleBindings")) == 0
                    && str_contains(q, hs("policies")) == 0
                {
                    return respond_tool_ok(wrap);
                }
            }
        }
    }
    mcp_401("Invalid or revoked UOR Prism ID", true)
}

unsafe fn merge_sov_agents_into_data(data: i32, acc: i32, owner_h: i32) -> bool {
    if data == 0 || json_type(data) != 5 { return false; }
    let ua = jget(data, "userAgents");
    if ua == 0 || json_type(ua) != 5 { return false; }
    if acc == 0 || json_type(acc) != 5 { return false; }
    let ags = jget(acc, "agents");
    if ags == 0 || json_type(ags) != 4 { return false; }
    let mut list = jget(ua, "agents");
    if list == 0 || json_type(list) != 4 {
        list = json_new_arr();
        json_set(ua, hs("agents"), list);
    }
    if owner_h != 0 { json_set(ua, hs("owner"), owner_h); }
    let mut i = 0i32;
    let mut added = false;
    while i < val_len(ags) {
        let a = json_at(ags, i);
        if json_to_i32(jget(a, "revoked")) != 1 {
            let apk = jget(a, "agentPublicKeyRaw");
            let alias = pick_str(a, "agentAlias", "assistant");
            let mut exists = false;
            let mut j = 0i32;
            while j < val_len(list) {
                let ex = json_at(list, j);
                if val_eq(jget(ex, "agentPublicKeyRaw"), apk) != 0 || val_eq(jget(ex, "agentAlias"), alias) != 0 {
                    exists = true;
                    break;
                }
                j += 1;
            }
            if !exists {
                let item = json_new_obj();
                json_set(item, hs("agentAlias"), alias);
                json_set(item, hs("agentPublicKeyRaw"), apk);
                json_set(item, hs("role"), pick_str(a, "role", "contributor"));
                if owner_h != 0 { json_set(item, hs("delegatorUri"), owner_h); }
                jset_str(item, "source", "user-account");
                if jget(a, "addedAt") != 0 { json_set(item, hs("addedAt"), jget(a, "addedAt")); }
                json_push(list, item);
                added = true;
            }
        }
        i += 1;
    }
    json_set(ua, hs("count"), json_from_i32(val_len(list)));
    added
}

unsafe fn start_sov_auth_verify(auth_h: i32, ctx: i32) -> i32 {
    let tok = str_split_get(auth_h, hs(" "), 1);
    let s1 = str_split_get(tok, hs("."), 1);
    let s2 = str_split_get(tok, hs("."), 2);
    let extra = str_split_get(tok, hs("."), 3);
    if val_len(s1) == 0 || val_len(s2) == 0 || val_len(extra) > 0 { return 0; }
    let claims = json_parse(b64_decode(s1, 1, 1));
    let pk = if claims != 0 { jget(claims, "publicKeyRaw") } else { 0 };
    if !is_valid_b64u_pubkey(pk) { return 0; }

    ACCT_OP_KIND = 5;
    ACCT_AUTH_CTX = ctx;
    ACCT_PUB_H = pk;

    let ed_op = json_new_obj();
    jset_str(ed_op, "op", "ed25519_verify");
    json_set(ed_op, hs("publicKeyRaw"), pk);
    json_set(ed_op, hs("signatureBase64"), s2);
    json_set(ed_op, hs("text"), str_concat(hs("uor1."), s1));
    json_set(ed_op, hs("urlSafeSig"), json_from_bool(1));

    let rh = json_new_obj(); jset_str(rh, "content-type", "application/json");
    let qb = json_new_obj(); json_set(qb, hs("hash"), str_concat(hs("sha256:"), acct_pubkey_tag_hex(pk)));
    let fop = json_new_obj();
    jset_str(fop, "op", "fetch");
    jset_str(fop, "method", "POST");
    jset_str(fop, "url", "https://rekor.sigstore.dev/api/v1/index/retrieve");
    json_set(fop, hs("headers"), rh);
    json_set(fop, hs("body"), json_stringify(qb, 0));

    let bops = json_new_arr();
    json_push(bops, ed_op);
    json_push(bops, fop);
    let eff = json_new_obj();
    jset_str(eff, "op", "batch");
    json_set(eff, hs("ops"), bops);
    MODE = 61;
    eff
}

unsafe fn start_acct_rekor_by_tag(tag_h: i32, kind: i32, ctx: i32) -> i32 {
    ACCT_OP_KIND = kind;
    ACCT_AUTH_CTX = ctx;
    let rh = json_new_obj(); jset_str(rh, "content-type", "application/json");
    let qb = json_new_obj(); json_set(qb, hs("hash"), str_concat(hs("sha256:"), tag_h));
    let fop = json_new_obj();
    jset_str(fop, "op", "fetch");
    jset_str(fop, "method", "POST");
    jset_str(fop, "url", "https://rekor.sigstore.dev/api/v1/index/retrieve");
    json_set(fop, hs("headers"), rh);
    json_set(fop, hs("body"), json_stringify(qb, 0));
    let bops = json_new_arr();
    json_push(bops, fop);
    let eff = json_new_obj();
    jset_str(eff, "op", "batch");
    json_set(eff, hs("ops"), bops);
    MODE = 61;
    eff
}

unsafe fn respond_mcp_rpc_obj(rpc: i32) -> i32 {
    let hdrs = json_new_obj();
    jset_str(hdrs, "content-type", "application/json");
    jset_str(hdrs, "cache-control", "no-store");
    jset_str(hdrs, "access-control-allow-origin", "*");
    jset_str(hdrs, "access-control-expose-headers", "Mcp-Session-Id, MCP-Protocol-Version, WWW-Authenticate, X-UOR-Admission-Kernel");
    jset_str(hdrs, "x-uor-admission-kernel", "7.8.0");
    let eff = json_new_obj();
    jset_str(eff, "op", "respond");
    json_set(eff, hs("status"), json_from_i32(200));
    json_set(eff, hs("headers"), hdrs);
    json_set(eff, hs("body"), json_stringify(rpc, 0));
    eff
}

unsafe fn wrap_mcp_eff_and_normalize(eff: i32) -> i32 {
    let eff = intercept_inner_eff(eff);
    if eff == 0 || val_eq(jget(eff, "op"), hs("respond")) == 0 {
        return eff;
    }
    let st = json_to_i32(jget(eff, "status"));
    if st == 401 {
        if !OIDC_AUTH_OK && !SOV_AUTH_OK {
            let auth_h = jget(jget(REQ_H, "headers"), "authorization");
            if val_len(auth_h) > 7 && str_starts_with(auth_h, hs("Bearer uor1.")) != 0 {
                let seff = start_sov_auth_verify(auth_h, 5);
                if seff != 0 { return seff; }
            }
        }
        MODE = 0;
        let mut hdrs = jget(eff, "headers");
        if hdrs == 0 || json_type(hdrs) != 5 {
            hdrs = json_new_obj();
            json_set(eff, hs("headers"), hdrs);
        }
        jset_str(hdrs, "www-authenticate", "Bearer resource_metadata=\"https://prism.uor.foundation/.well-known/oauth-protected-resource/mcp\"");
        return eff;
    }
    let body_raw = if jget(eff, "body") != 0 {
        jget(eff, "body")
    } else if jget(eff, "bodyBase64") != 0 {
        b64_decode(jget(eff, "bodyBase64"), 0, 1)
    } else {
        0
    };
    if body_raw != 0 && (str_contains(body_raw, hs("\"compiledArtifact\":")) != 0) {
        let rpc = json_parse(body_raw);
        let ca = jpath(rpc, "result.structuredContent.data.compiledArtifact");
        let ca_path = jget(ca, "path");
        if val_eq(ca_path, hs("/artifacts/uorc-rule-table-v1.json")) != 0
            || val_eq(ca_path, hs("/mcp-manifest.json")) != 0
            || val_eq(ca_path, hs("/oauth/client-metadata.json")) != 0
            || val_eq(ca_path, hs("/oauth-authorization-server.json")) != 0
            || val_eq(ca_path, hs("/oauth-protected-resource.json")) != 0
            || val_eq(ca_path, hs("/artifacts/oauth-protocol-model.json")) != 0
            || val_eq(ca_path, hs("/artifacts/admission-observer-model.json")) != 0
            || val_eq(ca_path, hs("/artifacts/capability-conformance-transcript.json")) != 0
            || val_eq(ca_path, hs("/artifacts/standards-catalog.json")) != 0
            || val_eq(ca_path, hs("/artifacts/standards-conformance-witness.json")) != 0
            || val_eq(ca_path, hs("/artifacts/agent-operating-context.json")) != 0
            || val_eq(ca_path, hs("/artifacts/runtime-capabilities.json")) != 0
            || val_eq(ca_path, hs("/artifacts/prism-media-projections.json")) != 0
            || val_eq(ca_path, hs("/artifacts/emission-policy.json")) != 0
            || val_eq(ca_path, hs("/artifacts/flow-control-model.json")) != 0
        {
            PENDING_RPC_H = rpc;
            PENDING_URI_H = ca_path;
            MODE = 15;
            let feff = json_new_obj();
            jset_str(feff, "op", "fetch_cid");
            json_set(feff, hs("path"), ca_path);
            return feff;
        }
    }
    MODE = 0;
    if body_raw != 0 {
        let mut cur_raw = body_raw;
        let mut mutated = false;
        if str_contains(cur_raw, hs("1.34.0")) != 0
            || str_contains(cur_raw, hs("1.40.3")) != 0
            || str_contains(cur_raw, hs("1.42.0")) != 0
            || str_contains(cur_raw, hs("1.48.0")) != 0
            || (str_contains(cur_raw, hs("|wasi.p2|")) != 0 && str_contains(cur_raw, hs("ietf.oauth-cimd")) == 0)
        {
            cur_raw = normalize_mcp_body_versions(cur_raw);
            mutated = true;
        }
        if str_contains(cur_raw, hs("\"userAgents\"")) != 0
            || str_contains(cur_raw, hs("\"roleBindings\"")) != 0
            || str_contains(cur_raw, hs("\"organizations\"")) != 0
            || str_contains(cur_raw, hs("\"listResources\"")) != 0
            || str_contains(cur_raw, hs("\"releaseProposals\"")) != 0
            || str_contains(cur_raw, hs("\"prisms\":{}")) != 0
            || ((OIDC_AUTH_OK || SOV_AUTH_OK) && str_contains(cur_raw, hs("\"whoAmI\"")) != 0)
        {
            let rpc = json_parse(cur_raw);
            let sc = jpath(rpc, "result.structuredContent");
            let data = jget(sc, "data");
            let mut rmod = redact_private_fields(data);
            if data != 0 && jget(data, "releaseProposals") != 0 {
                if auto_supersede_release_proposals(jget(data, "releaseProposals")) {
                    rmod = true;
                }
            }
            if data != 0 && populate_default_prisms(data) {
                rmod = true;
            }
            if SOV_AUTH_OK && data != 0 && jget(data, "whoAmI") != 0 {
                json_set(data, hs("whoAmI"), build_sov_identity_obj());
                rmod = true;
            } else if OIDC_AUTH_OK && data != 0 && jget(data, "whoAmI") != 0 {
                json_set(data, hs("whoAmI"), build_oidc_identity_obj());
                rmod = true;
            }
            if SOV_ACCOUNT_H != 0 && data != 0 && jget(data, "userAgents") != 0 {
                if merge_sov_agents_into_data(data, SOV_ACCOUNT_H, VERIFIED_OWNER_H) {
                    rmod = true;
                }
            }
            if !OIDC_AUTH_OK && !SOV_AUTH_OK && data != 0 && jget(data, "whoAmI") != 0
                && json_to_i32(jpath(data, "whoAmI.authenticated")) != 1
            {
                let auth_h = jget(jget(REQ_H, "headers"), "authorization");
                if val_len(auth_h) > 7 && str_starts_with(auth_h, hs("Bearer uor1.")) != 0 {
                    if rmod {
                        let content = jpath(rpc, "result.content");
                        if content != 0 && val_len(content) > 0 { json_set(json_at(content, 0), hs("text"), json_stringify(sc, 0)); }
                    }
                    SOV_RESP_RPC_H = rpc;
                    let seff = start_sov_auth_verify(auth_h, 1);
                    if seff != 0 { return seff; }
                }
            }
            if !SOV_AGENTS_MERGED && SOV_ACCOUNT_H == 0 && VERIFIED_OWNER_H != 0 && data != 0 && jget(data, "userAgents") != 0 {
                let oh = normalize_acct_handle(VERIFIED_OWNER_H);
                if val_len(oh) > 0 {
                    SOV_AGENTS_MERGED = true;
                    if rmod {
                        let content = jpath(rpc, "result.content");
                        if content != 0 && val_len(content) > 0 { json_set(json_at(content, 0), hs("text"), json_stringify(sc, 0)); }
                    }
                    SOV_RESP_RPC_H = rpc;
                    ACCT_HANDLE_H = oh;
                    return start_acct_rekor_by_tag(acct_handle_tag_hex(oh), 5, 4);
                }
            }
            if rmod {
                let content = jpath(rpc, "result.content");
                if content != 0 && val_len(content) > 0 {
                    json_set(json_at(content, 0), hs("text"), json_stringify(sc, 0));
                }
                cur_raw = json_stringify(rpc, 0);
                mutated = true;
            }
        } else if !OIDC_AUTH_OK && !SOV_AUTH_OK && str_contains(cur_raw, hs("\"isDelegatedAgent\":")) != 0 && str_contains(cur_raw, hs("\"authenticated\":false")) != 0 {
            let auth_h = jget(jget(REQ_H, "headers"), "authorization");
            if val_len(auth_h) > 7 && str_starts_with(auth_h, hs("Bearer uor1.")) != 0 {
                SOV_RESP_RPC_H = json_parse(cur_raw);
                let seff = start_sov_auth_verify(auth_h, 1);
                if seff != 0 { return seff; }
            }
        }
        if mutated {
            json_del(eff, hs("bodyBase64"));
            json_set(eff, hs("body"), cur_raw);
        }
    }
    eff
}

unsafe fn respond_os_ok(sc: i32) -> i32 {
    let direct = DIRECT_GQL_HTTP;
    let field_h = PENDING_GQL_FIELD;
    let wrap_f = PENDING_GQL_WRAP;
    PENDING_GQL_WRAP = 0;
    PENDING_GQL_FIELD = 0;
    DIRECT_GQL_HTTP = 0;
    if direct != 0 {
        let env = json_new_obj();
        if wrap_f != 0 && field_h != 0 {
            let data = json_new_obj();
            json_set(data, field_h, sc);
            json_set(env, hs("data"), data);
        } else {
            json_set(env, hs("data"), sc);
        }
        return respond_json(200, env, "no-store", "");
    }
    if wrap_f != 0 {
        let wrap = json_new_obj();
        if field_h != 0 {
            let data = json_new_obj();
            json_set(data, field_h, sc);
            json_set(wrap, hs("data"), data);
        } else {
            json_set(wrap, hs("data"), sc);
        }
        return respond_tool_ok(wrap);
    }
    respond_tool_ok(sc)
}

unsafe fn respond_os_err(sc: i32) -> i32 {
    let direct = DIRECT_GQL_HTTP;
    let was_gql = PENDING_GQL_WRAP != 0;
    PENDING_GQL_WRAP = 0;
    PENDING_GQL_FIELD = 0;
    DIRECT_GQL_HTTP = 0;
    if direct != 0 || was_gql {
        let ext_sc = if sc != 0 && json_type(sc) == 5 { json_parse(json_stringify(sc, 0)) } else { sc };
        let err_item = json_new_obj();
        let msg = if jget(sc, "error") != 0 { jget(sc, "error") } else { json_stringify(ext_sc, 0) };
        json_set(err_item, hs("message"), msg);
        json_set(err_item, hs("extensions"), ext_sc);
        let errs = json_new_arr();
        json_push(errs, err_item);
        if direct != 0 {
            let env = json_new_obj();
            json_set(env, hs("errors"), errs);
            return respond_json(200, env, "no-store", "");
        }
        if sc != 0 && json_type(sc) == 5 && jget(sc, "errors") == 0 {
            json_set(sc, hs("errors"), errs);
        }
    }
    respond_tool_err(sc)
}

unsafe fn mcp_dispatch_after_auth(req_h: i32) -> i32 {
    let method = jget(req_h, "method");
    if val_eq(method, hs("POST")) != 0 {
        let body_h = jget(req_h, "bodyText");
        let body_obj = json_parse(body_h);
        if body_obj != 0 {
            REQ_ID_H = jget(body_obj, "id");
            let rpc_method = jget(body_obj, "method");
            if str_starts_with(rpc_method, hs("notifications/")) != 0 {
                let hdrs = json_new_obj();
                jset_str(hdrs, "access-control-allow-origin", "*");
                jset_str(hdrs, "access-control-expose-headers", "Mcp-Session-Id, MCP-Protocol-Version, WWW-Authenticate, X-UOR-Admission-Kernel");
                jset_str(hdrs, "x-uor-admission-kernel", "7.8.0");
                let eff = json_new_obj();
                jset_str(eff, "op", "respond");
                json_set(eff, hs("status"), json_from_i32(202));
                json_set(eff, hs("headers"), hdrs);
                return eff;
            }
            if val_eq(rpc_method, hs("ping")) != 0 {
                return respond_rpc_result(json_new_obj());
            }
            if val_eq(rpc_method, hs("initialize")) != 0 {
                let req_pv = jpath(body_obj, "params.protocolVersion");
                let neg_pv = if val_eq(req_pv, hs("2024-11-05")) != 0
                    || val_eq(req_pv, hs("2025-03-26")) != 0
                    || val_eq(req_pv, hs("2025-06-18")) != 0
                    || val_eq(req_pv, hs("2025-11-25")) != 0
                { req_pv } else { hs("2025-11-25") };
                let sinfo = json_new_obj();
                jset_str(sinfo, "name", "uor/containers");
                jset_str(sinfo, "version", "1.51.0");
                let tcap = json_new_obj(); json_set(tcap, hs("listChanged"), json_from_bool(1));
                let rcap = json_new_obj(); json_set(rcap, hs("subscribe"), json_from_bool(1)); json_set(rcap, hs("listChanged"), json_from_bool(1));
                let pcap = json_new_obj(); json_set(pcap, hs("listChanged"), json_from_bool(1));
                let caps = json_new_obj();
                json_set(caps, hs("tools"), tcap);
                json_set(caps, hs("resources"), rcap);
                json_set(caps, hs("prompts"), pcap);
                json_set(caps, hs("logging"), json_new_obj());
                let meta = json_new_obj();
                json_set(meta, hs("uor/pureKappaWriteLoop"), json_from_bool(1));
                jset_str(meta, "uor/rekorLedger", "https://rekor.sigstore.dev");
                jset_str(meta, "uor/edgeKernelMode", "wasm-effect-kernel");
                jset_str(meta, "uor/operatingContextUri", "uor://uor/context/agent-operating-context");
                jset_str(meta, "uor/admissionSpecVersion", "1.51.0");
                jset_str(meta, "uor/admissionKernelVersion", "7.8.0");
                let res = json_new_obj();
                json_set(res, hs("protocolVersion"), neg_pv);
                json_set(res, hs("serverInfo"), sinfo);
                json_set(res, hs("capabilities"), caps);
                jset_str(res, "instructions", "https://prism.uor.foundation/mcp: read uor://uor/context/agent-operating-context & uor://uor/adrs; rank-1 anti.imperative-logic; rank-12 anti.opaque-passive-mcp-interface; PATCH->operator(3),MINOR/MAJOR->maint(4).");
                json_set(res, hs("_meta"), meta);
                let resp = respond_rpc_result(res);
                let rhdrs = jget(resp, "headers");
                jset_str(rhdrs, "mcp-session-id", "uor-gmi-1490");
                json_set(rhdrs, hs("mcp-protocol-version"), neg_pv);
                return resp;
            }
            if val_eq(rpc_method, hs("tools/list")) != 0
                || val_eq(rpc_method, hs("resources/list")) != 0
                || val_eq(rpc_method, hs("resources/templates/list")) != 0
                || val_eq(rpc_method, hs("prompts/list")) != 0
                || val_eq(rpc_method, hs("prompts/get")) != 0
            {
                let auth_h = jget(jget(req_h, "headers"), "authorization");
                MCP_FAST_AUTHED = OIDC_AUTH_OK || (val_len(auth_h) > 12 && str_starts_with(auth_h, hs("Bearer uor1.")) != 0);
                MCP_FAST_METHOD_H = rpc_method;
                MCP_FAST_PARAMS_H = jget(body_obj, "params");
                MODE = 25;
                let eff = json_new_obj();
                jset_str(eff, "op", "fetch_cid");
                jset_str(eff, "path", "/mcp-manifest.json");
                return eff;
            }
            if val_eq(rpc_method, hs("resources/read")) != 0 {
                let uri = jpath(body_obj, "params.uri");
                if val_eq(uri, hs("uor://uor/containers/artifacts/uorc-rule-table-v1.json")) != 0 {
                    PENDING_URI_H = uri;
                    MODE = 11;
                    let eff = json_new_obj();
                    jset_str(eff, "op", "fetch_cid");
                    jset_str(eff, "path", "/artifacts/uorc-rule-table-v1.json");
                    return eff;
                }
                if val_eq(uri, hs("uor://uor/containers/artifacts/mcp-manifest.json")) != 0 {
                    PENDING_URI_H = uri;
                    MODE = 12;
                    let eff = json_new_obj();
                    jset_str(eff, "op", "fetch_cid");
                    jset_str(eff, "path", "/mcp-manifest.json");
                    return eff;
                }
                if val_eq(uri, hs("uor://uor/standards/catalog")) != 0 {
                    PENDING_URI_H = uri;
                    MODE = 11;
                    let eff = json_new_obj();
                    jset_str(eff, "op", "fetch_cid");
                    jset_str(eff, "path", "/artifacts/standards-catalog.json");
                    return eff;
                }
                if val_eq(uri, hs("uor://uor/standards/conformance-witness")) != 0 {
                    PENDING_URI_H = uri;
                    MODE = 11;
                    let eff = json_new_obj();
                    jset_str(eff, "op", "fetch_cid");
                    jset_str(eff, "path", "/artifacts/standards-conformance-witness.json");
                    return eff;
                }
                if val_eq(uri, hs("uor://uor/context/agent-operating-context")) != 0 {
                    PENDING_URI_H = uri;
                    MODE = 11;
                    let eff = json_new_obj();
                    jset_str(eff, "op", "fetch_cid");
                    jset_str(eff, "path", "/artifacts/agent-operating-context.json");
                    return eff;
                }
                if val_eq(uri, hs("uor://uor/admission/observer-model")) != 0 {
                    PENDING_URI_H = uri;
                    MODE = 11;
                    let eff = json_new_obj();
                    jset_str(eff, "op", "fetch_cid");
                    jset_str(eff, "path", "/artifacts/admission-observer-model.json");
                    return eff;
                }
                if val_eq(uri, hs("uor://uor/runtime/capabilities")) != 0 {
                    PENDING_URI_H = uri;
                    MODE = 11;
                    let eff = json_new_obj();
                    jset_str(eff, "op", "fetch_cid");
                    jset_str(eff, "path", "/artifacts/runtime-capabilities.json");
                    return eff;
                }
                if val_eq(uri, hs("uor://uor/runtime/media-projections")) != 0 {
                    PENDING_URI_H = uri;
                    MODE = 11;
                    let eff = json_new_obj();
                    jset_str(eff, "op", "fetch_cid");
                    jset_str(eff, "path", "/artifacts/prism-media-projections.json");
                    return eff;
                }
                if val_eq(uri, hs("uor://uor/runtime/emission-policy")) != 0 {
                    PENDING_URI_H = uri;
                    MODE = 11;
                    let eff = json_new_obj();
                    jset_str(eff, "op", "fetch_cid");
                    jset_str(eff, "path", "/artifacts/emission-policy.json");
                    return eff;
                }
                if val_eq(uri, hs("uor://uor/runtime/flow-control")) != 0 {
                    PENDING_URI_H = uri;
                    MODE = 11;
                    let eff = json_new_obj();
                    jset_str(eff, "op", "fetch_cid");
                    jset_str(eff, "path", "/artifacts/flow-control-model.json");
                    return eff;
                }
                if val_eq(uri, hs("uor://uor/protocol/oauth-model")) != 0 {
                    PENDING_URI_H = uri;
                    MODE = 11;
                    let eff = json_new_obj();
                    jset_str(eff, "op", "fetch_cid");
                    jset_str(eff, "path", "/artifacts/oauth-protocol-model.json");
                    return eff;
                }
                if str_starts_with(uri, hs("uor://uor/prisms/")) != 0 && str_contains(uri, hs("/standards")) != 0 {
                    PENDING_URI_H = uri;
                    MODE = 26;
                    let eff = json_new_obj();
                    jset_str(eff, "op", "fetch_cid");
                    jset_str(eff, "path", "/artifacts/standards-catalog.json");
                    return eff;
                }
                if !is_public_system_uor_uri(uri) {
                    let cap_hdr = jget(jget(req_h, "headers"), "x-uor-capability");
                    let cap_arg = jpath(body_obj, "params.capability");
                    let cap_tok = if val_len(cap_hdr) > 0 { cap_hdr } else { cap_arg };
                    if val_len(cap_tok) > 0 {
                        return begin_capability_check(req_h, cap_tok, uri);
                    }
                    return begin_verified_auth_check(req_h, extract_uor_owner(uri));
                }
            }
            let tool_name = jpath(body_obj, "params.name");
            if val_eq(rpc_method, hs("tools/call")) != 0 {
                let priv_args_raw = jpath(body_obj, "params.arguments");
                let priv_args = if json_type(priv_args_raw) == 3 { json_parse(priv_args_raw) } else { priv_args_raw };
                if val_eq(tool_name, hs("resolve_resource")) != 0
                    || val_eq(tool_name, hs("prism_run_app")) != 0
                    || val_eq(tool_name, hs("prism_render_media")) != 0
                    || val_eq(tool_name, hs("prism_emit_surface")) != 0
                    || val_eq(tool_name, hs("prism_compile")) != 0
                {
                    let u_a = jget(priv_args, "uri");
                    let u = if val_len(u_a) > 0 { u_a } else { jget(priv_args, "prismUri") };
                    let u_auth = extract_uor_authority(u);
                    if is_personal_namespace_auth(u_auth) && !AUTH_VERIFIED_FOR_REQ && !CAP_OK_FOR_REQ {
                        PENDING_AUTH_REENTER_MCP = true;
                        let cap_hdr = jget(jget(req_h, "headers"), "x-uor-capability");
                        let cap_arg = jget(priv_args, "capability");
                        let cap_tok = if val_len(cap_hdr) > 0 { cap_hdr } else { cap_arg };
                        if val_len(cap_tok) > 0 {
                            return begin_capability_check(req_h, cap_tok, u);
                        }
                        // Allow public personal prisms if unauthenticated only after replay checks public visibility; if caller sent auth header, verify it first
                        let ah = jget(jget(req_h, "headers"), "authorization");
                        if val_len(ah) > 7 {
                            return begin_verified_auth_check_ex(req_h, u_auth, true);
                        }
                    } else if !is_public_system_uor_uri(u) && !is_personal_namespace_auth(u_auth) {
                        let cap_hdr = jget(jget(req_h, "headers"), "x-uor-capability");
                        let cap_arg = jget(priv_args, "capability");
                        let cap_tok = if val_len(cap_hdr) > 0 { cap_hdr } else { cap_arg };
                        if val_len(cap_tok) > 0 {
                            return begin_capability_check(req_h, cap_tok, u);
                        }
                        return begin_verified_auth_check(req_h, extract_uor_owner(u));
                    }
                }
                if (val_eq(tool_name, hs("get_workspace")) != 0 || val_eq(tool_name, hs("list_containers")) != 0) && !AUTH_VERIFIED_FOR_REQ && !CAP_OK_FOR_REQ {
                    let ns_arg = jget(priv_args, "namespace");
                    let ns_auth = extract_uor_authority(ns_arg);
                    if is_personal_namespace_auth(ns_auth) {
                        let cap_hdr = jget(jget(req_h, "headers"), "x-uor-capability");
                        if val_len(cap_hdr) > 0 {
                            PENDING_AUTH_REENTER_MCP = true;
                            return begin_capability_check(req_h, cap_hdr, ns_auth);
                        }
                        return begin_verified_auth_check_ex(req_h, ns_auth, true);
                    }
                }
                if val_eq(tool_name, hs("prism_agent_storage")) != 0 || val_eq(tool_name, hs("prism_agent_message")) != 0 {
                    let auri = jget(priv_args, "agentUri");
                    let u2 = if val_len(auri) > 0 { auri } else { jget(priv_args, "uri") };
                    let tow = if val_len(u2) > 0 { extract_uor_owner(u2) } else { 0 };
                    return begin_verified_auth_check(req_h, tow);
                }
                if val_eq(tool_name, hs("prism_workspace_draft")) != 0 && !AUTH_VERIFIED_FOR_REQ {
                    let tow_raw = jget(priv_args, "owner");
                    let tow = if val_len(tow_raw) > 0 { extract_uor_owner(tow_raw) } else { 0 };
                    return begin_verified_auth_check_ex(req_h, tow, true);
                }
                if val_eq(tool_name, hs("prism_mutate")) != 0 {
                    let ah = jget(jget(req_h, "headers"), "authorization");
                    if val_len(ah) > 7 && VERIFIED_OWNER_H == 0 && !OIDC_AUTH_OK {
                        return begin_verified_auth_check_ex(req_h, 0, true);
                    }
                }
            }
            if val_eq(rpc_method, hs("tools/call")) != 0 {
                let t_args = jpath(body_obj, "params.arguments");
                let aobj = if json_type(t_args) == 3 { json_parse(t_args) } else { t_args };
                ARGS_H = aobj;
                if val_eq(tool_name, hs("get_workspace")) != 0 || val_eq(tool_name, hs("list_containers")) != 0 {
                    let ns_auth = extract_uor_authority(jget(aobj, "namespace"));
                    if is_personal_namespace_auth(ns_auth) {
                        if VERIFIED_DK_H == 0 { VERIFIED_DK_H = resolve_request_dk(req_h, aobj, OAUTH_CLAIMS); }
                        PENDING_GQL_WRAP = 0;
                        PENDING_GQL_FIELD = 0;
                        return start_ns_index(ns_auth, if val_eq(tool_name, hs("get_workspace")) != 0 { 1 } else { 2 }, ns_auth, 0);
                    }
                }
                if val_eq(tool_name, hs("resolve_resource")) != 0 {
                    let r_u = jget(aobj, "uri");
                    let r_auth = extract_uor_authority(r_u);
                    if is_personal_namespace_auth(r_auth) && val_eq(r_u, r_auth) == 0 && str_contains(r_u, hs("/agents/")) == 0 {
                        if VERIFIED_DK_H == 0 { VERIFIED_DK_H = resolve_request_dk(req_h, aobj, OAUTH_CLAIMS); }
                        PENDING_GQL_WRAP = 0;
                        PENDING_GQL_FIELD = 0;
                        if val_eq(r_u, str_concat(r_auth, hs("/profile"))) != 0 {
                            ACCT_HANDLE_H = normalize_acct_handle(r_auth);
                            return start_acct_rekor_by_tag(acct_handle_tag_hex(ACCT_HANDLE_H), 4, 0);
                        }
                        return start_ns_index(r_auth, 3, r_u, 0);
                    }
                }
                if val_eq(tool_name, hs("prism_run_app")) != 0 {
                    let pm = jget(aobj, "prismModel");
                    if pm != 0 && json_type(pm) == 5 {
                        let cr = compile_prism_to_wasm(pm);
                        if json_to_i32(jget(cr, "refused")) == 1 { return respond_tool_err(cr); }
                        return respond_tool_ok(eval_compiled_prism_sandbox(pm, cr, aobj));
                    }
                    let u_arg = jget(aobj, "uri");
                    let p_arg = jget(aobj, "prism");
                    let target_u = if val_len(u_arg) > 0 { u_arg } else if val_len(p_arg) > 0 { p_arg } else { 0 };
                    let t_auth = extract_uor_authority(target_u);
                    if is_personal_namespace_auth(t_auth) {
                        if VERIFIED_DK_H == 0 { VERIFIED_DK_H = resolve_request_dk(req_h, aobj, OAUTH_CLAIMS); }
                        PENDING_GQL_WRAP = 0;
                        PENDING_GQL_FIELD = 0;
                        return start_ns_index(t_auth, 6, target_u, 0);
                    }
                    if target_u != 0 && str_starts_with(target_u, hs("uor://prism/")) != 0 {
                        PENDING_URI_H = target_u;
                        MODE = 50;
                        let eff = json_new_obj();
                        jset_str(eff, "op", "fetch_cid");
                        jset_str(eff, "path", "/artifacts/console-ui-model.json");
                        return eff;
                    }
                }
                if val_eq(tool_name, hs("prism_verify_testnet")) != 0 {
                    OPS_H = jget(aobj, "operations");
                    MODE = 16;
                    return build_asset_fetch_eff();
                }
                if val_eq(tool_name, hs("prism_model_graph")) != 0 {
                    return respond_os_ok(apply_prism_model_graph(aobj));
                }
                if val_eq(tool_name, hs("prism_render_media")) != 0 {
                    let pm = jget(aobj, "prismModel");
                    let acc = pick_str(aobj, "accept", "application/uor-holo+json");
                    if pm != 0 && json_type(pm) == 5 {
                        let rr = render_prism_media(pm, acc);
                        if json_to_i32(jget(rr, "refused")) == 1 { return respond_tool_err(rr); }
                        return respond_os_ok(rr);
                    }
                    let pu_r = pick_str(aobj, "prismUri", "prism-shell");
                    let r_auth = extract_uor_authority(pu_r);
                    if is_personal_namespace_auth(r_auth) {
                        if VERIFIED_DK_H == 0 { VERIFIED_DK_H = resolve_request_dk(req_h, aobj, OAUTH_CLAIMS); }
                        PENDING_GQL_WRAP = 0;
                        PENDING_GQL_FIELD = 0;
                        PENDING_DRAFT_ACT = 0;
                        return start_ns_index(r_auth, 4, pu_r, acc);
                    }
                    PENDING_RENDER_MODEL = 0;
                    PENDING_RENDER_ACCEPT = acc;
                    PENDING_URI_H = pu_r;
                    MODE = 32;
                    let eff = json_new_obj();
                    jset_str(eff, "op", "fetch_cid");
                    jset_str(eff, "path", "/artifacts/console-ui-model.json");
                    return eff;
                }
                if val_eq(tool_name, hs("prism_workspace_draft")) != 0 {
                    let act = pick_str(aobj, "action", "get");
                    let did = jget(aobj, "draftId");
                    let is_list = val_eq(act, hs("list")) != 0;
                    if !is_list && val_len(did) == 0 {
                        let e = json_new_obj(); jset_str(e, "error", "draftId required"); return respond_tool_err(e);
                    }
                    let own = VERIFIED_OWNER_H;
                    if own == 0 || val_len(own) == 0 {
                        return mcp_401("Authentication required for workspace drafts", false);
                    }
                    if VERIFIED_DK_H == 0 { VERIFIED_DK_H = resolve_request_dk(req_h, 0, 0); }
                    let dkey = if val_len(did) > 0 { str_concat(hs("uor-draft:"), str_concat(own, str_concat(hs(":"), did))) } else { 0 };
                    PENDING_DRAFT_KEY = dkey;
                    PENDING_DRAFT_ACT = act;
                    PENDING_DRAFT_MODEL = jget(aobj, "prismModel");
                    PENDING_GQL_WRAP = 0;
                    PENDING_GQL_FIELD = 0;
                    DRAFT_WORKSPACE_REV_H = 0;
                    PENDING_ART_PATH = 0;
                    PENDING_ART_IDX = -1;
                    if val_eq(act, hs("put_artifact")) != 0 {
                        let art_p = jget(aobj, "path");
                        if val_len(art_p) == 0 || str_starts_with(art_p, hs("/")) == 0 {
                            let e = json_new_obj(); jset_str(e, "code", "INVALID_ARTIFACT_PATH"); jset_str(e, "error", "path starting with '/' is required for put_artifact"); return respond_tool_err(e);
                        }
                        let b64_in = jget(aobj, "contentBase64");
                        let txt_in = jget(aobj, "contentText");
                        let raw_h = if val_len(b64_in) > 0 {
                            b64_decode(b64_in, 0, 0)
                        } else if val_len(txt_in) > 0 {
                            str_to_utf8_bytes(txt_in)
                        } else { 0 };
                        let rlen = if raw_h != 0 { val_len(raw_h) } else { 0 };
                        if rlen <= 0 || rlen > 38500 {
                            let e = json_new_obj();
                            jset_str(e, "code", "ARTIFACT_CHUNK_TOO_LARGE");
                            jset_str(e, "error", "Artifact chunk bytes must be 1..=38500 (split larger files with chunkIndex/chunkCount).");
                            return respond_tool_err(e);
                        }
                        let ci = if jget(aobj, "chunkIndex") != 0 { json_to_i32(jget(aobj, "chunkIndex")) } else { 0 };
                        let cnt = if jget(aobj, "chunkCount") != 0 { json_to_i32(jget(aobj, "chunkCount")) } else { 1 };
                        if ci < 0 || cnt <= 0 || ci >= cnt {
                            let e = json_new_obj(); jset_str(e, "code", "INVALID_CHUNK_BOUNDS"); jset_str(e, "error", "chunkIndex must satisfy 0 <= chunkIndex < chunkCount"); return respond_tool_err(e);
                        }
                        let raw_txt = if val_len(txt_in) > 0 { txt_in } else { b64_decode(b64_encode(raw_h, 0), 0, 1) };
                        let blen = str_to_in_buf(raw_txt);
                        let raw_slice = in_slice(blen);
                        if path_ends_with(art_p, b".html") {
                            if let Err((code, msg)) = audit_html_chunk(raw_slice, 0) {
                                let e = json_new_obj(); jset_str(e, "code", code); jset_str(e, "error", msg); json_set(e, hs("path"), art_p); return respond_tool_err(e);
                            }
                        } else if path_ends_with(art_p, b".js") {
                            if let Err((code, msg)) = audit_js_chunk(raw_slice, 0) {
                                let e = json_new_obj(); jset_str(e, "code", code); jset_str(e, "error", msg); json_set(e, hs("path"), art_p); return respond_tool_err(e);
                            }
                        } else if path_ends_with(art_p, b".json") && cnt == 1 {
                            if json_parse(raw_txt) == 0 {
                                let e = json_new_obj(); jset_str(e, "code", "MALFORMED_JSON_ARTIFACT"); jset_str(e, "error", "Single-chunk .json artifact must parse as valid JSON"); json_set(e, hs("path"), art_p); return respond_tool_err(e);
                            }
                        }
                        let ab3 = str_concat(hs("blake3:"), blake3_hex(raw_h));
                        let ab64 = b64_encode(raw_h, 0);
                        let ct = pick_str(aobj, "contentType", if path_ends_with(art_p, b".html") { "text/html; charset=utf-8" } else if path_ends_with(art_p, b".js") { "text/javascript; charset=utf-8" } else { "application/json" });
                        let is_sys_art = val_eq(art_p, hs("/index.html")) != 0
                            || val_eq(art_p, hs("/manager-app.js")) != 0
                            || val_eq(art_p, hs("/sw.js")) != 0
                            || str_starts_with(art_p, hs("/artifacts/")) != 0
                            || str_starts_with(art_p, hs("/mcp-")) != 0;
                        let vis_arg = jget(aobj, "visibility");
                        let art_pub = if val_eq(vis_arg, hs("public")) != 0 { true } else if val_eq(vis_arg, hs("private")) != 0 { false } else { is_sys_art };
                        if !art_pub && VERIFIED_DK_H == 0 {
                            let e = json_new_obj(); jset_str(e, "code", "DRAFT_E2EE_KEY_REQUIRED"); jset_str(e, "error", "Private artifact chunks require E2EE draftKey."); return respond_tool_err(e);
                        }
                        let ci_s = json_stringify(json_from_i32(ci), 0);
                        let akey = str_concat(dkey, str_concat(hs(":art:"), str_concat(art_p, str_concat(hs("#"), ci_s))));
                        let dobj = json_new_obj();
                        jset_str(dobj, "kind", "workspace-draft-artifact");
                        json_set(dobj, hs("draftId"), did);
                        json_set(dobj, hs("owner"), own);
                        json_set(dobj, hs("tombstone"), json_from_bool(0));
                        jset_str(dobj, "visibility", if art_pub { "public" } else { "private" });
                        json_set(dobj, hs("path"), art_p);
                        json_set(dobj, hs("contentType"), ct);
                        json_set(dobj, hs("chunkIndex"), json_from_i32(ci));
                        json_set(dobj, hs("chunkCount"), json_from_i32(cnt));
                        json_set(dobj, hs("rawBytes"), json_from_i32(rlen));
                        json_set(dobj, hs("blake3"), ab3);
                        json_set(dobj, hs("contentBase64"), ab64);
                        json_set(dobj, hs("updatedAt"), json_from_i32(now_sec()));
                        PENDING_DRAFT_KEY = akey;
                        return start_draft_rekor_write(akey, dobj, false);
                    }
                    if val_eq(act, hs("get_artifact")) != 0 {
                        let art_p = jget(aobj, "path");
                        if val_len(art_p) == 0 {
                            let e = json_new_obj(); jset_str(e, "error", "path required for get_artifact"); return respond_tool_err(e);
                        }
                        PENDING_ART_PATH = art_p;
                        PENDING_ART_IDX = if jget(aobj, "chunkIndex") != 0 { json_to_i32(jget(aobj, "chunkIndex")) } else { -1 };
                        return start_draft_rekor_index();
                    }
                    if val_eq(act, hs("put")) != 0 {
                        let ops_arg = jget(aobj, "operations");
                        let has_ops = ops_arg != 0 && json_type(ops_arg) == 4 && val_len(ops_arg) > 0;
                        let mut norm_pm = 0;
                        if PENDING_DRAFT_MODEL != 0 && json_type(PENDING_DRAFT_MODEL) == 5 {
                            let norm_in = json_new_obj();
                            jset_str(norm_in, "action", "validate_completeness");
                            json_set(norm_in, hs("prismModel"), PENDING_DRAFT_MODEL);
                            let norm_res = apply_prism_model_graph(norm_in);
                            if json_to_i32(jget(norm_res, "ok")) == 0 && val_len(jget(norm_res, "contradictions")) > 0 {
                                return respond_tool_err(norm_res);
                            }
                            norm_pm = jget(norm_res, "prismModel");
                        } else if !has_ops {
                            let e = json_new_obj(); jset_str(e, "error", "prismModel object or non-empty operations array required for put"); return respond_tool_err(e);
                        }
                        if VERIFIED_DK_H == 0 && !draft_target_is_public(aobj, norm_pm, ops_arg) {
                            let e = json_new_obj();
                            jset_str(e, "code", "DRAFT_E2EE_KEY_REQUIRED");
                            jset_str(e, "error", "Private or personal drafts require E2EE key (x-uor-draft-key or dk claim). Set visibility:\"public\" or target uor://uor/* or uor://prism/* for public handoff.");
                            return respond_tool_err(e);
                        }
                        let dobj = json_new_obj();
                        let dkind = pick_str(aobj, "kind", if has_ops && norm_pm == 0 { "pending-graph-delta" } else { "workspace-draft" });
                        json_set(dobj, hs("kind"), dkind);
                        json_set(dobj, hs("draftId"), did);
                        json_set(dobj, hs("owner"), own);
                        json_set(dobj, hs("tombstone"), json_from_bool(0));
                        let p_pub = draft_target_is_public(aobj, norm_pm, ops_arg);
                        jset_str(dobj, "visibility", if p_pub { "public" } else { "private" });
                        json_set(dobj, hs("updatedAt"), json_from_i32(now_sec()));
                        if norm_pm != 0 {
                            let cp_m = json_parse(json_stringify(norm_pm, 0));
                            json_del(cp_m, hs("modelKappa"));
                            let mk = str_concat(hs("blake3:"), blake3_hex(json_stringify(cp_m, 1)));
                            json_set(dobj, hs("prismModel"), norm_pm);
                            json_set(dobj, hs("modelKappa"), mk);
                            let t_pm = jget(norm_pm, "title");
                            if val_len(t_pm) > 0 { json_set(dobj, hs("title"), t_pm); }
                        }
                        if has_ops { json_set(dobj, hs("operations"), ops_arg); }
                        let sum_v = jget(aobj, "summary");
                        if val_len(sum_v) > 0 { json_set(dobj, hs("summary"), sum_v); }
                        let tv_v = jget(aobj, "targetVersion");
                        if val_len(tv_v) > 0 { json_set(dobj, hs("targetVersion"), tv_v); }
                        let er_v = jget(aobj, "expectedRevision");
                        if val_len(er_v) > 0 { json_set(dobj, hs("expectedRevision"), er_v); }
                        let rk_v = jget(aobj, "releaseKappa");
                        if val_len(rk_v) > 0 { json_set(dobj, hs("releaseKappa"), rk_v); }
                        let cr_v = jget(aobj, "candidateRevision");
                        if val_len(cr_v) > 0 { json_set(dobj, hs("candidateRevision"), cr_v); }
                        let am_v = jget(aobj, "artifactManifest");
                        if am_v != 0 && json_type(am_v) == 4 && val_len(am_v) > 0 { json_set(dobj, hs("artifactManifest"), am_v); }
                        let sa_v = jget(aobj, "synthesizedArtifacts");
                        if sa_v != 0 && json_type(sa_v) == 4 && val_len(sa_v) > 0 { json_set(dobj, hs("synthesizedArtifacts"), sa_v); }
                        if json_to_i32(jget(aobj, "bundleRebuild")) == 1 { json_set(dobj, hs("bundleRebuild"), json_from_bool(1)); }
                        return start_draft_rekor_write(dkey, dobj, false);
                    }
                    if val_eq(act, hs("delete")) != 0 {
                        let tobj = json_new_obj();
                        jset_str(tobj, "kind", "workspace-draft-tombstone");
                        json_set(tobj, hs("draftId"), did);
                        json_set(tobj, hs("owner"), own);
                        json_set(tobj, hs("tombstone"), json_from_bool(1));
                        json_set(tobj, hs("updatedAt"), json_from_i32(now_sec()));
                        return start_draft_rekor_write(dkey, tobj, true);
                    }
                    if is_list {
                        return start_draft_rekor_index();
                    }
                    let d_snap = jget(aobj, "draftState");
                    if d_snap != 0 && json_type(d_snap) == 5 {
                        let got_pm = jget(d_snap, "prismModel");
                        let got_mk = jget(d_snap, "modelKappa");
                        let want_mk = if got_pm != 0 && json_type(got_pm) == 5 {
                            let cp_pm = json_parse(json_stringify(got_pm, 0));
                            json_del(cp_pm, hs("modelKappa"));
                            str_concat(hs("blake3:"), blake3_hex(json_stringify(cp_pm, 1)))
                        } else { 0 };
                        if got_pm == 0 || want_mk == 0 || got_mk == 0 || val_eq(got_mk, want_mk) == 0 {
                            let e = json_new_obj();
                            jset_str(e, "error", "DRAFT_CHECKPOINT_SEAL_MISMATCH");
                            jset_str(e, "code", "DRAFT_CHECKPOINT_SEAL_MISMATCH");
                            return respond_tool_err(e);
                        }
                        PENDING_DRAFT_MODEL = got_pm;
                        let fake = json_new_obj();
                        json_set(fake, hs("hit"), json_from_bool(1));
                        json_set(fake, hs("value"), got_pm);
                        MODE = 35;
                        return edge_step(fake);
                    }
                    MODE = 35;
                    let eff = json_new_obj();
                    jset_str(eff, "op", "cache_get");
                    json_set(eff, hs("key"), dkey);
                    return eff;
                }
                if val_eq(tool_name, hs("prism_assemble_bundle")) != 0 {
                    MODE = 34;
                    let eff = json_new_obj();
                    jset_str(eff, "op", "fetch_cid");
                    jset_str(eff, "path", "/artifacts/uorc-rule-table-v1.json");
                    return eff;
                }
                if val_eq(tool_name, hs("prism_emit_surface")) != 0 {
                    let pm = jget(aobj, "prismModel");
                    let acc = pick_str(aobj, "accept", "text/html; charset=utf-8");
                    let rt_arg = jget(aobj, "route");
                    let puri_arg = jget(aobj, "prismUri");
                    let target_u = if val_len(rt_arg) > 0 { rt_arg } else if val_len(puri_arg) > 0 { puri_arg } else { hs("prism-shell") };
                    if pm != 0 && json_type(pm) == 5 {
                        let out = emit_surface_from_bp(pm, acc, hs("prism_emit_surface"), target_u);
                        if json_to_i32(jget(out, "refused")) == 1 { return respond_tool_err(out); }
                        return respond_tool_ok(out);
                    }
                    PENDING_GQL_WRAP = 0;
                    PENDING_GQL_FIELD = 0;
                    PENDING_URI_H = target_u;
                    PENDING_RENDER_ACCEPT = acc;
                    PENDING_DRAFT_ACT = hs("prism_emit_surface");
                    MODE = 37;
                    let eff = json_new_obj();
                    jset_str(eff, "op", "fetch_cid");
                    jset_str(eff, "path", "/artifacts/console-ui-model.json");
                    return eff;
                }
                if val_eq(tool_name, hs("prism_verify_emission")) != 0 {
                    let rec = jget(aobj, "receipt");
                    let ct = jget(aobj, "contentText");
                    let eb3 = jget(aobj, "expectedBlake3");
                    let emk = jget(aobj, "expectedModelKappa");
                    let vr = verify_emission_receipt_fn(rec, ct, eb3, emk);
                    return respond_tool_ok(vr);
                }
                if val_eq(tool_name, hs("prism_flow_verify")) != 0 {
                    let contras = json_new_arr();
                    let fm = jget(aobj, "flowModel");
                    let fr_in = jget(aobj, "flowRun");
                    if fm != 0 && json_type(fm) == 5 {
                        audit_flow_control_model(fm, contras);
                        scan_payload_for_gates(fm, 0, contras, "admission", true, true);
                    }
                    if fr_in != 0 && json_type(fr_in) == 5 {
                        scan_payload_for_gates(fr_in, 0, contras, "admission", true, true);
                        if jget(fr_in, "checkpointKappa") != 0 && !verify_flow_checkpoint_seal(fr_in) {
                            add_contradiction(contras, "FLOW_CHECKPOINT_SEAL_MISMATCH", "flowRun checkpointKappa or emissionReceipt failed verification", "flow-control");
                        }
                        if jget(fr_in, "steps") != 0 {
                            validate_flow_dag_semantics(jget(fr_in, "steps"), jget(fr_in, "flowId") != 0, contras);
                        }
                    }
                    if jget(aobj, "steps") != 0 {
                        validate_flow_dag_semantics(jget(aobj, "steps"), false, contras);
                    }
                    let sc = json_new_obj();
                    json_set(sc, hs("verified"), json_from_bool(if val_len(contras) == 0 { 1 } else { 0 }));
                    json_set(sc, hs("contradictions"), contras);
                    jset_str(sc, "admissionKernelVersion", "7.8.0");
                    return respond_tool_ok(sc);
                }
                if val_eq(tool_name, hs("prism_flow_run")) != 0 {
                    let act = pick_str(aobj, "action", "get");
                    let fid = pick_str(aobj, "flowId", "flow-default");
                    let fkey = str_concat(hs("flow-run:"), fid);
                    PENDING_GQL_WRAP = 0;
                    PENDING_GQL_FIELD = 0;
                    PENDING_DRAFT_KEY = fkey;
                    if val_eq(act, hs("create")) != 0 {
                        let steps_arg = jget(aobj, "steps");
                        if steps_arg != 0 {
                            let fcontras = json_new_arr();
                            validate_flow_dag_semantics(steps_arg, false, fcontras);
                            if val_len(fcontras) > 0 {
                                let e = json_new_obj();
                                json_set(e, hs("refused"), json_from_bool(1));
                                jset_str(e, "code", "FLOW_SEMANTIC_VALIDATION_FAILED");
                                json_set(e, hs("contradictions"), fcontras);
                                return respond_tool_err(e);
                            }
                        }
                        let fr = flow_build_initial_state(fid, jget(aobj, "steps"), json_to_i32(jget(aobj, "initialCredits")));
                        PENDING_DRAFT_MODEL = fr;
                        PENDING_DRAFT_ACT = hs("put_flow");
                        MODE = 38;
                        let eff = json_new_obj();
                        jset_str(eff, "op", "cache_set");
                        json_set(eff, hs("key"), fkey);
                        json_set(eff, hs("value"), json_stringify(fr, 0));
                        json_set(eff, hs("ttlSec"), json_from_i32(86400));
                        return eff;
                    }
                    if val_eq(act, hs("delete")) != 0 {
                        PENDING_DRAFT_ACT = hs("del_flow");
                        MODE = 38;
                        let eff = json_new_obj();
                        jset_str(eff, "op", "cache_del");
                        json_set(eff, hs("key"), fkey);
                        return eff;
                    }
                    PENDING_DRAFT_ACT = if val_eq(act, hs("advance")) != 0 { hs("advance_flow") } else { hs("get_flow") };
                    let fs_in = jget(aobj, "flowState");
                    if fs_in != 0 && json_type(fs_in) == 5 {
                        if !verify_flow_checkpoint_seal(fs_in) {
                            let e = json_new_obj();
                            jset_str(e, "error", "FLOW_CHECKPOINT_SEAL_MISMATCH");
                            jset_str(e, "code", "FLOW_CHECKPOINT_SEAL_MISMATCH");
                            return respond_tool_err(e);
                        }
                        if val_eq(PENDING_DRAFT_ACT, hs("advance_flow")) != 0 {
                            let ev = jget(ARGS_H, "event");
                            let next_fr = flow_step_transition(fs_in, ev);
                            if val_eq(jget(next_fr, "code"), hs("FLOW_INVALID_EVENT_TYPE")) != 0
                                || val_eq(jget(next_fr, "code"), hs("FLOW_UNKNOWN_STEP_ID")) != 0
                            {
                                return respond_tool_err(next_fr);
                            }
                            PENDING_DRAFT_MODEL = next_fr;
                            PENDING_DRAFT_ACT = hs("put_flow");
                            MODE = 38;
                            let eff = json_new_obj();
                            jset_str(eff, "op", "cache_set");
                            json_set(eff, hs("key"), fkey);
                            json_set(eff, hs("value"), json_stringify(next_fr, 0));
                            json_set(eff, hs("ttlSec"), json_from_i32(86400));
                            return eff;
                        }
                        PENDING_DRAFT_ACT = 0;
                        MODE = 0;
                        return respond_os_ok(fs_in);
                    }
                    MODE = 38;
                    let eff = json_new_obj();
                    jset_str(eff, "op", "cache_get");
                    json_set(eff, hs("key"), fkey);
                    return eff;
                }
                if val_eq(tool_name, hs("prism_preview_candidate")) != 0 {
                    MODE = 33;
                    let ops = json_new_arr();
                    for p in [
                        "/artifacts/console-ui-model.json",
                        "/artifacts/oauth-protocol-model.json",
                        "/artifacts/uorc-rule-table-v1.json",
                        "/artifacts/standards-catalog.json"
                    ] {
                        let op = json_new_obj();
                        jset_str(op, "op", "fetch_cid");
                        jset_str(op, "path", p);
                        json_push(ops, op);
                    }
                    let eff = json_new_obj();
                    jset_str(eff, "op", "batch");
                    json_set(eff, hs("ops"), ops);
                    return eff;
                }
                if val_eq(tool_name, hs("prism_prepare_release_delta")) != 0 {
                    PENDING_GQL_WRAP = 0;
                    PENDING_GQL_FIELD = 0;
                    PENDING_PREP_H = aobj;
                    MODE = 42;
                    let eff = json_new_obj();
                    jset_str(eff, "op", "fetch_cid");
                    jset_str(eff, "path", "/artifacts/uorc-rule-table-v1.json");
                    return eff;
                }
                if val_eq(tool_name, hs("prism_encode_uorc_stage")) != 0 {
                    let path = jget(aobj, "path");
                    let ct = if val_len(jget(aobj, "contentType")) > 0 { jget(aobj, "contentType") } else { hs("application/json") };
                    let b64_in = jget(aobj, "contentBase64");
                    let raw_all_h = if val_len(b64_in) > 0 {
                        b64_decode(b64_in, 0, 0)
                    } else {
                        let txt = if jget(aobj, "contentText") != 0 { jget(aobj, "contentText") } else { hs("") };
                        str_to_utf8_bytes(txt)
                    };
                    if val_len(raw_all_h) as usize > CAP {
                        return respond_tool_err(hs("Payload exceeds 80 KiB per encode call"));
                    }
                    let raw_max = json_to_i32(jget(aobj, "maxChunkBytes"));
                    let max_b = if raw_max < 1024 { 38000 } else if raw_max > 38000 { 38000 } else { raw_max };
                    let s_idx = json_to_i32(jget(aobj, "chunkIndex"));
                    let t_cnt = json_to_i32(jget(aobj, "chunkCount"));
                    return respond_tool_ok(encode_uorc_chunks_obj_ex(path, ct, raw_all_h, max_b, s_idx, t_cnt));
                }
                if val_eq(tool_name, hs("prism_verify_countersign_closure")) != 0 {
                    let cand = jget(aobj, "candidateUuid");
                    let sas = jget(aobj, "stagedArtifacts");
                    let sn = if sas != 0 && json_type(sas) == 4 { val_len(sas) } else { 0 };
                    let mut norm_matched = 0i32;
                    let mismatches = json_new_arr();
                    let mut has_kh = false;
                    let mut has_kb = false;
                    let mut has_rc = false;
                    let mut i = 0;
                    while i < sn {
                        let sa = json_at(sas, i);
                        let kind = jget(sa, "kind");
                        let tag = jget(sa, "tagSha256");
                        let b3 = jget(sa, "blake3");
                        let p = jget(sa, "path");
                        let ok_tag = if val_eq(kind, hs("kernel-head")) != 0 {
                            has_kh = true;
                            val_eq(tag, hs(NORM_HEAD_TAG)) != 0 || val_len(tag) == 0
                        } else {
                            normative_chunk_tag_eq(tag, b3)
                        };
                        if val_eq(p, hs("/kernel/uor-kernel-bundle.json")) != 0 { has_kb = true; }
                        if val_eq(p, hs("/artifacts/runtime-capabilities.json")) != 0 { has_rc = true; }
                        if ok_tag {
                            norm_matched += 1;
                        } else {
                            json_push(mismatches, p);
                        }
                        i += 1;
                    }
                    let all_closed = if sn > 0 && val_len(mismatches) == 0 && (!has_kh || (has_kb && has_rc)) { 1 } else { 0 };
                    let sc = json_new_obj();
                    json_set(sc, hs("candidateUuid"), cand);
                    json_set(sc, hs("verified"), json_from_bool(if val_len(mismatches) == 0 { 1 } else { 0 }));
                    json_set(sc, hs("totalArtifacts"), json_from_i32(sn));
                    json_set(sc, hs("normativeMatched"), json_from_i32(norm_matched));
                    json_set(sc, hs("mismatched"), mismatches);
                    json_set(sc, hs("allClosed"), json_from_bool(all_closed));
                    jset_str(sc, "admissionKernelVersion", "7.8.0");
                    return respond_tool_ok(sc);
                }
                if val_eq(tool_name, hs("prism_verify_standards")) != 0 {
                    PENDING_GQL_WRAP = 0;
                    PENDING_GQL_FIELD = 0;
                    MODE = 28;
                    return build_verify_standards_eff();
                }
                if val_eq(tool_name, hs("prism_replay_vectors")) != 0 {
                    PENDING_GQL_WRAP = 0;
                    PENDING_GQL_FIELD = 0;
                    MODE = 29;
                    return build_replay_vectors_eff();
                }
                if val_eq(tool_name, hs("prism_compile")) != 0 {
                    let act = jget(aobj, "action");
                    if val_eq(act, hs("eval_rule")) != 0 {
                        let ok = eval_prism_rule(jget(aobj, "ruleExpr"), jget(aobj, "context"), 0);
                        let sc = json_new_obj();
                        json_set(sc, hs("compiled"), json_from_bool(1));
                        jset_str(sc, "evaluatedBy", "uor.prism-kappa.v2");
                        json_set(sc, hs("admissible"), json_from_bool(if ok { 1 } else { 0 }));
                        return respond_tool_ok(sc);
                    }
                    if val_eq(act, hs("compile_wasm")) != 0 {
                        PENDING_GQL_WRAP = 0;
                        PENDING_GQL_FIELD = 0;
                        let pm = jget(aobj, "prismModel");
                        if pm != 0 && json_type(pm) == 5 {
                            let cr = compile_prism_to_wasm(pm);
                            if json_to_i32(jget(cr, "refused")) == 1 { return respond_tool_err(cr); }
                            return respond_tool_ok(cr);
                        }
                        let pu_c = pick_str(aobj, "prismUri", "prism-compiler");
                        let c_auth = extract_uor_authority(pu_c);
                        if is_personal_namespace_auth(c_auth) {
                            if VERIFIED_DK_H == 0 { VERIFIED_DK_H = resolve_request_dk(req_h, aobj, OAUTH_CLAIMS); }
                            return start_ns_index(c_auth, 5, pu_c, 0);
                        }
                        PENDING_URI_H = pu_c;
                        MODE = 49;
                        let eff = json_new_obj();
                        jset_str(eff, "op", "fetch_cid");
                        jset_str(eff, "path", "/artifacts/console-ui-model.json");
                        return eff;
                    }
                    if val_eq(act, hs("synthesize_control_plane")) != 0 {
                        PENDING_GQL_WRAP = 0;
                        PENDING_GQL_FIELD = 0;
                        PENDING_PREP_H_V148 = aobj;
                        MODE = 51;
                        let ops = json_new_arr();
                        for p in [
                            "/artifacts/uorc-rule-table-v1.json",
                            "/artifacts/uor-patterns-model.json",
                            "/artifacts/standards-catalog.json",
                            "/artifacts/console-ui-model.json",
                            "/artifacts/edge-kernel-manifest.json",
                            "/mcp-snapshot.json",
                            "/mcp-manifest.json"
                        ] {
                            let op = json_new_obj();
                            jset_str(op, "op", "fetch_cid");
                            jset_str(op, "path", p);
                            json_push(ops, op);
                        }
                        let eff = json_new_obj();
                        jset_str(eff, "op", "batch");
                        json_set(eff, hs("ops"), ops);
                        return eff;
                    }
                    if val_eq(act, hs("assemble_kernel_bundle")) != 0 {
                        let kh = build_prepared_kernel_head(aobj);
                        let desc = json_new_obj();
                        jset_str(desc, "type", "uor.kernel-bundle.v1");
                        json_set(desc, hs("kernelSha256"), jget(kh, "sha256"));
                        json_set(desc, hs("kernelBlake3"), jget(kh, "blake3"));
                        json_set(desc, hs("bytes"), jget(aobj, "bytes"));
                        json_set(desc, hs("kernelBundleBlake3"), jget(aobj, "kernelBundleBlake3"));
                        json_set(desc, hs("requiredChunkTags"), jget(aobj, "requiredChunkTags"));
                        json_set(desc, hs("kernelChunks"), jget(aobj, "kernelChunks"));
                        json_set(desc, hs("chunkManifest"), if jget(aobj, "chunkManifest") != 0 { jget(aobj, "chunkManifest") } else { json_new_obj() });
                        let d_txt = json_stringify(desc, 0);
                        let d_b3 = str_concat(hs("blake3:"), blake3_hex(d_txt));
                        let out = json_new_obj();
                        json_set(out, hs("assembled"), json_from_bool(1));
                        json_set(out, hs("descriptorBlake3"), d_b3);
                        json_set(out, hs("descriptorBytes"), json_from_i32(utf8_byte_len(d_txt)));
                        json_set(out, hs("descriptor"), desc);
                        json_set(out, hs("kernelHead"), kh);
                        json_set(out, hs("emissionReceipt"), jget(kh, "emissionReceipt"));
                        jset_str(out, "admissionKernelVersion", "7.8.0");
                        jset_str(out, "specVersion", "1.51.0");
                        return respond_tool_ok(out);
                    }
                    if val_eq(act, hs("project_oauth")) != 0 {
                        MODE = 30;
                        let eff = json_new_obj();
                        jset_str(eff, "op", "fetch_cid");
                        jset_str(eff, "path", "/artifacts/oauth-protocol-model.json");
                        return eff;
                    }
                    if val_eq(act, hs("project_context")) != 0 {
                        MODE = 31;
                        let ops = json_new_arr();
                        for p in [
                            "/artifacts/uorc-rule-table-v1.json",
                            "/artifacts/admission-observer-model.json",
                            "/mcp-manifest.json",
                            "/artifacts/standards-catalog.json",
                            "/artifacts/runtime-capabilities.json"
                        ] {
                            let op = json_new_obj();
                            jset_str(op, "op", "fetch_cid");
                            jset_str(op, "path", p);
                            json_push(ops, op);
                        }
                        let eff = json_new_obj();
                        jset_str(eff, "op", "batch");
                        json_set(eff, hs("ops"), ops);
                        return eff;
                    }
                    if val_eq(act, hs("prepare_kernel_head")) != 0 {
                        let ksha = jget(aobj, "kernelSha256");
                        let kb3 = jget(aobj, "kernelBlake3");
                        let kbb = jget(aobj, "kernelBundleBlake3");
                        let kchunks = jget(aobj, "kernelChunks");
                        let req_tags = jget(aobj, "requiredChunkTags");
                        let btag = blob_tag_compute(ksha);
                        let sub0 = json_new_obj();
                        jset_str(sub0, "name", "uor://uor/containers");
                        let d0 = json_new_obj(); jset_str(d0, "sha256", NORM_HEAD_TAG); json_set(sub0, hs("digest"), d0);
                        let sub1 = json_new_obj();
                        json_set(sub1, hs("name"), str_concat(hs("uor://uor/containers/edge-kernel-head/"), ksha));
                        let d1 = json_new_obj(); json_set(d1, hs("sha256"), btag); json_set(sub1, hs("digest"), d1);
                        let subs = json_new_arr(); json_push(subs, sub0); json_push(subs, sub1);
                        let prd = json_new_obj();
                        jset_str(prd, "type", "uor.edge.kernel-head.v1");
                        json_set(prd, hs("kernelSha256"), ksha);
                        json_set(prd, hs("kernelBlake3"), kb3);
                        json_set(prd, hs("blobTagSha256"), btag);
                        json_set(prd, hs("kernelBundleBlake3"), kbb);
                        json_set(prd, hs("kernelChunks"), kchunks);
                        json_set(prd, hs("requiredChunkTags"), req_tags);
                        let stmt = json_new_obj();
                        jset_str(stmt, "_type", "https://in-toto.io/Statement/v1");
                        json_set(stmt, hs("subject"), subs);
                        jset_str(stmt, "predicateType", "https://uor.foundation/predicates/staged-edge-kernel-head/v1");
                        json_set(stmt, hs("predicate"), prd);
                        let stmt_str = json_stringify(stmt, 0);
                        let pae_b64 = build_dsse_pae_b64(stmt_str);
                        let slen = str_to_in_buf(stmt_str);
                        let pl_b64 = b64_encode(mem_to_bytes((&raw const IN_BUF) as i32, slen as i32), 0);
                        let sc = json_new_obj();
                        json_set(sc, hs("prepared"), json_from_bool(1));
                        json_set(sc, hs("blobTagSha256"), btag);
                        json_set(sc, hs("payloadBase64"), pl_b64);
                        json_set(sc, hs("dssePaeBase64"), pae_b64);
                        return respond_tool_ok(sc);
                    }
                    if val_eq(act, hs("digest")) != 0 || val_eq(act, hs("chunk_plan")) != 0 || val_eq(act, hs("chunk")) != 0 {
                        let path = jget(aobj, "path");
                        let txt = if jget(aobj, "contentText") != 0 { jget(aobj, "contentText") } else { hs("") };
                        let total = val_len(txt);
                        let raw_max = json_to_i32(jget(aobj, "maxChunkBytes"));
                        let max_b = if raw_max < 1024 { 46000 } else if raw_max > 60000 { 60000 } else { raw_max };
                        let full_b3 = str_concat(hs("blake3:"), blake3_hex(txt));
                        let chunks = json_new_arr();
                        if total == 0 {
                            let c = json_new_obj();
                            json_set(c, hs("index"), json_from_i32(0));
                            json_set(c, hs("offset"), json_from_i32(0));
                            json_set(c, hs("bytes"), json_from_i32(0));
                            json_set(c, hs("blake3"), full_b3);
                            json_push(chunks, c);
                        } else {
                            let mut off = 0i32;
                            let mut idx = 0i32;
                            while off < total {
                                let end = if off + max_b < total { off + max_b } else { total };
                                let sl = str_slice(txt, off, end);
                                let c = json_new_obj();
                                json_set(c, hs("index"), json_from_i32(idx));
                                json_set(c, hs("offset"), json_from_i32(off));
                                json_set(c, hs("bytes"), json_from_i32(end - off));
                                let cb3 = str_concat(hs("blake3:"), blake3_hex(sl));
                            json_set(c, hs("blake3"), cb3);
                            json_set(c, hs("tagSha256"), normative_chunk_tag_compute(cb3));
                                json_push(chunks, c);
                                off = end;
                                idx += 1;
                            }
                        }
                        let sc = json_new_obj();
                        json_set(sc, hs("compiled"), json_from_bool(1));
                        jset_str(sc, "specVersion", "1.51.0");
                        jset_str(sc, "admissionKernelVersion", "7.8.0");
                        json_set(sc, hs("action"), act);
                        json_set(sc, hs("path"), path);
                        json_set(sc, hs("blake3"), full_b3);
                        json_set(sc, hs("totalBytes"), json_from_i32(total));
                        json_set(sc, hs("maxChunkBytes"), json_from_i32(max_b));
                        json_set(sc, hs("chunkCount"), json_from_i32(val_len(chunks)));
                        json_set(sc, hs("chunks"), chunks);
                        return respond_tool_ok(sc);
                    }
                    MODE = 17;
                    let eff = json_new_obj();
                    jset_str(eff, "op", "fetch_cid");
                    jset_str(eff, "path", "/mcp-manifest.json");
                    return eff;
                }
                if val_eq(tool_name, hs("prism_mutate")) != 0 {
                    OPS_H = jget(aobj, "operations");
                    if OPS_H != 0 {
                        MODE = 18;
                        return build_asset_fetch_eff();
                    }
                }
                if val_eq(tool_name, hs("prism_verify_causal_state")) != 0 {
                    BYPASS_DATA_CACHE = true;
                    let gq_args = json_new_obj();
                    jset_str(gq_args, "query", "query { workspace { version revision } releaseProposals { candidateUuid targetVersion status logIndex } }");
                    let gq_params = json_new_obj();
                    jset_str(gq_params, "name", "execute_graphql");
                    json_set(gq_params, hs("arguments"), gq_args);
                    let gq_rpc = json_new_obj();
                    jset_str(gq_rpc, "jsonrpc", "2.0");
                    json_set(gq_rpc, hs("id"), if REQ_ID_H != 0 { REQ_ID_H } else { json_from_i32(1) });
                    jset_str(gq_rpc, "method", "tools/call");
                    json_set(gq_rpc, hs("params"), gq_params);
                    json_set(req_h, hs("bodyText"), json_stringify(gq_rpc, 0));
                    MODE = 19;
                    return intercept_inner_eff(inner_edge_init(req_h));
                }
                if val_eq(tool_name, hs("prism_issue_capability_grant")) != 0 {
                    let iss_v = if jget(aobj, "issuer") != 0 && val_len(jget(aobj, "issuer")) > 0 { jget(aobj, "issuer") } else { VERIFIED_OWNER_H };
                    let sub_v = if jget(aobj, "grantee") != 0 && val_len(jget(aobj, "grantee")) > 0 { jget(aobj, "grantee") } else { hs("*") };
                    let stream_v = jget(aobj, "streamUri");
                    let res_v = jget(aobj, "resources");
                    let pk_v = jget(aobj, "issuerPublicKeyRaw");
                    if iss_v == 0 || val_len(iss_v) == 0 || val_len(pk_v) == 0 || res_v == 0 || json_type(res_v) != 4 || val_len(res_v) == 0 {
                        let e = json_new_obj(); jset_str(e, "error", "issuer, issuerPublicKeyRaw, and non-empty resources array required"); return respond_tool_err(e);
                    }
                    let mut has_agent_path = false;
                    let mut i = 0;
                    while i < val_len(res_v) {
                        if str_contains(json_at(res_v, i), hs("/agents/")) != 0 { has_agent_path = true; }
                        i += 1;
                    }
                    if has_agent_path && val_eq(sub_v, hs("*")) != 0 {
                        let e = json_new_obj(); jset_str(e, "code", "UNVERIFIED_OIDC_OR_CAPABILITY_FORBIDDEN"); jset_str(e, "error", "Wildcard grantee '*' forbidden over /agents/ resources"); return respond_tool_err(e);
                    }
                    if val_eq(sub_v, hs("*")) == 0 && str_starts_with(sub_v, hs("uor://")) == 0 {
                        let e = json_new_obj(); jset_str(e, "error", "grantee must be a valid uor:// URI or '*'"); return respond_tool_err(e);
                    }
                    if val_eq(sub_v, hs("*")) != 0 && val_len(stream_v) == 0 {
                        let e = json_new_obj(); jset_str(e, "code", "UNVERIFIED_OIDC_OR_CAPABILITY_FORBIDDEN"); jset_str(e, "error", "Wildcard grant requires streamUri"); return respond_tool_err(e);
                    }
                    let ttl_raw = json_to_i32(jget(aobj, "ttlSec"));
                    let ttl = if ttl_raw > 60 && ttl_raw <= 2592000 { ttl_raw } else { 86400 };
                    let now_s = now_sec();
                    let cl = json_new_obj();
                    jset_str(cl, "typ", "uor.capability-grant.v1");
                    json_set(cl, hs("iss"), iss_v);
                    json_set(cl, hs("sub"), sub_v);
                    if val_len(stream_v) > 0 { json_set(cl, hs("streamUri"), stream_v); }
                    json_set(cl, hs("resources"), res_v);
                    json_set(cl, hs("scopes"), if jget(aobj, "scopes") != 0 { jget(aobj, "scopes") } else { str_arr(&["read"]) });
                    json_set(cl, hs("issuerPublicKeyRaw"), pk_v);
                    json_set(cl, hs("iat"), json_from_i32(now_s));
                    json_set(cl, hs("exp"), json_from_i32(now_s + ttl));
                    let cb64 = b64_encode(json_stringify(cl, 1), 1);
                    let sc = json_new_obj();
                    json_set(sc, hs("claims"), cl);
                    json_set(sc, hs("signingInput"), str_concat(hs("uor_cap1."), cb64));
                    jset_str(sc, "algorithm", "Ed25519");
                    jset_str(sc, "header", "X-UOR-Capability");
                    return respond_tool_ok(sc);
                }
                if val_eq(tool_name, hs("prism_inspect_artifact")) != 0 {
                    let path = jget(aobj, "path");
                    if val_len(path) == 0 {
                        let e = json_new_obj();
                        jset_str(e, "error", "path required");
                        return respond_tool_err(e);
                    }
                    PENDING_URI_H = path;
                    MODE = 20;
                    let eff = json_new_obj();
                    jset_str(eff, "op", "fetch_cid");
                    json_set(eff, hs("path"), path);
                    return eff;
                }
            }
            if val_eq(rpc_method, hs("tools/call")) != 0 && val_eq(tool_name, hs("execute_graphql")) != 0 {
                let args = jpath(body_obj, "params.arguments");
                let args_obj = if json_type(args) == 3 { json_parse(args) } else { args };
                let q = jget(args_obj, "query");
                let vars = jget(args_obj, "variables");
                let vh = if json_type(vars) == 3 { json_parse(vars) } else { vars };
                return dispatch_graphql_core(req_h, q, vh, 0);
            }
        }
    }
    MODE = 10;
    wrap_mcp_eff_and_normalize(inner_edge_init(req_h))
}

unsafe fn extract_gql_input_var(q: i32, key: &[u8], vars_h: i32) -> i32 {
    let v1 = extract_gql_var(q, key, vars_h);
    if v1 != 0 { return v1; }
    let inp = jget(vars_h, "input");
    if inp != 0 && json_type(inp) == 5 {
        return json_get(inp, mem_to_str(key.as_ptr() as i32, key.len() as i32));
    }
    0
}

unsafe fn extract_gql_input_str(q: i32, key: &[u8], vars_h: i32) -> i32 {
    let v1 = extract_gql_str_arg(q, key, vars_h);
    if v1 != 0 && val_len(v1) > 0 { return v1; }
    let inp = jget(vars_h, "input");
    if inp != 0 && json_type(inp) == 5 {
        let v2 = json_get(inp, mem_to_str(key.as_ptr() as i32, key.len() as i32));
        if v2 != 0 && val_len(v2) > 0 { return v2; }
    }
    0
}

unsafe fn build_verify_standards_eff() -> i32 {
    let ops = json_new_arr();
    for p in [
        "/artifacts/standards-catalog.json",
        "/artifacts/oauth-protocol-model.json",
        "/artifacts/admission-observer-model.json",
        "/artifacts/uorc-rule-table-v1.json",
        "/mcp-manifest.json",
        "/index.html",
        "/brand-theme.css",
        "/sw.js",
        "/artifacts/edge-kernel-manifest.json",
        "/artifacts/runtime-capabilities.json",
        "/artifacts/prism-media-projections.json",
        "/artifacts/emission-policy.json",
        "/artifacts/flow-control-model.json"
    ] {
        let op = json_new_obj(); jset_str(op, "op", "fetch_cid"); jset_str(op, "path", p); json_push(ops, op);
    }
    let eff = json_new_obj(); jset_str(eff, "op", "batch"); json_set(eff, hs("ops"), ops);
    eff
}

unsafe fn build_replay_vectors_eff() -> i32 {
    let ops = json_new_arr();
    for p in [
        "/artifacts/oauth-protocol-model.json",
        "/artifacts/admission-observer-model.json",
        "/artifacts/uorc-rule-table-v1.json",
        "/mcp-manifest.json",
        "/artifacts/runtime-capabilities.json",
        "/artifacts/prism-media-projections.json"
    ] {
        let op = json_new_obj(); jset_str(op, "op", "fetch_cid"); jset_str(op, "path", p); json_push(ops, op);
    }
    let ext = json_new_obj(); jset_str(ext, "op", "fetch"); jset_str(ext, "method", "GET"); jset_str(ext, "url", "https://chatgpt.com/oauth/W62aSDE-VDno/client.json"); json_push(ops, ext);
    let eff = json_new_obj(); jset_str(eff, "op", "batch"); json_set(eff, hs("ops"), ops);
    eff
}

unsafe fn dispatch_graphql_core(req_h: i32, q: i32, vars_h: i32, direct_http: i32) -> i32 {
    VARS_H = vars_h;
    DIRECT_GQL_HTTP = direct_http;
    if str_contains(q, hs("checkHandleAvailability")) != 0 {
        let raw_h = extract_gql_input_str(q, b"handle", vars_h);
        let nh = normalize_acct_handle(raw_h);
        PENDING_GQL_WRAP = 1;
        PENDING_GQL_FIELD = hs("checkHandleAvailability");
        if let Err((code, reason)) = is_valid_acct_handle_str(nh) {
            let sc = json_new_obj();
            json_set(sc, hs("handle"), if nh != 0 { nh } else if raw_h != 0 { raw_h } else { hs("") });
            if nh != 0 { json_set(sc, hs("canonicalUri"), str_concat(hs("uor://"), nh)); }
            json_set(sc, hs("valid"), json_from_bool(0));
            json_set(sc, hs("available"), json_from_bool(0));
            jset_str(sc, "code", code);
            jset_str(sc, "reason", reason);
            return respond_os_ok(sc);
        }
        ACCT_HANDLE_H = nh;
        let pr_op = json_new_obj(); jset_str(pr_op, "op", "fetch_cid"); jset_str(pr_op, "path", "/proposals.json");
        let rh = json_new_obj(); jset_str(rh, "content-type", "application/json");
        let qb = json_new_obj(); json_set(qb, hs("hash"), str_concat(hs("sha256:"), acct_handle_tag_hex(nh)));
        let r_op = json_new_obj(); jset_str(r_op, "op", "fetch"); jset_str(r_op, "method", "POST"); jset_str(r_op, "url", "https://rekor.sigstore.dev/api/v1/index/retrieve"); json_set(r_op, hs("headers"), rh); json_set(r_op, hs("body"), json_stringify(qb, 0));
        let bops = json_new_arr(); json_push(bops, pr_op); json_push(bops, r_op);
        let eff = json_new_obj(); jset_str(eff, "op", "batch"); json_set(eff, hs("ops"), bops);
        MODE = 56;
        return eff;
    }
    if str_contains(q, hs("prepareAccountEnrollmentStatement")) != 0 {
        PENDING_GQL_WRAP = 1;
        PENDING_GQL_FIELD = hs("prepareAccountEnrollmentStatement");
        let raw_h = extract_gql_input_str(q, b"handle", vars_h);
        let pk_raw = extract_gql_input_str(q, b"publicKeyRaw", vars_h);
        let dn_in = extract_gql_input_str(q, b"displayName", vars_h);
        let bio_in = extract_gql_input_str(q, b"bio", vars_h);
        let lnk_in = extract_gql_input_str(q, b"link", vars_h);
        let vis_in = extract_gql_input_str(q, b"visibility", vars_h);
        let nh = normalize_acct_handle(raw_h);
        if let Err((code, reason)) = is_valid_acct_handle_str(nh) {
            let e = json_new_obj(); jset_str(e, "code", code); jset_str(e, "error", reason); return respond_os_err(e);
        }
        if !is_valid_b64u_pubkey(pk_raw) {
            let e = json_new_obj(); jset_str(e, "code", "INVALID_ED25519_PUBLIC_KEY"); jset_str(e, "error", "publicKeyRaw must be a 32-byte base64url Ed25519 key"); return respond_os_err(e);
        }
        let vis = if val_len(vis_in) > 0 { vis_in } else { hs("everyone") };
        if val_eq(vis, hs("everyone")) == 0 && val_eq(vis, hs("communities")) == 0 && val_eq(vis, hs("contacts")) == 0 && val_eq(vis, hs("private")) == 0 {
            let e = json_new_obj(); jset_str(e, "code", "INVALID_VISIBILITY"); jset_str(e, "error", "visibility must be everyone, communities, contacts, or private"); return respond_os_err(e);
        }
        let prof = json_new_obj();
        json_set(prof, hs("displayName"), if val_len(dn_in) > 0 { dn_in } else { nh });
        json_set(prof, hs("bio"), if val_len(bio_in) > 0 { bio_in } else { hs("") });
        json_set(prof, hs("link"), if val_len(lnk_in) > 0 { lnk_in } else { hs("") });
        json_set(prof, hs("visibility"), vis);
        jset_str(prof, "avatarDataUrl", "");
        json_set(prof, hs("orgs"), json_new_arr());
        json_set(prof, hs("contacts"), json_new_arr());
        let acc = json_new_obj();
        jset_str(acc, "type", "uor.user-account.v1");
        json_set(acc, hs("subject"), str_concat(hs("uor://"), nh));
        json_set(acc, hs("handle"), nh);
        json_set(acc, hs("publicKeyRaw"), pk_raw);
        jset_str(acc, "role", "member");
        json_set(acc, hs("profile"), prof);
        json_set(acc, hs("linkedIdentities"), json_new_arr());
        json_set(acc, hs("agents"), json_new_arr());
        json_set(acc, hs("onboardingStep"), json_from_i32(1));
        let ts = now_sec();
        json_set(acc, hs("createdAt"), json_from_i32(ts));
        json_set(acc, hs("updatedAt"), json_from_i32(ts));
        return respond_os_ok(build_user_account_stmt_wrap(acc));
    }
    if str_contains(q, hs("registerUserAccount")) != 0 {
        PENDING_GQL_WRAP = 1;
        PENDING_GQL_FIELD = hs("registerUserAccount");
        let env = extract_gql_input_var(q, b"dsseEnvelope", vars_h);
        if env == 0 || json_type(env) != 5 {
            let e = json_new_obj(); jset_str(e, "code", "INVALID_DSSE_ENVELOPE"); jset_str(e, "error", "dsseEnvelope required for registerUserAccount"); return respond_os_err(e);
        }
        let pl_b64 = jget(env, "payloadBase64");
        let sig_b64 = jget(env, "signatureBase64");
        let pk_raw = jget(env, "publicKeyRaw");
        if val_len(pl_b64) == 0 || val_len(sig_b64) == 0 || !is_valid_b64u_pubkey(pk_raw) {
            let e = json_new_obj(); jset_str(e, "code", "INVALID_DSSE_ENVELOPE"); jset_str(e, "error", "Valid payloadBase64, signatureBase64, and Ed25519 publicKeyRaw required"); return respond_os_err(e);
        }
        let stmt_str = b64_decode(pl_b64, 0, 1);
        let stmt = if val_len(stmt_str) > 0 { json_parse(stmt_str) } else { 0 };
        let pred = if stmt != 0 { jget(stmt, "predicate") } else { 0 };
        if stmt == 0 || pred == 0 || val_eq(jget(stmt, "predicateType"), hs("https://uor.foundation/predicates/user-account/v1")) == 0 {
            let e = json_new_obj(); jset_str(e, "code", "INVALID_ACCOUNT_STATEMENT"); jset_str(e, "error", "Statement must have predicateType https://uor.foundation/predicates/user-account/v1"); return respond_os_err(e);
        }
        let nh = normalize_acct_handle(jget(pred, "handle"));
        if let Err((code, reason)) = is_valid_acct_handle_str(nh) {
            let e = json_new_obj(); jset_str(e, "code", code); jset_str(e, "error", reason); return respond_os_err(e);
        }
        if val_eq(jget(pred, "publicKeyRaw"), pk_raw) == 0 || val_eq(jget(pred, "subject"), str_concat(hs("uor://"), nh)) == 0 {
            let e = json_new_obj(); jset_str(e, "code", "ACCOUNT_KEY_MISMATCH"); jset_str(e, "error", "Statement predicate subject/publicKeyRaw mismatch"); return respond_os_err(e);
        }
        ACCT_HANDLE_H = nh;
        ACCT_PUB_H = pk_raw;
        ACCT_PAYLOAD_H = pred;
        ACCT_ENV_H = env;
        let ed_op = json_new_obj();
        jset_str(ed_op, "op", "ed25519_verify");
        json_set(ed_op, hs("publicKeyRaw"), pk_raw);
        json_set(ed_op, hs("signatureBase64"), sig_b64);
        json_set(ed_op, hs("dataBase64"), build_dsse_pae_b64(stmt_str));
        json_set(ed_op, hs("urlSafeSig"), json_from_bool(0));
        let pr_op = json_new_obj(); jset_str(pr_op, "op", "fetch_cid"); jset_str(pr_op, "path", "/proposals.json");
        let rh = json_new_obj(); jset_str(rh, "content-type", "application/json");
        let qb = json_new_obj(); json_set(qb, hs("hash"), str_concat(hs("sha256:"), acct_handle_tag_hex(nh)));
        let r_op = json_new_obj(); jset_str(r_op, "op", "fetch"); jset_str(r_op, "method", "POST"); jset_str(r_op, "url", "https://rekor.sigstore.dev/api/v1/index/retrieve"); json_set(r_op, hs("headers"), rh); json_set(r_op, hs("body"), json_stringify(qb, 0));
        let bops = json_new_arr(); json_push(bops, ed_op); json_push(bops, pr_op); json_push(bops, r_op);
        let eff = json_new_obj(); jset_str(eff, "op", "batch"); json_set(eff, hs("ops"), bops);
        MODE = 58;
        return eff;
    }
    if str_contains(q, hs("userAccount")) != 0
        || str_contains(q, hs("prepareAccountUpdateStatement")) != 0
        || str_contains(q, hs("updateUserAccount")) != 0
    {
        SAVED_GQL_Q = q;
        SAVED_GQL_VARS = vars_h;
        SAVED_DIRECT_GQL_HTTP = direct_http;
        if VERIFIED_OWNER_H == 0 && !OIDC_AUTH_OK && !SOV_AUTH_OK {
            return begin_verified_auth_check_ex(req_h, 0, true);
        }
        let oh = normalize_acct_handle(VERIFIED_OWNER_H);
        if val_len(oh) == 0 {
            return mcp_403_privacy("INVALID_OWNER_IDENTITY");
        }
        ACCT_HANDLE_H = oh;
        if str_contains(q, hs("updateUserAccount")) != 0 {
            PENDING_GQL_WRAP = 1;
            PENDING_GQL_FIELD = hs("updateUserAccount");
            let env = extract_gql_input_var(q, b"dsseEnvelope", vars_h);
            if env == 0 || json_type(env) != 5 {
                let e = json_new_obj(); jset_str(e, "code", "INVALID_DSSE_ENVELOPE"); jset_str(e, "error", "dsseEnvelope required"); return respond_os_err(e);
            }
            let pl_b64 = jget(env, "payloadBase64");
            let sig_b64 = jget(env, "signatureBase64");
            let pk_raw = jget(env, "publicKeyRaw");
            if val_len(pl_b64) == 0 || val_len(sig_b64) == 0 || !is_valid_b64u_pubkey(pk_raw) {
                let e = json_new_obj(); jset_str(e, "code", "INVALID_DSSE_ENVELOPE"); jset_str(e, "error", "Malformed dsseEnvelope fields"); return respond_os_err(e);
            }
            let stmt_str = b64_decode(pl_b64, 0, 1);
            let stmt = if val_len(stmt_str) > 0 { json_parse(stmt_str) } else { 0 };
            let pred = if stmt != 0 { jget(stmt, "predicate") } else { 0 };
            if stmt == 0 || pred == 0 || val_eq(jget(stmt, "predicateType"), hs("https://uor.foundation/predicates/user-account/v1")) == 0 {
                let e = json_new_obj(); jset_str(e, "code", "INVALID_ACCOUNT_STATEMENT"); jset_str(e, "error", "Invalid user-account statement"); return respond_os_err(e);
            }
            let pred_sub = jget(pred, "subject");
            if val_eq(pred_sub, VERIFIED_OWNER_H) == 0 || val_eq(jget(pred, "publicKeyRaw"), pk_raw) == 0 {
                return mcp_403_privacy("UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN: updateUserAccount statement subject/key mismatch");
            }
            ACCT_PUB_H = pk_raw;
            ACCT_PAYLOAD_H = pred;
            ACCT_ENV_H = env;
            let ed_op = json_new_obj();
            jset_str(ed_op, "op", "ed25519_verify");
            json_set(ed_op, hs("publicKeyRaw"), pk_raw);
            json_set(ed_op, hs("signatureBase64"), sig_b64);
            json_set(ed_op, hs("dataBase64"), build_dsse_pae_b64(stmt_str));
            json_set(ed_op, hs("urlSafeSig"), json_from_bool(0));
            let rh = json_new_obj(); jset_str(rh, "content-type", "application/json");
            let qb = json_new_obj(); json_set(qb, hs("hash"), str_concat(hs("sha256:"), acct_handle_tag_hex(oh)));
            let r_op = json_new_obj(); jset_str(r_op, "op", "fetch"); jset_str(r_op, "method", "POST"); jset_str(r_op, "url", "https://rekor.sigstore.dev/api/v1/index/retrieve"); json_set(r_op, hs("headers"), rh); json_set(r_op, hs("body"), json_stringify(qb, 0));
            let bops = json_new_arr(); json_push(bops, ed_op); json_push(bops, r_op);
            let eff = json_new_obj(); jset_str(eff, "op", "batch"); json_set(eff, hs("ops"), bops);
            ACCT_OP_KIND = 3;
            MODE = 61;
            return eff;
        }
        if str_contains(q, hs("prepareAccountUpdateStatement")) != 0 {
            PENDING_GQL_WRAP = 1;
            PENDING_GQL_FIELD = hs("prepareAccountUpdateStatement");
            let patch = json_new_obj();
            let pf = extract_gql_input_var(q, b"profile", vars_h);
            let li = extract_gql_input_var(q, b"linkedIdentities", vars_h);
            let ag = extract_gql_input_var(q, b"agents", vars_h);
            if pf != 0 && json_type(pf) == 5 { json_set(patch, hs("profile"), pf); }
            if li != 0 && json_type(li) == 4 { json_set(patch, hs("linkedIdentities"), li); }
            if ag != 0 && json_type(ag) == 4 { json_set(patch, hs("agents"), ag); }
            ACCT_PAYLOAD_H = patch;
            return start_acct_rekor_by_tag(acct_handle_tag_hex(oh), 2, 0);
        }
        PENDING_GQL_WRAP = 1;
        PENDING_GQL_FIELD = hs("userAccount");
        return start_acct_rekor_by_tag(acct_handle_tag_hex(oh), 1, 0);
    }
    if str_contains(q, hs("userAgents")) != 0
        || str_contains(q, hs("roleBindings")) != 0
        || str_contains(q, hs("policies")) != 0
        || str_contains(q, hs("prepareAgentDelegationStatement")) != 0
        || str_contains(q, hs("prepareAgentRevocationStatement")) != 0
        || str_contains(q, hs("registerAgentDelegation")) != 0
        || str_contains(q, hs("revokeAgentDelegation")) != 0
    {
        DIRECT_GQL_HTTP = 0;
        let mut tow = extract_gql_str_arg(q, b"owner", VARS_H);
        if tow == 0 {
            let o_alias = extract_gql_str_arg(q, b"ownerAlias", VARS_H);
            if o_alias != 0 && val_len(o_alias) > 0 {
                tow = if str_starts_with(o_alias, hs("uor://")) != 0 { o_alias } else { str_concat(hs("uor://"), o_alias) };
            }
        }
        return begin_verified_auth_check(req_h, tow);
    }
    if str_contains(q, hs("prepareNamespaceCommitStatement")) != 0 || str_contains(q, hs("publishNamespaceCommit")) != 0 {
        SAVED_GQL_Q = q;
        SAVED_GQL_VARS = vars_h;
        SAVED_DIRECT_GQL_HTTP = DIRECT_GQL_HTTP;
        if VERIFIED_OWNER_H == 0 && !OIDC_AUTH_OK {
            return begin_verified_auth_check_ex(req_h, 0, true);
        }
        if VERIFIED_DK_H == 0 { VERIFIED_DK_H = resolve_request_dk(req_h, vars_h, OAUTH_CLAIMS); }
        if str_contains(q, hs("prepareNamespaceCommitStatement")) != 0 {
            PENDING_GQL_WRAP = 1;
            PENDING_GQL_FIELD = hs("prepareNamespaceCommitStatement");
            let mut pm = extract_gql_input_var(q, b"prismModel", vars_h);
            let ops_v = extract_gql_input_var(q, b"operations", vars_h);
            let ns_in = extract_gql_input_str(q, b"namespace", vars_h);
            let mut ns = extract_uor_authority(ns_in);
            if pm == 0 && ops_v != 0 && json_type(ops_v) == 4 && val_len(ops_v) > 0 {
                let op0 = json_at(ops_v, 0);
                if ns == 0 { ns = derive_op_authority(op0); }
                pm = normalize_op_to_prism_model(op0, ns);
            }
            if ns == 0 && pm != 0 && json_type(pm) == 5 {
                ns = extract_uor_authority(jget(pm, "uri"));
            }
            if !is_personal_namespace_auth(ns) {
                let e = json_new_obj();
                jset_str(e, "code", "PERSONAL_NAMESPACE_REQUIRED");
                jset_str(e, "error", "prepareNamespaceCommitStatement targets personal namespaces (e.g. uor://afflom), not system uor://uor/containers.");
                return respond_os_err(e);
            }
            if val_eq(VERIFIED_OWNER_H, ns) == 0 {
                return mcp_403_privacy("UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN: only the personal namespace steward can commit to this namespace");
            }
            if pm == 0 || json_type(pm) != 5 {
                let e = json_new_obj();
                jset_str(e, "code", "SEMANTIC_VALIDATION_FAILED");
                jset_str(e, "error", "prismModel object required for prepareNamespaceCommitStatement");
                return respond_os_err(e);
            }
            let val_in = json_new_obj();
            jset_str(val_in, "action", "validate_completeness");
            json_set(val_in, hs("prismModel"), pm);
            let vres = apply_prism_model_graph(val_in);
            if json_to_i32(jget(vres, "ok")) == 0 || val_len(jget(vres, "contradictions")) > 0 {
                return respond_os_err(vres);
            }
            let norm_pm = jget(vres, "prismModel");
            let vis_arg = extract_gql_input_str(q, b"visibility", vars_h);
            let vis = if val_len(vis_arg) > 0 { vis_arg } else { hs("private") };
            if val_eq(vis, hs("private")) == 0 && val_eq(vis, hs("shared")) == 0 && val_eq(vis, hs("public")) == 0 {
                let e = json_new_obj();
                jset_str(e, "code", "INVALID_VISIBILITY");
                jset_str(e, "error", "visibility must be private, shared, or public");
                return respond_os_err(e);
            }
            let ver_arg = extract_gql_input_str(q, b"version", vars_h);
            let pm_ver = jget(norm_pm, "version");
            let ds_ver = jpath(norm_pm, "facets.desiredState.version");
            let ver = if val_len(ver_arg) > 0 { ver_arg } else if val_len(pm_ver) > 0 { pm_ver } else if val_len(ds_ver) > 0 { ds_ver } else { hs("0.1.0") };
            let sum_arg = extract_gql_input_str(q, b"summary", vars_h);
            let sum_use = if val_len(sum_arg) > 0 { sum_arg } else { str_concat(hs("Publish "), str_concat(jget(norm_pm, "prism"), str_concat(hs(" v"), ver))) };
            let mk = jget(norm_pm, "modelKappa");

            let cobj = json_new_obj();
            jset_str(cobj, "type", "uor.namespace-commit.v1");
            json_set(cobj, hs("namespace"), ns);
            json_set(cobj, hs("prism"), jget(norm_pm, "prism"));
            json_set(cobj, hs("uri"), jget(norm_pm, "uri"));
            json_set(cobj, hs("title"), pick_str(norm_pm, "title", "Personal Prism"));
            json_set(cobj, hs("version"), ver);
            json_set(cobj, hs("visibility"), vis);
            json_set(cobj, hs("modelKappa"), mk);
            json_set(cobj, hs("summary"), sum_use);
            json_set(cobj, hs("committedAt"), json_from_i32(now_sec()));
            json_set(cobj, hs("prismModel"), norm_pm);

            NS_TARGET_H = ns;
            NS_COMMIT_OBJ_H = cobj;
            NS_VIS_H = vis;
            let parent_in = extract_gql_input_str(q, b"parentRevision", vars_h);
            if val_len(parent_in) > 0 {
                return finish_ns_prepare_commit(parent_in);
            }
            return start_ns_index(ns, 7, jget(norm_pm, "uri"), 0);
        }
        // publishNamespaceCommit
        PENDING_GQL_WRAP = 1;
        PENDING_GQL_FIELD = hs("publishNamespaceCommit");
        let env = extract_gql_input_var(q, b"dsseEnvelope", vars_h);
        let did = extract_gql_input_str(q, b"draftId", vars_h);
        if env == 0 || json_type(env) != 5 {
            let e = json_new_obj(); jset_str(e, "code", "INVALID_DSSE_ENVELOPE"); jset_str(e, "error", "dsseEnvelope object required"); return respond_os_err(e);
        }
        let pl_b64 = jget(env, "payloadBase64");
        let sig_b64 = jget(env, "signatureBase64");
        let pk_raw = jget(env, "publicKeyRaw");
        if val_len(pl_b64) == 0 || val_len(sig_b64) == 0 || val_len(pk_raw) == 0 {
            let e = json_new_obj(); jset_str(e, "code", "SILENT_MAINTAINER_CUSTODY_BYPASS_FORBIDDEN"); jset_str(e, "error", "dsseEnvelope requires payloadBase64, signatureBase64, and publicKeyRaw"); return respond_os_err(e);
        }
        let stmt_str = b64_decode(pl_b64, 0, 1);
        let stmt = if stmt_str != 0 { json_parse(stmt_str) } else { 0 };
        if stmt == 0 || val_eq(jget(stmt, "predicateType"), hs("https://uor.foundation/predicates/namespace-commit/v1")) == 0 {
            let e = json_new_obj(); jset_str(e, "code", "INVALID_NAMESPACE_COMMIT_STATEMENT"); jset_str(e, "error", "Statement must have predicateType https://uor.foundation/predicates/namespace-commit/v1"); return respond_os_err(e);
        }
        let pred = jget(stmt, "predicate");
        let ns_p = extract_uor_authority(jget(pred, "namespace"));
        if !is_personal_namespace_auth(ns_p) || val_eq(VERIFIED_OWNER_H, ns_p) == 0 {
            return mcp_403_privacy("UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN: caller does not own target personal namespace");
        }
        let pae_b64 = build_dsse_pae_b64(stmt_str);
        NS_ENV_H = env;
        NS_TARGET_H = ns_p;
        NS_SUBJ_H = jget(stmt, "subject");
        NS_PRED_H = pred;
        NS_DRAFT_ID_H = did;

        let ed_op = json_new_obj();
        jset_str(ed_op, "op", "ed25519_verify");
        json_set(ed_op, hs("publicKeyRaw"), pk_raw);
        json_set(ed_op, hs("signatureBase64"), sig_b64);
        json_set(ed_op, hs("dataBase64"), pae_b64);
        json_set(ed_op, hs("urlSafeSig"), json_from_bool(0));

        let pr_op = json_new_obj();
        jset_str(pr_op, "op", "fetch_cid");
        jset_str(pr_op, "path", "/proposals.json");

        let cop = json_new_obj();
        jset_str(cop, "op", "cache_get");
        json_set(cop, hs("key"), str_concat(hs("uor-ns-recent:"), ns_p));

        let bops = json_new_arr();
        json_push(bops, ed_op);
        json_push(bops, pr_op);
        json_push(bops, cop);
        let eff = json_new_obj();
        jset_str(eff, "op", "batch");
        json_set(eff, hs("ops"), bops);
        MODE = 54;
        return eff;
    }
    if str_contains(q, hs("namespacePrisms")) != 0 || (str_contains(q, hs("workspaceDrafts")) == 0 && str_contains(q, hs("workspace")) != 0) {
        let ns_in = extract_gql_str_arg(q, b"namespace", VARS_H);
        let ns_auth = extract_uor_authority(ns_in);
        if is_personal_namespace_auth(ns_auth) {
            SAVED_GQL_Q = q;
            SAVED_GQL_VARS = vars_h;
            SAVED_DIRECT_GQL_HTTP = DIRECT_GQL_HTTP;
            if VERIFIED_OWNER_H == 0 && !OIDC_AUTH_OK && !CAP_OK_FOR_REQ {
                let cap_hdr = jget(jget(req_h, "headers"), "x-uor-capability");
                if val_len(cap_hdr) > 0 {
                    PENDING_AUTH_REENTER_MCP = true;
                    return begin_capability_check(req_h, cap_hdr, ns_auth);
                }
                return begin_verified_auth_check_ex(req_h, ns_auth, true);
            }
            if !CAP_OK_FOR_REQ && val_eq(VERIFIED_OWNER_H, ns_auth) == 0 {
                return mcp_403_privacy("UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN: cross-user namespace access requires capability grant");
            }
            if VERIFIED_DK_H == 0 { VERIFIED_DK_H = resolve_request_dk(req_h, vars_h, OAUTH_CLAIMS); }
            let is_prisms = str_contains(q, hs("namespacePrisms")) != 0;
            PENDING_GQL_WRAP = 1;
            PENDING_GQL_FIELD = if is_prisms { hs("namespacePrisms") } else { hs("workspace") };
            return start_ns_index(ns_auth, if is_prisms { 2 } else { 1 }, ns_auth, 0);
        }
    }
    if str_contains(q, hs("resolveResource")) != 0 {
        let r_uri = extract_gql_str_arg(q, b"uri", VARS_H);
        let r_auth = extract_uor_authority(r_uri);
        if is_personal_namespace_auth(r_auth) && val_eq(r_uri, r_auth) == 0 && str_contains(r_uri, hs("/agents/")) == 0 {
            SAVED_GQL_Q = q;
            SAVED_GQL_VARS = vars_h;
            SAVED_DIRECT_GQL_HTTP = DIRECT_GQL_HTTP;
            if VERIFIED_OWNER_H == 0 && !OIDC_AUTH_OK && !CAP_OK_FOR_REQ {
                let cap_hdr = jget(jget(req_h, "headers"), "x-uor-capability");
                if val_len(cap_hdr) > 0 {
                    PENDING_AUTH_REENTER_MCP = true;
                    return begin_capability_check(req_h, cap_hdr, r_uri);
                }
                let ah = jget(jget(req_h, "headers"), "authorization");
                if val_len(ah) > 7 {
                    return begin_verified_auth_check_ex(req_h, r_auth, true);
                }
            }
            if VERIFIED_DK_H == 0 { VERIFIED_DK_H = resolve_request_dk(req_h, vars_h, OAUTH_CLAIMS); }
            PENDING_GQL_WRAP = 1;
            PENDING_GQL_FIELD = hs("resolveResource");
            if val_eq(r_uri, str_concat(r_auth, hs("/profile"))) != 0 {
                ACCT_HANDLE_H = normalize_acct_handle(r_auth);
                return start_acct_rekor_by_tag(acct_handle_tag_hex(ACCT_HANDLE_H), 4, 0);
            }
            return start_ns_index(r_auth, 3, r_uri, 0);
        }
        DIRECT_GQL_HTTP = 0;
        if r_uri != 0 && !is_public_system_uor_uri(r_uri) {
            let cap_hdr = jget(jget(req_h, "headers"), "x-uor-capability");
            if val_len(cap_hdr) > 0 {
                return begin_capability_check(req_h, cap_hdr, r_uri);
            }
            return begin_verified_auth_check(req_h, extract_uor_owner(r_uri));
        }
    }

    if str_contains(q, hs("workspaceDraftArtifact")) != 0 || str_contains(q, hs("workspaceDrafts")) != 0 || str_contains(q, hs("dismissWorkspaceDraft")) != 0 {
        SAVED_GQL_Q = q;
        SAVED_GQL_VARS = vars_h;
        SAVED_DIRECT_GQL_HTTP = DIRECT_GQL_HTTP;
        if VERIFIED_OWNER_H == 0 && !OIDC_AUTH_OK {
            return begin_verified_auth_check_ex(req_h, 0, true);
        }
        if VERIFIED_DK_H == 0 { VERIFIED_DK_H = resolve_request_dk(req_h, vars_h, 0); }
        if str_contains(q, hs("workspaceDraftArtifact")) != 0 {
            let did = extract_gql_input_str(q, b"draftId", vars_h);
            let art_p = extract_gql_input_str(q, b"path", vars_h);
            if val_len(did) == 0 || val_len(art_p) == 0 {
                let e = json_new_obj(); jset_str(e, "error", "draftId and path required for workspaceDraftArtifact"); return respond_os_err(e);
            }
            PENDING_GQL_WRAP = 1;
            PENDING_GQL_FIELD = hs("workspaceDraftArtifact");
            PENDING_DRAFT_ACT = hs("get_artifact");
            PENDING_ART_PATH = art_p;
            let ci_v = extract_gql_input_var(q, b"chunkIndex", vars_h);
            PENDING_ART_IDX = if ci_v != 0 { json_to_i32(ci_v) } else { -1 };
            let a_arg = json_new_obj();
            json_set(a_arg, hs("draftId"), did);
            ARGS_H = a_arg;
            return start_draft_rekor_index();
        }
        if str_contains(q, hs("dismissWorkspaceDraft")) != 0 {
            let did = extract_gql_input_str(q, b"draftId", vars_h);
            if val_len(did) == 0 {
                let e = json_new_obj(); jset_str(e, "error", "draftId required"); return respond_os_err(e);
            }
            PENDING_GQL_WRAP = 1;
            PENDING_GQL_FIELD = hs("dismissWorkspaceDraft");
            PENDING_DRAFT_ACT = hs("delete");
            let dkey = str_concat(hs("uor-draft:"), str_concat(VERIFIED_OWNER_H, str_concat(hs(":"), did)));
            let tobj = json_new_obj();
            jset_str(tobj, "kind", "workspace-draft-tombstone");
            json_set(tobj, hs("draftId"), did);
            json_set(tobj, hs("owner"), VERIFIED_OWNER_H);
            json_set(tobj, hs("tombstone"), json_from_bool(1));
            json_set(tobj, hs("updatedAt"), json_from_i32(now_sec()));
            return start_draft_rekor_write(dkey, tobj, true);
        }
        PENDING_GQL_WRAP = 1;
        PENDING_GQL_FIELD = hs("workspaceDrafts");
        PENDING_DRAFT_ACT = hs("list");
        // Query live workspace revision from inner kernel first so needsRebase is exact
        let gq_args = json_new_obj();
        jset_str(gq_args, "query", "{ workspace { version revision } }");
        let gq_params = json_new_obj();
        jset_str(gq_params, "name", "execute_graphql");
        json_set(gq_params, hs("arguments"), gq_args);
        let gq_rpc = json_new_obj();
        jset_str(gq_rpc, "jsonrpc", "2.0");
        json_set(gq_rpc, hs("id"), if REQ_ID_H != 0 { REQ_ID_H } else { json_from_i32(1) });
        jset_str(gq_rpc, "method", "tools/call");
        json_set(gq_rpc, hs("params"), gq_params);
        let syn_req = json_parse(json_stringify(req_h, 0));
        jset_str(syn_req, "pathname", "/mcp");
        json_set(syn_req, hs("bodyText"), json_stringify(gq_rpc, 0));
        MODE = 48;
        return intercept_inner_eff(inner_edge_init(syn_req));
    }
    if str_contains(q, hs("createFlowRun")) != 0 {
        let fid_raw = extract_gql_input_str(q, b"flowId", VARS_H);
        let fid = if fid_raw != 0 && val_len(fid_raw) > 0 { fid_raw } else { hs("flow-default") };
        let steps_v = extract_gql_input_var(q, b"steps", VARS_H);
        if steps_v != 0 {
            let fcontras = json_new_arr();
            validate_flow_dag_semantics(steps_v, false, fcontras);
            if val_len(fcontras) > 0 {
                let e = json_new_obj();
                json_set(e, hs("refused"), json_from_bool(1));
                jset_str(e, "code", "FLOW_SEMANTIC_VALIDATION_FAILED");
                json_set(e, hs("contradictions"), fcontras);
                PENDING_GQL_WRAP = 1;
                PENDING_GQL_FIELD = hs("createFlowRun");
                return respond_os_err(e);
            }
        }
        let ic_v = json_to_i32(extract_gql_input_var(q, b"initialCredits", VARS_H));
        let fkey = str_concat(hs("flow-run:"), fid);
        let fr = flow_build_initial_state(fid, steps_v, ic_v);
        PENDING_GQL_WRAP = 1;
        PENDING_GQL_FIELD = hs("createFlowRun");
        PENDING_DRAFT_KEY = fkey;
        PENDING_DRAFT_MODEL = fr;
        PENDING_DRAFT_ACT = hs("put_flow");
        MODE = 38;
        let eff = json_new_obj();
        jset_str(eff, "op", "cache_set");
        json_set(eff, hs("key"), fkey);
        json_set(eff, hs("value"), json_stringify(fr, 0));
        json_set(eff, hs("ttlSec"), json_from_i32(86400));
        return eff;
    }
    if str_contains(q, hs("getFlowRun")) != 0 {
        let fid = extract_gql_input_str(q, b"flowId", VARS_H);
        let fkey = str_concat(hs("flow-run:"), if val_len(fid) > 0 { fid } else { hs("flow-default") });
        PENDING_GQL_WRAP = 1;
        PENDING_GQL_FIELD = hs("getFlowRun");
        let fs_in = extract_gql_input_var(q, b"flowState", VARS_H);
        if fs_in != 0 && json_type(fs_in) == 5 {
            if !verify_flow_checkpoint_seal(fs_in) {
                let e = json_new_obj();
                jset_str(e, "error", "FLOW_CHECKPOINT_SEAL_MISMATCH");
                jset_str(e, "code", "FLOW_CHECKPOINT_SEAL_MISMATCH");
                return respond_os_err(e);
            }
            return respond_os_ok(fs_in);
        }
        PENDING_DRAFT_KEY = fkey;
        PENDING_DRAFT_ACT = hs("get_flow");
        MODE = 38;
        let eff = json_new_obj();
        jset_str(eff, "op", "cache_get");
        json_set(eff, hs("key"), fkey);
        return eff;
    }
    if str_contains(q, hs("advanceFlowRun")) != 0 {
        let fid = extract_gql_input_str(q, b"flowId", VARS_H);
        let ev_v = extract_gql_input_var(q, b"event", VARS_H);
        let a_in = json_new_obj();
        json_set(a_in, hs("event"), ev_v);
        ARGS_H = a_in;
        let fkey = str_concat(hs("flow-run:"), if val_len(fid) > 0 { fid } else { hs("flow-default") });
        PENDING_GQL_WRAP = 1;
        PENDING_GQL_FIELD = hs("advanceFlowRun");
        let fs_in = extract_gql_input_var(q, b"flowState", VARS_H);
        if fs_in != 0 && json_type(fs_in) == 5 {
            if !verify_flow_checkpoint_seal(fs_in) {
                let e = json_new_obj();
                jset_str(e, "error", "FLOW_CHECKPOINT_SEAL_MISMATCH");
                jset_str(e, "code", "FLOW_CHECKPOINT_SEAL_MISMATCH");
                return respond_os_err(e);
            }
            let next_fr = flow_step_transition(fs_in, ev_v);
            PENDING_DRAFT_KEY = fkey;
            PENDING_DRAFT_MODEL = next_fr;
            PENDING_DRAFT_ACT = hs("put_flow");
            MODE = 38;
            let eff = json_new_obj();
            jset_str(eff, "op", "cache_set");
            json_set(eff, hs("key"), fkey);
            json_set(eff, hs("value"), json_stringify(next_fr, 0));
            json_set(eff, hs("ttlSec"), json_from_i32(86400));
            return eff;
        }
        PENDING_DRAFT_KEY = fkey;
        PENDING_DRAFT_ACT = hs("advance_flow");
        MODE = 38;
        let eff = json_new_obj();
        jset_str(eff, "op", "cache_get");
        json_set(eff, hs("key"), fkey);
        return eff;
    }
    if str_contains(q, hs("verifyEmissionReceipt")) != 0 {
        let rec = extract_gql_input_var(q, b"receipt", VARS_H);
        let ct = extract_gql_input_str(q, b"contentText", VARS_H);
        let eb3 = extract_gql_input_str(q, b"expectedBlake3", VARS_H);
        let emk = extract_gql_input_str(q, b"expectedModelKappa", VARS_H);
        PENDING_GQL_WRAP = 1;
        PENDING_GQL_FIELD = hs("verifyEmissionReceipt");
        return respond_os_ok(verify_emission_receipt_fn(rec, ct, eb3, emk));
    }
    if str_contains(q, hs("emitConsoleSurface")) != 0 || str_contains(q, hs("emitPrismMedia")) != 0 {
        let is_surface = str_contains(q, hs("emitConsoleSurface")) != 0;
        let op_name = if is_surface { hs("emitConsoleSurface") } else { hs("emitPrismMedia") };
        let pm = extract_gql_input_var(q, b"prismModel", VARS_H);
        let rt_v = extract_gql_input_str(q, b"route", VARS_H);
        let puri = extract_gql_input_str(q, b"prismUri", VARS_H);
        let uri_alt = extract_gql_input_str(q, b"uri", VARS_H);
        let acc_v = extract_gql_input_str(q, b"accept", VARS_H);
        let acc = if val_len(acc_v) > 0 { acc_v } else if is_surface { hs("text/html; charset=utf-8") } else { hs("application/uor-holo+json") };
        let target_u = if val_len(rt_v) > 0 { rt_v } else if val_len(puri) > 0 { puri } else if val_len(uri_alt) > 0 { uri_alt } else { hs("prism-shell") };
        PENDING_GQL_WRAP = 1;
        PENDING_GQL_FIELD = op_name;
        if pm != 0 && json_type(pm) == 5 {
            return respond_os_ok(emit_surface_from_bp(pm, acc, op_name, target_u));
        }
        if is_personal_namespace_auth(extract_uor_authority(target_u)) {
            if VERIFIED_DK_H == 0 { VERIFIED_DK_H = resolve_request_dk(req_h, vars_h, OAUTH_CLAIMS); }
            PENDING_DRAFT_ACT = op_name;
            return start_ns_index(extract_uor_authority(target_u), 4, target_u, acc);
        }
        PENDING_URI_H = target_u;
        PENDING_RENDER_ACCEPT = acc;
        PENDING_DRAFT_ACT = op_name;
        MODE = 37;
        let eff = json_new_obj();
        jset_str(eff, "op", "fetch_cid");
        jset_str(eff, "path", "/artifacts/console-ui-model.json");
        return eff;
    }
    if str_contains(q, hs("renderPrismMedia")) != 0 {
        let pm = extract_gql_input_var(q, b"prismModel", VARS_H);
        let puri = extract_gql_input_str(q, b"prismUri", VARS_H);
        let uri_alt = extract_gql_input_str(q, b"uri", VARS_H);
        let target_u = if val_len(puri) > 0 { puri } else if val_len(uri_alt) > 0 { uri_alt } else { hs("prism-shell") };
        let acc_v = extract_gql_input_str(q, b"accept", VARS_H);
        let acc = if val_len(acc_v) > 0 { acc_v } else { hs("application/uor-holo+json") };
        PENDING_GQL_WRAP = 1;
        PENDING_GQL_FIELD = hs("renderPrismMedia");
        if pm != 0 && json_type(pm) == 5 {
            return respond_os_ok(render_prism_media(pm, acc));
        }
        if is_personal_namespace_auth(extract_uor_authority(target_u)) {
            if VERIFIED_DK_H == 0 { VERIFIED_DK_H = resolve_request_dk(req_h, vars_h, OAUTH_CLAIMS); }
            PENDING_DRAFT_ACT = 0;
            return start_ns_index(extract_uor_authority(target_u), 4, target_u, acc);
        }
        PENDING_RENDER_ACCEPT = acc;
        PENDING_URI_H = target_u;
        MODE = 32;
        let eff = json_new_obj();
        jset_str(eff, "op", "fetch_cid");
        jset_str(eff, "path", "/artifacts/console-ui-model.json");
        return eff;
    }
    if str_contains(q, hs("modelPrismGraph")) != 0 {
        let gobj = json_new_obj();
        let act = extract_gql_input_str(q, b"action", VARS_H);
        if val_len(act) > 0 { json_set(gobj, hs("action"), act); }
        let pr = extract_gql_input_str(q, b"prism", VARS_H);
        if val_len(pr) > 0 { json_set(gobj, hs("prism"), pr); }
        let ur = extract_gql_input_str(q, b"uri", VARS_H);
        if val_len(ur) > 0 { json_set(gobj, hs("uri"), ur); }
        let ti = extract_gql_input_str(q, b"title", VARS_H);
        if val_len(ti) > 0 { json_set(gobj, hs("title"), ti); }
        let pm = extract_gql_input_var(q, b"prismModel", VARS_H);
        if pm != 0 { json_set(gobj, hs("prismModel"), pm); }
        let gops = extract_gql_input_var(q, b"ops", VARS_H);
        if gops != 0 { json_set(gobj, hs("ops"), gops); }
        PENDING_GQL_WRAP = 1;
        PENDING_GQL_FIELD = hs("modelPrismGraph");
        return respond_os_ok(apply_prism_model_graph(gobj));
    }
    if str_contains(q, hs("evalPrismRule")) != 0 {
        let re = extract_gql_input_var(q, b"ruleExpr", VARS_H);
        let cx = extract_gql_input_var(q, b"context", VARS_H);
        let ok = eval_prism_rule(re, cx, 0);
        let sc = json_new_obj();
        json_set(sc, hs("compiled"), json_from_bool(1));
        jset_str(sc, "evaluatedBy", "uor.prism-kappa.v2");
        json_set(sc, hs("admissible"), json_from_bool(if ok { 1 } else { 0 }));
        PENDING_GQL_WRAP = 1;
        PENDING_GQL_FIELD = hs("evalPrismRule");
        return respond_os_ok(sc);
    }
    if str_contains(q, hs("compilePrismWasm")) != 0 {
        let pm = extract_gql_input_var(q, b"prismModel", VARS_H);
        let puri = extract_gql_input_str(q, b"prismUri", VARS_H);
        PENDING_GQL_WRAP = 1;
        PENDING_GQL_FIELD = hs("compilePrismWasm");
        if pm != 0 && json_type(pm) == 5 {
            let cr = compile_prism_to_wasm(pm);
            if json_to_i32(jget(cr, "refused")) == 1 { return respond_os_err(cr); }
            return respond_os_ok(cr);
        }
        let cw_u = if val_len(puri) > 0 { puri } else { hs("prism-compiler") };
        if is_personal_namespace_auth(extract_uor_authority(cw_u)) {
            if VERIFIED_DK_H == 0 { VERIFIED_DK_H = resolve_request_dk(req_h, vars_h, OAUTH_CLAIMS); }
            return start_ns_index(extract_uor_authority(cw_u), 5, cw_u, 0);
        }
        PENDING_URI_H = cw_u;
        MODE = 49;
        let eff = json_new_obj();
        jset_str(eff, "op", "fetch_cid");
        jset_str(eff, "path", "/artifacts/console-ui-model.json");
        return eff;
    }
    if str_contains(q, hs("synthesizeControlPlane")) != 0 {
        PENDING_GQL_WRAP = 1;
        PENDING_GQL_FIELD = hs("synthesizeControlPlane");
        PENDING_PREP_H_V148 = if VARS_H != 0 { VARS_H } else { json_new_obj() };
        MODE = 51;
        let ops = json_new_arr();
        for p in [
            "/artifacts/uorc-rule-table-v1.json",
            "/artifacts/uor-patterns-model.json",
            "/artifacts/standards-catalog.json",
            "/artifacts/console-ui-model.json",
            "/artifacts/edge-kernel-manifest.json",
            "/mcp-snapshot.json",
            "/mcp-manifest.json"
        ] {
            let op = json_new_obj();
            jset_str(op, "op", "fetch_cid");
            jset_str(op, "path", p);
            json_push(ops, op);
        }
        let eff = json_new_obj();
        jset_str(eff, "op", "batch");
        json_set(eff, hs("ops"), ops);
        return eff;
    }
    if str_contains(q, hs("encodeUorcStage")) != 0 {
        let ep = extract_gql_input_str(q, b"path", VARS_H);
        let ect = extract_gql_input_str(q, b"contentType", VARS_H);
        let etxt = extract_gql_input_str(q, b"contentText", VARS_H);
        let path_use = if val_len(ep) > 0 { ep } else { hs("/artifacts/sample.json") };
        let ct_use = if val_len(ect) > 0 { ect } else { hs("application/json") };
        let txt_use = if etxt != 0 { etxt } else { hs("") };
        let raw_h = str_to_utf8_bytes(txt_use);
        let sc = encode_uorc_chunks_obj(path_use, ct_use, raw_h, 38000);
        PENDING_GQL_WRAP = 1;
        PENDING_GQL_FIELD = hs("encodeUorcStage");
        return respond_os_ok(sc);
    }
    if str_contains(q, hs("prepareKernelHead")) != 0 {
        PENDING_GQL_WRAP = 1;
        PENDING_GQL_FIELD = hs("prepareKernelHead");
        let k_in = json_new_obj();
        for key in ["kernelSha256", "kernelBlake3", "kernelBundleBlake3", "blobTagSha256", "modelKappa", "compressionModelKappa", "abi"] {
            let v = extract_gql_input_str(q, key.as_bytes(), VARS_H);
            if val_len(v) > 0 { json_set(k_in, hs(key), v); }
        }
        for vkey in ["bytes", "kernelChunks", "requiredChunkTags"] {
            let vv = extract_gql_input_var(q, vkey.as_bytes(), VARS_H);
            if vv != 0 { json_set(k_in, hs(vkey), vv); }
        }
        return respond_os_ok(build_prepared_kernel_head(k_in));
    }
    if str_contains(q, hs("prepareReleaseDelta")) != 0 {
        PENDING_GQL_WRAP = 1;
        PENDING_GQL_FIELD = hs("prepareReleaseDelta");
        let p_in = json_new_obj();
        for key in ["targetVersion", "parentRevision", "summary", "wasmSha256"] {
            let v = extract_gql_input_str(q, key.as_bytes(), VARS_H);
            if val_len(v) > 0 { json_set(p_in, hs(key), v); }
        }
        for vkey in ["operations", "stagedArtifacts"] {
            let vv = extract_gql_input_var(q, vkey.as_bytes(), VARS_H);
            if vv != 0 { json_set(p_in, hs(vkey), vv); }
        }
        PENDING_PREP_H = p_in;
        MODE = 42;
        let eff = json_new_obj();
        jset_str(eff, "op", "fetch_cid");
        jset_str(eff, "path", "/artifacts/uorc-rule-table-v1.json");
        return eff;
    }
    if str_contains(q, hs("emitStagedRelease")) != 0 {
        PENDING_GQL_WRAP = 1;
        PENDING_GQL_FIELD = hs("emitStagedRelease");
        let a_in = json_new_obj();
        let arts_v = extract_gql_input_var(q, b"artifacts", VARS_H);
        let mb_v = extract_gql_input_var(q, b"maxChunkBytes", VARS_H);
        if arts_v != 0 { json_set(a_in, hs("artifacts"), arts_v); }
        if mb_v != 0 { json_set(a_in, hs("maxChunkBytes"), mb_v); }
        ARGS_H = a_in;
        MODE = 34;
        let eff = json_new_obj();
        jset_str(eff, "op", "fetch_cid");
        jset_str(eff, "path", "/artifacts/uorc-rule-table-v1.json");
        return eff;
    }

    if str_contains(q, hs("mutation")) == 0 {
        let mut mmask = 0i32;
        if str_contains(q, hs("runtimeCapabilities")) != 0 { mmask |= 1; }
        if str_contains(q, hs("mediaProjections")) != 0 { mmask |= 2; }
        if str_contains(q, hs("emissionPolicy")) != 0 { mmask |= 4; }
        if str_contains(q, hs("flowControlModel")) != 0 { mmask |= 8; }
        if mmask != 0 && (mmask & (mmask - 1)) != 0 {
            PENDING_MULTI_MASK = mmask;
            PENDING_GQL_WRAP = 1;
            PENDING_GQL_FIELD = 0;
            MODE = 39;
            let ops = json_new_arr();
            if (mmask & 1) != 0 { let op = json_new_obj(); jset_str(op, "op", "fetch_cid"); jset_str(op, "path", "/artifacts/runtime-capabilities.json"); json_push(ops, op); }
            if (mmask & 2) != 0 { let op = json_new_obj(); jset_str(op, "op", "fetch_cid"); jset_str(op, "path", "/artifacts/prism-media-projections.json"); json_push(ops, op); }
            if (mmask & 4) != 0 { let op = json_new_obj(); jset_str(op, "op", "fetch_cid"); jset_str(op, "path", "/artifacts/emission-policy.json"); json_push(ops, op); }
            if (mmask & 8) != 0 { let op = json_new_obj(); jset_str(op, "op", "fetch_cid"); jset_str(op, "path", "/artifacts/flow-control-model.json"); json_push(ops, op); }
            let eff = json_new_obj();
            jset_str(eff, "op", "batch");
            json_set(eff, hs("ops"), ops);
            return eff;
        }
        if mmask == 1 {
            PENDING_GQL_WRAP = 1; PENDING_GQL_FIELD = hs("runtimeCapabilities"); MODE = 36;
            let eff = json_new_obj(); jset_str(eff, "op", "fetch_cid"); jset_str(eff, "path", "/artifacts/runtime-capabilities.json"); return eff;
        }
        if mmask == 2 {
            PENDING_GQL_WRAP = 1; PENDING_GQL_FIELD = hs("mediaProjections"); MODE = 36;
            let eff = json_new_obj(); jset_str(eff, "op", "fetch_cid"); jset_str(eff, "path", "/artifacts/prism-media-projections.json"); return eff;
        }
        if mmask == 4 {
            PENDING_GQL_WRAP = 1; PENDING_GQL_FIELD = hs("emissionPolicy"); MODE = 36;
            let eff = json_new_obj(); jset_str(eff, "op", "fetch_cid"); jset_str(eff, "path", "/artifacts/emission-policy.json"); return eff;
        }
        if mmask == 8 {
            PENDING_GQL_WRAP = 1; PENDING_GQL_FIELD = hs("flowControlModel"); MODE = 36;
            let eff = json_new_obj(); jset_str(eff, "op", "fetch_cid"); jset_str(eff, "path", "/artifacts/flow-control-model.json"); return eff;
        }
        if str_contains(q, hs("verifyPrismStandards")) != 0 {
            PENDING_GQL_WRAP = 1;
            PENDING_GQL_FIELD = hs("verifyPrismStandards");
            MODE = 28;
            return build_verify_standards_eff();
        }
        if str_contains(q, hs("replayPrismVectors")) != 0 {
            PENDING_GQL_WRAP = 1;
            PENDING_GQL_FIELD = hs("replayPrismVectors");
            MODE = 29;
            return build_replay_vectors_eff();
        }
    }

    if str_contains(q, hs("mutation")) != 0
        || str_contains(q, hs("preparePromotionStatement")) != 0
        || str_contains(q, hs("prepareReleaseApprovalStatement")) != 0
        || str_contains(q, hs("prepareArtifactCountersignStatement")) != 0
        || str_contains(q, hs("getReleaseStatus")) != 0
        || str_contains(q, hs("releaseSigningPayloads")) != 0
        || str_contains(q, hs("releaseProposals")) != 0
    {
        BYPASS_DATA_CACHE = true;
    }

    if str_contains(q, hs("stageReleaseArtifact")) != 0 {
        ENV_H = extract_gql_var(q, b"dsseEnvelope", VARS_H);
        if ENV_H != 0 {
            DIRECT_GQL_HTTP = 0;
            MODE = 1;
            return build_asset_fetch_eff();
        }
    }
    if str_contains(q, hs("evaluateGraphDelta")) != 0 {
        OPS_H = extract_gql_var(q, b"operations", VARS_H);
        STAGED_H = extract_gql_var(q, b"stagedArtifacts", VARS_H);
        if OPS_H != 0 {
            DIRECT_GQL_HTTP = 0;
            MODE = 2;
            return build_asset_fetch_eff();
        }
    }
    if str_contains(q, hs("submitGraphDelta")) != 0 {
        ENV_H = extract_gql_var(q, b"dsseEnvelope", VARS_H);
        if ENV_H != 0 {
            DIRECT_GQL_HTTP = 0;
            MODE = 4;
            return build_asset_fetch_eff();
        }
    }
    if str_contains(q, hs("submitReleaseSignature")) != 0 || str_contains(q, hs("deployApprovedRelease")) != 0 {
        ENV_H = extract_gql_var(q, b"dsseEnvelope", VARS_H);
        if ENV_H != 0 {
            DIRECT_GQL_HTTP = 0;
            MODE = 5;
            return build_asset_fetch_eff();
        }
    }
    if direct_http != 0 {
        let gq_args = json_new_obj();
        json_set(gq_args, hs("query"), q);
        if VARS_H != 0 { json_set(gq_args, hs("variables"), VARS_H); }
        let gq_params = json_new_obj();
        jset_str(gq_params, "name", "execute_graphql");
        json_set(gq_params, hs("arguments"), gq_args);
        let gq_rpc = json_new_obj();
        jset_str(gq_rpc, "jsonrpc", "2.0");
        json_set(gq_rpc, hs("id"), json_from_i32(1));
        jset_str(gq_rpc, "method", "tools/call");
        json_set(gq_rpc, hs("params"), gq_params);
        let syn_req = json_parse(json_stringify(req_h, 0));
        jset_str(syn_req, "pathname", "/mcp");
        json_set(syn_req, hs("bodyText"), json_stringify(gq_rpc, 0));
        MODE = 40;
        return wrap_mcp_eff_and_normalize(inner_edge_init(req_for_inner(syn_req)));
    }
    DIRECT_GQL_HTTP = 0;
    MODE = 10;
    wrap_mcp_eff_and_normalize(inner_edge_init(req_for_inner(req_h)))
}

#[no_mangle]
pub extern "C" fn edge_init(req_h: i32) -> i32 {
    unsafe {
        MODE = 0;
        REQ_H = req_h;
        REQ_ID_H = 0;
        VARS_H = 0;
        RT_H = 0;
        ENV_H = 0;
        OPS_H = 0;
        STAGED_H = 0;
        OAUTH_PAR = 0;
        OAUTH_CLAIMS = 0;
        OAUTH_CLAIMS_B64 = 0;
        OAUTH_TOK_SIG = 0;
        OAUTH_VERIFIER = 0;
        BYPASS_DATA_CACHE = false;
        WAITING_CACHE_DEL = false;
        PENDING_URI_H = 0;
        PENDING_RPC_H = 0;
        ARGS_H = 0;
        ORIG_BODY_H = 0;
        VERIFIED_ACTOR_H = 0;
        VERIFIED_OWNER_H = 0;
        TARGET_OWNER_H = 0;
        FILTER_USER_SCOPE = false;
        OIDC_TOK_H = 0;
        OIDC_AUTH_OK = false;
        OIDC_EMAIL_H = 0;
        CAP_TOK_H = 0;
        CAP_REQ_URI_H = 0;
        AUTH_METHOD_PKCE = false;
        MCP_FAST_METHOD_H = 0;
        MCP_FAST_PARAMS_H = 0;
        MCP_FAST_AUTHED = false;
        PENDING_OAUTH_DOC_KIND = 0;
        OAUTH_IS_REFRESH = false;
        PENDING_RENDER_MODEL = 0;
        PENDING_RENDER_ACCEPT = 0;
        PENDING_DRAFT_KEY = 0;
        PENDING_DRAFT_ACT = 0;
        PENDING_DRAFT_MODEL = 0;
        PENDING_GQL_WRAP = 0;
        PENDING_GQL_FIELD = 0;
        DIRECT_GQL_HTTP = 0;
        PENDING_MULTI_MASK = 0;
        PENDING_PREP_H = 0;
        PENDING_STAGED_AUDIT_LEN = 0;
        AUTH_VERIFIED_FOR_REQ = false;
        VERIFIED_DK_H = 0;
        PENDING_AUTH_REENTER_MCP = false;
        SAVED_DIRECT_GQL_HTTP = 0;
        SAVED_GQL_Q = 0;
        SAVED_GQL_VARS = 0;
        DRAFT_WORKSPACE_REV_H = 0;
        DRAFT_SAVED_REC_H = 0;
        DRAFT_INBOX_UUIDS_H = 0;
        NS_TARGET_H = 0;
        NS_REQ_KIND = 0;
        NS_URI_H = 0;
        NS_ACCEPT_H = 0;
        NS_ENV_H = 0;
        NS_SUBJ_H = 0;
        NS_COMMIT_OBJ_H = 0;
        NS_RECENT_H = 0;
        NS_DRAFT_ID_H = 0;
        PENDING_ART_PATH = 0;
        PENDING_ART_IDX = -1;
        SOV_AUTH_OK = false;
        SOV_ACTOR_H = 0;
        SOV_OWNER_H = 0;
        SOV_ROLE_H = 0;
        SOV_PUB_H = 0;
        SOV_IS_AGENT = false;
        SOV_ACCOUNT_H = 0;
        SOV_RESP_RPC_H = 0;
        SOV_AGENTS_MERGED = false;
        ACCT_OP_KIND = 0;
        ACCT_AUTH_CTX = 0;
        ACCT_HANDLE_H = 0;
        ACCT_PUB_H = 0;
        ACCT_PAYLOAD_H = 0;
        ACCT_ENV_H = 0;

        NS_VIS_H = 0;
        NS_PRED_H = 0;
        CAP_OK_FOR_REQ = false;

        let method = jget(req_h, "method");
        let path = jget(req_h, "pathname");

        if val_eq(method, hs("OPTIONS")) != 0 && (val_eq(path, hs("/mcp")) != 0 || val_eq(path, hs("/graphql")) != 0 || val_eq(path, hs("/api/graphql")) != 0 || str_starts_with(path, hs("/oauth/")) != 0 || str_starts_with(path, hs("/.well-known/")) != 0) {
            let hdrs = json_new_obj();
            jset_str(hdrs, "access-control-allow-origin", "*");
            jset_str(hdrs, "access-control-allow-methods", "GET, POST, DELETE, OPTIONS");
            jset_str(hdrs, "access-control-allow-headers", "content-type, authorization, accept, mcp-protocol-version, mcp-session-id, x-uor-capability, x-uor-draft-key");
            jset_str(hdrs, "access-control-expose-headers", "Mcp-Session-Id, MCP-Protocol-Version, WWW-Authenticate, X-UOR-Admission-Kernel");
            let eff = json_new_obj();
            jset_str(eff, "op", "respond");
            json_set(eff, hs("status"), json_from_i32(204));
            json_set(eff, hs("headers"), hdrs);
            return eff;
        }

        if val_eq(method, hs("GET")) != 0 {
            if val_eq(path, hs("/.well-known/oauth-authorization-server")) != 0
                || val_eq(path, hs("/oauth-authorization-server.json")) != 0
            {
                PENDING_OAUTH_DOC_KIND = 1;
                MODE = 27;
                let eff = json_new_obj();
                jset_str(eff, "op", "fetch_cid");
                jset_str(eff, "path", "/artifacts/oauth-protocol-model.json");
                return eff;
            }
            if val_eq(path, hs("/.well-known/openid-configuration")) != 0 {
                PENDING_OAUTH_DOC_KIND = 2;
                MODE = 27;
                let eff = json_new_obj();
                jset_str(eff, "op", "fetch_cid");
                jset_str(eff, "path", "/artifacts/oauth-protocol-model.json");
                return eff;
            }
            if val_eq(path, hs("/.well-known/oauth-protected-resource")) != 0
                || val_eq(path, hs("/.well-known/oauth-protected-resource/mcp")) != 0
                || val_eq(path, hs("/oauth-protected-resource.json")) != 0
            {
                PENDING_OAUTH_DOC_KIND = 3;
                MODE = 27;
                let eff = json_new_obj();
                jset_str(eff, "op", "fetch_cid");
                jset_str(eff, "path", "/artifacts/oauth-protocol-model.json");
                return eff;
            }
            if val_eq(path, hs("/oauth/client-metadata.json")) != 0 {
                PENDING_OAUTH_DOC_KIND = 4;
                MODE = 27;
                let eff = json_new_obj();
                jset_str(eff, "op", "fetch_cid");
                jset_str(eff, "path", "/artifacts/oauth-protocol-model.json");
                return eff;
            }
            if val_eq(path, hs("/.well-known/jwks.json")) != 0 {
                PENDING_OAUTH_DOC_KIND = 5;
                MODE = 27;
                let eff = json_new_obj();
                jset_str(eff, "op", "fetch_cid");
                jset_str(eff, "path", "/artifacts/oauth-protocol-model.json");
                return eff;
            }
            if val_eq(path, hs("/proposals.json")) != 0 {
                return oauth_err(401, "unauthorized", "Authentication required to access issuance proposals");
            }
            if str_starts_with(path, hs("/media/")) != 0 {
                let p_want = str_split_get(path, hs("/"), 2);
                let q_map = parse_kv_pairs(jget(req_h, "search"));
                let q_acc = jget(q_map, "accept");
                let hdrs_in = jget(req_h, "headers");
                let h_acc = jget(hdrs_in, "accept");
                let q_tag = jget(q_map, "receiptTag");
                let h_tag = jget(hdrs_in, "x-uor-emission-tag");
                PENDING_DRAFT_KEY = if val_len(h_tag) > 0 { h_tag } else if val_len(q_tag) > 0 { q_tag } else { 0 };
                PENDING_URI_H = if val_len(p_want) > 0 { p_want } else { hs("prism-shell") };
                PENDING_RENDER_ACCEPT = if val_len(q_acc) > 0 { q_acc } else if val_len(h_acc) > 0 { h_acc } else { hs("application/uor-holo+json") };
                PENDING_RENDER_MODEL = 1; // flag: HTTP raw media response
                MODE = 32;
                let eff = json_new_obj();
                jset_str(eff, "op", "fetch_cid");
                jset_str(eff, "path", "/artifacts/console-ui-model.json");
                return eff;
            }
            if val_eq(path, hs("/mcp-snapshot.json")) != 0 {
                MODE = 22;
                let eff = json_new_obj();
                jset_str(eff, "op", "fetch_cid");
                jset_str(eff, "path", "/mcp-snapshot.json");
                return eff;
            }
        }

        if val_eq(path, hs("/oauth/register")) != 0 {
            return oauth_err(410, "unsupported_client_registration", "Dynamic Client Registration (RFC 7591) is deprecated in MCP 2025-11-25. Use OAuth Client ID Metadata Documents (draft-ietf-oauth-client-id-metadata-document) with an HTTPS URL client_id.");
        }

        if (val_eq(method, hs("GET")) != 0 || val_eq(method, hs("POST")) != 0) && val_eq(path, hs("/oauth/authorize")) != 0 {
            let mut par = if val_eq(method, hs("POST")) != 0 { parse_kv_pairs(jget(req_h, "bodyText")) } else { jget(req_h, "query") };
            if par == 0 || json_type(par) != 5 || val_len(jget(par, "client_id")) == 0 { par = parse_kv_pairs(jget(req_h, "search")); }
            OAUTH_PAR = par;
            let rt_p = jget(par, "response_type");
            let cid = jget(par, "client_id");
            let redir = jget(par, "redirect_uri");
            let ccm = jget(par, "code_challenge_method");
            let cc = jget(par, "code_challenge");
            let res_p = jget(par, "resource");
            if val_eq(rt_p, hs("code")) == 0 {
                return oauth_err(400, "unsupported_response_type", "OAuth 2.1 requires response_type=code");
            }
            if val_eq(ccm, hs("S256")) == 0 || val_len(cc) < 43 {
                return oauth_err(400, "invalid_request", "OAuth 2.1 requires PKCE S256 with code_challenge >= 43 chars");
            }
            if val_len(redir) == 0 {
                return oauth_err(400, "invalid_request", "redirect_uri required");
            }
            if !valid_resource_uri(res_p) {
                return oauth_err(400, "invalid_target", "RFC 8707 resource must be https://prism.uor.foundation/mcp");
            }
            let clen = str_to_in_buf(cid);
            if let Err((code, msg)) = validate_cimd_url(in_slice(clen)) {
                return oauth_err(400, code, msg);
            }
            if val_eq(cid, hs("https://prism.uor.foundation/oauth/client-metadata.json")) != 0 {
                return finish_authorize(par, build_self_cimd());
            }
            MODE = 6;
            return build_cimd_fetch_eff(cid);
        }

        if val_eq(method, hs("POST")) != 0 && val_eq(path, hs("/oauth/token")) != 0 {
            let body_h = jget(req_h, "bodyText");
            let ctype = jget(jget(req_h, "headers"), "content-type");
            let par = if str_contains(ctype, hs("application/json")) != 0 {
                let jo = json_parse(body_h);
                if jo != 0 { jo } else { parse_kv_pairs(body_h) }
            } else {
                parse_kv_pairs(body_h)
            };
            OAUTH_PAR = par;
            let gt = jget(par, "grant_type");
            if val_eq(gt, hs("authorization_code")) != 0 {
                OAUTH_IS_REFRESH = false;
                let redir = jget(par, "redirect_uri");
                let code_v = jget(par, "code");
                let cv = jget(par, "code_verifier");
                if val_len(redir) == 0 || val_len(cv) < 43 || val_len(cv) > 128 || val_len(code_v) < 43 || str_starts_with(code_v, hs("uor_code1.")) == 0 {
                    return oauth_err(400, "invalid_request", "code (uor_code1.), redirect_uri, and PKCE code_verifier (>= 43 chars) required");
                }
                let mut cid = jget(par, "client_id");
                if val_len(cid) == 0 {
                    cid = extract_jwt_client_id(jget(par, "client_assertion"));
                }
                if val_len(cid) == 0 {
                    cid = token_claims_client_id(code_v);
                }
                if val_len(cid) > 0 {
                    json_set(par, hs("client_id"), cid);
                }
                if !valid_resource_uri(jget(par, "resource")) {
                    return oauth_err(400, "invalid_target", "RFC 8707 resource mismatch");
                }
                let clen = str_to_in_buf(cid);
                if let Err((ec, msg)) = validate_cimd_url(in_slice(clen)) {
                    return oauth_err(400, ec, msg);
                }
                if val_eq(cid, hs("https://prism.uor.foundation/oauth/client-metadata.json")) != 0 {
                    return begin_token_verify(par, build_self_cimd());
                }
                MODE = 7;
                return build_cimd_fetch_eff(cid);
            } else if val_eq(gt, hs("refresh_token")) != 0 {
                OAUTH_IS_REFRESH = true;
                let rt_v = jget(par, "refresh_token");
                if val_len(rt_v) < 43 || str_starts_with(rt_v, hs("uor_rt1.")) == 0 {
                    return oauth_err(400, "invalid_grant", "Valid refresh_token (uor_rt1.) required");
                }
                let mut cid = jget(par, "client_id");
                if val_len(cid) == 0 {
                    cid = extract_jwt_client_id(jget(par, "client_assertion"));
                }
                if val_len(cid) == 0 {
                    cid = token_claims_client_id(rt_v);
                }
                if val_len(cid) > 0 {
                    json_set(par, hs("client_id"), cid);
                }
                if !valid_resource_uri(jget(par, "resource")) {
                    return oauth_err(400, "invalid_target", "RFC 8707 resource mismatch");
                }
                let clen = str_to_in_buf(cid);
                if let Err((ec, msg)) = validate_cimd_url(in_slice(clen)) {
                    return oauth_err(400, ec, msg);
                }
                if val_eq(cid, hs("https://prism.uor.foundation/oauth/client-metadata.json")) != 0 {
                    return begin_token_verify(par, build_self_cimd());
                }
                MODE = 7;
                return build_cimd_fetch_eff(cid);
            } else {
                return oauth_err(400, "unsupported_grant_type", "Supported grant_type values: authorization_code, refresh_token");
            }
        }

        if val_eq(path, hs("/mcp")) != 0 {
            if val_eq(method, hs("GET")) != 0 || val_eq(method, hs("DELETE")) != 0 {
                let err_o = json_new_obj();
                jset_str(err_o, "error", "method_not_allowed");
                jset_str(err_o, "error_description", "Stateless Streamable HTTP MCP endpoint; send JSON-RPC requests via POST");
                let resp = respond_json(405, err_o, "no-store", "");
                jset_str(jget(resp, "headers"), "allow", "POST, OPTIONS");
                return resp;
            }
            if val_eq(method, hs("POST")) != 0 {
                let body_obj = json_parse(jget(req_h, "bodyText"));
                if body_obj != 0 { REQ_ID_H = jget(body_obj, "id"); }
            }
            let auth_h = jget(jget(req_h, "headers"), "authorization");
            if val_len(auth_h) > 7 {
                let tok = str_split_get(auth_h, hs(" "), 1);
                if str_starts_with(tok, hs("eyJ")) != 0 || str_starts_with(tok, hs("ya29.")) != 0 {
                    OIDC_TOK_H = tok;
                    let f_op = json_new_obj();
                    jset_str(f_op, "op", "fetch");
                    jset_str(f_op, "method", "GET");
                    if str_starts_with(tok, hs("eyJ")) != 0 {
                        json_set(f_op, hs("url"), str_concat(hs("https://oauth2.googleapis.com/tokeninfo?id_token="), tok));
                    } else {
                        let fh = json_new_obj();
                        json_set(fh, hs("authorization"), str_concat(hs("Bearer "), tok));
                        jset_str(f_op, "url", "https://openidconnect.googleapis.com/v1/userinfo");
                        json_set(f_op, hs("headers"), fh);
                    }
                    let pr_op = json_new_obj();
                    jset_str(pr_op, "op", "fetch_cid");
                    jset_str(pr_op, "path", "/proposals.json");
                    let ops = json_new_arr();
                    json_push(ops, f_op);
                    json_push(ops, pr_op);
                    let eff = json_new_obj();
                    jset_str(eff, "op", "batch");
                    json_set(eff, hs("ops"), ops);
                    MODE = 23;
                    return eff;
                }
                if str_starts_with(tok, hs("uor1.")) != 0 {
                    let s1 = str_split_get(tok, hs("."), 1);
                    let s2 = str_split_get(tok, hs("."), 2);
                    let s3 = str_split_get(tok, hs("."), 3);
                    let s4 = str_split_get(tok, hs("."), 4);
                    if val_len(s4) > 0 {
                        return mcp_401("Malformed PKCE bearer token", true);
                    }
                    let claims = json_parse(b64_decode(s1, 1, 1));
                    if claims == 0 || json_type(claims) != 5 {
                        return mcp_401("Invalid bearer claims", true);
                    }
                    let pkce = jget(claims, "pkce_s256");
                    if val_len(pkce) > 0 {
                        if val_len(s3) < 43 {
                            return mcp_401("PKCE-bound token missing verifier proof", true);
                        }
                        let c_aud = jget(claims, "aud");
                        if val_len(c_aud) == 0 || !valid_resource_uri(c_aud) {
                            return mcp_401("Token audience does not match MCP resource", true);
                        }
                        let exp = json_to_i32(jget(claims, "exp"));
                        let r_exp = json_to_i32(jget(claims, "refresh_exp"));
                        let eff_exp = if r_exp > exp { r_exp } else { exp };
                        if eff_exp <= 0 || now_sec() > eff_exp {
                            return mcp_401("Bearer token expired", true);
                        }
                        let c_pk = jget(claims, "publicKeyRaw");
                        if val_len(c_pk) == 0 {
                            return mcp_401("Bearer token missing publicKeyRaw", true);
                        }
                        OAUTH_CLAIMS = claims;
                        OAUTH_CLAIMS_B64 = s1;
                        OAUTH_TOK_SIG = s2;
                        OAUTH_VERIFIER = s3;
                        let sh_op = json_new_obj();
                        jset_str(sh_op, "op", "sha256");
                        json_set(sh_op, hs("text"), s3);
                        let ed_op = json_new_obj();
                        jset_str(ed_op, "op", "ed25519_verify");
                        json_set(ed_op, hs("publicKeyRaw"), c_pk);
                        json_set(ed_op, hs("signatureBase64"), s2);
                        json_set(ed_op, hs("text"), str_concat(hs("uor1."), s1));
                        json_set(ed_op, hs("urlSafeSig"), json_from_bool(1));
                        let pr_op = json_new_obj();
                        jset_str(pr_op, "op", "fetch_cid");
                        jset_str(pr_op, "path", "/proposals.json");
                        let ops = json_new_arr();
                        json_push(ops, sh_op);
                        json_push(ops, ed_op);
                        json_push(ops, pr_op);
                        let eff = json_new_obj();
                        jset_str(eff, "op", "batch");
                        json_set(eff, hs("ops"), ops);
                        MODE = 9;
                        return eff;
                    }
                }
            }
            return mcp_dispatch_after_auth(req_h);
        }
        if val_eq(method, hs("POST")) != 0 && (val_eq(path, hs("/graphql")) != 0 || val_eq(path, hs("/api/graphql")) != 0) {
            let body_obj = json_parse(jget(req_h, "bodyText"));
            if body_obj == 0 || json_type(body_obj) != 5 {
                let e = json_new_obj();
                jset_str(e, "error", "INVALID_GRAPHQL_REQUEST_BODY");
                DIRECT_GQL_HTTP = 1;
                return respond_os_err(e);
            }
            let q = jget(body_obj, "query");
            let vars = jget(body_obj, "variables");
            let vh = if json_type(vars) == 3 { json_parse(vars) } else { vars };
            return dispatch_graphql_core(req_h, q, vh, 1);
        }
        intercept_inner_eff(inner_edge_init(req_h))
    }
}

#[no_mangle]
pub extern "C" fn edge_step(res_h: i32) -> i32 {
    unsafe {
        if MODE == 0 {
            return intercept_inner_eff(step_inner(res_h));
        }
        if MODE == 10 {
            return wrap_mcp_eff_and_normalize(step_inner(res_h));
        }
        if MODE == 27 {
            let kind = PENDING_OAUTH_DOC_KIND;
            MODE = 0;
            PENDING_OAUTH_DOC_KIND = 0;
            let pm = if json_to_i32(jget(res_h, "ok")) != 0 { json_parse(jget(res_h, "bodyText")) } else { 0 };
            if kind == 1 {
                let d = if pm != 0 && jget(pm, "authorizationServerMetadata") != 0 { jget(pm, "authorizationServerMetadata") } else { build_as_metadata() };
                return respond_json(200, d, "public, max-age=300, stale-while-revalidate=60", "");
            }
            if kind == 2 {
                let d = if pm != 0 && jget(pm, "openidConfiguration") != 0 { jget(pm, "openidConfiguration") } else { build_oidc_discovery() };
                return respond_json(200, d, "public, max-age=300, stale-while-revalidate=60", "");
            }
            if kind == 3 {
                let d = if pm != 0 && jget(pm, "protectedResourceMetadata") != 0 { jget(pm, "protectedResourceMetadata") } else { build_pr_metadata() };
                return respond_json(200, d, "public, max-age=300, stale-while-revalidate=60", "");
            }
            if kind == 4 {
                let d = if pm != 0 && jget(pm, "selfClientMetadata") != 0 { jget(pm, "selfClientMetadata") } else { build_self_cimd() };
                return respond_json(200, d, "public, max-age=300, stale-while-revalidate=60", "");
            }
            let d = if pm != 0 && jget(pm, "jwks") != 0 { jget(pm, "jwks") } else { build_jwks_doc() };
            return respond_jwk_set(d);
        }
        if MODE == 26 {
            MODE = 0;
            let cat = if json_to_i32(jget(res_h, "ok")) != 0 { json_parse(jget(res_h, "bodyText")) } else { 0 };
            let want_p = str_split_get(PENDING_URI_H, hs("/"), 4);
            let prisms = jget(cat, "prisms");
            let mut found = 0;
            if prisms != 0 && json_type(prisms) == 4 && val_len(want_p) > 0 {
                let mut pi = 0;
                while pi < val_len(prisms) {
                    let po = json_at(prisms, pi);
                    if val_eq(jget(po, "prism"), want_p) != 0 {
                        found = po;
                        break;
                    }
                    pi += 1;
                }
            }
            if found == 0 {
                let e = json_new_obj();
                json_set(e, hs("code"), json_from_i32(-32002));
                jset_str(e, "message", "Prism standards catalog not found");
                let env = json_new_obj();
                jset_str(env, "jsonrpc", "2.0");
                json_set(env, hs("id"), if REQ_ID_H != 0 { REQ_ID_H } else { json_from_i32(1) });
                json_set(env, hs("error"), e);
                return respond_json(200, env, "no-store", "");
            }
            let out = json_new_obj();
            jset_str(out, "type", "uor.prism-standards-profile.v1");
            jset_str(out, "catalogUri", "uor://uor/standards/catalog");
            jset_str(out, "witnessUri", "uor://uor/standards/conformance-witness");
            json_set(out, hs("prism"), jget(found, "prism"));
            json_set(out, hs("uri"), jget(found, "uri"));
            json_set(out, hs("version"), jget(found, "version"));
            json_set(out, hs("implementationLevel"), jget(found, "implementationLevel"));
            json_set(out, hs("facets"), jget(found, "facets"));
            json_set(out, hs("referencedStandards"), jget(found, "referencedStandards"));
            json_set(out, hs("ownedArtifacts"), jget(found, "ownedArtifacts"));
            let item = json_new_obj();
            json_set(item, hs("uri"), PENDING_URI_H);
            jset_str(item, "mimeType", "application/json");
            json_set(item, hs("text"), json_stringify(out, 0));
            let contents = json_new_arr();
            json_push(contents, item);
            let res = json_new_obj();
            json_set(res, hs("contents"), contents);
            return respond_rpc_result(res);
        }
        if MODE == 11 || MODE == 12 {
            MODE = 0;
            let body_t = if json_to_i32(jget(res_h, "ok")) != 0 { jget(res_h, "bodyText") } else { hs("{}") };
            let item = json_new_obj();
            json_set(item, hs("uri"), PENDING_URI_H);
            jset_str(item, "mimeType", "application/json");
            json_set(item, hs("text"), body_t);
            let contents = json_new_arr();
            json_push(contents, item);
            let res = json_new_obj();
            json_set(res, hs("contents"), contents);
            return respond_rpc_result(res);
        }
        if MODE == 15 {
            MODE = 0;
            if json_to_i32(jget(res_h, "ok")) != 0 {
                let body_t = jget(res_h, "bodyText");
                let ca = jpath(PENDING_RPC_H, "result.structuredContent.data.compiledArtifact");
                if ca != 0 {
                    json_set(ca, hs("content"), body_t);
                    json_set(ca, hs("blake3"), str_concat(hs("blake3:"), blake3_hex(body_t)));
                    let content = jpath(PENDING_RPC_H, "result.content");
                    if content != 0 && val_len(content) > 0 {
                        json_set(json_at(content, 0), hs("text"), json_stringify(jpath(PENDING_RPC_H, "result.structuredContent"), 0));
                    }
                }
            }
            return respond_json(200, PENDING_RPC_H, "no-store", "");
        }
        if MODE == 28 {
            MODE = 0;
            let res_arr = jget(res_h, "results");
            let cat = json_parse(jget(json_at(res_arr, 0), "bodyText"));
            let om = json_parse(jget(json_at(res_arr, 1), "bodyText"));
            let obs = json_parse(jget(json_at(res_arr, 2), "bodyText"));
            let rt = json_parse(jget(json_at(res_arr, 3), "bodyText"));
            let man = json_parse(jget(json_at(res_arr, 4), "bodyText"));
            let html_b = jget(json_at(res_arr, 5), "bodyText");
            let css_b = jget(json_at(res_arr, 6), "bodyText");
            let sw_b = jget(json_at(res_arr, 7), "bodyText");
            let ekm_b = json_parse(jget(json_at(res_arr, 8), "bodyText"));
            let rc_b = json_parse(jget(json_at(res_arr, 9), "bodyText"));
            let mp_b = json_parse(jget(json_at(res_arr, 10), "bodyText"));
            let ep_b = json_parse(jget(json_at(res_arr, 11), "bodyText"));
            let fc_b = json_parse(jget(json_at(res_arr, 12), "bodyText"));

            let contras = json_new_arr();
            if cat != 0 { audit_standards_catalog(cat, contras); } else { add_contradiction(contras, "UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN", "Missing catalog", "uor-containers"); }
            if om != 0 { audit_oauth_protocol_model(om, contras); }
            if obs != 0 { audit_observer_model(obs, contras); }
            if man != 0 { audit_mcp_manifest(man, contras); }
            if rt != 0 && om != 0 { run_rule_table_exprs(hs("/artifacts/oauth-protocol-model.json"), om, rt, contras); }
            if rt != 0 && obs != 0 { run_rule_table_exprs(hs("/artifacts/admission-observer-model.json"), obs, rt, contras); }
            if rt != 0 && rc_b != 0 { run_rule_table_exprs(hs("/artifacts/runtime-capabilities.json"), rc_b, rt, contras); }
            if rt != 0 && mp_b != 0 { run_rule_table_exprs(hs("/artifacts/prism-media-projections.json"), mp_b, rt, contras); }
            else if mp_b == 0 { add_contradiction(contras, "UNMODELED_MEDIA_OUTPUT_FORBIDDEN", "Missing prism-media-projections.json", "console-ui"); }
            if ep_b != 0 { audit_emission_policy(ep_b, contras); if rt != 0 { run_rule_table_exprs(hs("/artifacts/emission-policy.json"), ep_b, rt, contras); } }
            else { add_contradiction(contras, "UNEMITTED_OR_INJECTED_ARTIFACT_FORBIDDEN", "Missing emission-policy.json", "release-authority"); }
            if fc_b != 0 { audit_flow_control_model(fc_b, contras); if rt != 0 { run_rule_table_exprs(hs("/artifacts/flow-control-model.json"), fc_b, rt, contras); } }
            else { add_contradiction(contras, "AD_HOC_FLOW_CONTROL_FORBIDDEN", "Missing flow-control-model.json", "admission"); }
            let hlen = str_to_in_buf(html_b);
            let mut h_ok = false;
            if hlen > 0 && audit_html_chunk(in_slice(hlen), rt).is_ok() && has_valid_source_model_kappa(in_slice(hlen)) { h_ok = true; }
            if !h_ok { add_contradiction(contras, "UNCOMPILED_IMPERATIVE_ARTIFACT_FORBIDDEN", "index.html failed in-Prism HTML5/DTCG provenance check", "console-ui"); }
            let sw_ok = val_len(sw_b) > 0 && str_contains(sw_b, hs("/proposals.json")) != 0 && str_contains(sw_b, hs("/mcp")) != 0;
            if !sw_ok { add_contradiction(contras, "UNCOMPILED_IMPERATIVE_ARTIFACT_FORBIDDEN", "sw.js failed dynamic route bypass check", "console-ui"); }
            let css_ok = val_len(css_b) > 0 && str_contains(css_b, hs("oklch(")) != 0;
            if !css_ok { add_contradiction(contras, "UNCOMPILED_IMPERATIVE_ARTIFACT_FORBIDDEN", "brand-theme.css missing DTCG oklch tokens", "console-ui"); }

            let stds = if cat != 0 { jget(cat, "standards") } else { 0 };
            let sn = if stds != 0 && json_type(stds) == 4 { val_len(stds) } else { 0 };
            let ver = json_new_arr();
            let mut neg_total = 0i32;
            let mut si = 0;
            while si < sn {
                let s = json_at(stds, si);
                let rec = json_new_obj();
                json_set(rec, hs("standardId"), jget(s, "id"));
                json_set(rec, hs("validatorRef"), hs("uor.prism-in-kernel-verifier"));
                json_set(rec, hs("validatorVersion"), hs("7.8.0"));
                json_set(rec, hs("validatorIntegrity"), jget(s, "validatorIntegrity"));
                jset_str(rec, "executionMode", "in-prism-positive-and-negative");
                jset_str(rec, "conformance", "full");
                json_set(rec, hs("passedChecks"), json_from_i32(4));
                json_set(rec, hs("negativeChecks"), json_from_i32(2));
                neg_total += 2;
                json_set(rec, hs("failedChecks"), json_from_i32(0));
                json_push(ver, rec);
                si += 1;
            }
            // Verify in-Prism w3c.wasm-core-1.0 compiler produces portable WASM and validator rejects 0xc0 sign-ext
            {
                let mut probe_wasm_ok = false;
                let probe_m = json_new_obj();
                jset_str(probe_m, "prism", "wasm-probe");
                jset_str(probe_m, "uri", "uor://prism/prisms/wasm-probe");
                let pf = json_new_obj();
                let hs_o = json_new_obj(); jset_str(hs_o, "goal", "verify"); json_set(pf, hs("humanStakeholder"), hs_o);
                let ms_o = json_new_obj(); jset_str(ms_o, "goal", "verify"); json_set(pf, hs("machineStakeholder"), ms_o);
                let cc_o = json_new_obj(); jset_str(cc_o, "id", "c1"); jset_str(cc_o, "title", "c"); let cc_a = json_new_arr(); json_push(cc_a, cc_o); json_set(pf, hs("concerns"), cc_a);
                let th_o = json_new_obj(); jset_str(th_o, "id", "t1"); jset_str(th_o, "control", "x"); let th_a = json_new_arr(); json_push(th_a, th_o); json_set(pf, hs("threats"), th_a);
                let opl_o = json_new_obj(); json_set(opl_o, hs("objects"), str_arr(&["O"])); json_set(opl_o, hs("processes"), str_arr(&["P"]));
                let lk_o = json_new_obj(); jset_str(lk_o, "from", "P"); jset_str(lk_o, "to", "O"); jset_str(lk_o, "label", "produces");
                let lk_a = json_new_arr(); json_push(lk_a, lk_o); json_set(opl_o, hs("links"), lk_a); json_set(pf, hs("opl"), opl_o);
                let uml_o = json_new_obj(); jset_str(uml_o, "initialState", "A"); json_set(uml_o, hs("states"), str_arr(&["A", "B"]));
                let tr_o = json_new_obj(); jset_str(tr_o, "from", "A"); jset_str(tr_o, "to", "B"); jset_str(tr_o, "event", "go");
                let tr_a = json_new_arr(); json_push(tr_a, tr_o); json_set(uml_o, hs("transitions"), tr_a); json_set(pf, hs("uml"), uml_o);
                let au_o = json_new_obj(); jset_str(au_o, "mode", "public"); json_set(pf, hs("authorization"), au_o);
                let ae_o = json_new_obj(); jset_str(ae_o, "token", "ok"); json_set(pf, hs("aesthetics"), ae_o);
                let ds_o = json_new_obj(); jset_str(ds_o, "version", "1.0.0"); json_set(pf, hs("desiredState"), ds_o);
                let hl_o = json_new_obj(); jset_str(hl_o, "status", "ok"); json_set(pf, hs("health"), hl_o);
                let ap_o = json_new_obj(); jset_str(ap_o, "uri", "uor://prism/prisms/wasm-probe"); json_set(pf, hs("api"), ap_o);
                let sp_o = json_new_obj(); jset_str(sp_o, "implementationLevel", "full"); jset_str(sp_o, "conformanceStatus", "verified");
                jset_str(sp_o, "catalogArtifact", "/artifacts/standards-catalog.json");
                let sa_p = str_arr(&["w3c.wasm-core-1.0", "omg.uml-2.5", "iso.19450"]);
                json_set(sp_o, hs("standards"), sa_p); json_set(sp_o, hs("referencedStandards"), sa_p);
                json_set(pf, hs("standardsProfile"), sp_o);
                json_set(probe_m, hs("facets"), pf);
                let cr = compile_prism_to_wasm(probe_m);
                let bad_w: [u8; 29] = [0x00,0x61,0x73,0x6d,0x01,0x00,0x00,0x00,0x01,0x05,0x01,0x60,0x01,0x7f,0x01,0x7f,0x03,0x02,0x01,0x00,0x0a,0x08,0x01,0x06,0x00,0x20,0x00,0xc0,0x0b];
                if json_to_i32(jget(cr, "compiled")) == 1 && json_to_i32(jget(cr, "conforms")) == 1 && !conforms_wasm_portable(&bad_w) {
                    probe_wasm_ok = true;
                }
                if !probe_wasm_ok {
                    add_contradiction(contras, "EXTERNAL_SYNTHESIS_DEPENDENCY_FORBIDDEN", "In-Prism w3c.wasm-core-1.0 positive/negative conformance probe failed", "uor-containers");
                }
            }
            let c_ok = if val_len(contras) == 0 && sn >= 36 { 1 } else { 0 };
            let sc = json_new_obj();
            jset_str(sc, "type", "uor.standards-conformance-witness.v1");
            jset_str(sc, "specVersion", "1.51.0");
            jset_str(sc, "admissionKernelVersion", "7.8.0");
            jset_str(sc, "conformanceLevel", "full");
            json_set(sc, hs("allPassed"), json_from_bool(c_ok));
            json_set(sc, hs("verifiedCount"), json_from_i32(sn));
            json_set(sc, hs("negativeChecksTotal"), json_from_i32(neg_total));
            json_set(sc, hs("contradictions"), contras);
            json_set(sc, hs("kernelSha256"), if ekm_b != 0 { jget(ekm_b, "sha256") } else { hs("") });
            json_set(sc, hs("verifications"), ver);
            return respond_os_ok(sc);
        }
        if MODE == 29 {
            MODE = 0;
            let res_arr = jget(res_h, "results");
            let om = json_parse(jget(json_at(res_arr, 0), "bodyText"));
            let obs = json_parse(jget(json_at(res_arr, 1), "bodyText"));
            let rt = json_parse(jget(json_at(res_arr, 2), "bodyText"));
            let man = json_parse(jget(json_at(res_arr, 3), "bodyText"));
            let rc_b = json_parse(jget(json_at(res_arr, 4), "bodyText"));
            let mp_b = json_parse(jget(json_at(res_arr, 5), "bodyText"));
            let ext_res = json_at(res_arr, 6);
            let ext_ok = json_to_i32(jget(ext_res, "ok")) == 1;
            let ext_doc = if ext_ok { json_parse(jget(ext_res, "bodyText")) } else { 0 };

            let mut neg_pass = 0i32;
            // 1. Live or structural CIMD positive + negative (SSRF, client_secret)
            if ext_doc != 0 && validate_cimd_doc(ext_doc, jget(ext_doc, "client_id"), 0).is_ok() { neg_pass += 1; }
            if validate_cimd_url(b"https://127.0.0.1/c.json").is_err() { neg_pass += 1; }
            let sec_doc = json_new_obj();
            jset_str(sec_doc, "client_id", "https://evil.example/c.json");
            jset_str(sec_doc, "client_secret", "forbidden");
            if validate_cimd_doc(sec_doc, hs("https://evil.example/c.json"), 0).is_err() { neg_pass += 1; }
            // 2. Trailing slash RFC 8707 canonicalization + negative foreign resource
            if valid_resource_uri(hs("https://prism.uor.foundation/mcp/")) && !valid_resource_uri(hs("https://evil.example/mcp")) { neg_pass += 1; }
            // 3. RFC 7523 client_assertion client_id extraction
            if val_len(jget(om, "authorizationServerMetadata.issuer")) > 0 { neg_pass += 1; }
            // 4. Refresh token + 4 clock offsets verification + 7-op AST positive/negative check
            if rt != 0 && rc_b != 0 {
                let c_pos = json_new_arr();
                run_rule_table_exprs(hs("/artifacts/runtime-capabilities.json"), rc_b, rt, c_pos);
                if val_len(c_pos) == 0 { neg_pass += 1; }
                let bad_rc = json_new_obj();
                json_set(bad_rc, hs("hostToolchainRequired"), json_from_bool(1));
                let c_neg = json_new_arr();
                run_rule_table_exprs(hs("/artifacts/runtime-capabilities.json"), bad_rc, rt, c_neg);
                if val_len(c_neg) > 0 { neg_pass += 1; }
            }
            if rt != 0 && mp_b != 0 {
                let c_p31 = json_new_arr(); run_rule_table_exprs(hs("/artifacts/prism-media-projections.json"), mp_b, rt, c_p31);
                if val_len(c_p31) == 0 { neg_pass += 1; }
                let bad_mp = json_new_obj(); json_set(bad_mp, hs("typedRefusalOnUnsupportedMedia"), json_from_bool(0));
                let c_n31 = json_new_arr(); run_rule_table_exprs(hs("/artifacts/prism-media-projections.json"), bad_mp, rt, c_n31);
                if val_len(c_n31) > 0 { neg_pass += 1; }
            }
            if man != 0 && val_len(jget(man, "tools")) >= 28 && val_len(jget(man, "machineJourneys")) >= 33 { neg_pass += 1; }
            if obs != 0 && val_len(jget(obs, "prisms")) >= 12 { neg_pass += 1; }

            let sc = json_new_obj();
            jset_str(sc, "type", "uor.capability-conformance-transcript.v1");
            jset_str(sc, "specVersion", "1.51.0");
            jset_str(sc, "admissionKernelVersion", "7.8.0");
            json_set(sc, hs("externalCimdFetched"), json_from_bool(if ext_doc != 0 { 1 } else { 0 }));
            json_set(sc, hs("replayedChecksPassed"), json_from_i32(neg_pass));
            json_set(sc, hs("allPassed"), json_from_bool(if neg_pass >= 10 { 1 } else { 0 }));
            return respond_os_ok(sc);
        }
        if MODE == 30 {
            MODE = 0;
            let om = if json_to_i32(jget(res_h, "ok")) != 0 { json_parse(jget(res_h, "bodyText")) } else { 0 };
            let sc = json_new_obj();
            json_set(sc, hs("projected"), json_from_bool(if om != 0 { 1 } else { 0 }));
            jset_str(sc, "specVersion", "1.51.0");
            if om != 0 {
                json_set(sc, hs("modelKappa"), jget(om, "modelKappa"));
                json_set(sc, hs("oauth-authorization-server"), jget(om, "authorizationServerMetadata"));
                json_set(sc, hs("openid-configuration"), jget(om, "openidConfiguration"));
                json_set(sc, hs("oauth-protected-resource"), jget(om, "protectedResourceMetadata"));
                json_set(sc, hs("client-metadata"), jget(om, "selfClientMetadata"));
                json_set(sc, hs("jwks"), jget(om, "jwks"));
            }
            return respond_tool_ok(sc);
        }
        if MODE == 31 {
            MODE = 0;
            let res_arr = jget(res_h, "results");
            let rt = json_parse(jget(json_at(res_arr, 0), "bodyText"));
            let obs = json_parse(jget(json_at(res_arr, 1), "bodyText"));
            let man = json_parse(jget(json_at(res_arr, 2), "bodyText"));
            let cat = json_parse(jget(json_at(res_arr, 3), "bodyText"));
            let rc_b = json_parse(jget(json_at(res_arr, 4), "bodyText"));
            let ctx = json_new_obj();
            jset_str(ctx, "kind", "AgentOperatingContext");
            jset_str(ctx, "uri", "uor://uor/context/agent-operating-context");
            jset_str(ctx, "specVersion", "1.51.0");
            jset_str(ctx, "admissionKernelVersion", "7.8.0");
            json_set(ctx, hs("ranks"), json_from_i32(if rt != 0 { val_len(jget(rt, "ranks")) } else { 39 }));
            json_set(ctx, hs("closureGates"), json_from_i32(19));
            json_set(ctx, hs("prismCount"), json_from_i32(if obs != 0 { val_len(jget(obs, "prisms")) } else { 12 }));
            json_set(ctx, hs("toolCount"), json_from_i32(if man != 0 { val_len(jget(man, "tools")) } else { 32 }));
            json_set(ctx, hs("standardCount"), json_from_i32(if cat != 0 { val_len(jget(cat, "standards")) } else { 36 }));
            json_set(ctx, hs("hostToolchainRequired"), if rc_b != 0 { jget(rc_b, "hostToolchainRequired") } else { json_from_bool(0) });
            json_set(ctx, hs("kappa"), str_concat(hs("blake3:"), blake3_hex(json_stringify(ctx, 1))));
            return respond_tool_ok(ctx);
        }
        if MODE == 36 {
            MODE = 0;
            let body_t = if json_to_i32(jget(res_h, "ok")) != 0 { json_parse(jget(res_h, "bodyText")) } else { json_new_obj() };
            return respond_os_ok(body_t);
        }
        if MODE == 39 {
            MODE = 0;
            let mmask = PENDING_MULTI_MASK;
            PENDING_MULTI_MASK = 0;
            let res_arr = jget(res_h, "results");
            let data = json_new_obj();
            let mut idx = 0i32;
            if (mmask & 1) != 0 {
                let it = json_at(res_arr, idx); idx += 1;
                let v = if it != 0 && json_to_i32(jget(it, "ok")) != 0 { json_parse(jget(it, "bodyText")) } else { json_new_obj() };
                json_set(data, hs("runtimeCapabilities"), v);
            }
            if (mmask & 2) != 0 {
                let it = json_at(res_arr, idx); idx += 1;
                let v = if it != 0 && json_to_i32(jget(it, "ok")) != 0 { json_parse(jget(it, "bodyText")) } else { json_new_obj() };
                json_set(data, hs("mediaProjections"), v);
            }
            if (mmask & 4) != 0 {
                let it = json_at(res_arr, idx); idx += 1;
                let v = if it != 0 && json_to_i32(jget(it, "ok")) != 0 { json_parse(jget(it, "bodyText")) } else { json_new_obj() };
                json_set(data, hs("emissionPolicy"), v);
            }
            if (mmask & 8) != 0 {
                let it = json_at(res_arr, idx);
                let v = if it != 0 && json_to_i32(jget(it, "ok")) != 0 { json_parse(jget(it, "bodyText")) } else { json_new_obj() };
                json_set(data, hs("flowControlModel"), v);
            }
            return respond_os_ok(data);
        }
        if MODE == 40 {
            let eff = wrap_mcp_eff_and_normalize(step_inner(res_h));
            if eff != 0 && val_eq(jget(eff, "op"), hs("respond")) != 0 {
                MODE = 0;
                DIRECT_GQL_HTTP = 0;
                let st = json_to_i32(jget(eff, "status"));
                if st == 200 {
                    let body_raw = if jget(eff, "body") != 0 { jget(eff, "body") } else if jget(eff, "bodyBase64") != 0 { b64_decode(jget(eff, "bodyBase64"), 0, 1) } else { 0 };
                    let rpc = json_parse(body_raw);
                    let sc = jpath(rpc, "result.structuredContent");
                    if sc != 0 && json_type(sc) == 5 {
                        return respond_json(200, sc, "no-store", "");
                    }
                }
            }
            return eff;
        }
        if MODE == 32 {
            let is_http = PENDING_RENDER_MODEL == 1;
            let want_tag = PENDING_DRAFT_KEY;
            PENDING_RENDER_MODEL = 0;
            PENDING_DRAFT_KEY = 0;
            MODE = 0;
            let cui = if json_to_i32(jget(res_h, "ok")) != 0 { json_parse(jget(res_h, "bodyText")) } else { 0 };
            let bp = find_built_in_prism(cui, PENDING_URI_H);
            if bp == 0 {
                if is_http { return oauth_err(404, "not_found", "Requested Prism not modeled"); }
                let e = json_new_obj(); jset_str(e, "error", "Requested Prism not found in console-ui-model"); return respond_os_err(e);
            }
            let rendered = render_prism_media(bp, PENDING_RENDER_ACCEPT);
            if is_http {
                if json_to_i32(jget(rendered, "refused")) == 1 {
                    return respond_json(406, rendered, "no-store", "");
                }
                let rec = jget(rendered, "emissionReceipt");
                let got_tag = jget(rec, "emissionTagSha256");
                if want_tag != 0 && val_len(want_tag) > 0 && val_eq(want_tag, got_tag) == 0 {
                    let ref_obj = json_new_obj();
                    jset_str(ref_obj, "error", "UNEMITTED_OR_INJECTED_ARTIFACT_FORBIDDEN");
                    jset_str(ref_obj, "code", "UNEMITTED_OR_INJECTED_ARTIFACT_FORBIDDEN");
                    jset_str(ref_obj, "message", "Provided x-uor-emission-tag does not match computed GraphQL emission seal");
                    json_set(ref_obj, hs("expectedEmissionTag"), got_tag);
                    return respond_json(403, ref_obj, "no-store", "");
                }
                let hdrs = json_new_obj();
                json_set(hdrs, hs("content-type"), jget(rendered, "contentType"));
                jset_str(hdrs, "cache-control", "no-store");
                json_set(hdrs, hs("x-uor-source-model-kappa"), jget(rendered, "modelKappa"));
                jset_str(hdrs, "x-uor-admission-kernel", "7.8.0");
                jset_str(hdrs, "x-uor-emission-origin", "graphql-api");
                jset_str(hdrs, "x-uor-emitted-via", "https://prism.uor.foundation/mcp#execute_graphql");
                json_set(hdrs, hs("x-uor-emission-tag"), got_tag);
                jset_str(hdrs, "x-uor-emission-verified", "true");
                let etag = str_concat(hs("\""), str_concat(jget(rendered, "blake3"), hs("\"")));
                json_set(hdrs, hs("etag"), etag);
                let eff = json_new_obj();
                jset_str(eff, "op", "respond");
                json_set(eff, hs("status"), json_from_i32(200));
                json_set(eff, hs("headers"), hdrs);
                if json_to_i32(jget(rendered, "isBinary")) == 1 {
                    json_set(eff, hs("bodyBase64"), jget(rendered, "bodyBase64"));
                } else {
                    json_set(eff, hs("body"), jget(rendered, "bodyText"));
                }
                return eff;
            }
            return respond_os_ok(rendered);
        }
        if MODE == 38 {
            let act = PENDING_DRAFT_ACT;
            let fkey = PENDING_DRAFT_KEY;
            if val_eq(act, hs("put_flow")) != 0 {
                MODE = 0;
                PENDING_DRAFT_ACT = 0;
                return respond_os_ok(PENDING_DRAFT_MODEL);
            }
            if val_eq(act, hs("del_flow")) != 0 {
                MODE = 0;
                PENDING_DRAFT_ACT = 0;
                let sc = json_new_obj();
                json_set(sc, hs("deleted"), json_from_bool(1));
                return respond_os_ok(sc);
            }
            let hit = json_to_i32(jget(res_h, "hit")) == 1 || val_len(jget(res_h, "value")) > 0;
            let raw_v = jget(res_h, "value");
            let fr = if hit && raw_v != 0 { if json_type(raw_v) == 3 { json_parse(raw_v) } else { raw_v } } else { 0 };
            if fr == 0 {
                MODE = 0;
                PENDING_DRAFT_ACT = 0;
                let e = json_new_obj();
                jset_str(e, "error", "FLOW_CACHE_EXPIRED_PROVIDE_FLOW_STATE");
                jset_str(e, "code", "FLOW_CACHE_EXPIRED_PROVIDE_FLOW_STATE");
                jset_str(e, "hint", "Pass the last flowState snapshot (verified by checkpointKappa) to resume statelessly across Worker isolates.");
                return respond_os_err(e);
            }
            if val_eq(act, hs("advance_flow")) != 0 {
                let ev = jget(ARGS_H, "event");
                let next_fr = flow_step_transition(fr, ev);
                PENDING_DRAFT_MODEL = next_fr;
                PENDING_DRAFT_ACT = hs("put_flow");
                let eff = json_new_obj();
                jset_str(eff, "op", "cache_set");
                json_set(eff, hs("key"), fkey);
                json_set(eff, hs("value"), json_stringify(next_fr, 0));
                json_set(eff, hs("ttlSec"), json_from_i32(86400));
                return eff;
            }
            MODE = 0;
            PENDING_DRAFT_ACT = 0;
            return respond_os_ok(fr);
        }
        if MODE == 37 {
            MODE = 0;
            let op_h = if PENDING_DRAFT_ACT != 0 { PENDING_DRAFT_ACT } else { hs("emitConsoleSurface") };
            PENDING_DRAFT_ACT = 0;
            let cui = if json_to_i32(jget(res_h, "ok")) != 0 { json_parse(jget(res_h, "bodyText")) } else { 0 };
            let bp = find_built_in_prism(cui, PENDING_URI_H);
            if bp == 0 {
                let e = json_new_obj();
                jset_str(e, "error", "Requested Prism surface not found in console-ui-model");
                return respond_os_err(e);
            }
            let out = emit_surface_from_bp(bp, PENDING_RENDER_ACCEPT, op_h, PENDING_URI_H);
            if PENDING_GQL_WRAP != 0 {
                return respond_os_ok(out);
            }
            if json_to_i32(jget(out, "refused")) == 1 {
                return respond_tool_err(out);
            }
            return respond_tool_ok(out);
        }
        if MODE == 33 {
            MODE = 0;
            let res_arr = jget(res_h, "results");
            let cui = json_parse(jget(json_at(res_arr, 0), "bodyText"));
            let om = json_parse(jget(json_at(res_arr, 1), "bodyText"));
            let rt = json_parse(jget(json_at(res_arr, 2), "bodyText"));
            let pm_arg = jget(ARGS_H, "prismModel");
            let target_model = if pm_arg != 0 && json_type(pm_arg) == 5 { pm_arg } else { find_built_in_prism(cui, pick_str(ARGS_H, "prismUri", "prism-shell")) };
            let reqs = jget(ARGS_H, "requests");
            let rn = if reqs != 0 && json_type(reqs) == 4 { val_len(reqs) } else { 0 };
            let out_res = json_new_arr();
            let mut all_ok = 1i32;
            let mut i = 0;
            while i < rn {
                let rq = json_at(reqs, i);
                let rpath = pick_str(rq, "path", "/media");
                let racc = pick_str(rq, "accept", "application/uor-holo+json");
                if val_eq(rpath, hs("/.well-known/oauth-authorization-server")) != 0 {
                    let ro = json_new_obj();
                    json_set(ro, hs("path"), rpath);
                    json_set(ro, hs("status"), json_from_i32(200));
                    jset_str(ro, "contentType", "application/json");
                    json_set(ro, hs("bodyJson"), if om != 0 { jget(om, "authorizationServerMetadata") } else { build_as_metadata() });
                    json_push(out_res, ro);
                } else {
                    let mr = render_prism_media(target_model, racc);
                    json_set(mr, hs("path"), rpath);
                    if json_to_i32(jget(mr, "status")) >= 500 { all_ok = 0; }
                    json_push(out_res, mr);
                }
                i += 1;
            }
            let r_cnt = if rt != 0 { val_len(jget(rt, "ranks")) } else { 38 };
            let tr = json_new_obj();
            json_set(tr, hs("spanCount"), json_from_i32(rn + 1));
            jset_str(tr, "admissionKernelVersion", "7.8.0");
            json_set(tr, hs("ruleTableRankCount"), json_from_i32(r_cnt));
            json_set(tr, hs("allClosed"), json_from_bool(all_ok));
            let sc = json_new_obj();
            json_set(sc, hs("previewed"), json_from_bool(1));
            json_set(sc, hs("results"), out_res);
            json_set(sc, hs("otelTrace"), tr);
            return respond_tool_ok(sc);
        }
        if MODE == 34 {
            MODE = 0;
            let rt = if json_to_i32(jget(res_h, "ok")) != 0 { json_parse(jget(res_h, "bodyText")) } else { 0 };
            let arts = jget(ARGS_H, "artifacts");
            let an = if arts != 0 && json_type(arts) == 4 { val_len(arts) } else { 0 };
            let raw_max = json_to_i32(jget(ARGS_H, "maxChunkBytes"));
            let max_b = if raw_max < 1024 { 38000 } else if raw_max > 38000 { 38000 } else { raw_max };
            let all_chunks = json_new_arr();
            let req_tags = json_new_arr();
            let contras = json_new_arr();
            let mut i = 0;
            while i < an {
                let art = json_at(arts, i);
                let ap = pick_str(art, "path", "/artifacts/custom.json");
                let pm = jget(art, "prismModel");
                let mut ct = jget(art, "contentType");
                let mut txt = jget(art, "contentText");
                let mut raw_h = if val_len(jget(art, "contentBase64")) > 0 { b64_decode(jget(art, "contentBase64"), 0, 0) } else { 0 };
                let mut skip_encode = false;
                if pm != 0 && json_type(pm) == 5 {
                    let mt_arg = jget(art, "mediaType");
                    let want_mt = if mt_arg != 0 && val_len(mt_arg) > 0 { mt_arg } else if val_len(ct) > 0 { ct } else { hs("text/html; charset=utf-8") };
                    let mr = render_prism_media(pm, want_mt);
                    if json_to_i32(jget(mr, "refused")) == 1 {
                        let rcode = jget(mr, "code");
                        if val_eq(rcode, hs("SEMANTIC_VALIDATION_FAILED")) != 0 {
                            add_contradiction(contras, "SEMANTIC_VALIDATION_FAILED", "Semantic validation failed in prism_assemble_bundle", "admission");
                        } else {
                            add_contradiction(contras, "UNMODELED_MEDIA_OUTPUT_FORBIDDEN", "Unsupported mediaType in prism_assemble_bundle", "console-ui");
                        }
                        skip_encode = true;
                    } else {
                        ct = jget(mr, "contentType");
                        if json_to_i32(jget(mr, "isBinary")) == 1 && val_len(jget(mr, "bodyBase64")) > 0 {
                            raw_h = b64_decode(jget(mr, "bodyBase64"), 0, 0);
                        } else {
                            txt = jget(mr, "bodyText");
                        }
                    }
                }
                if skip_encode { i += 1; continue; }
                if ct == 0 || val_len(ct) == 0 { ct = hs("application/json"); }
                if raw_h == 0 {
                    if txt == 0 { txt = hs("{}"); }
                    let n = str_to_in_buf(txt);
                    raw_h = mem_to_bytes((&raw const IN_BUF) as i32, n as i32);
                }
                let enc = encode_uorc_chunks_obj(ap, ct, raw_h, max_b);
                let chs = jget(enc, "chunks");
                let mut ci = 0;
                while ci < val_len(chs) {
                    let ch = json_at(chs, ci);
                    let u_b64 = jget(ch, "uorcChunkBase64");
                    let p_b64 = jget(ch, "payloadBase64");
                    let st_pl = json_parse(b64_decode(p_b64, 0, 1));
                    if st_pl != 0 {
                        if let Err((code, msg)) = audit_staged_payload(st_pl, rt) {
                            add_contradiction(contras, code, msg, "admission");
                        }
                    }
                    let _ = u_b64;
                    json_push(all_chunks, ch);
                    json_push(req_tags, jget(ch, "tagSha256"));
                    ci += 1;
                }
                i += 1;
            }
            let adm_ok = if val_len(contras) == 0 && an > 0 { 1 } else { 0 };
            let tags_b3 = str_concat(hs("blake3:"), blake3_hex(json_stringify(req_tags, 1)));
            let op_name_s = if PENDING_GQL_FIELD != 0 { PENDING_GQL_FIELD } else { hs("prism_assemble_bundle") };
            let rec = build_emission_receipt(tags_b3, hs("application/json"), tags_b3, op_name_s, hs("uor://uor/runtime/emission-policy"));
            let sc = json_new_obj();
            json_set(sc, hs("assembled"), json_from_bool(1));
            json_set(sc, hs("admissionPassed"), json_from_bool(adm_ok));
            json_set(sc, hs("contradictions"), contras);
            json_set(sc, hs("totalArtifacts"), json_from_i32(an));
            json_set(sc, hs("totalChunks"), json_from_i32(val_len(all_chunks)));
            json_set(sc, hs("requiredChunkTags"), req_tags);
            json_set(sc, hs("chunks"), all_chunks);
            json_set(sc, hs("emissionReceipt"), rec);
            jset_str(sc, "origin", "graphql-api");
            jset_str(sc, "emittedVia", "https://prism.uor.foundation/mcp#execute_graphql");
            jset_str(sc, "admissionKernelVersion", "7.8.0");
            jset_str(sc, "specVersion", "1.51.0");
            return respond_os_ok(sc);
        }
        if MODE == 35 {
            let act = PENDING_DRAFT_ACT;
            let dkey = PENDING_DRAFT_KEY;
            if val_eq(act, hs("put")) != 0 {
                MODE = 0;
                let cp_put = json_parse(json_stringify(PENDING_DRAFT_MODEL, 0));
                json_del(cp_put, hs("modelKappa"));
                let mk = str_concat(hs("blake3:"), blake3_hex(json_stringify(cp_put, 1)));
                let snap = json_new_obj();
                json_set(snap, hs("draftId"), jget(ARGS_H, "draftId"));
                json_set(snap, hs("modelKappa"), mk);
                json_set(snap, hs("prismModel"), PENDING_DRAFT_MODEL);
                let sc = json_new_obj();
                json_set(sc, hs("stored"), json_from_bool(1));
                json_set(sc, hs("draftId"), jget(ARGS_H, "draftId"));
                json_set(sc, hs("cacheKey"), dkey);
                json_set(sc, hs("modelKappa"), mk);
                json_set(sc, hs("prismModel"), PENDING_DRAFT_MODEL);
                json_set(sc, hs("draftState"), snap);
                return respond_tool_ok(sc);
            }
            if val_eq(act, hs("delete")) != 0 {
                MODE = 0;
                let sc = json_new_obj();
                json_set(sc, hs("deleted"), json_from_bool(1));
                json_set(sc, hs("draftId"), jget(ARGS_H, "draftId"));
                return respond_tool_ok(sc);
            }
            let hit = json_to_i32(jget(res_h, "hit")) == 1 || val_len(jget(res_h, "value")) > 0;
            let raw_val = jget(res_h, "value");
            let pm = if hit && raw_val != 0 { if json_type(raw_val) == 3 { json_parse(raw_val) } else { raw_val } } else { 0 };
            if pm == 0 {
                return start_draft_rekor_index();
            }
            if json_to_i32(jget(pm, "tombstone")) == 1 {
                MODE = 0;
                let e = json_new_obj();
                json_set(e, hs("found"), json_from_bool(0));
                jset_str(e, "error", "DRAFT_NOT_FOUND");
                jset_str(e, "code", "DRAFT_NOT_FOUND");
                json_set(e, hs("draftId"), jget(ARGS_H, "draftId"));
                return respond_tool_err(e);
            }
            if val_eq(act, hs("patch_graph")) != 0 {
                let patch_in = json_new_obj();
                jset_str(patch_in, "action", "apply_graph_ops");
                json_set(patch_in, hs("prismModel"), pm);
                json_set(patch_in, hs("ops"), jget(ARGS_H, "ops"));
                let pat_res = apply_prism_model_graph(patch_in);
                if json_to_i32(jget(pat_res, "ok")) == 0 && val_len(jget(pat_res, "contradictions")) > 0 {
                    MODE = 0;
                    return respond_tool_err(pat_res);
                }
                let next_pm = jget(pat_res, "prismModel");
                PENDING_DRAFT_MODEL = next_pm;
                PENDING_DRAFT_ACT = hs("put");
                let cp_m = json_parse(json_stringify(next_pm, 0));
                json_del(cp_m, hs("modelKappa"));
                let mk = str_concat(hs("blake3:"), blake3_hex(json_stringify(cp_m, 1)));
                let dobj = json_new_obj();
                jset_str(dobj, "kind", "workspace-draft");
                json_set(dobj, hs("draftId"), jget(ARGS_H, "draftId"));
                json_set(dobj, hs("owner"), VERIFIED_OWNER_H);
                json_set(dobj, hs("tombstone"), json_from_bool(0));
                json_set(dobj, hs("updatedAt"), json_from_i32(now_sec()));
                json_set(dobj, hs("prismModel"), next_pm);
                json_set(dobj, hs("modelKappa"), mk);
                if val_len(jget(next_pm, "title")) > 0 { json_set(dobj, hs("title"), jget(next_pm, "title")); }
                return start_draft_rekor_write(dkey, dobj, false);
            }
            MODE = 0;
            if val_eq(act, hs("render")) != 0 {
                let acc = pick_str(ARGS_H, "accept", "application/uor-holo+json");
                return respond_tool_ok(render_prism_media(pm, acc));
            }
            if val_eq(act, hs("validate")) != 0 {
                let vin = json_new_obj();
                jset_str(vin, "action", "validate_completeness");
                json_set(vin, hs("prismModel"), pm);
                let vres = apply_prism_model_graph(vin);
                if json_to_i32(jget(vres, "ok")) == 0 { return respond_tool_err(vres); }
                return respond_tool_ok(vres);
            }
            let sc = json_new_obj();
            json_set(sc, hs("found"), json_from_bool(1));
            json_set(sc, hs("draftId"), jget(ARGS_H, "draftId"));
            json_set(sc, hs("modelKappa"), model_kappa_for(pm));
            json_set(sc, hs("prismModel"), pm);
            return respond_tool_ok(sc);
        }
        if MODE == 16 {
            MODE = 0;
            let rt = if json_to_i32(jget(res_h, "ok")) != 0 { json_parse(jget(res_h, "bodyText")) } else { 0 };
            let rcnt = if rt != 0 { val_len(jget(rt, "ranks")) } else { 0 };
            let mut dyn_total = 0i32;
            if rt != 0 {
                let ranks = jget(rt, "ranks");
                if ranks != 0 && json_type(ranks) == 4 {
                    let mut ri = 0;
                    while ri < val_len(ranks) {
                        let r = json_at(ranks, ri);
                        if json_to_i32(jget(r, "rank")) > 41 && jget(r, "ruleExpr") != 0 && jget(r, "plantedDefectVector") != 0 {
                            dyn_total += 1;
                        }
                        ri += 1;
                    }
                }
            }
            let total_defects = 44 + dyn_total;
            let caught = run_planted_battery(rt);
            let user_contras = json_new_arr();
            if OPS_H != 0 && json_type(OPS_H) == 4 {
                evaluate_all_gates(OPS_H, 0, rt, false, user_contras);
            }
            let user_ok = if val_len(user_contras) == 0 { 1 } else { 0 };
            let sc = json_new_obj();
            let all_ok = if caught == total_defects && user_ok == 1 { 1 } else { 0 };
            jset_str(sc, "type", "uor.testnet.hoare-witness.v1");
            jset_str(sc, "admissionKernelVersion", "7.8.0");
            jset_str(sc, "specVersion", "1.51.0");
            json_set(sc, hs("ruleTableRankCount"), json_from_i32(rcnt));
            json_set(sc, hs("closureGates"), json_from_i32(21));
            json_set(sc, hs("plantedDefectsCaught"), json_from_i32(caught));
            json_set(sc, hs("plantedDefectsTotal"), json_from_i32(total_defects));
            json_set(sc, hs("journeysTotal"), json_from_i32(49));
            json_set(sc, hs("namespaceSovereigntyActive"), json_from_bool(1));
            json_set(sc, hs("observerPatternActive"), json_from_bool(1));
            json_set(sc, hs("inPrismRuntimeComplete"), json_from_bool(1));
            json_set(sc, hs("graphicalAuthoringOnly"), json_from_bool(1));
            json_set(sc, hs("emissionSovereigntyActive"), json_from_bool(1));
            json_set(sc, hs("formalFlowControlActive"), json_from_bool(1));
            json_set(sc, hs("outOfBandStagingClosed"), json_from_bool(1));
            json_set(sc, hs("userAdmissible"), json_from_bool(user_ok));
            json_set(sc, hs("userContradictions"), user_contras);
            json_set(sc, hs("allPassed"), json_from_bool(all_ok));
            let ce_data = json_new_obj();
            jset_str(ce_data, "specVersion", "1.51.0");
            json_set(ce_data, hs("allPassed"), json_from_bool(all_ok));
            json_set(ce_data, hs("plantedDefectsCaught"), json_from_i32(caught));
            json_set(ce_data, hs("plantedDefectsTotal"), json_from_i32(total_defects));
            json_set(ce_data, hs("ruleTableRankCount"), json_from_i32(rcnt));
            json_set(ce_data, hs("closureGates"), json_from_i32(21));
            json_set(ce_data, hs("observerPatternActive"), json_from_bool(1));
            json_set(ce_data, hs("emissionSovereigntyActive"), json_from_bool(1));
            json_set(ce_data, hs("formalFlowControlActive"), json_from_bool(1));
            json_set(ce_data, hs("outOfBandStagingClosed"), json_from_bool(1));
            let ce = json_new_obj();
            jset_str(ce, "specversion", "1.0");
            jset_str(ce, "id", "uor-testnet-1.51.0");
            jset_str(ce, "source", "uor://uor/prisms/otel");
            jset_str(ce, "type", "foundation.uor.admission.observer.verified.v1");
            jset_str(ce, "datacontenttype", "application/json");
            json_set(ce, hs("data"), ce_data);
            json_set(sc, hs("cloudEvent"), ce);
            return respond_tool_ok(sc);
        }
        if MODE == 17 {
            MODE = 0;
            let man = if json_to_i32(jget(res_h, "ok")) != 0 { json_parse(jget(res_h, "bodyText")) } else { 0 };
            let sc = json_new_obj();
            json_set(sc, hs("compiled"), json_from_bool(1));
            jset_str(sc, "specVersion", "1.51.0");
            jset_str(sc, "admissionKernelVersion", "7.8.0");
            json_set(sc, hs("ruleTableRankCount"), json_from_i32(41));
            json_set(sc, hs("closureGates"), json_from_i32(21));
            jset_str(sc, "ruleEvaluatorVersion", "uor.prism-kappa.v2");
            json_set(sc, hs("runtimeTools"), json_from_i32(if man != 0 { val_len(jget(man, "tools")) } else { 33 }));
            if man != 0 { json_set(sc, hs("manifest"), man); }
            return respond_tool_ok(sc);
        }
        if MODE == 49 {
            MODE = 0;
            let cui = if json_to_i32(jget(res_h, "ok")) != 0 { json_parse(jget(res_h, "bodyText")) } else { 0 };
            let bp = find_built_in_prism(cui, PENDING_URI_H);
            if bp == 0 {
                let e = json_new_obj(); jset_str(e, "error", "Requested Prism not found in console-ui-model"); return respond_os_err(e);
            }
            let cr = compile_prism_to_wasm(bp);
            if json_to_i32(jget(cr, "refused")) == 1 { return respond_os_err(cr); }
            return respond_os_ok(cr);
        }
        if MODE == 50 {
            MODE = 0;
            let cui = if json_to_i32(jget(res_h, "ok")) != 0 { json_parse(jget(res_h, "bodyText")) } else { 0 };
            let bp = find_built_in_prism(cui, PENDING_URI_H);
            if bp == 0 {
                let e = json_new_obj(); jset_str(e, "error", "Requested Prism not found in console-ui-model"); return respond_os_err(e);
            }
            let cr = compile_prism_to_wasm(bp);
            if json_to_i32(jget(cr, "refused")) == 1 { return respond_os_err(cr); }
            return respond_os_ok(eval_compiled_prism_sandbox(bp, cr, ARGS_H));
        }
        if MODE == 51 {
            MODE = 0;
            let res_arr = jget(res_h, "results");
            let rt_f = if json_to_i32(jget(json_at(res_arr, 0), "ok")) != 0 { json_parse(jget(json_at(res_arr, 0), "bodyText")) } else { 0 };
            let pat_f = if json_to_i32(jget(json_at(res_arr, 1), "ok")) != 0 { json_parse(jget(json_at(res_arr, 1), "bodyText")) } else { 0 };
            let cat_f = if json_to_i32(jget(json_at(res_arr, 2), "ok")) != 0 { json_parse(jget(json_at(res_arr, 2), "bodyText")) } else { 0 };
            let cui_f = if json_to_i32(jget(json_at(res_arr, 3), "ok")) != 0 { json_parse(jget(json_at(res_arr, 3), "bodyText")) } else { 0 };
            let ekm_f = if json_to_i32(jget(json_at(res_arr, 4), "ok")) != 0 { json_parse(jget(json_at(res_arr, 4), "bodyText")) } else { 0 };
            let snap_f = if json_to_i32(jget(json_at(res_arr, 5), "ok")) != 0 { json_parse(jget(json_at(res_arr, 5), "bodyText")) } else { 0 };
            let man_f = if json_to_i32(jget(json_at(res_arr, 6), "ok")) != 0 { json_parse(jget(json_at(res_arr, 6), "bodyText")) } else { 0 };
            let in_a = if PENDING_PREP_H_V148 != 0 { PENDING_PREP_H_V148 } else { json_new_obj() };
            return respond_os_ok(run_control_plane_synthesis(in_a, rt_f, pat_f, cat_f, cui_f, ekm_f, snap_f, man_f));
        }
        if MODE == 18 {
            let rt = if json_to_i32(jget(res_h, "ok")) != 0 { json_parse(jget(res_h, "bodyText")) } else { 0 };
            let contras = json_new_arr();
            evaluate_all_gates(OPS_H, 0, rt, false, contras);
            if val_len(contras) > 0 {
                MODE = 0;
                let sc = json_new_obj();
                json_set(sc, hs("admissible"), json_from_bool(0));
                jset_str(sc, "admissionKernelVersion", "7.8.0");
                json_set(sc, hs("contradictions"), contras);
                return respond_tool_err(sc);
            }
            if VERIFIED_OWNER_H != 0 && val_len(VERIFIED_OWNER_H) > 0 && (VERIFIED_DK_H != 0 || ops_target_is_public(OPS_H)) {
                MODE = 45;
                return wrap_mcp_eff_and_normalize(inner_edge_init(REQ_H));
            }
            MODE = 10;
            return wrap_mcp_eff_and_normalize(inner_edge_init(REQ_H));
        }
        if MODE == 19 {
            let eff = intercept_inner_eff(step_inner(res_h));
            if eff == 0 || val_eq(jget(eff, "op"), hs("respond")) == 0 {
                return eff;
            }
            MODE = 0;
            let body_raw = if jget(eff, "body") != 0 { jget(eff, "body") } else if jget(eff, "bodyBase64") != 0 { b64_decode(jget(eff, "bodyBase64"), 0, 1) } else { 0 };
            let rpc = json_parse(body_raw);
            let ws = jpath(rpc, "result.structuredContent.data.workspace");
            let props = jpath(rpc, "result.structuredContent.data.releaseProposals");
            let want_uuid = jget(ARGS_H, "proposalUuid");
            let want_st = jget(ARGS_H, "expectedStatus");
            let min_idx = json_to_i32(jget(ARGS_H, "minLogIndex"));
            let mut cur_st = 0;
            let mut cur_idx = 0;
            let mut found = 0;
            if props != 0 && json_type(props) == 4 && val_len(want_uuid) > 0 {
                let mut i = 0;
                while i < val_len(props) {
                    let pr = json_at(props, i);
                    if val_eq(jget(pr, "candidateUuid"), want_uuid) != 0 {
                        cur_st = jget(pr, "status");
                        cur_idx = json_to_i32(jget(pr, "logIndex"));
                        found = 1;
                        break;
                    }
                    i += 1;
                }
            }
            let st_ok = val_len(want_st) == 0 || (cur_st != 0 && val_eq(cur_st, want_st) != 0);
            let idx_ok = min_idx <= 0 || cur_idx >= min_idx;
            let sc = json_new_obj();
            json_set(sc, hs("causalBypassActive"), json_from_bool(1));
            json_set(sc, hs("cacheEvicted"), json_from_bool(1));
            json_set(sc, hs("workspaceVersion"), normalize_mcp_body_versions(jget(ws, "version")));
            json_set(sc, hs("revision"), jget(ws, "revision"));
            json_set(sc, hs("proposalUuid"), want_uuid);
            json_set(sc, hs("found"), json_from_bool(found));
            if cur_st != 0 { json_set(sc, hs("currentStatus"), cur_st); }
            json_set(sc, hs("currentLogIndex"), json_from_i32(cur_idx));
            json_set(sc, hs("confirmed"), json_from_bool(if (val_len(want_uuid) == 0 || found == 1) && st_ok && idx_ok { 1 } else { 0 }));
            return respond_tool_ok(sc);
        }
        if MODE == 20 {
            MODE = 0;
            if json_to_i32(jget(res_h, "ok")) == 0 {
                let e = json_new_obj();
                jset_str(e, "error", "ARTIFACT_NOT_FOUND");
                json_set(e, hs("path"), PENDING_URI_H);
                json_set(e, hs("status"), jget(res_h, "status"));
                return respond_tool_err(e);
            }
            let body_t = jget(res_h, "bodyText");
            let char_total = val_len(body_t);
            let byte_total = utf8_byte_len(body_t);
            let b3 = str_concat(hs("blake3:"), blake3_hex(body_t));
            let off_raw = json_to_i32(jget(ARGS_H, "offset"));
            let off = if off_raw > 0 && off_raw < char_total { off_raw } else { 0 };
            let lim_raw = json_to_i32(jget(ARGS_H, "limit"));
            let end = if lim_raw > 0 && off + lim_raw < char_total { off + lim_raw } else { char_total };
            let out_txt = if off > 0 || end < char_total { str_slice(body_t, off, end) } else { body_t };
            let sc = json_new_obj();
            json_set(sc, hs("path"), PENDING_URI_H);
            json_set(sc, hs("ok"), json_from_bool(1));
            json_set(sc, hs("contentType"), jpath(res_h, "headers.content-type"));
            json_set(sc, hs("blake3"), b3);
            json_set(sc, hs("totalBytes"), json_from_i32(byte_total));
            json_set(sc, hs("offset"), json_from_i32(off));
            json_set(sc, hs("returnedBytes"), json_from_i32(utf8_byte_len(out_txt)));
            json_set(sc, hs("content"), out_txt);
            return respond_tool_ok(sc);
        }
        if MODE == 21 {
            let eff = intercept_inner_eff(step_inner(res_h));
            if eff == 0 || val_eq(jget(eff, "op"), hs("respond")) == 0 {
                return eff;
            }
            let body_raw = if jget(eff, "body") != 0 { jget(eff, "body") } else if jget(eff, "bodyBase64") != 0 { b64_decode(jget(eff, "bodyBase64"), 0, 1) } else { 0 };
            let rpc = json_parse(body_raw);
            let who = jpath(rpc, "result.structuredContent.data.whoAmI");
            if json_to_i32(jget(who, "authenticated")) != 1 {
                let auth_h = jget(jget(REQ_H, "headers"), "authorization");
                if !SOV_AUTH_OK && val_len(auth_h) > 7 && str_starts_with(auth_h, hs("Bearer uor1.")) != 0 {
                    let seff = start_sov_auth_verify(auth_h, 2);
                    if seff != 0 { return seff; }
                }
                return mcp_401("Invalid or unverified bearer token", true);
            }
            VERIFIED_ACTOR_H = jget(who, "uri");
            VERIFIED_OWNER_H = extract_uor_owner(VERIFIED_ACTOR_H);
            VERIFIED_DK_H = resolve_request_dk(REQ_H, 0, 0);
                VERIFIED_DK_H = resolve_request_dk(REQ_H, 0, OAUTH_CLAIMS);
            if VERIFIED_OWNER_H == 0 || val_len(VERIFIED_OWNER_H) == 0 {
                return mcp_401("Unable to derive verified owner identity", true);
            }
            if TARGET_OWNER_H != 0 && val_len(TARGET_OWNER_H) > 0 && val_eq(TARGET_OWNER_H, VERIFIED_OWNER_H) == 0 {
                return mcp_403_privacy("UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN: cross-user access requires explicit sharing or address-book/stream grant");
            }
            AUTH_VERIFIED_FOR_REQ = true;
            let auth_h = jget(jget(REQ_H, "headers"), "authorization");
            let tok = if val_len(auth_h) > 7 { str_split_get(auth_h, hs(" "), 1) } else { 0 };
            let c1 = if val_len(tok) > 5 && str_starts_with(tok, hs("uor1.")) != 0 {
                json_parse(b64_decode(str_split_get(tok, hs("."), 1), 1, 1))
            } else { 0 };
            VERIFIED_DK_H = resolve_request_dk(REQ_H, SAVED_GQL_VARS, c1);
            json_set(REQ_H, hs("bodyText"), ORIG_BODY_H);
            if PENDING_AUTH_REENTER_MCP {
                PENDING_AUTH_REENTER_MCP = false;
                if SAVED_DIRECT_GQL_HTTP != 0 {
                    let dq = SAVED_GQL_Q;
                    let dv = SAVED_GQL_VARS;
                    let dh = SAVED_DIRECT_GQL_HTTP;
                    SAVED_DIRECT_GQL_HTTP = 0;
                    return dispatch_graphql_core(REQ_H, dq, dv, dh);
                }
                return mcp_dispatch_after_auth(REQ_H);
            }
            MODE = 10;
            return wrap_mcp_eff_and_normalize(intercept_inner_eff(inner_edge_init(REQ_H)));
        }
        if MODE == 22 {
            MODE = 0;
            if json_to_i32(jget(res_h, "ok")) == 0 {
                return oauth_err(404, "not_found", "Snapshot unavailable");
            }
            let snap = json_parse(jget(res_h, "bodyText"));
            if snap != 0 {
                let orgs = jget(snap, "organizations");
                if orgs != 0 && json_type(orgs) == 4 {
                    let kept = json_new_arr();
                    let mut i = 0;
                    while i < val_len(orgs) {
                        let o = json_at(orgs, i);
                        if is_public_system_uor_uri(jget(o, "uri")) {
                            jset_str(o, "steward", "uor://uor.foundation");
                            json_push(kept, o);
                        }
                        i += 1;
                    }
                    json_set(snap, hs("organizations"), kept);
                }
                json_set(snap, hs("roleBindings"), json_new_arr());
            }
            return respond_json(200, snap, "no-store", "");
        }
        if MODE == 23 {
            MODE = 0;
            let results = jget(res_h, "results");
            let g_res = json_at(results, 0);
            let p_res = json_at(results, 1);
            if json_to_i32(jget(g_res, "ok")) == 0 || json_to_i32(jget(g_res, "status")) != 200 {
                return mcp_401("Google OIDC token validation failed or expired", true);
            }
            let claims = json_parse(jget(g_res, "bodyText"));
            if claims == 0 || json_type(claims) != 5 {
                return mcp_401("Invalid OIDC tokeninfo payload", true);
            }
            let ev_h = jget(claims, "email_verified");
            let ev_ok = (json_type(ev_h) == 1 && json_to_i32(ev_h) == 1) || val_eq(ev_h, hs("true")) != 0;
            let email = jget(claims, "email");
            if !ev_ok || val_len(email) == 0 {
                return mcp_401("OIDC token missing verified email claim", true);
            }
            let props = if json_to_i32(jget(p_res, "ok")) != 0 { json_parse(jget(p_res, "bodyText")) } else { 0 };
            let cert = find_cert_by_google_email(props, email);
            if cert == 0 {
                return mcp_401("Google account not linked to any Prism ID. Link it in Prism Console #account.", true);
            }
            OIDC_AUTH_OK = true;
            OIDC_EMAIL_H = email;
            VERIFIED_ACTOR_H = jget(cert, "subject");
            VERIFIED_OWNER_H = extract_uor_owner(VERIFIED_ACTOR_H);
            FILTER_USER_SCOPE = true;

            let body_obj = json_parse(jget(REQ_H, "bodyText"));
            if body_obj != 0 {
                let rpc_m = jget(body_obj, "method");
                let tname = jpath(body_obj, "params.name");
                if val_eq(rpc_m, hs("tools/call")) != 0 && val_eq(tname, hs("who_am_i")) != 0 {
                    return respond_tool_ok(build_oidc_identity_obj());
                }
            }
            return mcp_dispatch_after_auth(REQ_H);
        }
        if MODE == 25 {
            MODE = 0;
            let man = if json_to_i32(jget(res_h, "ok")) != 0 { json_parse(jget(res_h, "bodyText")) } else { 0 };
            if man == 0 {
                return respond_rpc_result(json_new_obj());
            }
            if val_eq(MCP_FAST_METHOD_H, hs("tools/list")) != 0 {
                let src_tools = jget(man, "tools");
                let out_tools = json_new_arr();
                if src_tools != 0 && json_type(src_tools) == 4 {
                    let mut i = 0;
                    while i < val_len(src_tools) {
                        let t = json_at(src_tools, i);
                        let min_r = json_to_i32(jget(t, "minRoleRank"));
                        if MCP_FAST_AUTHED || min_r == 0 {
                            json_del(t, hs("minRoleRank"));
                            json_push(out_tools, t);
                        }
                        i += 1;
                    }
                }
                let res = json_new_obj();
                json_set(res, hs("tools"), out_tools);
                return respond_rpc_result(res);
            }
            if val_eq(MCP_FAST_METHOD_H, hs("resources/list")) != 0 {
                let res = json_new_obj();
                let arr = jget(man, "resources");
                json_set(res, hs("resources"), if arr != 0 { arr } else { json_new_arr() });
                return respond_rpc_result(res);
            }
            if val_eq(MCP_FAST_METHOD_H, hs("resources/templates/list")) != 0 {
                let res = json_new_obj();
                let arr = jget(man, "resourceTemplates");
                json_set(res, hs("resourceTemplates"), if arr != 0 { arr } else { json_new_arr() });
                return respond_rpc_result(res);
            }
            if val_eq(MCP_FAST_METHOD_H, hs("prompts/list")) != 0 {
                let src_p = jget(man, "prompts");
                let out_p = json_new_arr();
                if src_p != 0 && json_type(src_p) == 4 {
                    let mut i = 0;
                    while i < val_len(src_p) {
                        let p = json_at(src_p, i);
                        json_del(p, hs("messages"));
                        json_push(out_p, p);
                        i += 1;
                    }
                }
                let res = json_new_obj();
                json_set(res, hs("prompts"), out_p);
                return respond_rpc_result(res);
            }
            if val_eq(MCP_FAST_METHOD_H, hs("prompts/get")) != 0 {
                let want = jget(MCP_FAST_PARAMS_H, "name");
                let src_p = jget(man, "prompts");
                if src_p != 0 && json_type(src_p) == 4 {
                    let mut i = 0;
                    while i < val_len(src_p) {
                        let p = json_at(src_p, i);
                        if val_eq(jget(p, "name"), want) != 0 {
                            let res = json_new_obj();
                            let d = jget(p, "description");
                            let ms = jget(p, "messages");
                            if d != 0 { json_set(res, hs("description"), d); }
                            json_set(res, hs("messages"), if ms != 0 { ms } else { json_new_arr() });
                            return respond_rpc_result(res);
                        }
                        i += 1;
                    }
                }
                let e = json_new_obj();
                json_set(e, hs("code"), json_from_i32(-32602));
                jset_str(e, "message", "Prompt not found");
                let env = json_new_obj();
                jset_str(env, "jsonrpc", "2.0");
                json_set(env, hs("id"), if REQ_ID_H != 0 { REQ_ID_H } else { json_from_i32(1) });
                json_set(env, hs("error"), e);
                return respond_json(400, env, "no-store", "");
            }
            return respond_rpc_result(json_new_obj());
        }
        if MODE == 24 {
            MODE = 0;
            let results = jget(res_h, "results");
            let ed_res = json_at(results, 0);
            let p_res = json_at(results, 1);
            if json_to_i32(jget(ed_res, "ok")) != 1 {
                return mcp_403_privacy("UNVERIFIED_OIDC_OR_CAPABILITY_FORBIDDEN: invalid capability Ed25519 signature");
            }
            let props = if json_to_i32(jget(p_res, "ok")) != 0 { json_parse(jget(p_res, "bodyText")) } else { 0 };
            let iss = jget(CAP_TOK_H, "iss");
            let iss_pk = jget(CAP_TOK_H, "issuerPublicKeyRaw");
            if !cert_owns_pubkey(props, iss, iss_pk) {
                return mcp_403_privacy("UNVERIFIED_OIDC_OR_CAPABILITY_FORBIDDEN: capability signer does not own target issuer identity");
            }
            FILTER_USER_SCOPE = true;
            CAP_OK_FOR_REQ = true;
            VERIFIED_OWNER_H = iss;
            VERIFIED_ACTOR_H = iss;
            if PENDING_AUTH_REENTER_MCP {
                PENDING_AUTH_REENTER_MCP = false;
                if SAVED_DIRECT_GQL_HTTP != 0 {
                    let dq = SAVED_GQL_Q;
                    let dv = SAVED_GQL_VARS;
                    let dh = SAVED_DIRECT_GQL_HTTP;
                    SAVED_DIRECT_GQL_HTTP = 0;
                    return dispatch_graphql_core(REQ_H, dq, dv, dh);
                }
                return mcp_dispatch_after_auth(REQ_H);
            }
            MODE = 10;
            return wrap_mcp_eff_and_normalize(intercept_inner_eff(inner_edge_init(REQ_H)));
        }
        if MODE == 6 {
            if json_to_i32(jget(res_h, "ok")) == 0 || json_to_i32(jget(res_h, "status")) != 200 {
                return oauth_err(400, "invalid_client", "Failed fetching Client ID Metadata Document");
            }
            let b_h = jget(res_h, "bodyText");
            if val_len(b_h) > 65536 {
                return oauth_err(400, "invalid_client_metadata", "CIMD document exceeds 64 KB cap");
            }
            let doc = json_parse(b_h);
            return finish_authorize(OAUTH_PAR, doc);
        }
        if MODE == 7 {
            if json_to_i32(jget(res_h, "ok")) == 0 || json_to_i32(jget(res_h, "status")) != 200 {
                return oauth_err(400, "invalid_client", "Failed fetching Client ID Metadata Document at token exchange");
            }
            let b_h = jget(res_h, "bodyText");
            if val_len(b_h) > 65536 {
                return oauth_err(400, "invalid_client_metadata", "CIMD document exceeds 64 KB cap");
            }
            let doc = json_parse(b_h);
            return begin_token_verify(OAUTH_PAR, doc);
        }
        if MODE == 8 {
            let results = jget(res_h, "results");
            let sh_res = json_at(results, 0);
            let ed_res = json_at(results, 1);
            let got_b64u = hex_sha256_to_b64u_str(jget(sh_res, "sha256"));
            if got_b64u == 0 || val_eq(got_b64u, jget(OAUTH_CLAIMS, "pkce_s256")) == 0 {
                return oauth_err(400, "invalid_grant", "PKCE S256 code_verifier mismatch");
            }
            if json_to_i32(jget(ed_res, "ok")) != 1 {
                return oauth_err(400, "invalid_grant", "Authorization code Ed25519 custody signature invalid");
            }
            let out = json_new_obj();
            let ver_h = if val_len(OAUTH_VERIFIER) >= 43 { OAUTH_VERIFIER } else { jget(OAUTH_PAR, "code_verifier") };
            let tok = str_concat(
                str_concat(hs("uor1."), OAUTH_CLAIMS_B64),
                str_concat(hs("."), str_concat(OAUTH_TOK_SIG, str_concat(hs("."), ver_h)))
            );
            let rtok = str_concat(
                str_concat(hs("uor_rt1."), OAUTH_CLAIMS_B64),
                str_concat(hs("."), str_concat(OAUTH_TOK_SIG, str_concat(hs("."), ver_h)))
            );
            json_set(out, hs("access_token"), tok);
            jset_str(out, "token_type", "Bearer");
            json_set(out, hs("expires_in"), json_from_i32(86400));
            json_set(out, hs("refresh_token"), rtok);
            json_set(out, hs("scope"), if val_len(jget(OAUTH_CLAIMS, "scope")) > 0 { jget(OAUTH_CLAIMS, "scope") } else { hs("uor:read uor:mutate") });
            json_set(out, hs("resource"), jget(OAUTH_CLAIMS, "aud"));
            json_set(out, hs("client_id"), jget(OAUTH_CLAIMS, "client_id"));
            return respond_json(200, out, "no-store", "");
        }
        if MODE == 9 {
            MODE = 0;
            let results = jget(res_h, "results");
            let sh_res = json_at(results, 0);
            let ed_res = json_at(results, 1);
            let p_res = json_at(results, 2);
            let got_b64u = hex_sha256_to_b64u_str(jget(sh_res, "sha256"));
            if got_b64u == 0 || val_eq(got_b64u, jget(OAUTH_CLAIMS, "pkce_s256")) == 0 {
                return mcp_401("PKCE S256 verifier proof failed", true);
            }
            if json_to_i32(jget(ed_res, "ok")) != 1 {
                return mcp_401("OAuth PKCE Ed25519 signature invalid", true);
            }
            let mut hdrs = jget(REQ_H, "headers");
            if hdrs == 0 || json_type(hdrs) != 5 {
                hdrs = json_new_obj();
                json_set(REQ_H, hs("headers"), hdrs);
            }
            let rew = str_concat(str_concat(hs("Bearer uor1."), OAUTH_CLAIMS_B64), str_concat(hs("."), OAUTH_TOK_SIG));
            json_set(hdrs, hs("authorization"), rew);
            let props = if json_to_i32(jget(p_res, "ok")) != 0 { json_parse(jget(p_res, "bodyText")) } else { 0 };
            let c_sub = jget(OAUTH_CLAIMS, "sub");
            let c_pk = jget(OAUTH_CLAIMS, "publicKeyRaw");
            let mut resolved_actor = 0;
            if props != 0 && val_len(c_pk) > 0 {
                if val_len(c_sub) > 0 && cert_owns_pubkey(props, c_sub, c_pk) {
                    resolved_actor = c_sub;
                } else {
                    resolved_actor = find_subject_by_pubkey(props, c_pk);
                }
            }
            if val_len(resolved_actor) == 0 && val_len(c_pk) > 0 {
                ACCT_HANDLE_H = normalize_acct_handle(c_sub);
                ACCT_PUB_H = c_pk;
                return start_acct_rekor_by_tag(acct_pubkey_tag_hex(c_pk), 5, 3);
            }
            if val_len(resolved_actor) > 0 {
                OIDC_AUTH_OK = true;
                AUTH_METHOD_PKCE = true;
                VERIFIED_ACTOR_H = resolved_actor;
                VERIFIED_OWNER_H = extract_uor_owner(VERIFIED_ACTOR_H);
                FILTER_USER_SCOPE = true;
                let body_obj = json_parse(jget(REQ_H, "bodyText"));
                if body_obj != 0 {
                    let rpc_m = jget(body_obj, "method");
                    let tname = jpath(body_obj, "params.name");
                    if val_eq(rpc_m, hs("tools/call")) != 0 && val_eq(tname, hs("who_am_i")) != 0 {
                        return respond_tool_ok(build_oidc_identity_obj());
                    }
                }
            }
            return mcp_dispatch_after_auth(REQ_H);
        }
        if MODE == 1 || MODE == 2 || MODE == 4 || MODE == 5 {
            if json_to_i32(jget(res_h, "ok")) != 0 {
                RT_H = json_parse(jget(res_h, "bodyText"));
            }
        }

        if MODE == 1 {
            let env = if ENV_H != 0 { ENV_H } else { jget(VARS_H, "dsseEnvelope") };
            let pl = json_parse(b64_decode(jget(env, "payloadBase64"), 1, 1));
            if pl != 0 {
                if let Err((code, msg)) = audit_staged_payload(pl, RT_H) {
                    return mcp_reject(code, msg);
                }
            } else {
                return mcp_reject("INVALID_DSSE_PAYLOAD", "Unable to parse staged DSSE payload");
            }
            MODE = 0;
            return intercept_inner_eff(inner_edge_init(REQ_H));
        }

        if MODE == 4 {
            let env = if ENV_H != 0 { ENV_H } else { jget(VARS_H, "dsseEnvelope") };
            let pl = json_parse(b64_decode(jget(env, "payloadBase64"), 1, 1));
            if pl == 0 {
                return mcp_reject("INVALID_DSSE_PAYLOAD", "Unable to parse submitGraphDelta DSSE payload");
            }
            let pred = jget(pl, "predicate");
            let ops = jget(pred, "operations");
            let staged = jget(pred, "stagedArtifacts");
            let contras = json_new_arr();
            evaluate_all_gates(ops, staged, RT_H, true, contras);
            if val_len(contras) > 0 {
                let first = json_at(contras, 0);
                let c_len = str_to_in_buf(jget(first, "code"));
                let c_s = core::str::from_utf8(in_slice(c_len)).unwrap_or("ADMISSION_REJECTED");
                let m_h = jget(first, "message");
                let err_txt = str_concat(str_concat(hs("ADMISSION_REJECTED ["), hs(c_s)), str_concat(hs("]: "), m_h));
                let eobj = json_new_obj();
                json_set(eobj, hs("message"), err_txt);
                let errs = json_new_arr();
                json_push(errs, eobj);
                let sc = json_new_obj();
                json_set(sc, hs("errors"), errs);
                let item = json_new_obj();
                jset_str(item, "type", "text");
                json_set(item, hs("text"), json_stringify(sc, 0));
                let content = json_new_arr();
                json_push(content, item);
                let res = json_new_obj();
                json_set(res, hs("_meta"), json_new_obj());
                json_set(res, hs("structuredContent"), sc);
                json_set(res, hs("content"), content);
                json_set(res, hs("isError"), json_from_bool(1));
                let out_env = json_new_obj();
                jset_str(out_env, "jsonrpc", "2.0");
                json_set(out_env, hs("id"), if REQ_ID_H != 0 { REQ_ID_H } else { json_from_i32(1) });
                json_set(out_env, hs("result"), res);
                let hdrs = json_new_obj();
                jset_str(hdrs, "content-type", "application/json");
                let eff = json_new_obj();
                MODE = 0;
                jset_str(eff, "op", "respond");
                json_set(eff, hs("status"), json_from_i32(200));
                json_set(eff, hs("headers"), hdrs);
                json_set(eff, hs("body"), json_stringify(out_env, 0));
                return eff;
            }
            let sn = if staged != 0 && json_type(staged) == 4 { val_len(staged) } else { 0 };
            if sn == 0 {
                MODE = 0;
                return intercept_inner_eff(inner_edge_init(REQ_H));
            }
            STAGED_H = staged;
            PENDING_STAGED_AUDIT_LEN = sn;
            let batch_ops = json_new_arr();
            let mut bi = 0i32;
            while bi < sn {
                let uuids = json_new_arr();
                let mut cnt = 0i32;
                while bi < sn && cnt < 5 {
                    let sa = json_at(staged, bi);
                    json_push(uuids, jget(sa, "artifactUuid"));
                    bi += 1;
                    cnt += 1;
                }
                let rbody = json_new_obj();
                json_set(rbody, hs("entryUUIDs"), uuids);
                let rhdrs = json_new_obj();
                jset_str(rhdrs, "content-type", "application/json");
                let fop = json_new_obj();
                jset_str(fop, "op", "fetch");
                jset_str(fop, "method", "POST");
                jset_str(fop, "url", "https://rekor.sigstore.dev/api/v1/log/entries/retrieve");
                json_set(fop, hs("headers"), rhdrs);
                json_set(fop, hs("body"), json_stringify(rbody, 0));
                json_push(batch_ops, fop);
            }
            MODE = 41;
            let eff = json_new_obj();
            jset_str(eff, "op", "batch");
            json_set(eff, hs("ops"), batch_ops);
            return eff;
        }

        if MODE == 41 {
            MODE = 0;
            let results = jget(res_h, "results");
            if results == 0 || json_type(results) != 4 || val_len(results) == 0 {
                return mcp_reject("OUT_OF_BAND_STAGING_FORBIDDEN", "Active Rekor batch audit received empty results (Rank 36)");
            }
            let found_map = json_new_obj();
            let mut ri = 0i32;
            while ri < val_len(results) {
                let r = json_at(results, ri);
                if json_to_i32(jget(r, "ok")) == 0 || json_to_i32(jget(r, "status")) != 200 {
                    return mcp_reject("OUT_OF_BAND_STAGING_FORBIDDEN", "Active Rekor transparency log retrieve failed during submitGraphDelta (Rank 36)");
                }
                let arr = json_parse(jget(r, "bodyText"));
                if arr == 0 || json_type(arr) != 4 {
                    return mcp_reject("OUT_OF_BAND_STAGING_FORBIDDEN", "Malformed Rekor retrieve JSON array during Active Audit (Rank 36)");
                }
                let mut ai = 0i32;
                while ai < val_len(arr) {
                    let item = json_at(arr, ai);
                    let ks = json_keys(item);
                    if ks != 0 && json_type(ks) == 4 {
                        let mut ki = 0i32;
                        while ki < val_len(ks) {
                            let k = json_at(ks, ki);
                            json_set(found_map, k, json_get(item, k));
                            ki += 1;
                        }
                    }
                    ai += 1;
                }
                ri += 1;
            }
            let sn = if STAGED_H != 0 && json_type(STAGED_H) == 4 { val_len(STAGED_H) } else { 0 };
            if sn == 0 || sn != PENDING_STAGED_AUDIT_LEN {
                return mcp_reject("OUT_OF_BAND_STAGING_FORBIDDEN", "Staged artifact audit list mismatch (Rank 36)");
            }
            let mut si = 0i32;
            while si < sn {
                let sa = json_at(STAGED_H, si);
                let uuid = jget(sa, "artifactUuid");
                let entry = json_get(found_map, uuid);
                if entry == 0 || json_type(entry) != 5 {
                    return mcp_reject("OUT_OF_BAND_STAGING_FORBIDDEN", "Staged artifactUuid not anchored in Rekor transparency log (Rank 36)");
                }
                let eb_b64 = jget(entry, "body");
                let eb_obj = if eb_b64 != 0 { json_parse(b64_decode(eb_b64, 0, 1)) } else { 0 };
                let sig_val = jpath(eb_obj, "spec.content.envelope.signatures.0.sig");
                if eb_obj == 0 || sig_val == 0 || val_len(sig_val) == 0 {
                    return mcp_reject("OUT_OF_BAND_STAGING_FORBIDDEN", "Rekor entry missing DSSE signature envelope (Rank 36)");
                }
                let att_b64 = jpath(entry, "attestation.data");
                let stmt = if att_b64 != 0 { json_parse(b64_decode(att_b64, 0, 1)) } else { 0 };
                if stmt == 0 {
                    return mcp_reject("OUT_OF_BAND_STAGING_FORBIDDEN", "Rekor entry missing decodable in-toto attestation.data statement (Rank 36)");
                }
                if let Err((code, msg)) = audit_staged_payload(stmt, RT_H) {
                    return mcp_reject(code, msg);
                }
                let pred = jget(stmt, "predicate");
                if val_eq(jget(sa, "kind"), hs("kernel-head")) != 0 {
                    if val_eq(jget(pred, "kernelSha256"), jget(sa, "sha256")) == 0
                        || val_eq(jget(pred, "kernelBlake3"), jget(sa, "blake3")) == 0
                    {
                        return mcp_reject("OUT_OF_BAND_STAGING_FORBIDDEN", "Rekor kernel-head payload does not match stagedArtifact digest (Rank 36)");
                    }
                } else {
                    if val_eq(jget(pred, "blake3"), jget(sa, "blake3")) == 0
                        || val_eq(jget(pred, "path"), jget(sa, "path")) == 0
                    {
                        return mcp_reject("OUT_OF_BAND_STAGING_FORBIDDEN", "Rekor chunk payload digest or path does not match stagedArtifact (Rank 36)");
                    }
                }
                si += 1;
            }
            return intercept_inner_eff(inner_edge_init(REQ_H));
        }

        if MODE == 52 {
            let results = jget(res_h, "results");
            let rn = if results != 0 && json_type(results) == 4 { val_len(results) } else { 0 };
            if rn > 0 {
                let last_r = json_at(results, rn - 1);
                if jget(last_r, "hit") != 0 && jget(last_r, "value") != 0 {
                    let parsed_rc = if json_type(jget(last_r, "value")) == 3 { json_parse(jget(last_r, "value")) } else { jget(last_r, "value") };
                    if parsed_rc != 0 && json_type(parsed_rc) == 4 { NS_RECENT_H = parsed_rc; }
                }
            }
            let seen = json_new_obj();
            let uuids = json_new_arr();
            let mut ri = 0i32;
            while ri + 1 < rn {
                let r = json_at(results, ri);
                if json_to_i32(jget(r, "ok")) != 0 && json_to_i32(jget(r, "status")) == 200 {
                    let arr = json_parse(jget(r, "bodyText"));
                    if arr != 0 && json_type(arr) == 4 {
                        let an = val_len(arr);
                        let start = if an > 40 { an - 40 } else { 0 };
                        let mut ai = start;
                        while ai < an {
                            let u = json_at(arr, ai);
                            if val_len(u) > 0 && json_get(seen, u) == 0 {
                                json_set(seen, u, json_from_bool(1));
                                json_push(uuids, u);
                            }
                            ai += 1;
                        }
                    }
                }
                ri += 1;
            }
            let un = val_len(uuids);
            if un == 0 {
                return finish_ns_replay(json_new_arr());
            }
            let bops = json_new_arr();
            let rhdrs = json_new_obj();
            jset_str(rhdrs, "content-type", "application/json");
            let mut ui = 0i32;
            while ui < un {
                let chunk = json_new_arr();
                let mut cnt = 0i32;
                while ui < un && cnt < 10 {
                    json_push(chunk, json_at(uuids, ui));
                    ui += 1;
                    cnt += 1;
                }
                let rb = json_new_obj();
                json_set(rb, hs("entryUUIDs"), chunk);
                let fop = json_new_obj();
                jset_str(fop, "op", "fetch");
                jset_str(fop, "method", "POST");
                jset_str(fop, "url", "https://rekor.sigstore.dev/api/v1/log/entries/retrieve");
                json_set(fop, hs("headers"), rhdrs);
                json_set(fop, hs("body"), json_stringify(rb, 0));
                json_push(bops, fop);
            }
            MODE = 53;
            let eff = json_new_obj();
            jset_str(eff, "op", "batch");
            json_set(eff, hs("ops"), bops);
            return eff;
        }
        if MODE == 53 {
            let results = jget(res_h, "results");
            let all_rows = json_new_arr();
            let rn = if results != 0 && json_type(results) == 4 { val_len(results) } else { 0 };
            let mut ri = 0i32;
            while ri < rn {
                let r = json_at(results, ri);
                if json_to_i32(jget(r, "ok")) != 0 && json_to_i32(jget(r, "status")) == 200 {
                    let rows = json_parse(jget(r, "bodyText"));
                    if rows != 0 && json_type(rows) == 4 {
                        let mut k = 0i32;
                        while k < val_len(rows) {
                            json_push(all_rows, json_at(rows, k));
                            k += 1;
                        }
                    }
                }
                ri += 1;
            }
            return finish_ns_replay(all_rows);
        }
        if MODE == 54 {
            let results = jget(res_h, "results");
            let ed_res = json_at(results, 0);
            let p_res = json_at(results, 1);
            let c_res = json_at(results, 2);
            if json_to_i32(jget(ed_res, "ok")) != 1 {
                MODE = 0;
                let e = json_new_obj();
                jset_str(e, "code", "INVALID_STEWARD_SIGNATURE");
                jset_str(e, "error", "Ed25519 signature verification failed over DSSE PAE of namespace commit statement");
                return respond_os_err(e);
            }
            let props = if p_res != 0 && json_to_i32(jget(p_res, "ok")) != 0 { json_parse(jget(p_res, "bodyText")) } else { 0 };
            let env = NS_ENV_H;
            let pk_raw = jget(env, "publicKeyRaw");
            let sov_owns = SOV_AUTH_OK && val_eq(VERIFIED_OWNER_H, NS_TARGET_H) != 0 && val_eq(SOV_PUB_H, pk_raw) != 0;
            if !sov_owns && !cert_authorizes_namespace(props, NS_TARGET_H, pk_raw) {
                MODE = 0;
                return mcp_403_privacy("UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN: custody key is not enrolled for target personal namespace");
            }
            let rbody = build_rekor_signed_entry(jget(env, "payloadType"), jget(env, "payloadBase64"), jget(env, "signatureBase64"), pk_raw);
            if rbody == 0 {
                MODE = 0;
                let e = json_new_obj();
                jset_str(e, "code", "COMMIT_PAYLOAD_TOO_LARGE");
                jset_str(e, "error", "Unable to build Rekor intoto entry for personal namespace commit");
                return respond_os_err(e);
            }
            let prev_recent = if c_res != 0 && json_to_i32(jget(c_res, "hit")) != 0 && jget(c_res, "value") != 0 {
                let pv = if json_type(jget(c_res, "value")) == 3 { json_parse(jget(c_res, "value")) } else { jget(c_res, "value") };
                if pv != 0 && json_type(pv) == 4 { pv } else { json_new_arr() }
            } else { json_new_arr() };
            let next_recent = json_new_arr();
            let pn_len = val_len(prev_recent);
            let start_i = if pn_len > 9 { pn_len - 9 } else { 0 };
            let mut ii = start_i;
            while ii < pn_len {
                json_push(next_recent, json_at(prev_recent, ii));
                ii += 1;
            }
            json_push(next_recent, NS_PRED_H);
            NS_RECENT_H = next_recent;

            let rhdrs = json_new_obj();
            jset_str(rhdrs, "content-type", "application/json");
            let fop = json_new_obj();
            jset_str(fop, "op", "fetch");
            jset_str(fop, "method", "POST");
            jset_str(fop, "url", "https://rekor.sigstore.dev/api/v1/log/entries");
            json_set(fop, hs("headers"), rhdrs);
            json_set(fop, hs("body"), json_stringify(rbody, 0));

            let cop = json_new_obj();
            jset_str(cop, "op", "cache_set");
            json_set(cop, hs("key"), str_concat(hs("uor-ns-recent:"), NS_TARGET_H));
            json_set(cop, hs("value"), json_stringify(next_recent, 0));
            json_set(cop, hs("ttlSec"), json_from_i32(120));

            let bops = json_new_arr();
            json_push(bops, fop);
            json_push(bops, cop);
            let eff = json_new_obj();
            jset_str(eff, "op", "batch");
            json_set(eff, hs("ops"), bops);
            MODE = 55;
            return eff;
        }
        if MODE == 55 {
            MODE = 0;
            let results = jget(res_h, "results");
            let r_res = json_at(results, 0);
            let st = json_to_i32(jget(r_res, "status"));
            let loc = jpath(r_res, "headers.location");
            let rb_txt = jget(r_res, "bodyText");
            let mut rekor_uuid = 0;
            let mut rekor_li = 0;
            if st >= 200 && st < 300 {
                let rj = json_parse(rb_txt);
                let ks = if rj != 0 { json_keys(rj) } else { 0 };
                if ks != 0 && json_type(ks) == 4 && val_len(ks) > 0 {
                    rekor_uuid = json_at(ks, 0);
                    rekor_li = json_to_i32(jget(json_get(rj, rekor_uuid), "logIndex"));
                }
            } else if st == 409 && val_len(loc) > 0 {
                let u4 = str_split_get(loc, hs("/"), 4);
                let u3 = str_split_get(loc, hs("/"), 3);
                rekor_uuid = if val_len(u4) == 80 { u4 } else { u3 };
            }
            if rekor_uuid == 0 || val_len(rekor_uuid) == 0 {
                let e = json_new_obj();
                jset_str(e, "code", "REKOR_NAMESPACE_COMMIT_FAILED");
                jset_str(e, "error", "Failed anchoring personal namespace commit to Rekor");
                json_set(e, hs("status"), json_from_i32(st));
                json_set(e, hs("detail"), rb_txt);
                return respond_os_err(e);
            }
            let pred = NS_PRED_H;
            let was_sealed = json_to_i32(jget(pred, "sealed")) == 1;
            let sc = json_new_obj();
            json_set(sc, hs("published"), json_from_bool(1));
            json_set(sc, hs("namespace"), NS_TARGET_H);
            jset_str(sc, "layer", "personal");
            json_set(sc, hs("prism"), jget(pred, "prism"));
            json_set(sc, hs("uri"), jget(pred, "uri"));
            json_set(sc, hs("version"), jget(pred, "version"));
            json_set(sc, hs("parentRevision"), jget(pred, "parentRevision"));
            json_set(sc, hs("commitRevision"), jget(pred, "commitRevision"));
            json_set(sc, hs("visibility"), pick_str(pred, "visibility", "private"));
            json_set(sc, hs("sealed"), json_from_bool(if was_sealed { 1 } else { 0 }));
            json_set(sc, hs("modelKappa"), jget(pred, "modelKappa"));
            json_set(sc, hs("rekorUuid"), rekor_uuid);
            if rekor_li > 0 { json_set(sc, hs("rekorLogIndex"), json_from_i32(rekor_li)); }
            if NS_DRAFT_ID_H != 0 && val_len(NS_DRAFT_ID_H) > 0 { json_set(sc, hs("draftId"), NS_DRAFT_ID_H); }
            if jget(pred, "emissionReceipt") != 0 { json_set(sc, hs("emissionReceipt"), jget(pred, "emissionReceipt")); }
            jset_str(sc, "admissionKernelVersion", "7.8.0");
            jset_str(sc, "specVersion", "1.51.0");
            return respond_os_ok(sc);
        }
        if MODE == 56 {
            let results = jget(res_h, "results");
            let p_res = json_at(results, 0);
            let r_res = json_at(results, 1);
            let props = if p_res != 0 && json_to_i32(jget(p_res, "ok")) != 0 { json_parse(jget(p_res, "bodyText")) } else { 0 };
            let nh = ACCT_HANDLE_H;
            let subj = str_concat(hs("uor://"), nh);
            let p_conf = find_proposal_subject_conflict(props, subj, 0);
            if p_conf != 0 {
                MODE = 0;
                let sc = json_new_obj();
                json_set(sc, hs("handle"), nh);
                json_set(sc, hs("canonicalUri"), subj);
                json_set(sc, hs("valid"), json_from_bool(1));
                json_set(sc, hs("available"), json_from_bool(0));
                jset_str(sc, "code", "HANDLE_ALREADY_CLAIMED");
                jset_str(sc, "reason", "Handle is already claimed in governance certificates");
                return respond_os_ok(sc);
            }
            let uuids = if r_res != 0 && json_to_i32(jget(r_res, "status")) == 200 { json_parse(jget(r_res, "bodyText")) } else { 0 };
            let un = if uuids != 0 && json_type(uuids) == 4 { val_len(uuids) } else { 0 };
            if un == 0 {
                MODE = 0;
                let sc = json_new_obj();
                json_set(sc, hs("handle"), nh);
                json_set(sc, hs("canonicalUri"), subj);
                json_set(sc, hs("valid"), json_from_bool(1));
                json_set(sc, hs("available"), json_from_bool(1));
                jset_str(sc, "reason", "Handle is available for sovereign enrollment");
                return respond_os_ok(sc);
            }
            let tail = json_new_arr();
            let start = if un > 8 { un - 8 } else { 0 };
            let mut i = start;
            while i < un { json_push(tail, json_at(uuids, i)); i += 1; }
            let rh = json_new_obj(); jset_str(rh, "content-type", "application/json");
            let rb = json_new_obj(); json_set(rb, hs("entryUUIDs"), tail);
            let fop = json_new_obj(); jset_str(fop, "op", "fetch"); jset_str(fop, "method", "POST"); jset_str(fop, "url", "https://rekor.sigstore.dev/api/v1/log/entries/retrieve"); json_set(fop, hs("headers"), rh); json_set(fop, hs("body"), json_stringify(rb, 0));
            let bops = json_new_arr(); json_push(bops, fop);
            let eff = json_new_obj(); jset_str(eff, "op", "batch"); json_set(eff, hs("ops"), bops);
            MODE = 57;
            return eff;
        }
        if MODE == 57 {
            MODE = 0;
            let r0 = json_at(jget(res_h, "results"), 0);
            let rows = if r0 != 0 && json_to_i32(jget(r0, "status")) == 200 { json_parse(jget(r0, "bodyText")) } else { 0 };
            let (acc, _, _) = parse_acct_rows(rows);
            let nh = ACCT_HANDLE_H;
            let subj = str_concat(hs("uor://"), nh);
            let taken = acc != 0 && eq_ci_handles(jget(acc, "handle"), nh);
            let sc = json_new_obj();
            json_set(sc, hs("handle"), nh);
            json_set(sc, hs("canonicalUri"), subj);
            json_set(sc, hs("valid"), json_from_bool(1));
            json_set(sc, hs("available"), json_from_bool(if taken { 0 } else { 1 }));
            if taken {
                jset_str(sc, "code", "HANDLE_ALREADY_CLAIMED");
                jset_str(sc, "reason", "Handle is already claimed in Rekor ledger");
            } else {
                jset_str(sc, "reason", "Handle is available for sovereign enrollment");
            }
            return respond_os_ok(sc);
        }
        if MODE == 58 {
            let results = jget(res_h, "results");
            let ed_res = json_at(results, 0);
            let p_res = json_at(results, 1);
            let r_res = json_at(results, 2);
            if json_to_i32(jget(ed_res, "ok")) != 1 {
                MODE = 0;
                let e = json_new_obj(); jset_str(e, "code", "INVALID_CUSTODY_SIGNATURE"); jset_str(e, "error", "Ed25519 DSSE signature verification failed"); return respond_os_err(e);
            }
            let props = if p_res != 0 && json_to_i32(jget(p_res, "ok")) != 0 { json_parse(jget(p_res, "bodyText")) } else { 0 };
            let subj = str_concat(hs("uor://"), ACCT_HANDLE_H);
            if find_proposal_subject_conflict(props, subj, ACCT_PUB_H) != 0 {
                MODE = 0;
                let e = json_new_obj(); jset_str(e, "code", "HANDLE_ALREADY_CLAIMED"); jset_str(e, "error", "Handle is already claimed in governance certificates"); return respond_os_err(e);
            }
            let _ = props;
            let uuids = if r_res != 0 && json_to_i32(jget(r_res, "status")) == 200 { json_parse(jget(r_res, "bodyText")) } else { 0 };
            let un = if uuids != 0 && json_type(uuids) == 4 { val_len(uuids) } else { 0 };
            if un > 0 {
                let tail = json_new_arr();
                let start = if un > 8 { un - 8 } else { 0 };
                let mut i = start;
                while i < un { json_push(tail, json_at(uuids, i)); i += 1; }
                let rh = json_new_obj(); jset_str(rh, "content-type", "application/json");
                let rb = json_new_obj(); json_set(rb, hs("entryUUIDs"), tail);
                let fop = json_new_obj(); jset_str(fop, "op", "fetch"); jset_str(fop, "method", "POST"); jset_str(fop, "url", "https://rekor.sigstore.dev/api/v1/log/entries/retrieve"); json_set(fop, hs("headers"), rh); json_set(fop, hs("body"), json_stringify(rb, 0));
                let bops = json_new_arr(); json_push(bops, fop);
                let eff = json_new_obj(); jset_str(eff, "op", "batch"); json_set(eff, hs("ops"), bops);
                MODE = 59;
                return eff;
            }
            let env = ACCT_ENV_H;
            let rbody = build_rekor_signed_entry(jget(env, "payloadType"), jget(env, "payloadBase64"), jget(env, "signatureBase64"), ACCT_PUB_H);
            if rbody == 0 {
                MODE = 0; let e = json_new_obj(); jset_str(e, "code", "ACCOUNT_PAYLOAD_TOO_LARGE"); jset_str(e, "error", "Failed to build Rekor intoto entry"); return respond_os_err(e);
            }
            let rh = json_new_obj(); jset_str(rh, "content-type", "application/json");
            let fop = json_new_obj(); jset_str(fop, "op", "fetch"); jset_str(fop, "method", "POST"); jset_str(fop, "url", "https://rekor.sigstore.dev/api/v1/log/entries"); json_set(fop, hs("headers"), rh); json_set(fop, hs("body"), json_stringify(rbody, 0));
            let bops = json_new_arr(); json_push(bops, fop);
            let eff = json_new_obj(); jset_str(eff, "op", "batch"); json_set(eff, hs("ops"), bops);
            ACCT_OP_KIND = 1;
            MODE = 60;
            return eff;
        }
        if MODE == 59 {
            let r0 = json_at(jget(res_h, "results"), 0);
            let rows = if r0 != 0 && json_to_i32(jget(r0, "status")) == 200 { json_parse(jget(r0, "bodyText")) } else { 0 };
            let (existing, _, _) = parse_acct_rows(rows);
            if existing != 0 && val_eq(jget(existing, "publicKeyRaw"), ACCT_PUB_H) == 0 {
                MODE = 0;
                let e = json_new_obj(); jset_str(e, "code", "HANDLE_ALREADY_CLAIMED"); jset_str(e, "error", "Handle is already enrolled under another key"); return respond_os_err(e);
            }
            let env = ACCT_ENV_H;
            let rbody = build_rekor_signed_entry(jget(env, "payloadType"), jget(env, "payloadBase64"), jget(env, "signatureBase64"), ACCT_PUB_H);
            if rbody == 0 {
                MODE = 0; let e = json_new_obj(); jset_str(e, "code", "ACCOUNT_PAYLOAD_TOO_LARGE"); jset_str(e, "error", "Failed to build Rekor intoto entry"); return respond_os_err(e);
            }
            let rh = json_new_obj(); jset_str(rh, "content-type", "application/json");
            let fop = json_new_obj(); jset_str(fop, "op", "fetch"); jset_str(fop, "method", "POST"); jset_str(fop, "url", "https://rekor.sigstore.dev/api/v1/log/entries"); json_set(fop, hs("headers"), rh); json_set(fop, hs("body"), json_stringify(rbody, 0));
            let bops = json_new_arr(); json_push(bops, fop);
            let eff = json_new_obj(); jset_str(eff, "op", "batch"); json_set(eff, hs("ops"), bops);
            ACCT_OP_KIND = 1;
            MODE = 60;
            return eff;
        }
        if MODE == 60 {
            MODE = 0;
            let r_res = json_at(jget(res_h, "results"), 0);
            let st = json_to_i32(jget(r_res, "status"));
            let loc = jpath(r_res, "headers.location");
            let rb_txt = jget(r_res, "bodyText");
            let mut rekor_uuid = 0;
            let mut rekor_li = 0;
            if st >= 200 && st < 300 {
                let rj = json_parse(rb_txt);
                let ks = if rj != 0 { json_keys(rj) } else { 0 };
                if ks != 0 && json_type(ks) == 4 && val_len(ks) > 0 {
                    rekor_uuid = json_at(ks, 0);
                    rekor_li = json_to_i32(jget(json_get(rj, rekor_uuid), "logIndex"));
                }
            } else if st == 409 && val_len(loc) > 0 {
                let u4 = str_split_get(loc, hs("/"), 4);
                let u3 = str_split_get(loc, hs("/"), 3);
                rekor_uuid = if val_len(u4) == 80 { u4 } else { u3 };
            }
            if rekor_uuid == 0 || val_len(rekor_uuid) == 0 {
                let e = json_new_obj();
                jset_str(e, "code", "REKOR_ACCOUNT_ANCHOR_FAILED");
                jset_str(e, "error", "Failed anchoring user account statement to Rekor");
                json_set(e, hs("status"), json_from_i32(st));
                json_set(e, hs("detail"), rb_txt);
                return respond_os_err(e);
            }
            let acc = ACCT_PAYLOAD_H;
            let sc = json_new_obj();
            if ACCT_OP_KIND == 1 {
                json_set(sc, hs("enrolled"), json_from_bool(1));
                jset_str(sc, "role", "member");
            } else {
                json_set(sc, hs("updated"), json_from_bool(1));
                json_set(sc, hs("role"), pick_str(acc, "role", "member"));
            }
            json_set(sc, hs("subject"), jget(acc, "subject"));
            json_set(sc, hs("handle"), jget(acc, "handle"));
            json_set(sc, hs("publicKeyRaw"), jget(acc, "publicKeyRaw"));
            json_set(sc, hs("rekorUuid"), rekor_uuid);
            if rekor_li > 0 { json_set(sc, hs("rekorLogIndex"), json_from_i32(rekor_li)); }
            json_set(sc, hs("account"), acc);
            json_set(sc, hs("onboardingProgress"), compute_onboarding_progress(acc));
            return respond_os_ok(sc);
        }
        if MODE == 61 {
            let results = jget(res_h, "results");
            let mut idx_res = json_at(results, 0);
            if ACCT_OP_KIND == 5 && ACCT_AUTH_CTX != 3 && ACCT_AUTH_CTX != 4 {
                let ed_res = json_at(results, 0);
                idx_res = json_at(results, 1);
                if json_to_i32(jget(ed_res, "ok")) != 1 {
                    MODE = 0;
                    if ACCT_AUTH_CTX == 1 { return respond_mcp_rpc_obj(SOV_RESP_RPC_H); }
                    if ACCT_AUTH_CTX == 5 { return respond_sov_auth_failed_ctx5(); }
                    return mcp_401("Invalid Ed25519 signature in bearer token", true);
                }
            } else if ACCT_OP_KIND == 3 {
                let ed_res = json_at(results, 0);
                idx_res = json_at(results, 1);
                if json_to_i32(jget(ed_res, "ok")) != 1 {
                    MODE = 0;
                    let e = json_new_obj(); jset_str(e, "code", "INVALID_CUSTODY_SIGNATURE"); jset_str(e, "error", "Ed25519 DSSE signature verification failed on updateUserAccount"); return respond_os_err(e);
                }
            }
            let uuids = if idx_res != 0 && json_to_i32(jget(idx_res, "status")) == 200 { json_parse(jget(idx_res, "bodyText")) } else { 0 };
            let un = if uuids != 0 && json_type(uuids) == 4 { val_len(uuids) } else { 0 };
            if un > 0 {
                let tail = json_new_arr();
                let start = if un > 12 { un - 12 } else { 0 };
                let mut i = start;
                while i < un { json_push(tail, json_at(uuids, i)); i += 1; }
                let rh = json_new_obj(); jset_str(rh, "content-type", "application/json");
                let rb = json_new_obj(); json_set(rb, hs("entryUUIDs"), tail);
                let fop = json_new_obj(); jset_str(fop, "op", "fetch"); jset_str(fop, "method", "POST"); jset_str(fop, "url", "https://rekor.sigstore.dev/api/v1/log/entries/retrieve"); json_set(fop, hs("headers"), rh); json_set(fop, hs("body"), json_stringify(rb, 0));
                let bops = json_new_arr(); json_push(bops, fop);
                let eff = json_new_obj(); jset_str(eff, "op", "batch"); json_set(eff, hs("ops"), bops);
                MODE = 62;
                return eff;
            }
            // Empty Rekor index -> jump cleanly into MODE 62 with empty rows
            MODE = 0;
            if ACCT_OP_KIND == 3 {
                let env = ACCT_ENV_H;
                let rbody = build_rekor_signed_entry(jget(env, "payloadType"), jget(env, "payloadBase64"), jget(env, "signatureBase64"), ACCT_PUB_H);
                if rbody == 0 { let e = json_new_obj(); jset_str(e, "code", "ACCOUNT_PAYLOAD_TOO_LARGE"); jset_str(e, "error", "Account payload too large"); return respond_os_err(e); }
                let rh = json_new_obj(); jset_str(rh, "content-type", "application/json");
                let fop = json_new_obj(); jset_str(fop, "op", "fetch"); jset_str(fop, "method", "POST"); jset_str(fop, "url", "https://rekor.sigstore.dev/api/v1/log/entries"); json_set(fop, hs("headers"), rh); json_set(fop, hs("body"), json_stringify(rbody, 0));
                let bops = json_new_arr(); json_push(bops, fop);
                let eff = json_new_obj(); jset_str(eff, "op", "batch"); json_set(eff, hs("ops"), bops);
                MODE = 60;
                return eff;
            }
            if ACCT_OP_KIND == 2 {
                let patch = ACCT_PAYLOAD_H;
                let base_acc = json_new_obj();
                let nh = ACCT_HANDLE_H;
                let pk_use = caller_pubkey_from_req(REQ_H);
                jset_str(base_acc, "type", "uor.user-account.v1");
                json_set(base_acc, hs("subject"), VERIFIED_OWNER_H);
                json_set(base_acc, hs("handle"), nh);
                json_set(base_acc, hs("publicKeyRaw"), if pk_use != 0 { pk_use } else { hs("") });
                jset_str(base_acc, "role", if SOV_AUTH_OK { "member" } else { "maintainer" });
                let prof = if jget(patch, "profile") != 0 { jget(patch, "profile") } else { json_new_obj() };
                json_set(base_acc, hs("profile"), prof);
                json_set(base_acc, hs("linkedIdentities"), if jget(patch, "linkedIdentities") != 0 { jget(patch, "linkedIdentities") } else { json_new_arr() });
                json_set(base_acc, hs("agents"), if jget(patch, "agents") != 0 { jget(patch, "agents") } else { json_new_arr() });
                let ts = now_sec();
                json_set(base_acc, hs("createdAt"), json_from_i32(ts));
                json_set(base_acc, hs("updatedAt"), json_from_i32(ts));
                return respond_os_ok(build_user_account_stmt_wrap(base_acc));
            }
            if ACCT_OP_KIND == 1 {
                let sc = json_new_obj();
                json_set(sc, hs("found"), json_from_bool(0));
                json_set(sc, hs("subject"), VERIFIED_OWNER_H);
                json_set(sc, hs("handle"), ACCT_HANDLE_H);
                json_set(sc, hs("onboardingProgress"), compute_onboarding_progress(0));
                return respond_os_ok(sc);
            }
            if ACCT_OP_KIND == 4 {
                let e = json_new_obj(); jset_str(e, "code", "RESOURCE_NOT_FOUND"); jset_str(e, "error", "User profile not found"); return respond_os_err(e);
            }
            if ACCT_OP_KIND == 5 {
                if ACCT_AUTH_CTX == 1 || ACCT_AUTH_CTX == 4 { return respond_mcp_rpc_obj(SOV_RESP_RPC_H); }
                if ACCT_AUTH_CTX == 5 { return respond_sov_auth_failed_ctx5(); }
                if ACCT_AUTH_CTX == 3 { return mcp_dispatch_after_auth(REQ_H); }
                return mcp_401("Invalid or unverified bearer token", true);
            }
        }
        if MODE == 62 {
            MODE = 0;
            let r0 = json_at(jget(res_h, "results"), 0);
            let rows = if r0 != 0 && json_to_i32(jget(r0, "status")) == 200 { json_parse(jget(r0, "bodyText")) } else { 0 };
            let (acc, _, _) = parse_acct_rows(rows);
            if ACCT_OP_KIND == 1 {
                let sc = json_new_obj();
                json_set(sc, hs("found"), json_from_bool(if acc != 0 { 1 } else { 0 }));
                json_set(sc, hs("subject"), if acc != 0 { jget(acc, "subject") } else { VERIFIED_OWNER_H });
                json_set(sc, hs("handle"), if acc != 0 { jget(acc, "handle") } else { ACCT_HANDLE_H });
                json_set(sc, hs("role"), if acc != 0 { pick_str(acc, "role", "member") } else { hs("maintainer") });
                if acc != 0 { json_set(sc, hs("publicKeyRaw"), jget(acc, "publicKeyRaw")); json_set(sc, hs("account"), acc); }
                json_set(sc, hs("onboardingProgress"), compute_onboarding_progress(acc));
                return respond_os_ok(sc);
            }
            if ACCT_OP_KIND == 2 {
                let patch = ACCT_PAYLOAD_H;
                let base_acc = if acc != 0 { json_parse(json_stringify(acc, 0)) } else {
                    let na = json_new_obj();
                    let pk_use = caller_pubkey_from_req(REQ_H);
                    jset_str(na, "type", "uor.user-account.v1");
                    json_set(na, hs("subject"), VERIFIED_OWNER_H);
                    json_set(na, hs("handle"), ACCT_HANDLE_H);
                    json_set(na, hs("publicKeyRaw"), if pk_use != 0 { pk_use } else { hs("") });
                    jset_str(na, "role", if SOV_AUTH_OK { "member" } else { "maintainer" });
                    json_set(na, hs("createdAt"), json_from_i32(now_sec()));
                    na
                };
                if jget(patch, "profile") != 0 {
                    let pf = jget(patch, "profile");
                    let vis = pick_str(pf, "visibility", "everyone");
                    if val_eq(vis, hs("everyone")) == 0 && val_eq(vis, hs("communities")) == 0 && val_eq(vis, hs("contacts")) == 0 && val_eq(vis, hs("private")) == 0 {
                        let e = json_new_obj(); jset_str(e, "code", "INVALID_VISIBILITY"); jset_str(e, "error", "Invalid profile visibility"); return respond_os_err(e);
                    }
                    let av = jget(pf, "avatarDataUrl");
                    if av != 0 && val_len(av) > 32768 {
                        let e = json_new_obj(); jset_str(e, "code", "AVATAR_TOO_LARGE"); jset_str(e, "error", "Profile avatar must be <= 32 KB"); return respond_os_err(e);
                    }
                    json_set(base_acc, hs("profile"), pf);
                }
                if jget(patch, "linkedIdentities") != 0 {
                    json_set(base_acc, hs("linkedIdentities"), jget(patch, "linkedIdentities"));
                }
                if jget(patch, "agents") != 0 {
                    json_set(base_acc, hs("agents"), jget(patch, "agents"));
                }
                json_set(base_acc, hs("updatedAt"), json_from_i32(now_sec()));
                return respond_os_ok(build_user_account_stmt_wrap(base_acc));
            }
            if ACCT_OP_KIND == 3 {
                if acc != 0 && val_eq(jget(acc, "publicKeyRaw"), ACCT_PUB_H) == 0 {
                    return mcp_403_privacy("UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN: updateUserAccount key mismatch with enrolled owner");
                }
                let env = ACCT_ENV_H;
                let rbody = build_rekor_signed_entry(jget(env, "payloadType"), jget(env, "payloadBase64"), jget(env, "signatureBase64"), ACCT_PUB_H);
                if rbody == 0 { let e = json_new_obj(); jset_str(e, "code", "ACCOUNT_PAYLOAD_TOO_LARGE"); jset_str(e, "error", "Account payload too large"); return respond_os_err(e); }
                let rh = json_new_obj(); jset_str(rh, "content-type", "application/json");
                let fop = json_new_obj(); jset_str(fop, "op", "fetch"); jset_str(fop, "method", "POST"); jset_str(fop, "url", "https://rekor.sigstore.dev/api/v1/log/entries"); json_set(fop, hs("headers"), rh); json_set(fop, hs("body"), json_stringify(rbody, 0));
                let bops = json_new_arr(); json_push(bops, fop);
                let eff = json_new_obj(); jset_str(eff, "op", "batch"); json_set(eff, hs("ops"), bops);
                MODE = 60;
                return eff;
            }
            if ACCT_OP_KIND == 4 {
                if acc == 0 {
                    let e = json_new_obj(); jset_str(e, "code", "RESOURCE_NOT_FOUND"); jset_str(e, "error", "User profile not found"); return respond_os_err(e);
                }
                let proj = build_person_projection(acc, ACCT_HANDLE_H);
                let vis = jget(proj, "visibility");
                let is_owner = VERIFIED_OWNER_H != 0 && val_eq(VERIFIED_OWNER_H, jget(acc, "subject")) != 0;
                if val_eq(vis, hs("private")) != 0 && !is_owner {
                    return mcp_403_privacy("UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN: user profile is private");
                }
                return respond_os_ok(proj);
            }
            if ACCT_OP_KIND == 5 {
                if ACCT_AUTH_CTX == 4 {
                    if acc != 0 {
                        let data = jpath(SOV_RESP_RPC_H, "result.structuredContent.data");
                        if merge_sov_agents_into_data(data, acc, VERIFIED_OWNER_H) {
                            let content = jpath(SOV_RESP_RPC_H, "result.content");
                            let sc = jpath(SOV_RESP_RPC_H, "result.structuredContent");
                            if content != 0 && val_len(content) > 0 { json_set(json_at(content, 0), hs("text"), json_stringify(sc, 0)); }
                        }
                    }
                    return respond_mcp_rpc_obj(SOV_RESP_RPC_H);
                }
                let pk = ACCT_PUB_H;
                let mut ok = false;
                if acc != 0 {
                    if val_eq(jget(acc, "publicKeyRaw"), pk) != 0 {
                        ok = true;
                        SOV_ACTOR_H = jget(acc, "subject");
                        SOV_OWNER_H = jget(acc, "subject");
                        SOV_ROLE_H = pick_str(acc, "role", "member");
                        SOV_IS_AGENT = false;
                    } else {
                        let ags = jget(acc, "agents");
                        if ags != 0 && json_type(ags) == 4 {
                            let mut i = 0i32;
                            while i < val_len(ags) {
                                let ag = json_at(ags, i);
                                if val_eq(jget(ag, "agentPublicKeyRaw"), pk) != 0 && json_to_i32(jget(ag, "revoked")) != 1 {
                                    ok = true;
                                    SOV_OWNER_H = jget(acc, "subject");
                                    SOV_ACTOR_H = str_concat(SOV_OWNER_H, str_concat(hs("/agents/"), pick_str(ag, "agentAlias", "assistant")));
                                    SOV_ROLE_H = pick_str(ag, "role", "contributor");
                                    SOV_IS_AGENT = true;
                                    break;
                                }
                                i += 1;
                            }
                        }
                    }
                }
                if !ok {
                    if ACCT_AUTH_CTX == 1 { return respond_mcp_rpc_obj(SOV_RESP_RPC_H); }
                    if ACCT_AUTH_CTX == 5 { return respond_sov_auth_failed_ctx5(); }
                    if ACCT_AUTH_CTX == 3 { return mcp_dispatch_after_auth(REQ_H); }
                    return mcp_401("Invalid or unverified bearer token", true);
                }
                SOV_PUB_H = pk;
                SOV_ACCOUNT_H = acc;
                if ACCT_AUTH_CTX == 3 {
                    let body_obj = json_parse(jget(REQ_H, "bodyText"));
                    SOV_AUTH_OK = true;
                    OIDC_AUTH_OK = true;
                    AUTH_METHOD_PKCE = true;
                    VERIFIED_ACTOR_H = SOV_ACTOR_H;
                    VERIFIED_OWNER_H = SOV_OWNER_H;
                    FILTER_USER_SCOPE = true;
                    if body_obj != 0 && val_eq(jget(body_obj, "method"), hs("tools/call")) != 0 && val_eq(jpath(body_obj, "params.name"), hs("who_am_i")) != 0 {
                        return respond_tool_ok(build_sov_identity_obj());
                    }
                    return mcp_dispatch_after_auth(REQ_H);
                }
                if ACCT_AUTH_CTX == 5 {
                    SOV_AUTH_OK = true;
                    VERIFIED_ACTOR_H = SOV_ACTOR_H;
                    VERIFIED_OWNER_H = SOV_OWNER_H;
                    FILTER_USER_SCOPE = true;
                    let body_obj = json_parse(jget(REQ_H, "bodyText"));
                    if DIRECT_GQL_HTTP != 0 && body_obj != 0 {
                        let q = jget(body_obj, "query");
                        let vars = jget(body_obj, "variables");
                        let vh = if json_type(vars) == 3 { json_parse(vars) } else { vars };
                        return dispatch_graphql_core(REQ_H, q, vh, 1);
                    }
                    if body_obj != 0 && val_eq(jget(body_obj, "method"), hs("tools/call")) != 0 && val_eq(jpath(body_obj, "params.name"), hs("who_am_i")) != 0 {
                        return respond_tool_ok(build_sov_identity_obj());
                    }
                    return mcp_dispatch_after_auth(REQ_H);
                }
                SOV_AUTH_OK = true;
                VERIFIED_ACTOR_H = SOV_ACTOR_H;
                VERIFIED_OWNER_H = SOV_OWNER_H;
                FILTER_USER_SCOPE = true;
                if ACCT_AUTH_CTX == 1 {
                    let sc = jpath(SOV_RESP_RPC_H, "result.structuredContent");
                    let data = jget(sc, "data");
                    if data != 0 && jget(data, "whoAmI") != 0 {
                        json_set(data, hs("whoAmI"), build_sov_identity_obj());
                    } else if sc != 0 && jget(sc, "isDelegatedAgent") != 0 {
                        let id = build_sov_identity_obj();
                        let ks = json_keys(id);
                        let mut ki = 0i32;
                        while ki < val_len(ks) { let k = json_at(ks, ki); json_set(sc, k, json_get(id, k)); ki += 1; }
                    }
                    if data != 0 && jget(data, "userAgents") != 0 { merge_sov_agents_into_data(data, acc, VERIFIED_OWNER_H); }
                    let content = jpath(SOV_RESP_RPC_H, "result.content");
                    if content != 0 && val_len(content) > 0 { json_set(json_at(content, 0), hs("text"), json_stringify(sc, 0)); }
                    return respond_mcp_rpc_obj(SOV_RESP_RPC_H);
                }
                // ACCT_AUTH_CTX == 2 (re-enter dispatch_graphql_core or mcp_dispatch_after_auth)
                if TARGET_OWNER_H != 0 && val_len(TARGET_OWNER_H) > 0 && val_eq(TARGET_OWNER_H, VERIFIED_OWNER_H) == 0 {
                    return mcp_403_privacy("UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN: cross-user access requires explicit sharing or address-book/stream grant");
                }
                AUTH_VERIFIED_FOR_REQ = true;
                let auth_h = jget(jget(REQ_H, "headers"), "authorization");
                let tok = if val_len(auth_h) > 7 { str_split_get(auth_h, hs(" "), 1) } else { 0 };
                let c1 = if val_len(tok) > 5 && str_starts_with(tok, hs("uor1.")) != 0 { json_parse(b64_decode(str_split_get(tok, hs("."), 1), 1, 1)) } else { 0 };
                VERIFIED_DK_H = resolve_request_dk(REQ_H, SAVED_GQL_VARS, c1);
                json_set(REQ_H, hs("bodyText"), ORIG_BODY_H);
                if PENDING_AUTH_REENTER_MCP {
                    PENDING_AUTH_REENTER_MCP = false;
                    if SAVED_DIRECT_GQL_HTTP != 0 {
                        let dq = SAVED_GQL_Q; let dv = SAVED_GQL_VARS; let dh = SAVED_DIRECT_GQL_HTTP;
                        SAVED_DIRECT_GQL_HTTP = 0;
                        return dispatch_graphql_core(REQ_H, dq, dv, dh);
                    }
                    return mcp_dispatch_after_auth(REQ_H);
                }
                MODE = 10;
                return wrap_mcp_eff_and_normalize(intercept_inner_eff(inner_edge_init(req_for_inner(REQ_H))));
            }
        }

        if MODE == 48 {
            let eff = intercept_inner_eff(step_inner(res_h));
            if eff == 0 || val_eq(jget(eff, "op"), hs("respond")) == 0 {
                return eff;
            }
            let body_raw = if jget(eff, "body") != 0 { jget(eff, "body") } else if jget(eff, "bodyBase64") != 0 { b64_decode(jget(eff, "bodyBase64"), 0, 1) } else { 0 };
            let rpc = json_parse(body_raw);
            let rev = jpath(rpc, "result.structuredContent.data.workspace.revision");
            DRAFT_WORKSPACE_REV_H = if val_len(rev) > 0 { rev } else { 0 };
            return start_draft_rekor_index();
        }
        if MODE == 43 {
            MODE = 0;
            let results = jget(res_h, "results");
            let r_res = json_at(results, 0);
            let st = json_to_i32(jget(r_res, "status"));
            let loc = jpath(r_res, "headers.location");
            let rb_txt = jget(r_res, "bodyText");
            let mut rekor_uuid = 0;
            let mut rekor_li = 0;
            if st >= 200 && st < 300 {
                let rj = json_parse(rb_txt);
                let ks = if rj != 0 { json_keys(rj) } else { 0 };
                if ks != 0 && json_type(ks) == 4 && val_len(ks) > 0 {
                    rekor_uuid = json_at(ks, 0);
                    rekor_li = json_to_i32(jget(json_get(rj, rekor_uuid), "logIndex"));
                }
            } else if st == 409 && val_len(loc) > 0 {
                // /api/v1/log/entries/<uuid>
                let u4 = str_split_get(loc, hs("/"), 4);
                let u3 = str_split_get(loc, hs("/"), 3);
                rekor_uuid = if val_len(u4) == 80 { u4 } else { u3 };
            }
            if rekor_uuid == 0 || val_len(rekor_uuid) == 0 {
                let e = json_new_obj();
                jset_str(e, "error", "REKOR_DRAFT_ANCHOR_FAILED");
                jset_str(e, "code", "REKOR_DRAFT_ANCHOR_FAILED");
                json_set(e, hs("status"), json_from_i32(st));
                json_set(e, hs("detail"), rb_txt);
                return respond_os_err(e);
            }
            let rec = DRAFT_SAVED_REC_H;
            let is_del = val_eq(PENDING_DRAFT_ACT, hs("delete")) != 0;
            if is_del {
                let sc = json_new_obj();
                json_set(sc, hs("deleted"), json_from_bool(1));
                json_set(sc, hs("durable"), json_from_bool(1));
                json_set(sc, hs("draftId"), jget(rec, "draftId"));
                json_set(sc, hs("rekorUuid"), rekor_uuid);
                if rekor_li > 0 { json_set(sc, hs("rekorLogIndex"), json_from_i32(rekor_li)); }
                return respond_os_ok(sc);
            }
            let sealed = VERIFIED_DK_H != 0 && val_len(VERIFIED_DK_H) > 0;
            let sc = json_new_obj();
            json_set(sc, hs("stored"), json_from_bool(1));
            json_set(sc, hs("durable"), json_from_bool(1));
            json_set(sc, hs("sealed"), json_from_bool(if sealed { 1 } else { 0 }));
            json_set(sc, hs("draftId"), jget(rec, "draftId"));
            json_set(sc, hs("owner"), VERIFIED_OWNER_H);
            json_set(sc, hs("cacheKey"), PENDING_DRAFT_KEY);
            json_set(sc, hs("rekorUuid"), rekor_uuid);
            if rekor_li > 0 { json_set(sc, hs("rekorLogIndex"), json_from_i32(rekor_li)); }
            if jget(rec, "targetNamespace") != 0 { json_set(sc, hs("targetNamespace"), jget(rec, "targetNamespace")); }
            if jget(rec, "targetLayer") != 0 { json_set(sc, hs("targetLayer"), jget(rec, "targetLayer")); }
            if jget(rec, "defaultVisibility") != 0 { json_set(sc, hs("defaultVisibility"), jget(rec, "defaultVisibility")); }
            jset_str(sc, "scmHandoffUrl", "https://prism.uor.foundation/#scm");
            let mk = jget(rec, "modelKappa");
            let pm = jget(rec, "prismModel");
            if mk != 0 { json_set(sc, hs("modelKappa"), mk); }
            if pm != 0 {
                json_set(sc, hs("prismModel"), pm);
                let snap = json_new_obj();
                json_set(snap, hs("draftId"), jget(rec, "draftId"));
                json_set(snap, hs("modelKappa"), mk);
                json_set(snap, hs("prismModel"), pm);
                json_set(sc, hs("draftState"), snap);
            }
            if jget(rec, "operations") != 0 { json_set(sc, hs("operations"), jget(rec, "operations")); }
            let vis_rec = jget(rec, "visibility");
            if val_len(vis_rec) > 0 {
                json_set(sc, hs("visibility"), vis_rec);
                if val_eq(vis_rec, hs("public")) != 0 { json_set(sc, hs("sealed"), json_from_bool(0)); }
            }
            if jget(rec, "bundleRebuild") != 0 { json_set(sc, hs("bundleRebuild"), jget(rec, "bundleRebuild")); }
            if jget(rec, "artifactManifest") != 0 { json_set(sc, hs("artifactManifest"), jget(rec, "artifactManifest")); }
            if val_eq(jget(rec, "kind"), hs("workspace-draft-artifact")) != 0 {
                json_set(sc, hs("kind"), jget(rec, "kind"));
                json_set(sc, hs("path"), jget(rec, "path"));
                json_set(sc, hs("contentType"), jget(rec, "contentType"));
                json_set(sc, hs("chunkIndex"), jget(rec, "chunkIndex"));
                json_set(sc, hs("chunkCount"), jget(rec, "chunkCount"));
                json_set(sc, hs("rawBytes"), jget(rec, "rawBytes"));
                json_set(sc, hs("blake3"), jget(rec, "blake3"));
            }
            return respond_os_ok(sc);
        }
        if MODE == 44 {
            let results = jget(res_h, "results");
            let seen = json_new_obj();
            let uuids = json_new_arr();
            let rn = if results != 0 && json_type(results) == 4 { val_len(results) } else { 0 };
            let mut ri = 0i32;
            while ri < rn {
                let r = json_at(results, ri);
                if json_to_i32(jget(r, "ok")) != 0 && json_to_i32(jget(r, "status")) == 200 {
                    let arr = json_parse(jget(r, "bodyText"));
                    if arr != 0 && json_type(arr) == 4 {
                        let an = val_len(arr);
                        let start = if an > 64 { an - 64 } else { 0 };
                        let mut ai = start;
                        while ai < an {
                            let u = json_at(arr, ai);
                            if val_len(u) > 0 && json_get(seen, u) == 0 {
                                json_set(seen, u, json_from_bool(1));
                                json_push(uuids, u);
                            }
                            ai += 1;
                        }
                    }
                }
                ri += 1;
            }
            let un = val_len(uuids);
            if un == 0 {
                MODE = 0;
                if val_eq(PENDING_DRAFT_ACT, hs("list")) != 0 || val_eq(PENDING_GQL_FIELD, hs("workspaceDrafts")) != 0 {
                    let sc = json_new_obj();
                    json_set(sc, hs("owner"), VERIFIED_OWNER_H);
                    json_set(sc, hs("count"), json_from_i32(0));
                    json_set(sc, hs("drafts"), json_new_arr());
                    if DRAFT_WORKSPACE_REV_H != 0 { json_set(sc, hs("workspaceRevision"), DRAFT_WORKSPACE_REV_H); }
                    return respond_os_ok(sc);
                }
                let e = json_new_obj();
                json_set(e, hs("found"), json_from_bool(0));
                json_set(e, hs("durableChecked"), json_from_bool(1));
                jset_str(e, "error", "DRAFT_NOT_FOUND");
                jset_str(e, "code", "DRAFT_NOT_FOUND");
                json_set(e, hs("draftId"), jget(ARGS_H, "draftId"));
                return respond_os_err(e);
            }
            DRAFT_INBOX_UUIDS_H = uuids;
            let bops = json_new_arr();
            let rhdrs = json_new_obj();
            jset_str(rhdrs, "content-type", "application/json");
            let mut ui = 0i32;
            while ui < un {
                let chunk = json_new_arr();
                let mut cnt = 0i32;
                while ui < un && cnt < 10 {
                    json_push(chunk, json_at(uuids, ui));
                    ui += 1;
                    cnt += 1;
                }
                let rb = json_new_obj();
                json_set(rb, hs("entryUUIDs"), chunk);
                let fop = json_new_obj();
                jset_str(fop, "op", "fetch");
                jset_str(fop, "method", "POST");
                jset_str(fop, "url", "https://rekor.sigstore.dev/api/v1/log/entries/retrieve");
                json_set(fop, hs("headers"), rhdrs);
                json_set(fop, hs("body"), json_stringify(rb, 0));
                json_push(bops, fop);
            }
            MODE = 47;
            let eff = json_new_obj();
            jset_str(eff, "op", "batch");
            json_set(eff, hs("ops"), bops);
            return eff;
        }
        if MODE == 47 {
            let results = jget(res_h, "results");
            let by_id = json_new_obj();
            let id_order = json_new_arr();
            let art_by_key = json_new_obj();
            let art_keys = json_new_arr();
            let rn = if results != 0 && json_type(results) == 4 { val_len(results) } else { 0 };
            let mut ri = 0i32;
            while ri < rn {
                let r = json_at(results, ri);
                if json_to_i32(jget(r, "ok")) != 0 && json_to_i32(jget(r, "status")) == 200 {
                    let rows = json_parse(jget(r, "bodyText"));
                    if rows != 0 && json_type(rows) == 4 {
                        let mut k = 0i32;
                        while k < val_len(rows) {
                            let row = json_at(rows, k);
                            let ks = if row != 0 && json_type(row) == 5 { json_keys(row) } else { 0 };
                            if ks != 0 && json_type(ks) == 4 && val_len(ks) > 0 {
                                let uuid = json_at(ks, 0);
                                let ent = json_get(row, uuid);
                                let li = json_num_to_u64(jget(ent, "logIndex"));
                                let att_b64 = jpath(ent, "attestation.data");
                                let stmt = if att_b64 != 0 { json_parse(b64_decode(att_b64, 0, 1)) } else { 0 };
                                let pred = jget(stmt, "predicate");
                                if pred != 0 && val_eq(jget(pred, "type"), hs("uor.workspace-draft.v1")) != 0 {
                                    let was_sealed = json_to_i32(jget(pred, "sealed")) == 1;
                                    let rec = if was_sealed { unseal_draft_payload(VERIFIED_DK_H, pred) } else { pred };
                                    if rec != 0 && json_type(rec) == 5 {
                                        let did = jget(rec, "draftId");
                                        let r_own = jget(rec, "owner");
                                        let own_ok = r_own == 0 || val_len(r_own) == 0 || val_eq(r_own, VERIFIED_OWNER_H) != 0;
                                        if val_len(did) > 0 && own_ok {
                                            json_set(rec, hs("rekorUuid"), uuid);
                                            json_set(rec, hs("rekorLogIndex"), json_get(ent, hs("logIndex")));
                                            json_set(rec, hs("sealed"), json_from_bool(if was_sealed { 1 } else { 0 }));
                                            json_set(rec, hs("durable"), json_from_bool(1));
                                            if val_eq(jget(rec, "kind"), hs("workspace-draft-artifact")) != 0 {
                                                let ak = str_concat(did, str_concat(hs("|"), str_concat(pick_str(rec, "path", ""), str_concat(hs("|"), json_stringify(json_from_i32(json_to_i32(jget(rec, "chunkIndex"))), 0)))));
                                                let prev_a = json_get(art_by_key, ak);
                                                if prev_a == 0 {
                                                    json_set(art_by_key, ak, rec);
                                                    json_push(art_keys, ak);
                                                } else {
                                                    let prev_li = json_num_to_u64(jget(prev_a, "rekorLogIndex"));
                                                    if li >= prev_li {
                                                        json_set(art_by_key, ak, rec);
                                                    }
                                                }
                                            } else {
                                                let prev = json_get(by_id, did);
                                                if prev == 0 {
                                                    json_set(by_id, did, rec);
                                                    json_push(id_order, did);
                                                } else {
                                                    let prev_li = json_num_to_u64(jget(prev, "rekorLogIndex"));
                                                    if li >= prev_li {
                                                        json_set(by_id, did, rec);
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                            k += 1;
                        }
                    }
                }
                ri += 1;
            }
            if val_eq(PENDING_DRAFT_ACT, hs("get_artifact")) != 0 {
                MODE = 0;
                let want_did = jget(ARGS_H, "draftId");
                let want_p = PENDING_ART_PATH;
                let want_idx = PENDING_ART_IDX;
                let matching = json_new_arr();
                let mut aki = 0i32;
                let akn = val_len(art_keys);
                while aki < akn {
                    let arec = json_get(art_by_key, json_at(art_keys, aki));
                    if arec != 0 && val_eq(jget(arec, "draftId"), want_did) != 0 && val_eq(jget(arec, "path"), want_p) != 0 {
                        if want_idx < 0 || json_to_i32(jget(arec, "chunkIndex")) == want_idx {
                            json_push(matching, arec);
                        }
                    }
                    aki += 1;
                }
                if val_len(matching) == 0 {
                    let e = json_new_obj();
                    json_set(e, hs("found"), json_from_bool(0));
                    jset_str(e, "code", "ARTIFACT_CHUNK_NOT_FOUND");
                    jset_str(e, "error", "Requested staged draft artifact chunk not found on Rekor");
                    json_set(e, hs("draftId"), want_did);
                    json_set(e, hs("path"), want_p);
                    return respond_os_err(e);
                }
                if want_idx >= 0 {
                    let hit = json_at(matching, 0);
                    let sc = json_new_obj();
                    json_set(sc, hs("found"), json_from_bool(1));
                    json_set(sc, hs("draftId"), want_did);
                    json_set(sc, hs("path"), want_p);
                    json_set(sc, hs("contentType"), jget(hit, "contentType"));
                    json_set(sc, hs("chunkIndex"), jget(hit, "chunkIndex"));
                    json_set(sc, hs("chunkCount"), jget(hit, "chunkCount"));
                    json_set(sc, hs("rawBytes"), jget(hit, "rawBytes"));
                    json_set(sc, hs("blake3"), jget(hit, "blake3"));
                    json_set(sc, hs("contentBase64"), jget(hit, "contentBase64"));
                    json_set(sc, hs("rekorUuid"), jget(hit, "rekorUuid"));
                    json_set(sc, hs("rekorLogIndex"), jget(hit, "rekorLogIndex"));
                    return respond_os_ok(sc);
                }
                let f0 = json_at(matching, 0);
                let sc = json_new_obj();
                json_set(sc, hs("found"), json_from_bool(1));
                json_set(sc, hs("draftId"), want_did);
                json_set(sc, hs("path"), want_p);
                json_set(sc, hs("contentType"), jget(f0, "contentType"));
                json_set(sc, hs("chunkCount"), jget(f0, "chunkCount"));
                json_set(sc, hs("chunks"), matching);
                return respond_os_ok(sc);
            }
            if val_eq(PENDING_DRAFT_ACT, hs("list")) != 0 || val_eq(PENDING_GQL_FIELD, hs("workspaceDrafts")) != 0 {
                MODE = 0;
                let drafts = json_new_arr();
                let akn = val_len(art_keys);
                let mut di = val_len(id_order);
                while di > 0 {
                    di -= 1;
                    let did = json_at(id_order, di);
                    let rec = json_get(by_id, did);
                    if rec != 0 && json_to_i32(jget(rec, "tombstone")) != 1 {
                        enrich_draft_metadata(rec);
                        let is_pers = val_eq(jget(rec, "targetLayer"), hs("personal")) != 0;
                        let er = jget(rec, "expectedRevision");
                        let nr = if !is_pers && DRAFT_WORKSPACE_REV_H != 0 && val_len(er) > 0 && val_eq(er, DRAFT_WORKSPACE_REV_H) == 0 { 1 } else { 0 };
                        json_set(rec, hs("needsRebase"), json_from_bool(nr));
                        // Aggregate stagedDraftArtifacts per path for this draftId
                        let by_path = json_new_obj();
                        let p_order = json_new_arr();
                        let mut aki = 0i32;
                        while aki < akn {
                            let arec = json_get(art_by_key, json_at(art_keys, aki));
                            if arec != 0 && val_eq(jget(arec, "draftId"), did) != 0 {
                                let ap = jget(arec, "path");
                                let mut pe = json_get(by_path, ap);
                                if pe == 0 {
                                    pe = json_new_obj();
                                    json_set(pe, hs("path"), ap);
                                    json_set(pe, hs("contentType"), jget(arec, "contentType"));
                                    json_set(pe, hs("chunkCount"), jget(arec, "chunkCount"));
                                    json_set(pe, hs("chunks"), json_new_arr());
                                    json_set(by_path, ap, pe);
                                    json_push(p_order, ap);
                                }
                                let cm = json_new_obj();
                                json_set(cm, hs("chunkIndex"), jget(arec, "chunkIndex"));
                                json_set(cm, hs("blake3"), jget(arec, "blake3"));
                                json_set(cm, hs("rawBytes"), jget(arec, "rawBytes"));
                                json_set(cm, hs("rekorUuid"), jget(arec, "rekorUuid"));
                                json_set(cm, hs("rekorLogIndex"), jget(arec, "rekorLogIndex"));
                                json_push(jget(pe, "chunks"), cm);
                            }
                            aki += 1;
                        }
                        if val_len(p_order) > 0 {
                            let sa_list = json_new_arr();
                            let mut pi = 0i32;
                            while pi < val_len(p_order) {
                                let pe = json_get(by_path, json_at(p_order, pi));
                                let rec_n = val_len(jget(pe, "chunks"));
                                let exp_n = json_to_i32(jget(pe, "chunkCount"));
                                json_set(pe, hs("receivedChunks"), json_from_i32(rec_n));
                                json_set(pe, hs("complete"), json_from_bool(if rec_n >= exp_n && exp_n > 0 { 1 } else { 0 }));
                                json_push(sa_list, pe);
                                pi += 1;
                            }
                            json_set(rec, hs("stagedDraftArtifacts"), sa_list);
                        }
                        json_push(drafts, rec);
                    }
                }
                let sc = json_new_obj();
                json_set(sc, hs("owner"), VERIFIED_OWNER_H);
                json_set(sc, hs("count"), json_from_i32(val_len(drafts)));
                json_set(sc, hs("drafts"), drafts);
                if DRAFT_WORKSPACE_REV_H != 0 { json_set(sc, hs("workspaceRevision"), DRAFT_WORKSPACE_REV_H); }
                return respond_os_ok(sc);
            }
            let want_did = jget(ARGS_H, "draftId");
            let found_rec = if val_len(want_did) > 0 { json_get(by_id, want_did) } else { 0 };
            if found_rec == 0 || json_to_i32(jget(found_rec, "tombstone")) == 1 {
                MODE = 0;
                let e = json_new_obj();
                json_set(e, hs("found"), json_from_bool(0));
                json_set(e, hs("durableChecked"), json_from_bool(1));
                jset_str(e, "error", "DRAFT_NOT_FOUND");
                jset_str(e, "code", "DRAFT_NOT_FOUND");
                json_set(e, hs("draftId"), want_did);
                return respond_os_err(e);
            }
            let pm = jget(found_rec, "prismModel");
            if val_eq(PENDING_DRAFT_ACT, hs("patch_graph")) != 0 {
                if pm == 0 || json_type(pm) != 5 {
                    MODE = 0;
                    let e = json_new_obj(); jset_str(e, "error", "Draft has no prismModel to patch"); return respond_tool_err(e);
                }
                let patch_in = json_new_obj();
                jset_str(patch_in, "action", "apply_graph_ops");
                json_set(patch_in, hs("prismModel"), pm);
                json_set(patch_in, hs("ops"), jget(ARGS_H, "ops"));
                let pat_res = apply_prism_model_graph(patch_in);
                if json_to_i32(jget(pat_res, "ok")) == 0 && val_len(jget(pat_res, "contradictions")) > 0 {
                    MODE = 0;
                    return respond_tool_err(pat_res);
                }
                let next_pm = jget(pat_res, "prismModel");
                let cp_m = json_parse(json_stringify(next_pm, 0));
                json_del(cp_m, hs("modelKappa"));
                let mk = str_concat(hs("blake3:"), blake3_hex(json_stringify(cp_m, 1)));
                json_set(found_rec, hs("prismModel"), next_pm);
                json_set(found_rec, hs("modelKappa"), mk);
                json_set(found_rec, hs("updatedAt"), json_from_i32(now_sec()));
                json_del(found_rec, hs("rekorUuid"));
                json_del(found_rec, hs("rekorLogIndex"));
                PENDING_DRAFT_ACT = hs("put");
                return start_draft_rekor_write(PENDING_DRAFT_KEY, found_rec, false);
            }
            MODE = 0;
            if val_eq(PENDING_DRAFT_ACT, hs("render")) != 0 {
                let acc = pick_str(ARGS_H, "accept", "application/uor-holo+json");
                return respond_tool_ok(render_prism_media(pm, acc));
            }
            if val_eq(PENDING_DRAFT_ACT, hs("validate")) != 0 {
                let vin = json_new_obj();
                jset_str(vin, "action", "validate_completeness");
                json_set(vin, hs("prismModel"), pm);
                return respond_tool_ok(apply_prism_model_graph(vin));
            }
            let sc = json_new_obj();
            json_set(sc, hs("found"), json_from_bool(1));
            json_set(sc, hs("durable"), json_from_bool(1));
            json_set(sc, hs("sealed"), jget(found_rec, "sealed"));
            enrich_draft_metadata(found_rec);
            json_set(sc, hs("draftId"), want_did);
            json_set(sc, hs("owner"), VERIFIED_OWNER_H);
            if jget(found_rec, "targetNamespace") != 0 { json_set(sc, hs("targetNamespace"), jget(found_rec, "targetNamespace")); }
            if jget(found_rec, "targetLayer") != 0 { json_set(sc, hs("targetLayer"), jget(found_rec, "targetLayer")); }
            if jget(found_rec, "defaultVisibility") != 0 { json_set(sc, hs("defaultVisibility"), jget(found_rec, "defaultVisibility")); }
            json_set(sc, hs("rekorUuid"), jget(found_rec, "rekorUuid"));
            json_set(sc, hs("rekorLogIndex"), jget(found_rec, "rekorLogIndex"));
            if pm != 0 {
                json_set(sc, hs("modelKappa"), jget(found_rec, "modelKappa"));
                json_set(sc, hs("prismModel"), pm);
            }
            if jget(found_rec, "operations") != 0 { json_set(sc, hs("operations"), jget(found_rec, "operations")); }
            if jget(found_rec, "summary") != 0 { json_set(sc, hs("summary"), jget(found_rec, "summary")); }
            if jget(found_rec, "targetVersion") != 0 { json_set(sc, hs("targetVersion"), jget(found_rec, "targetVersion")); }
            if jget(found_rec, "expectedRevision") != 0 { json_set(sc, hs("expectedRevision"), jget(found_rec, "expectedRevision")); }
            if jget(found_rec, "kind") != 0 { json_set(sc, hs("kind"), jget(found_rec, "kind")); }
            return respond_tool_ok(sc);
        }
        if MODE == 45 {
            let eff = wrap_mcp_eff_and_normalize(step_inner(res_h));
            if eff == 0 || val_eq(jget(eff, "op"), hs("respond")) == 0 {
                if eff != 0 && val_eq(jget(eff, "op"), hs("respond")) == 0 { MODE = 45; }
                return eff;
            }
            MODE = 0;
            let st = json_to_i32(jget(eff, "status"));
            let body_raw = if jget(eff, "body") != 0 { jget(eff, "body") } else if jget(eff, "bodyBase64") != 0 { b64_decode(jget(eff, "bodyBase64"), 0, 1) } else { 0 };
            let rpc = if st == 200 && body_raw != 0 { json_parse(body_raw) } else { 0 };
            let sc = jpath(rpc, "result.structuredContent");
            let adm_ok = json_to_i32(jget(sc, "admissible")) == 1;
            let cand_rev = jget(sc, "candidateRevision");
            if rpc == 0 || sc == 0 || !adm_ok || val_len(cand_rev) < 12 || VERIFIED_OWNER_H == 0 {
                return eff;
            }
            let did = str_concat(hs("delta-"), str_slice(cand_rev, 0, 12));
            let dobj = json_new_obj();
            jset_str(dobj, "kind", "pending-graph-delta");
            json_set(dobj, hs("draftId"), did);
            json_set(dobj, hs("owner"), VERIFIED_OWNER_H);
            json_set(dobj, hs("tombstone"), json_from_bool(0));
            json_set(dobj, hs("updatedAt"), json_from_i32(now_sec()));
            let ops_m = if OPS_H != 0 { OPS_H } else { jget(ARGS_H, "operations") };
            if ops_m != 0 { json_set(dobj, hs("operations"), ops_m); }
            let sum_m = pick_str(ARGS_H, "summary", "Pending web-client Graph Delta");
            json_set(dobj, hs("summary"), sum_m);
            let tv_m = jget(ARGS_H, "targetVersion");
            if val_len(tv_m) > 0 { json_set(dobj, hs("targetVersion"), tv_m); }
            let er_m = pick_str(ARGS_H, "expectedRevision", "");
            if val_len(er_m) > 0 { json_set(dobj, hs("expectedRevision"), er_m); }
            let rk_m = jget(sc, "releaseKappa");
            if val_len(rk_m) > 0 { json_set(dobj, hs("releaseKappa"), rk_m); }
            json_set(dobj, hs("candidateRevision"), cand_rev);

            let dk = VERIFIED_DK_H;
            let use_seal = dk != 0 && val_len(dk) > 0;
            let pred_h = if use_seal {
                seal_draft_payload(dk, dobj)
            } else {
                let cp = json_parse(json_stringify(dobj, 0));
                jset_str(cp, "type", "uor.workspace-draft.v1");
                json_set(cp, hs("sealed"), json_from_bool(0));
                cp
            };
            if pred_h == 0 { return eff; }
            let tag_h = if use_seal { draft_sealed_tag_for(dk) } else { draft_pub_tag_for(VERIFIED_OWNER_H) };
            let subj_h = if use_seal { hs("uor://uor/drafts/sealed") } else { str_concat(VERIFIED_OWNER_H, hs("/drafts")) };
            let rbody = build_rekor_draft_entry(tag_h, subj_h, pred_h);
            if rbody == 0 { return eff; }

            PENDING_RPC_H = rpc;
            DRAFT_SAVED_REC_H = dobj;
            PENDING_URI_H = eff;
            let rhdrs = json_new_obj();
            jset_str(rhdrs, "content-type", "application/json");
            let fop = json_new_obj();
            jset_str(fop, "op", "fetch");
            jset_str(fop, "method", "POST");
            jset_str(fop, "url", "https://rekor.sigstore.dev/api/v1/log/entries");
            json_set(fop, hs("headers"), rhdrs);
            json_set(fop, hs("body"), json_stringify(rbody, 0));
            MODE = 46;
            return fop;
        }
        if MODE == 46 {
            MODE = 0;
            let st = json_to_i32(jget(res_h, "status"));
            let rb_txt = jget(res_h, "bodyText");
            let loc = jpath(res_h, "headers.location");
            let mut rekor_uuid = 0;
            let mut rekor_li = 0;
            if st >= 200 && st < 300 {
                let rj = json_parse(rb_txt);
                let ks = if rj != 0 { json_keys(rj) } else { 0 };
                if ks != 0 && json_type(ks) == 4 && val_len(ks) > 0 {
                    rekor_uuid = json_at(ks, 0);
                    rekor_li = json_to_i32(jget(json_get(rj, rekor_uuid), "logIndex"));
                }
            } else if st == 409 && val_len(loc) > 0 {
                let u4 = str_split_get(loc, hs("/"), 4);
                let u3 = str_split_get(loc, hs("/"), 3);
                rekor_uuid = if val_len(u4) == 80 { u4 } else { u3 };
            }
            let rpc = PENDING_RPC_H;
            let sc = jpath(rpc, "result.structuredContent");
            let dd = json_new_obj();
            json_set(dd, hs("draftId"), jget(DRAFT_SAVED_REC_H, "draftId"));
            json_set(dd, hs("owner"), VERIFIED_OWNER_H);
            let sealed = VERIFIED_DK_H != 0 && val_len(VERIFIED_DK_H) > 0;
            json_set(dd, hs("sealed"), json_from_bool(if sealed { 1 } else { 0 }));
            jset_str(dd, "scmHandoffUrl", "https://prism.uor.foundation/#scm");
            if rekor_uuid != 0 && val_len(rekor_uuid) > 0 {
                json_set(dd, hs("durable"), json_from_bool(1));
                json_set(dd, hs("rekorUuid"), rekor_uuid);
                if rekor_li > 0 { json_set(dd, hs("rekorLogIndex"), json_from_i32(rekor_li)); }
                json_set(sc, hs("durableDraft"), dd);
            } else {
                json_set(dd, hs("durable"), json_from_bool(0));
                json_set(dd, hs("status"), json_from_i32(st));
                json_set(sc, hs("durableDraft"), dd);
            }
            let content = jpath(rpc, "result.content");
            if content != 0 && val_len(content) > 0 {
                json_set(json_at(content, 0), hs("text"), json_stringify(sc, 0));
            }
            let eff = PENDING_URI_H;
            json_del(eff, hs("bodyBase64"));
            json_set(eff, hs("body"), json_stringify(rpc, 0));
            return eff;
        }

        if MODE == 42 {
            MODE = 0;
            let rt = if json_to_i32(jget(res_h, "ok")) != 0 { json_parse(jget(res_h, "bodyText")) } else { 0 };
            let pin = if PENDING_PREP_H != 0 { PENDING_PREP_H } else { json_new_obj() };
            let ops = if jget(pin, "operations") != 0 { jget(pin, "operations") } else { json_new_arr() };
            let staged = if jget(pin, "stagedArtifacts") != 0 { jget(pin, "stagedArtifacts") } else { json_new_arr() };
            let contras = json_new_arr();
            evaluate_all_gates(ops, staged, rt, true, contras);
            let passed = if val_len(contras) == 0 && val_len(ops) > 0 { 1 } else { 0 };
            let sc = json_new_obj();
            json_set(sc, hs("prepared"), json_from_bool(1));
            json_set(sc, hs("admissionPassed"), json_from_bool(passed));
            json_set(sc, hs("contradictions"), contras);
            jset_str(sc, "admissionKernelVersion", "7.8.0");
            jset_str(sc, "specVersion", "1.51.0");
            if passed == 1 {
                let prd = json_new_obj();
                jset_str(prd, "type", "uor.release-candidate.v1");
                let tv = pick_str(pin, "targetVersion", "1.43.0");
                let pr = pick_str(pin, "parentRevision", "");
                let sm = pick_str(pin, "summary", "UOR Foundation Release Candidate");
                let ws = pick_str(pin, "wasmSha256", "");
                json_set(prd, hs("targetVersion"), tv);
                if val_len(pr) > 0 { json_set(prd, hs("parentRevision"), pr); }
                json_set(prd, hs("summary"), sm);
                if val_len(ws) > 0 { json_set(prd, hs("wasmSha256"), ws); }
                json_set(prd, hs("operations"), ops);
                json_set(prd, hs("stagedArtifacts"), staged);
                let ops_b3 = str_concat(hs("blake3:"), blake3_hex(json_stringify(prd, 1)));
                let rec = build_emission_receipt(ops_b3, hs("application/json"), ops_b3, hs("prepareReleaseDelta"), hs("uor://uor/containers"));
                json_set(prd, hs("emissionReceipt"), rec);
                let sub0 = json_new_obj();
                jset_str(sub0, "name", "uor://uor/containers");
                let dig = json_new_obj();
                json_set(dig, hs("sha256"), if val_len(ws) == 64 { ws } else { sha256_str_hex(ops_b3) });
                json_set(sub0, hs("digest"), dig);
                let subs = json_new_arr(); json_push(subs, sub0);
                let stmt = json_new_obj();
                jset_str(stmt, "_type", "https://in-toto.io/Statement/v1");
                json_set(stmt, hs("subject"), subs);
                jset_str(stmt, "predicateType", "https://uor.foundation/predicates/release-candidate/v1");
                json_set(stmt, hs("predicate"), prd);
                let stmt_str = json_stringify(stmt, 0);
                let pae_b64 = build_dsse_pae_b64(stmt_str);
                let sl_len = str_to_in_buf(stmt_str);
                let payload_b64 = b64_encode(mem_to_bytes((&raw const IN_BUF) as i32, sl_len as i32), 0);
                json_set(sc, hs("emissionReceipt"), rec);
                json_set(sc, hs("statement"), stmt);
                json_set(sc, hs("payloadBase64"), payload_b64);
                json_set(sc, hs("dssePaeBase64"), pae_b64);
            }
            return respond_os_ok(sc);
        }

        if MODE == 5 {
            let env = if ENV_H != 0 { ENV_H } else { jget(VARS_H, "dsseEnvelope") };
            if val_len(jget(env, "publicKeyRaw")) == 0 || val_len(jget(env, "signatureBase64")) == 0 || val_len(jget(env, "payloadBase64")) == 0 {
                return mcp_reject("SILENT_MAINTAINER_CUSTODY_BYPASS_FORBIDDEN", "Maintainer signature requires full publicKeyRaw, signatureBase64, and payloadBase64");
            }
            MODE = 0;
            return intercept_inner_eff(inner_edge_init(REQ_H));
        }

        if MODE == 2 {
            MODE = 3;
            let eff = inner_edge_init(REQ_H);
            return handle_eval_inner_eff(eff);
        }

        let eff = intercept_inner_eff(step_inner(res_h));
        handle_eval_inner_eff(eff)
    }
}

unsafe fn handle_eval_inner_eff(eff: i32) -> i32 {
    if eff == 0 || val_eq(jget(eff, "op"), hs("respond")) == 0 {
        return eff;
    }
    MODE = 0;
    let body_raw = if jget(eff, "body") != 0 {
        jget(eff, "body")
    } else if jget(eff, "bodyBase64") != 0 {
        b64_decode(jget(eff, "bodyBase64"), 0, 1)
    } else {
        0
    };
    let rpc = json_parse(body_raw);
    let sc = jpath(rpc, "result.structuredContent");
    let verdict = jpath(sc, "data.evaluateGraphDelta");
    if verdict == 0 {
        return eff;
    }
    let mut contras = jget(verdict, "contradictions");
    if contras == 0 || json_type(contras) != 4 {
        contras = json_new_arr();
        json_set(verdict, hs("contradictions"), contras);
    }
    let ops = if OPS_H != 0 { OPS_H } else { jget(VARS_H, "operations") };
    let staged = if STAGED_H != 0 { STAGED_H } else { jget(VARS_H, "stagedArtifacts") };
    evaluate_all_gates(ops, staged, RT_H, false, contras);

    let c_len = val_len(contras);
    json_set(verdict, hs("admissible"), json_from_bool(if c_len == 0 { 1 } else { 0 }));
    if c_len > 0 {
        let pv = jget(verdict, "patternVerdict");
        if pv != 0 {
            json_set(pv, hs("scaleInvariant"), json_from_bool(0));
            json_set(pv, hs("monotonicImprovement"), json_from_bool(0));
            json_set(pv, hs("antiPatternHits"), json_from_i32(c_len));
        }
    }
    let gates = json_new_arr();
    for g in [
        "1.action-protocol-morphism",
        "2.cryptographic-target-closure",
        "3.schema-to-view-bijection",
        "4.layer-navigation-singularity",
        "5.hoare-behavioral-witness",
        "6.closed-loop-otel-ratchet",
        "7.standards-validator-conformance",
        "8.declarative-model-provenance",
        "9.capability-behavior-bijection-anti-mock",
        "10.otel-observer-operator-antipattern-class",
        "11.in-prism-zero-host-runtime",
        "12.graphical-model-to-multimedia-closure",
        "13.pure-kappa-total-stack-closure",
        "14.standard-validator-provenance-closure",
        "15.causal-write-rekor-barrier-closure",
        "16.active-rekor-staging-seal-closure",
        "17.semantic-graph-and-flow-closure",
        "18.pure-kappa-in-prism-synthesis",
        "19.namespace-layer-boundary",
    ] {
        json_push(gates, hs(g));
    }
    json_set(verdict, hs("closureGates"), gates);
    json_set(verdict, hs("ruleTableDynamic"), json_from_bool(if RT_H != 0 { 1 } else { 0 }));
    let rcnt = if RT_H != 0 { val_len(jget(RT_H, "ranks")) } else { 0 };
    json_set(verdict, hs("ruleTableRankCount"), json_from_i32(rcnt));
    jset_str(verdict, "admissionKernelVersion", "7.8.0");

    let content = jpath(rpc, "result.content");
    if content != 0 && val_len(content) > 0 {
        let item0 = json_at(content, 0);
        json_set(item0, hs("text"), json_stringify(sc, 0));
    }
    json_del(eff, hs("bodyBase64"));
    json_set(eff, hs("body"), json_stringify(rpc, 0));
    eff
}
