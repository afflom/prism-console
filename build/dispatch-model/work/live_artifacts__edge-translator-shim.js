// AUTO-GENERATED Frozen Generic WASM-Host Translator Shim (uor.edge.wasm-host.v3 / uor.wasm-host.abi.v2)
// Source Model Kappa: blake3:4ad5b477b45d88168ac2d84dde0df853cd6f94348fcab47a295aff3332ef90c1 | Parts: 7 | Facets: 12/12 (4095)
// App-agnostic edge host: zero Prism routes, zero app logic, zero secrets, zero persistent state.
const IPNS_FALLBACK = "bafzaajaiaejcbnyodf77are2iqifhux6o3ocpxp4zhf6ncqtascxrx3hg2wpk4pa";
const UOR_PFX = "_uor.";
const DNSLINK_PFX = "_dnslink.";
const DOH = ["https://dns.google/resolve","https://cloudflare-dns.com/dns-query"];
const GWS = ["https://ipfs.filebase.io","https://ipfs.orbitor.dev","https://dweb.link","https://ipfs.io"];
const ROUTING = "https://delegated-ipfs.dev/routing/v1/ipns/";
const REKOR = "https://rekor.sigstore.dev";
const IN_TOTO_PT = "application/vnd.in-toto+json";
const KERNEL_PREDICATE = "https://uor.foundation/predicates/edge-kernel/v1";
const KERNEL_HEAD_PREDICATE = "https://uor.foundation/predicates/edge-kernel-head/v1";
const CHUNK_PREDICATE = "https://uor.foundation/predicates/uorc-chunk/v1";
const KERNEL_LEDGER_SUFFIX = "#uor-edge-kernel-v1";
const KERNEL_HEAD_LEDGER_SUFFIX = "#uor-edge-kernel-head-v1";
const KERNEL_BLOB_LEDGER_PREFIX = "#uor-edge-kernel-blob-v1:";
const REKOR_BATCH_SIZE = 10;
const REKOR_RETRIEVE_TIMEOUT_MS = 10000;
const HOST_HDR = {"x-uor-zero-state":"true","x-uor-zero-secrets":"true","x-uor-zero-app-logic":"true","x-uor-pure-simd-wasm":"true","x-uor-wasm-host":"uor.edge.wasm-host.v3"};
const DNS_TTL_MS = 60000;
const DOH_TIMEOUT_MS = 4000;
const IPNS_TTL_MS = 15000;
const IPNS_TIMEOUT_MS = 8000;
const GW_TIMEOUT_MS = 6000;
const GW_FALLBACK_TIMEOUT_MS = 4000;
const GW_COOLDOWN_MS = 30000;
const MAX_CACHE_BYTES = 1048576;
const MAX_CACHE_ENTRIES = 64;
const KERNEL_TTL_MS = 300000;
const MAX_EFFECT_STEPS = 32;
const TE = new TextEncoder(), TD = new TextDecoder();
/** @type {Map<string, any>} */ const DNS_CACHE = new Map();
/** @type {Map<string, any>} */ const IPNS_CACHE = new Map();
/** @type {Map<string, any>} */ const IMMUTABLE_CACHE = new Map();
/** @type {Map<string, any>} */ const KERNEL_CACHE = new Map();
/** @type {Map<string, any>} */ const CHUNK_ASSET_CACHE = new Map();
/** @type {Map<string, any>} */ const DATA_CACHE = new Map();
/** @type {Map<string, number>} */ const GW_COOLDOWN = new Map();

async function cancelBody(res) {
  try { await res?.body?.cancel(); } catch {}
}

async function fetchWithTimeout(url, init = {}, timeoutMs = 6000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, {...init, signal: ctrl.signal});
  } finally {
    clearTimeout(timer);
  }
}

// [Part 4: crypto-and-codec-primitives]
const B3_IV = new Uint32Array([0x6A09E667, 0xBB67AE85, 0x3C6EF372, 0xA54FF53A, 0x510E527F, 0x9B05688C, 0x1F83D9AB, 0x5BE0CD19]);
const B3_PERM = [2, 6, 3, 10, 7, 0, 4, 13, 1, 11, 12, 5, 9, 14, 15, 8];

function blake3Hex(input) {
  const data = input instanceof Uint8Array ? input : TE.encode(String(input ?? ""));
  const totalChunks = Math.max(1, Math.ceil(data.length / 1024));
  const comp = (cv, m, lo, hi, bl, fl) => {
    const s = new Uint32Array([cv[0], cv[1], cv[2], cv[3], cv[4], cv[5], cv[6], cv[7], B3_IV[0], B3_IV[1], B3_IV[2], B3_IV[3], lo >>> 0, hi >>> 0, bl >>> 0, fl >>> 0]);
    let msg = m.slice();
    const rotr = (v, n) => ((v >>> n) | (v << (32 - n))) >>> 0;
    const g = (a, b, c, d, mx, my) => {
      s[a] = (s[a] + s[b] + mx) >>> 0; s[d] = rotr(s[d] ^ s[a], 16); s[c] = (s[c] + s[d]) >>> 0; s[b] = rotr(s[b] ^ s[c], 12);
      s[a] = (s[a] + s[b] + my) >>> 0; s[d] = rotr(s[d] ^ s[a], 8); s[c] = (s[c] + s[d]) >>> 0; s[b] = rotr(s[b] ^ s[c], 7);
    };
    for (let r = 0; r < 7; r++) {
      g(0, 4, 8, 12, msg[0], msg[1]); g(1, 5, 9, 13, msg[2], msg[3]); g(2, 6, 10, 14, msg[4], msg[5]); g(3, 7, 11, 15, msg[6], msg[7]);
      g(0, 5, 10, 15, msg[8], msg[9]); g(1, 6, 11, 12, msg[10], msg[11]); g(2, 7, 8, 13, msg[12], msg[13]); g(3, 4, 9, 14, msg[14], msg[15]);
      if (r < 6) msg = Uint32Array.from({length: 16}, (_, i) => msg[B3_PERM[i]]);
    }
    for (let i = 0; i < 8; i++) s[i] ^= s[i + 8];
    return s.subarray(0, 8);
  };
  const stack = [];
  for (let c = 0; c < totalChunks; c++) {
    const cs = c * 1024, ce = Math.min(data.length, cs + 1024), nb = Math.max(1, Math.ceil((ce - cs) / 64));
    let cv = B3_IV.slice();
    for (let bi = 0; bi < nb; bi++) {
      const bs = cs + bi * 64, be = Math.min(ce, bs + 64), blk = new Uint8Array(64);
      if (be > bs) blk.set(data.subarray(bs, be));
      const w = new Uint32Array(16), dv = new DataView(blk.buffer);
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(i * 4, true);
      cv = comp(cv, w, c >>> 0, Math.floor(c / 4294967296), be - bs, (bi === 0 ? 1 : 0) | (bi === nb - 1 ? 2 : 0) | (totalChunks === 1 && bi === nb - 1 ? 8 : 0));
    }
    stack.push(cv);
    if (c < totalChunks - 1) for (let t = c + 1; (t & 1) === 0; t >>= 1) {
      const r = stack.pop(), l = stack.pop(), m = new Uint32Array(16);
      m.set(l, 0); m.set(r, 8); stack.push(comp(B3_IV, m, 0, 0, 64, 4));
    }
  }
  while (stack.length > 1) {
    const r = stack.pop(), l = stack.pop(), m = new Uint32Array(16);
    m.set(l, 0); m.set(r, 8); stack.push(comp(B3_IV, m, 0, 0, 64, stack.length === 0 ? 12 : 4));
  }
  const out = new Uint8Array(32), dv = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) dv.setUint32(i * 4, stack[0][i], true);
  return Array.from(out, x => x.toString(16).padStart(2, "0")).join("");
}

function canonicalJson(v) {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(canonicalJson).join(",") + "]";
  return "{" + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ":" + canonicalJson(v[k])).join(",") + "}";
}

function bytesToB64(u8, urlSafe = false) {
  const arr = u8 instanceof Uint8Array ? u8 : TE.encode(String(u8 ?? ""));
  let bin = "";
  for (let i = 0; i < arr.length; i += 0x8000) bin += String.fromCharCode(...arr.subarray(i, i + 0x8000));
  const b = btoa(bin);
  return urlSafe ? b.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : b;
}

function b64ToBytes(text, urlSafe = false) {
  let s = String(text || "").replace(/\s+/g, "");
  if (urlSafe) s = s.replace(/-/g, "+").replace(/_/g, "/");
  if (s.length % 4) s += "=".repeat(4 - (s.length % 4));
  const bin = atob(s), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function sha256Hex(buf) {
  const bytes = buf instanceof Uint8Array || buf instanceof ArrayBuffer ? buf : TE.encode(String(buf ?? ""));
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), x => x.toString(16).padStart(2, "0")).join("");
}

async function verifyEd25519(pubRawB64u, sigB64, dataBytes, urlSafeSig = false) {
  const key = await crypto.subtle.importKey("raw", b64ToBytes(pubRawB64u, true), "Ed25519", false, ["verify"]);
  return crypto.subtle.verify("Ed25519", key, b64ToBytes(sigB64, urlSafeSig), dataBytes);
}

function dssePae(pt, payloadBytes) {
  const ptB = TE.encode(pt), head = TE.encode(`DSSEv1 ${ptB.length} ${pt} ${payloadBytes.length} `);
  const out = new Uint8Array(head.length + payloadBytes.length);
  out.set(head, 0); out.set(payloadBytes, head.length);
  return out;
}

function uorcEdgeDecode(buf, basis = null, ref = null, maxOut = 4194304, maxSteps = 2000000) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  if (b.length < 40 || b[0] !== 0x55 || b[1] !== 0x4f || b[2] !== 0x52 || b[3] !== 0x43 || b[4] !== 0x03) throw Error("Invalid UORC v3 frame");
  const sealStart = b.length - 32;
  let sealHex = "";
  for (let i = sealStart; i < b.length; i++) sealHex += b[i].toString(16).padStart(2, "0");
  if (blake3Hex(b.subarray(0, sealStart)) !== sealHex) throw Error("UORC BLAKE3 seal mismatch");
  let pos = 6;
  const uleb = () => { let v = 0, s = 0; while (pos < sealStart) { const x = b[pos++]; v |= (x & 0x7f) << s; if (!(x & 0x80)) return v >>> 0; s += 7; if (s > 28) throw Error("UORC varint overflow"); } throw Error("UORC truncated varint"); };
  const hexAt = o => { let s = ""; for (let i = 0; i < 32; i++) s += b[o + i].toString(16).padStart(2, "0"); return s; };
  const flags = b[5], codec = flags & 3, xform = (flags >> 2) & 1, hasB = Boolean(flags & 8), hasR = Boolean(flags & 16);
  const rawLen = uleb(), bodyLen = uleb();
  if (rawLen > maxOut) throw Error("UORC output cap exceeded");
  const bU8 = hasB && basis ? (basis instanceof Uint8Array ? basis : new Uint8Array(basis)) : new Uint8Array(0);
  const rU8 = hasR && ref ? (ref instanceof Uint8Array ? ref : new Uint8Array(ref)) : new Uint8Array(0);
  if (hasB) { if (!bU8.length || pos + 32 > sealStart || blake3Hex(bU8) !== hexAt(pos)) throw Error("UORC basis kappa mismatch"); pos += 32; }
  if (hasR) { if (!rU8.length || pos + 32 > sealStart || blake3Hex(rU8) !== hexAt(pos)) throw Error("UORC ref kappa mismatch"); pos += 32; }
  if (pos + bodyLen !== sealStart) throw Error("UORC length mismatch");
  const out = new Uint8Array(rawLen);
  let steps = 0;
  if (codec === 0) { if (bodyLen !== rawLen) throw Error("UORC raw mismatch"); out.set(b.subarray(pos, sealStart), 0); steps = rawLen; }
  else if (codec === 1) {
    const pLen = bU8.length + rU8.length, pref = new Uint8Array(pLen);
    if (bU8.length) pref.set(bU8, 0);
    if (rU8.length) pref.set(rU8, bU8.length);
    let outPos = 0;
    while (pos < sealStart) {
      const tok = b[pos++];
      let lit = tok >> 4;
      if (lit === 15) lit += uleb();
      if (pos + lit > sealStart || outPos + lit > rawLen) throw Error("UORC literal overflow");
      out.set(b.subarray(pos, pos + lit), outPos);
      pos += lit; outPos += lit; steps += lit;
      if (steps > maxSteps) throw Error("UORC step limit");
      if (pos === sealStart) break;
      let mLen = (tok & 15) + 3;
      if ((tok & 15) === 15) mLen += uleb();
      const off = uleb() + 1;
      if (off === 0 || off > pLen + outPos || outPos + mLen > rawLen) throw Error("UORC match bounds");
      for (let k = 0; k < mLen; k++) { const sp = pLen + outPos - off; out[outPos++] = sp < pLen ? pref[sp] : out[sp - pLen]; }
      steps += mLen + 1;
      if (steps > maxSteps) throw Error("UORC step limit");
    }
    if (outPos !== rawLen) throw Error("UORC short output");
  } else throw Error("Unsupported UORC codec");
  if (xform === 1) { let prev = 0; for (let i = 0; i < rawLen; i++) { prev = (prev + out[i]) & 0xff; out[i] = prev; } if (steps + rawLen > maxSteps) throw Error("UORC step limit"); }
  return out;
}

// [Part 5: portable-wasm-simd-vm]
function parseWasmPortable(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  if (b.length < 8 || b[0] !== 0 || b[1] !== 0x61 || b[2] !== 0x73 || b[3] !== 0x6d) throw Error("Invalid WASM header");
  let pos = 8;
  const u8 = () => b[pos++];
  const u32 = () => { let v = 0, s = 0; while (true) { const x = b[pos++]; v |= (x & 0x7f) << s; if (!(x & 0x80)) return v >>> 0; s += 7; } };
  const i32 = () => { let v = 0, s = 0, x; do { x = b[pos++]; v |= (x & 0x7f) << s; s += 7; } while (x & 0x80); return (s < 32 && (x & 0x40)) ? (v | (~0 << s)) | 0 : v | 0; };
  const i64 = () => { let v = 0n, s = 0n, x; do { x = BigInt(b[pos++]); v |= (x & 0x7fn) << s; s += 7n; } while (x & 0x80n); return BigInt.asIntN(64, (s < 64n && (x & 0x40n)) ? (v | (~0n << s)) : v); };
  const str = () => { const n = u32(); const s = TD.decode(b.subarray(pos, pos + n)); pos += n; return s; };
  const readConstExpr = () => {
    /** @type {number | bigint} */
    let val = 0;
    while (true) {
      const op = u8();
      if (op === 0x0b) return val;
      if (op === 0x41) val = i32();
      else if (op === 0x42) val = i64();
      else throw Error("Unsupported init expr 0x" + op.toString(16));
    }
  };

  const types = [], importedFuncs = [], funcTypes = [], globalsInit = [], exportDefs = [], bodies = [], dataSegs = [];
  let memPages = 1;
  while (pos < b.length) {
    const secId = u8(), secLen = u32(), secEnd = pos + secLen;
    if (secId === 1) {
      for (let i = u32(); i > 0; i--) {
        if (u8() !== 0x60) throw Error("Bad type form");
        types.push({params: Array.from({length: u32()}, u8), results: Array.from({length: u32()}, u8)});
      }
    } else if (secId === 2) {
      for (let i = u32(); i > 0; i--) {
        const mod = str(), name = str(), kind = u8();
        if (kind === 0) { const ti = u32(); importedFuncs.push({mod, name, ti}); funcTypes.push(ti); }
        else throw Error("Unsupported WASM import kind " + kind);
      }
    } else if (secId === 3) {
      for (let i = u32(); i > 0; i--) funcTypes.push(u32());
    } else if (secId === 5) {
      if (u32() > 0) { const fl = u8(); memPages = u32(); if (fl & 1) u32(); }
    } else if (secId === 6) {
      for (let i = u32(); i > 0; i--) { const vt = u8(); u8(); globalsInit.push({vt, val: readConstExpr()}); }
    } else if (secId === 7) {
      for (let i = u32(); i > 0; i--) exportDefs.push({name: str(), kind: u8(), idx: u32()});
    } else if (secId === 10) {
      for (let fi = 0, fc = u32(); fi < fc; fi++) {
        const bodyLen = u32(), bodyEnd = pos + bodyLen, localTypes = [];
        for (let lc = u32(); lc > 0; lc--) { const cnt = u32(), vt = u8(); for (let k = 0; k < cnt; k++) localTypes.push(vt); }
        const insns = [], ctl = [], fnNr = types[funcTypes[importedFuncs.length + fi]].results.length;
        while (pos < bodyEnd) {
          const op = u8();
          if (op === 0x02 || op === 0x03 || op === 0x04) {
            const bt = i32(), arity = bt === -64 ? 0 : bt < 0 ? 1 : types[bt].results.length;
            ctl.push({op, idx: insns.length, arity}); insns.push({op, arity, elseIdx: -1, endIdx: -1});
          } else if (op === 0x05) {
            insns[ctl[ctl.length - 1].idx].elseIdx = insns.length; insns.push({op, endIdx: -1});
          } else if (op === 0x0b) {
            if (ctl.length) {
              const f = ctl.pop(), endIdx = insns.length;
              insns[f.idx].endIdx = endIdx; if (insns[f.idx].elseIdx >= 0) insns[insns[f.idx].elseIdx].endIdx = endIdx;
              insns.push({op, arity: f.arity});
            } else insns.push({op, arity: fnNr});
          } else if (op === 0x0e) {
            const cnt = u32(), targets = Array.from({length: cnt + 1}, u32);
            insns.push({op, targets});
          } else if (op === 0x0c || op === 0x0d || op === 0x10 || (op >= 0x20 && op <= 0x24)) {
            insns.push({op, a: u32()});
          } else if (op >= 0x28 && op <= 0x3e) {
            insns.push({op, a: u32(), b: u32()});
          } else if (op === 0x3f || op === 0x40) {
            insns.push({op, a: u8()});
          } else if (op === 0x41) insns.push({op, a: i32()});
          else if (op === 0x42) insns.push({op, a: i64()});
          else if (op === 0xfc) {
            const sub = u32();
            if (sub === 0x0a) { u8(); u8(); } else if (sub === 0x0b) { u8(); } else throw Error("Unsupported 0xfc " + sub);
            insns.push({op, sub});
          } else if (op === 0xfd) {
            const sub = u32();
            if (sub === 0x00 || sub === 0x0b) insns.push({op, sub, a: u32(), b: u32()});
            else if (sub === 0x0c) { insns.push({op, sub, a: b.slice(pos, pos + 16)}); pos += 16; }
            else if (sub === 0x1b || sub === 0x1c) insns.push({op, sub, a: u8()});
            else insns.push({op, sub});
          } else insns.push({op});
        }
        if (pos !== bodyEnd) throw Error("WASM decode misaligned");
        bodies.push({localTypes, insns});
      }
    } else if (secId === 11) {
      for (let i = u32(); i > 0; i--) {
        const flags = u32();
        if (flags === 0 || flags === 2) {
          if (flags === 2) u32();
          const offset = Number(readConstExpr()), sz = u32();
          dataSegs.push({offset: offset >>> 0, bytes: b.subarray(pos, pos + sz)}); pos += sz;
        } else if (flags === 1) { const sz = u32(); pos += sz; }
      }
    }
    pos = secEnd;
  }

  return {types, importedFuncs, funcTypes, globalsInit, exportDefs, bodies, dataSegs, memPages};
}

function instantiateParsedWasmPortable(parsed, importObj = {}) {
  const {types, importedFuncs, funcTypes, globalsInit, exportDefs, bodies, dataSegs, memPages} = parsed;
  const globals = globalsInit.map(g => ({vt: g.vt, val: g.val}));
  const memory = {buffer: new ArrayBuffer(memPages * 65536)};
  let dv = new DataView(memory.buffer), u8m = new Uint8Array(memory.buffer);
  for (const d of dataSegs) u8m.set(d.bytes, d.offset);
  const dv16 = v => new DataView(v.buffer, v.byteOffset, 16);
  const importFns = importedFuncs.map(imp => {
    const fn = importObj?.[imp.mod]?.[imp.name];
    if (typeof fn !== "function") throw Error(`Missing WASM import ${imp.mod}.${imp.name}`);
    return fn;
  });

  function runFunc(fnIdx, args) {
    if (fnIdx < importFns.length) return importFns[fnIdx](...args);
    const ftype = types[funcTypes[fnIdx]], body = bodies[fnIdx - importFns.length], insns = body.insns;
    const locals = new Array(ftype.params.length + body.localTypes.length);
    for (let i = 0; i < ftype.params.length; i++) {
      const vt = ftype.params[i], val = args[i];
      locals[i] = vt === 0x7b ? new Uint8Array(val) : vt === 0x7e ? BigInt(val || 0) : (val | 0);
    }
    for (let i = 0; i < body.localTypes.length; i++) locals[ftype.params.length + i] = body.localTypes[i] === 0x7b ? new Uint8Array(16) : body.localTypes[i] === 0x7e ? 0n : 0;
    const st = [], lbls = [{kind: 0, arity: ftype.results.length, sp: 0, contPc: insns.length}];
    let pc = 0;
    const branch = depth => {
      const t = lbls[lbls.length - 1 - depth];
      if (t.kind === 0) { pc = insns.length; return; }
      const keep = t.kind === 0x03 || !t.arity ? [] : st.slice(st.length - t.arity);
      lbls.length -= t.kind === 0x03 ? depth : depth + 1;
      st.length = t.sp; for (const v of keep) st.push(v); pc = t.contPc;
    };
    const popcnt32 = x => { x = x - ((x >>> 1) & 0x55555555); x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; };
    while (pc < insns.length) {
      const ins = insns[pc];
      switch (ins.op) {
        case 0x00: throw Error("WASM unreachable");
        case 0x01: pc++; break;
        case 0x02: lbls.push({kind: 0x02, arity: ins.arity, sp: st.length, contPc: ins.endIdx + 1}); pc++; break;
        case 0x03: lbls.push({kind: 0x03, arity: ins.arity, sp: st.length, contPc: pc + 1}); pc++; break;
        case 0x04: {
          const c = st.pop() | 0;
          if (c !== 0) { lbls.push({kind: 0x04, arity: ins.arity, sp: st.length, contPc: ins.endIdx + 1}); pc++; }
          else if (ins.elseIdx >= 0) { lbls.push({kind: 0x04, arity: ins.arity, sp: st.length, contPc: ins.endIdx + 1}); pc = ins.elseIdx + 1; }
          else pc = ins.endIdx + 1;
          break;
        }
        case 0x05: lbls.pop(); pc = ins.endIdx + 1; break;
        case 0x0b: { const done = lbls.length === 1; lbls.pop(); pc = done ? insns.length : pc + 1; break; }
        case 0x0c: branch(ins.a); break;
        case 0x0d: if ((st.pop() | 0) !== 0) branch(ins.a); else pc++; break;
        case 0x0e: { const idx = st.pop() >>> 0, ts = ins.targets; branch(idx < ts.length - 1 ? ts[idx] : ts[ts.length - 1]); break; }
        case 0x0f: pc = insns.length; break;
        case 0x10: {
          const ct = types[funcTypes[ins.a]], ca = ct.params.length ? st.splice(st.length - ct.params.length) : [];
          const r = runFunc(ins.a, ca);
          if (ct.results.length) st.push(ct.results[0] === 0x7e ? BigInt(r || 0) : ct.results[0] === 0x7f ? (r | 0) : r);
          pc++; break;
        }
        case 0x1a: st.pop(); pc++; break;
        case 0x1b: { const c = st.pop() | 0, b2 = st.pop(), a2 = st.pop(); st.push(c !== 0 ? a2 : b2); pc++; break; }
        case 0x20: { const v = locals[ins.a]; st.push(v instanceof Uint8Array ? new Uint8Array(v) : v); pc++; break; }
        case 0x21: { const v = st.pop(); locals[ins.a] = v instanceof Uint8Array ? new Uint8Array(v) : v; pc++; break; }
        case 0x22: { const v = st[st.length - 1]; locals[ins.a] = v instanceof Uint8Array ? new Uint8Array(v) : v; pc++; break; }
        case 0x23: st.push(globals[ins.a].val); pc++; break;
        case 0x24: globals[ins.a].val = st.pop(); pc++; break;
        case 0x28: st.push(dv.getInt32(((st.pop() >>> 0) + ins.b) >>> 0, true)); pc++; break;
        case 0x29: st.push(dv.getBigInt64(((st.pop() >>> 0) + ins.b) >>> 0, true)); pc++; break;
        case 0x2c: st.push(dv.getInt8(((st.pop() >>> 0) + ins.b) >>> 0)); pc++; break;
        case 0x2d: st.push(u8m[((st.pop() >>> 0) + ins.b) >>> 0]); pc++; break;
        case 0x2e: st.push(dv.getInt16(((st.pop() >>> 0) + ins.b) >>> 0, true)); pc++; break;
        case 0x2f: st.push(dv.getUint16(((st.pop() >>> 0) + ins.b) >>> 0, true)); pc++; break;
        case 0x30: st.push(BigInt(dv.getInt8(((st.pop() >>> 0) + ins.b) >>> 0))); pc++; break;
        case 0x31: st.push(BigInt(u8m[((st.pop() >>> 0) + ins.b) >>> 0])); pc++; break;
        case 0x32: st.push(BigInt(dv.getInt16(((st.pop() >>> 0) + ins.b) >>> 0, true))); pc++; break;
        case 0x33: st.push(BigInt(dv.getUint16(((st.pop() >>> 0) + ins.b) >>> 0, true))); pc++; break;
        case 0x34: st.push(BigInt(dv.getInt32(((st.pop() >>> 0) + ins.b) >>> 0, true))); pc++; break;
        case 0x35: st.push(BigInt(dv.getUint32(((st.pop() >>> 0) + ins.b) >>> 0, true))); pc++; break;
        case 0x36: { const v = st.pop() | 0, a = ((st.pop() >>> 0) + ins.b) >>> 0; dv.setInt32(a, v, true); pc++; break; }
        case 0x37: { const v = BigInt(st.pop()), a = ((st.pop() >>> 0) + ins.b) >>> 0; dv.setBigInt64(a, BigInt.asIntN(64, v), true); pc++; break; }
        case 0x3a: { const v = st.pop() & 0xff, a = ((st.pop() >>> 0) + ins.b) >>> 0; u8m[a] = v; pc++; break; }
        case 0x3b: { const v = st.pop() & 0xffff, a = ((st.pop() >>> 0) + ins.b) >>> 0; dv.setUint16(a, v, true); pc++; break; }
        case 0x3c: { const v = Number(BigInt(st.pop()) & 0xffn), a = ((st.pop() >>> 0) + ins.b) >>> 0; u8m[a] = v; pc++; break; }
        case 0x3d: { const v = Number(BigInt(st.pop()) & 0xffffn), a = ((st.pop() >>> 0) + ins.b) >>> 0; dv.setUint16(a, v, true); pc++; break; }
        case 0x3e: { const v = Number(BigInt(st.pop()) & 0xffffffffn), a = ((st.pop() >>> 0) + ins.b) >>> 0; dv.setUint32(a, v, true); pc++; break; }
        case 0x3f: st.push(u8m.length >>> 16); pc++; break;
        case 0x40: {
          const d = st.pop() | 0, oldP = u8m.length >>> 16;
          if (d === 0) st.push(oldP);
          else {
            const nb = new ArrayBuffer((oldP + d) * 65536);
            new Uint8Array(nb).set(u8m); memory.buffer = nb; dv = new DataView(nb); u8m = new Uint8Array(nb); st.push(oldP);
          }
          pc++; break;
        }
        case 0x41: case 0x42: st.push(ins.a); pc++; break;
        case 0x45: st.push((st.pop() | 0) === 0 ? 1 : 0); pc++; break;
        case 0x46: { const b2 = st.pop() | 0, a2 = st.pop() | 0; st.push(a2 === b2 ? 1 : 0); pc++; break; }
        case 0x47: { const b2 = st.pop() | 0, a2 = st.pop() | 0; st.push(a2 !== b2 ? 1 : 0); pc++; break; }
        case 0x48: { const b2 = st.pop() | 0, a2 = st.pop() | 0; st.push(a2 < b2 ? 1 : 0); pc++; break; }
        case 0x49: { const b2 = st.pop() >>> 0, a2 = st.pop() >>> 0; st.push(a2 < b2 ? 1 : 0); pc++; break; }
        case 0x4a: { const b2 = st.pop() | 0, a2 = st.pop() | 0; st.push(a2 > b2 ? 1 : 0); pc++; break; }
        case 0x4b: { const b2 = st.pop() >>> 0, a2 = st.pop() >>> 0; st.push(a2 > b2 ? 1 : 0); pc++; break; }
        case 0x4c: { const b2 = st.pop() | 0, a2 = st.pop() | 0; st.push(a2 <= b2 ? 1 : 0); pc++; break; }
        case 0x4d: { const b2 = st.pop() >>> 0, a2 = st.pop() >>> 0; st.push(a2 <= b2 ? 1 : 0); pc++; break; }
        case 0x4e: { const b2 = st.pop() | 0, a2 = st.pop() | 0; st.push(a2 >= b2 ? 1 : 0); pc++; break; }
        case 0x4f: { const b2 = st.pop() >>> 0, a2 = st.pop() >>> 0; st.push(a2 >= b2 ? 1 : 0); pc++; break; }
        case 0x50: st.push(BigInt(st.pop()) === 0n ? 1 : 0); pc++; break;
        case 0x51: { const b2 = BigInt(st.pop()), a2 = BigInt(st.pop()); st.push(a2 === b2 ? 1 : 0); pc++; break; }
        case 0x52: { const b2 = BigInt(st.pop()), a2 = BigInt(st.pop()); st.push(a2 !== b2 ? 1 : 0); pc++; break; }
        case 0x53: { const b2 = BigInt.asIntN(64, BigInt(st.pop())), a2 = BigInt.asIntN(64, BigInt(st.pop())); st.push(a2 < b2 ? 1 : 0); pc++; break; }
        case 0x54: { const b2 = BigInt.asUintN(64, BigInt(st.pop())), a2 = BigInt.asUintN(64, BigInt(st.pop())); st.push(a2 < b2 ? 1 : 0); pc++; break; }
        case 0x55: { const b2 = BigInt.asIntN(64, BigInt(st.pop())), a2 = BigInt.asIntN(64, BigInt(st.pop())); st.push(a2 > b2 ? 1 : 0); pc++; break; }
        case 0x56: { const b2 = BigInt.asUintN(64, BigInt(st.pop())), a2 = BigInt.asUintN(64, BigInt(st.pop())); st.push(a2 > b2 ? 1 : 0); pc++; break; }
        case 0x57: { const b2 = BigInt.asIntN(64, BigInt(st.pop())), a2 = BigInt.asIntN(64, BigInt(st.pop())); st.push(a2 <= b2 ? 1 : 0); pc++; break; }
        case 0x58: { const b2 = BigInt.asUintN(64, BigInt(st.pop())), a2 = BigInt.asUintN(64, BigInt(st.pop())); st.push(a2 <= b2 ? 1 : 0); pc++; break; }
        case 0x59: { const b2 = BigInt.asIntN(64, BigInt(st.pop())), a2 = BigInt.asIntN(64, BigInt(st.pop())); st.push(a2 >= b2 ? 1 : 0); pc++; break; }
        case 0x5a: { const b2 = BigInt.asUintN(64, BigInt(st.pop())), a2 = BigInt.asUintN(64, BigInt(st.pop())); st.push(a2 >= b2 ? 1 : 0); pc++; break; }
        case 0x67: st.push(Math.clz32(st.pop() | 0)); pc++; break;
        case 0x68: { const v = st.pop() | 0; st.push(v === 0 ? 32 : 31 - Math.clz32(v & -v)); pc++; break; }
        case 0x69: st.push(popcnt32(st.pop() | 0)); pc++; break;
        case 0x6a: { const b2 = st.pop() | 0, a2 = st.pop() | 0; st.push((a2 + b2) | 0); pc++; break; }
        case 0x6b: { const b2 = st.pop() | 0, a2 = st.pop() | 0; st.push((a2 - b2) | 0); pc++; break; }
        case 0x6c: { const b2 = st.pop() | 0, a2 = st.pop() | 0; st.push(Math.imul(a2, b2)); pc++; break; }
        case 0x6d: { const b2 = st.pop() | 0, a2 = st.pop() | 0; if (!b2) throw Error("div0"); st.push((a2 / b2) | 0); pc++; break; }
        case 0x6e: { const b2 = st.pop() >>> 0, a2 = st.pop() >>> 0; if (!b2) throw Error("div0"); st.push((a2 / b2) | 0); pc++; break; }
        case 0x6f: { const b2 = st.pop() | 0, a2 = st.pop() | 0; if (!b2) throw Error("div0"); st.push((a2 % b2) | 0); pc++; break; }
        case 0x70: { const b2 = st.pop() >>> 0, a2 = st.pop() >>> 0; if (!b2) throw Error("div0"); st.push((a2 % b2) | 0); pc++; break; }
        case 0x71: { const b2 = st.pop() | 0, a2 = st.pop() | 0; st.push(a2 & b2); pc++; break; }
        case 0x72: { const b2 = st.pop() | 0, a2 = st.pop() | 0; st.push(a2 | b2); pc++; break; }
        case 0x73: { const b2 = st.pop() | 0, a2 = st.pop() | 0; st.push(a2 ^ b2); pc++; break; }
        case 0x74: { const b2 = st.pop() & 31, a2 = st.pop() | 0; st.push(a2 << b2); pc++; break; }
        case 0x75: { const b2 = st.pop() & 31, a2 = st.pop() | 0; st.push(a2 >> b2); pc++; break; }
        case 0x76: { const b2 = st.pop() & 31, a2 = st.pop() | 0; st.push((a2 >>> b2) | 0); pc++; break; }
        case 0x77: { const b2 = st.pop() & 31, a2 = st.pop() | 0; st.push(b2 ? ((a2 << b2) | (a2 >>> (32 - b2))) | 0 : a2); pc++; break; }
        case 0x78: { const b2 = st.pop() & 31, a2 = st.pop() | 0; st.push(b2 ? ((a2 >>> b2) | (a2 << (32 - b2))) | 0 : a2); pc++; break; }
        case 0x79: { const v = BigInt.asUintN(64, BigInt(st.pop())), hi = Number((v >> 32n) & 0xffffffffn), lo = Number(v & 0xffffffffn); st.push(BigInt(hi ? Math.clz32(hi) : 32 + Math.clz32(lo))); pc++; break; }
        case 0x7a: { let v = BigInt.asUintN(64, BigInt(st.pop())); if (v === 0n) st.push(64n); else { let n = 0n; while ((v & 1n) === 0n) { v >>= 1n; n += 1n; } st.push(n); } pc++; break; }
        case 0x7b: { const v = BigInt.asUintN(64, BigInt(st.pop())); st.push(BigInt(popcnt32(Number(v & 0xffffffffn)) + popcnt32(Number((v >> 32n) & 0xffffffffn)))); pc++; break; }
        case 0x7c: { const b2 = BigInt(st.pop()), a2 = BigInt(st.pop()); st.push(BigInt.asIntN(64, a2 + b2)); pc++; break; }
        case 0x7d: { const b2 = BigInt(st.pop()), a2 = BigInt(st.pop()); st.push(BigInt.asIntN(64, a2 - b2)); pc++; break; }
        case 0x7e: { const b2 = BigInt(st.pop()), a2 = BigInt(st.pop()); st.push(BigInt.asIntN(64, a2 * b2)); pc++; break; }
        case 0x7f: { const b2 = BigInt.asIntN(64, BigInt(st.pop())), a2 = BigInt.asIntN(64, BigInt(st.pop())); if (!b2) throw Error("div0"); st.push(BigInt.asIntN(64, a2 / b2)); pc++; break; }
        case 0x80: { const b2 = BigInt.asUintN(64, BigInt(st.pop())), a2 = BigInt.asUintN(64, BigInt(st.pop())); if (!b2) throw Error("div0"); st.push(BigInt.asIntN(64, a2 / b2)); pc++; break; }
        case 0x81: { const b2 = BigInt.asIntN(64, BigInt(st.pop())), a2 = BigInt.asIntN(64, BigInt(st.pop())); if (!b2) throw Error("div0"); st.push(BigInt.asIntN(64, a2 % b2)); pc++; break; }
        case 0x82: { const b2 = BigInt.asUintN(64, BigInt(st.pop())), a2 = BigInt.asUintN(64, BigInt(st.pop())); if (!b2) throw Error("div0"); st.push(BigInt.asIntN(64, a2 % b2)); pc++; break; }
        case 0x83: { const b2 = BigInt(st.pop()), a2 = BigInt(st.pop()); st.push(BigInt.asIntN(64, a2 & b2)); pc++; break; }
        case 0x84: { const b2 = BigInt(st.pop()), a2 = BigInt(st.pop()); st.push(BigInt.asIntN(64, a2 | b2)); pc++; break; }
        case 0x85: { const b2 = BigInt(st.pop()), a2 = BigInt(st.pop()); st.push(BigInt.asIntN(64, a2 ^ b2)); pc++; break; }
        case 0x86: { const b2 = BigInt.asUintN(64, BigInt(st.pop())) & 63n, a2 = BigInt(st.pop()); st.push(BigInt.asIntN(64, a2 << b2)); pc++; break; }
        case 0x87: { const b2 = BigInt.asUintN(64, BigInt(st.pop())) & 63n, a2 = BigInt.asIntN(64, BigInt(st.pop())); st.push(BigInt.asIntN(64, a2 >> b2)); pc++; break; }
        case 0x88: { const b2 = BigInt.asUintN(64, BigInt(st.pop())) & 63n, a2 = BigInt.asUintN(64, BigInt(st.pop())); st.push(BigInt.asIntN(64, a2 >> b2)); pc++; break; }
        case 0x89: { const b2 = BigInt.asUintN(64, BigInt(st.pop())) & 63n, a2 = BigInt.asUintN(64, BigInt(st.pop())); st.push(BigInt.asIntN(64, b2 ? ((a2 << b2) | (a2 >> (64n - b2))) : a2)); pc++; break; }
        case 0x8a: { const b2 = BigInt.asUintN(64, BigInt(st.pop())) & 63n, a2 = BigInt.asUintN(64, BigInt(st.pop())); st.push(BigInt.asIntN(64, b2 ? ((a2 >> b2) | (a2 << (64n - b2))) : a2)); pc++; break; }
        case 0xa7: st.push(Number(BigInt.asIntN(32, BigInt(st.pop())))); pc++; break;
        case 0xc0: { const v = st.pop() | 0; st.push((v << 24) >> 24); pc++; break; }
        case 0xc1: { const v = st.pop() | 0; st.push((v << 16) >> 16); pc++; break; }
        case 0xc2: { const v = BigInt.asIntN(64, BigInt(st.pop())); st.push(BigInt.asIntN(8, v)); pc++; break; }
        case 0xc3: { const v = BigInt.asIntN(64, BigInt(st.pop())); st.push(BigInt.asIntN(16, v)); pc++; break; }
        case 0xc4: { const v = BigInt.asIntN(64, BigInt(st.pop())); st.push(BigInt.asIntN(32, v)); pc++; break; }
        case 0xac: st.push(BigInt(st.pop() | 0)); pc++; break;
        case 0xad: st.push(BigInt(st.pop() >>> 0)); pc++; break;
        case 0xfc: {
          if (ins.sub === 0x0a) { const n = st.pop() >>> 0, s = st.pop() >>> 0, d = st.pop() >>> 0; u8m.copyWithin(d, s, s + n); }
          else if (ins.sub === 0x0b) { const n = st.pop() >>> 0, v = st.pop() & 0xff, d = st.pop() >>> 0; u8m.fill(v, d, d + n); }
          pc++; break;
        }
        case 0xfd: {
          const sub = ins.sub;
          if (sub === 0x00) { const a = ((st.pop() >>> 0) + ins.b) >>> 0; st.push(u8m.slice(a, a + 16)); }
          else if (sub === 0x0b) { const v = st.pop(), a = ((st.pop() >>> 0) + ins.b) >>> 0; u8m.set(v, a); }
          else if (sub === 0x0c) st.push(new Uint8Array(ins.a));
          else if (sub === 0x11) { const x = st.pop() | 0, o = new Uint8Array(16), d = dv16(o); for (let k = 0; k < 4; k++) d.setInt32(k * 4, x, true); st.push(o); }
          else if (sub === 0x1b) st.push(dv16(st.pop()).getInt32(ins.a * 4, true));
          else if (sub === 0x1c) { const x = st.pop() | 0, o = new Uint8Array(st.pop()); dv16(o).setInt32(ins.a * 4, x, true); st.push(o); }
          else if (sub === 0x37 || sub === 0x38) {
            const b2 = st.pop(), a2 = st.pop(), da = dv16(a2), db = dv16(b2), o = new Uint8Array(16), d = dv16(o);
            for (let k = 0; k < 4; k++) d.setInt32(k * 4, (sub === 0x37 ? da.getInt32(k * 4, true) === db.getInt32(k * 4, true) : da.getInt32(k * 4, true) !== db.getInt32(k * 4, true)) ? -1 : 0, true);
            st.push(o);
          } else if (sub === 0xd6) {
            const b2 = st.pop(), a2 = st.pop(), da = dv16(a2), db = dv16(b2), o = new Uint8Array(16), d = dv16(o);
            for (let k = 0; k < 2; k++) d.setBigInt64(k * 8, da.getBigInt64(k * 8, true) === db.getBigInt64(k * 8, true) ? -1n : 0n, true);
            st.push(o);
          } else if (sub === 0x4e || sub === 0x4f || sub === 0x50 || sub === 0x51) {
            const b2 = st.pop(), a2 = st.pop(), o = new Uint8Array(16);
            for (let k = 0; k < 16; k++) o[k] = sub === 0x4e ? (a2[k] & b2[k]) : sub === 0x4f ? (a2[k] & ~b2[k] & 0xff) : sub === 0x50 ? (a2[k] | b2[k]) : (a2[k] ^ b2[k]);
            st.push(o);
          } else if (sub === 0x53) st.push(st.pop().some(x => x !== 0) ? 1 : 0);
          else if (sub === 0xa3) { const d = dv16(st.pop()); let ok = 1; for (let k = 0; k < 4; k++) if (d.getInt32(k * 4, true) === 0) { ok = 0; break; } st.push(ok); }
          else throw Error("Unsupported 0xfd 0x" + sub.toString(16));
          pc++; break;
        }
        default: throw Error("Unsupported WASM op 0x" + ins.op.toString(16));
      }
    }
    return ftype.results.length ? st[st.length - 1] : undefined;
  }

  /** @type {Record<string, any>} */
  const exports = {};
  for (const exp of exportDefs) {
    if (exp.kind === 2) exports[exp.name] = memory;
    else if (exp.kind === 0) exports[exp.name] = (...args) => runFunc(exp.idx, args);
  }
  return {exports};
}

function instantiateWasmPortable(buf, importObj = {}) {
  return instantiateParsedWasmPortable(parseWasmPortable(buf), importObj);
}

// [Part 1: dnslink-doh-resolver]
async function queryDohTxt(qname) {
  for (const r of DOH) {
    let res = null;
    try {
      res = await fetchWithTimeout(`${r}?name=${encodeURIComponent(qname)}&type=TXT`, {headers: {accept: "application/dns-json"}}, DOH_TIMEOUT_MS);
      if (!res.ok) { await cancelBody(res); continue; }
      const ans = (await res.json())?.Answer ?? [];
      return ans.map((/** @type {any} */ a) => String(a.data || "").replace(/"/g, ""));
    } catch { await cancelBody(res); }
  }
  return [];
}

async function resolveDnsAuthority(host) {
  const hit = DNS_CACHE.get(host);
  if (hit && Date.now() - hit.at < DNS_TTL_MS) return hit;
  const [uorTxts, dlTxts] = await Promise.all([queryDohTxt(UOR_PFX + host), queryDohTxt(DNSLINK_PFX + host)]);
  /** @type {Record<string, string>} */
  const uorFields = {};
  const uorLine = uorTxts.find((/** @type {string} */ v) => v.includes("v=uor1") && v.includes("auth=")) || uorTxts.find((/** @type {string} */ v) => v.includes("v=uor1"));
  if (uorLine) {
    for (const part of uorLine.split(";")) {
      const idx = part.indexOf("=");
      if (idx > 0) uorFields[part.slice(0, idx).trim()] = part.slice(idx + 1).trim();
    }
  }
  const dlLine = dlTxts.find((/** @type {string} */ v) => v.startsWith("dnslink=/ipns/"));
  const dlIpns = dlLine ? dlLine.slice(14).split("/")[0] : "";
  const ipns = uorFields.ipns || dlIpns || IPNS_FALLBACK;
  const authKeys = String(uorFields.auth || "").split(",").map(s => s.trim()).filter(s => s.startsWith("ed25519:")).map(s => s.slice(8).trim()).filter(Boolean);
  const entry = {at: Date.now(), ipns, authKeys, policy: uorFields.policy || "", codec: uorFields.codec || ""};
  if (uorLine || dlLine) DNS_CACHE.set(host, entry);
  return entry;
}

// [Part 2: delegated-ipns-resolver]
async function resolveIpnsCid(ipnsName) {
  const hit = IPNS_CACHE.get(ipnsName);
  if (hit && Date.now() - hit.at < IPNS_TTL_MS) return hit.cidPath;
  let res = null;
  try {
    res = await fetchWithTimeout(ROUTING + ipnsName, {headers: {accept: "application/vnd.ipfs.ipns-record"}}, IPNS_TIMEOUT_MS);
    if (res.ok) {
      const b = new Uint8Array(await res.arrayBuffer());
      let p = 0;
      const rv = () => { let v = 0n, s = 0n; while (p < b.length) { const x = b[p++]; v |= BigInt(x & 0x7f) << s; if (!(x & 0x80)) return v; s += 7n; } return v; };
      while (p < b.length) {
        const tag = Number(rv()), wt = tag & 7, fn = tag >> 3;
        if (wt === 0) rv();
        else if (wt === 2) { const len = Number(rv()); const sl = b.subarray(p, p + len); p += len; if (fn === 1) { const cidPath = TD.decode(sl); IPNS_CACHE.set(ipnsName, {at: Date.now(), cidPath}); return cidPath; } }
        else break;
      }
    } else {
      await cancelBody(res);
    }
  } catch { await cancelBody(res); }
  return "/ipns/" + ipnsName;
}

// [Part 3: parallel-immutable-carrier]
async function fetchImmutable(cidPath, path, method = "GET", diag = null) {
  const ck = cidPath + path;
  if (method === "GET" && IMMUTABLE_CACHE.has(ck)) return IMMUTABLE_CACHE.get(ck);
  const now = Date.now();
  const healthy = [], cooling = [];
  for (const gw of GWS) {
    const until = GW_COOLDOWN.get(gw) || 0;
    if (until > now) cooling.push(gw);
    else healthy.push(gw);
  }
  const ordered = healthy.concat(cooling);
  const reqMethod = method === "HEAD" ? "GET" : method;
  for (let i = 0; i < ordered.length; i++) {
    const gw = ordered[i];
    const gwHost = gw.replace(/^https?:\/\//, "");
    const timeoutMs = i === 0 ? GW_TIMEOUT_MS : GW_FALLBACK_TIMEOUT_MS;
    let r = null;
    try {
      r = await fetchWithTimeout(gw + cidPath + path, {method: reqMethod}, timeoutMs);
      if (diag) diag.push(gwHost + ":" + r.status);
      if (!r.ok) {
        await cancelBody(r);
        if (r.status === 404 && cidPath.startsWith("/ipfs/")) return null;
        if (r.status === 429 || r.status >= 500) GW_COOLDOWN.set(gw, Date.now() + GW_COOLDOWN_MS);
        continue;
      }
      const body = method === "HEAD" ? (await cancelBody(r), null) : await r.arrayBuffer();
      GW_COOLDOWN.delete(gw);
      const out = {status: r.status, contentType: r.headers.get("content-type") || "application/octet-stream", etag: r.headers.get("etag"), body};
      if (method === "GET" && out.body && out.body.byteLength <= MAX_CACHE_BYTES) {
        if (IMMUTABLE_CACHE.size >= MAX_CACHE_ENTRIES) IMMUTABLE_CACHE.delete(IMMUTABLE_CACHE.keys().next().value);
        IMMUTABLE_CACHE.set(ck, out);
      }
      return out;
    } catch {
      await cancelBody(r);
      if (diag) diag.push(gwHost + ":timeout");
      GW_COOLDOWN.set(gw, Date.now() + GW_COOLDOWN_MS);
    }
  }
  return null;
}

async function fetchJsonCid(cidPath, path) {
  const hit = await fetchImmutable(cidPath, path, "GET");
  if (!hit?.body) return null;
  try { return JSON.parse(TD.decode(hit.body)); } catch { return null; }
}

// [Part 6: rekor-kernel-resolver]
async function compileKernel(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const wa = /** @type {any} */ (globalThis.WebAssembly);
  if (wa && typeof wa.compile === "function") {
    try { return {mod: await wa.compile(u8)}; } catch {}
  }
  return {parsed: parseWasmPortable(u8)};
}

async function instantiateKernel(entry, imports) {
  if (entry.mod) return /** @type {any} */ (globalThis.WebAssembly).instantiate(entry.mod, imports);
  return instantiateParsedWasmPortable(entry.parsed, imports);
}

/** @param {string} urlPath @param {any} bodyObj @param {any} [fallback] */
async function rekorPostJson(urlPath, bodyObj, fallback = []) {
  const payload = JSON.stringify(bodyObj);
  for (let attempt = 0; attempt < 2; attempt++) {
    let r = null;
    try {
      r = await fetchWithTimeout(REKOR + urlPath, {method: "POST", headers: {"content-type": "application/json"}, body: payload}, REKOR_RETRIEVE_TIMEOUT_MS);
      if (r.ok) return await r.json();
      const st = r.status;
      await cancelBody(r);
      if (st < 500 && st !== 429) return fallback;
    } catch {
      await cancelBody(r);
    }
  }
  return fallback;
}

/** @param {string} tagSha256 */
async function rekorFetchSortedEntries(tagSha256) {
  const uuids = await rekorPostJson("/api/v1/index/retrieve", {hash: "sha256:" + tagSha256}, []);
  if (!Array.isArray(uuids) || !uuids.length) return [];
  const batches = [];
  for (let i = 0; i < uuids.length; i += REKOR_BATCH_SIZE) batches.push(uuids.slice(i, i + REKOR_BATCH_SIZE));
  const rowSets = await Promise.all(batches.map(batch => rekorPostJson("/api/v1/log/entries/retrieve", {entryUUIDs: batch}, [])));
  /** @type {Array<{uuid: string, val: any}>} */
  const entries = [];
  for (const rows of rowSets) {
    if (!Array.isArray(rows)) continue;
    for (const row of rows) for (const [uuid, val] of Object.entries(row || {})) entries.push({uuid, val});
  }
  entries.sort((a, b) => Number(b?.val?.logIndex ?? 0) - Number(a?.val?.logIndex ?? 0));
  return entries;
}

/** @param {any} v @param {Set<string>} trustedKeys @param {boolean} hasDnsAuth @param {() => Promise<void>} ensureIpfsCerts */
async function verifyRekorEnvelope(v, trustedKeys, hasDnsAuth, ensureIpfsCerts) {
  const attB64 = v?.attestation?.data, body = JSON.parse(TD.decode(b64ToBytes(v.body)));
  const sigObj = body?.spec?.content?.envelope?.signatures?.[0];
  if (!attB64 || !sigObj?.publicKey || !sigObj?.sig) return null;
  const pem = TD.decode(b64ToBytes(sigObj.publicKey)).replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = b64ToBytes(pem), pubRaw = bytesToB64(der.subarray(der.length - 32), true);
  if (!hasDnsAuth && !trustedKeys.has(pubRaw)) await ensureIpfsCerts();
  if (!trustedKeys.has(pubRaw)) return null;
  const attBytes = b64ToBytes(attB64), d1 = b64ToBytes(sigObj.sig), sigB64 = d1.length === 64 ? sigObj.sig : TD.decode(d1);
  if (!(await verifyEd25519(pubRaw, sigB64, dssePae(IN_TOTO_PT, attBytes)))) return null;
  return JSON.parse(TD.decode(attBytes));
}

/** @param {any} bundle @param {any} fallbackMan @param {string | null} expectedSha256 @param {number} logIndex @param {Set<string>} trustedKeys @param {string} codec */
async function decodeKernelBundle(bundle, fallbackMan, expectedSha256, logIndex, trustedKeys, codec) {
  const man = bundle?.manifest || fallbackMan;
  const wB64 = bundle?.wasmBase64;
  if (!man?.kernelArtifact || !wB64) return null;
  if (expectedSha256 && man.sha256 !== expectedSha256) return null;
  const wBytes = b64ToBytes(wB64);
  if (man.sha256 && (await sha256Hex(wBytes)) !== man.sha256) return null;
  /** @type {Map<string, {contentType: string, body: Uint8Array}>} */
  const assets = new Map();
  if (bundle?.assets && typeof bundle.assets === "object") {
    for (const [k, item] of Object.entries(bundle.assets)) {
      const it = /** @type {any} */ (item);
      const np = k.startsWith("/") ? k : "/" + k;
      const ab = it?.bodyBase64 ? b64ToBytes(it.bodyBase64) : it?.bodyText !== undefined ? TE.encode(String(it.bodyText)) : null;
      if (ab) assets.set(np, {contentType: it.contentType || "application/octet-stream", body: ab});
    }
  }
  /** @type {Map<string, {contentType: string, blake3: string, chunks: Array<{tagSha256: string, blake3: string}>}>} */
  const chunkManifest = new Map();
  const cmRaw = bundle?.chunkManifest;
  if (cmRaw && typeof cmRaw === "object") {
    for (const [k, item] of Object.entries(cmRaw)) {
      const it = /** @type {any} */ (item);
      const np = k.startsWith("/") ? k : "/" + k;
      if (typeof it?.blake3 === "string" && it.blake3.startsWith("blake3:") && Array.isArray(it?.chunks) && it.chunks.length) {
        chunkManifest.set(np, {contentType: it.contentType || "application/octet-stream", blake3: it.blake3, chunks: it.chunks});
      }
    }
  }
  return {logIndex, manifest: man, wasmBytes: wBytes, assets, chunkManifest, trustedKeys: new Set(trustedKeys), codec};
}

/** @param {any} v @param {Set<string>} trustedKeys @param {boolean} hasDnsAuth @param {() => Promise<void>} ensureIpfsCerts @param {string | null} [expectedSha256] */
async function verifyAndDecodeKernelEntry(v, trustedKeys, hasDnsAuth, ensureIpfsCerts, expectedSha256 = null) {
  const stmt = await verifyRekorEnvelope(v, trustedKeys, hasDnsAuth, ensureIpfsCerts);
  if (stmt?.predicateType !== KERNEL_PREDICATE) return null;
  /** @type {any} */
  let bundle = null;
  let codec = "raw";
  if (stmt?.predicate?.uorcBundleBase64) {
    bundle = JSON.parse(TD.decode(uorcEdgeDecode(b64ToBytes(stmt.predicate.uorcBundleBase64))));
    codec = "uorc.edge.v1";
  }
  return decodeKernelBundle(bundle || stmt?.predicate, stmt?.predicate?.manifest, expectedSha256, Number(v.logIndex ?? 0), trustedKeys, codec);
}

/** @param {string} ipnsName @param {() => Promise<string>} getCidPath @param {any} [dnsAuth] */

const DELEGATION_LEDGER_SUFFIX = "#uor-agent-delegations-v1";
/** @param {string} v */
function parseSemver(v) {
  const m = String(v || "").trim().replace(/^v/, "").split(".").map(Number);
  return (m.length === 3 && m.every(n => Number.isInteger(n) && n >= 0)) ? m : null;
}
/** @param {string} prevVer @param {string} nextVer */
function semverIsPatch(prevVer, nextVer) {
  const a = parseSemver(prevVer), b = parseSemver(nextVer);
  return Boolean(a && b && b[0] === a[0] && b[1] === a[1] && b[2] > a[2]);
}
/** @param {string} ipnsName @param {Set<string>} maintainerKeys */
async function resolveDelegatedOperatorKeys(ipnsName, maintainerKeys) {
  /** @type {Set<string>} */ const ops = new Set();
  if (!maintainerKeys.size) return ops;
  try {
    const entries = await rekorFetchSortedEntries(await sha256Hex(ipnsName + DELEGATION_LEDGER_SUFFIX));
    for (let i = entries.length - 1; i >= 0; i--) {
      try {
        const stmt = await verifyRekorEnvelope(entries[i].val, maintainerKeys, true, async () => {});
        const pt = String(stmt?.predicateType || ""), p = stmt?.predicate || {};
        if (pt.includes("agent-delegation") && p.role === "operator" && p.agentPublicKeyRaw) ops.add(p.agentPublicKeyRaw);
        else if (pt.includes("agent-revocation") && p.agentPublicKeyRaw) ops.delete(p.agentPublicKeyRaw);
      } catch {}
    }
  } catch {}
  return ops;
}

async function resolveEdgeKernel(ipnsName, getCidPath, dnsAuth = null) {
  const cached = KERNEL_CACHE.get(ipnsName);
  if (cached?.val && Date.now() - cached.at < KERNEL_TTL_MS) return cached.val;

  /** @type {any} */
  let rekorBest = null;
  try {
    /** @type {Set<string>} */
    const trustedKeys = new Set(Array.isArray(dnsAuth?.authKeys) ? dnsAuth.authKeys : []);
    const hasDnsAuth = trustedKeys.size > 0;
    let ipfsCertsLoaded = false;
    const ensureIpfsCerts = async () => {
      if (ipfsCertsLoaded) return;
      ipfsCertsLoaded = true;
      const cidPath = await getCidPath();
      const genDoc = await fetchJsonCid(cidPath, "/genesis-header.json");
      /** @type {any} */
      let snapDoc = null;
      if (!genDoc?.certIpns) {
        const relDoc = await fetchJsonCid(cidPath, "/release.json");
        const snapName = genDoc?.snapPath || relDoc?.artifacts?.find((/** @type {any} */ a) => String(a?.name || "").endsWith("-snapshot.json"))?.name;
        if (snapName) snapDoc = await fetchJsonCid(cidPath, "/" + snapName);
      }
      const certIpns = genDoc?.certIpns || snapDoc?.certIpns || snapDoc?.proposalIpns;
      const certPath = genDoc?.certPath || snapDoc?.certPath || ("/" + ["proposals", "json"].join("."));
      const certDir = certIpns ? await fetchJsonCid(await resolveIpnsCid(certIpns), certPath) : null;
      for (const c of (certDir?.issuedCertificates || [])) {
        const pk = c?.certificate?.publicKey?.raw;
        if (pk && (c.certificate?.attestedClaims || []).some((/** @type {any} */ a) => a?.role === "maintainer" || a?.issuer === "https://accounts.google.com" || a?.issuer === "uor://uor")) {
          trustedKeys.add(pk);
        }
      }
    };

    const headEntries = await rekorFetchSortedEntries(await sha256Hex(ipnsName + KERNEL_HEAD_LEDGER_SUFFIX));
    /** @type {string | null} */ let latestMaintVer = null;
    for (const {val} of headEntries) {
      try {
        const mStmt = await verifyRekorEnvelope(val, trustedKeys, hasDnsAuth, ensureIpfsCerts);
        if (mStmt?.predicateType === KERNEL_HEAD_PREDICATE && mStmt?.predicate?.version) { latestMaintVer = mStmt.predicate.version; break; }
      } catch {}
    }
    const opKeys = await resolveDelegatedOperatorKeys(ipnsName, trustedKeys);
    const patchTrust = new Set([...trustedKeys, ...opKeys]);
    for (const {val} of headEntries) {
      try {
        let isMaint = false;
        let stmt = await verifyRekorEnvelope(val, trustedKeys, hasDnsAuth, ensureIpfsCerts);
        if (stmt?.predicateType === KERNEL_HEAD_PREDICATE) isMaint = true;
        else if (latestMaintVer && opKeys.size > 0) {
          stmt = await verifyRekorEnvelope(val, opKeys, true, async () => {});
          if (stmt?.predicateType !== KERNEL_HEAD_PREDICATE || !semverIsPatch(latestMaintVer, stmt?.predicate?.version)) continue;
        } else continue;
        const headKeys = isMaint ? trustedKeys : patchTrust;
        const wantSha = stmt?.predicate?.kernelSha256 || null;
        const kChunks = stmt?.predicate?.kernelChunks;
        const kB3 = stmt?.predicate?.kernelBundleBlake3;
        if (Array.isArray(kChunks) && kChunks.length && typeof kB3 === "string" && kB3.startsWith("blake3:")) {
          const assembled = await resolveChunkedAsset({contentType: "application/octet-stream", blake3: kB3, chunks: kChunks}, headKeys);
          if (assembled?.body) {
            const bundle = JSON.parse(TD.decode(assembled.body));
            const cand = await decodeKernelBundle(bundle, bundle?.manifest, wantSha, Number(val?.logIndex ?? 0), headKeys, "uorc.edge.v1+chunks");
            if (cand) { rekorBest = cand; break; }
          }
        }
        const blobTag = stmt?.predicate?.blobTagSha256 || (wantSha ? await sha256Hex(ipnsName + KERNEL_BLOB_LEDGER_PREFIX + wantSha) : null);
        if (!blobTag) continue;
        const blobEntries = await rekorFetchSortedEntries(blobTag);
        for (const bEnt of blobEntries) {
          try {
            const cand = await verifyAndDecodeKernelEntry(bEnt.val, headKeys, hasDnsAuth, ensureIpfsCerts, wantSha);
            if (cand) { rekorBest = cand; break; }
          } catch {}
        }
        if (rekorBest) break;
      } catch {}
    }

    if (!rekorBest) {
      const legEntries = await rekorFetchSortedEntries(await sha256Hex(ipnsName + KERNEL_LEDGER_SUFFIX));
      for (const {val} of legEntries) {
        try {
          const cand = await verifyAndDecodeKernelEntry(val, trustedKeys, hasDnsAuth, ensureIpfsCerts);
          if (cand) { rekorBest = cand; break; }
        } catch {}
      }
    }
  } catch {}

  /** @type {any} */
  let val = null;
  if (rekorBest) {
    val = {manifest: rekorBest.manifest, compiled: await compileKernel(rekorBest.wasmBytes), assets: rekorBest.assets, chunkManifest: rekorBest.chunkManifest, trustedKeys: rekorBest.trustedKeys, codec: rekorBest.codec};
  } else {
    try {
      const cidPath = await getCidPath();
      const manifest = await fetchJsonCid(cidPath, "/edge-kernel-manifest.json");
      if (manifest?.kernelArtifact) {
        const wh = await fetchImmutable(cidPath, "/" + manifest.kernelArtifact, "GET");
        if (wh?.body) {
          if (manifest.sha256 && (await sha256Hex(wh.body)) !== manifest.sha256) throw Error("Edge kernel SHA-256 mismatch");
          val = {manifest, compiled: await compileKernel(wh.body), assets: new Map(), chunkManifest: new Map(), trustedKeys: new Set(), codec: "raw"};
        }
      }
    } catch {}
  }
  if (!val && cached?.val) val = cached.val;
  if (val) KERNEL_CACHE.set(ipnsName, {at: Date.now(), val});
  return val;
}

/** @param {{contentType: string, blake3: string, chunks: Array<{tagSha256: string, blake3: string}>}} spec @param {Set<string>} trustedKeys */
async function resolveChunkedAsset(spec, trustedKeys) {
  const ck = spec.blake3;
  if (CHUNK_ASSET_CACHE.has(ck)) return CHUNK_ASSET_CACHE.get(ck);
  /** @type {Uint8Array[]} */
  const parts = [];
  let total = 0;
  const resolvedParts = await Promise.all(spec.chunks.map(async (ch) => {
    if (!ch?.tagSha256 || !ch?.blake3) return null;
    const uuids = await rekorPostJson("/api/v1/index/retrieve", {hash: "sha256:" + ch.tagSha256}, []);
    if (!Array.isArray(uuids) || !uuids.length) return null;
    const rows = await rekorPostJson("/api/v1/log/entries/retrieve", {entryUUIDs: uuids.slice(0, 6)}, []);
    for (const row of rows) {
      for (const [, val] of Object.entries(row || {})) {
        try {
          const v = /** @type {any} */ (val);
          const attB64 = v?.attestation?.data, body = JSON.parse(TD.decode(b64ToBytes(v.body)));
          const sigObj = body?.spec?.content?.envelope?.signatures?.[0];
          if (!attB64 || !sigObj?.publicKey || !sigObj?.sig) continue;
          const pem = TD.decode(b64ToBytes(sigObj.publicKey)).replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
          const der = b64ToBytes(pem), pubRaw = bytesToB64(der.subarray(der.length - 32), true);
          if (!trustedKeys.has(pubRaw)) continue;
          const attBytes = b64ToBytes(attB64), d1 = b64ToBytes(sigObj.sig), sigB64 = d1.length === 64 ? sigObj.sig : TD.decode(d1);
          if (!(await verifyEd25519(pubRaw, sigB64, dssePae(IN_TOTO_PT, attBytes)))) continue;
          const stmt = JSON.parse(TD.decode(attBytes));
          if (stmt?.predicateType !== CHUNK_PREDICATE || !stmt?.predicate?.uorcChunkBase64) continue;
          const dec = uorcEdgeDecode(b64ToBytes(stmt.predicate.uorcChunkBase64));
          if ("blake3:" + blake3Hex(dec) === ch.blake3) return dec;
        } catch {}
      }
    }
    return null;
  }));
  for (const verifiedChunk of resolvedParts) {
    if (!verifiedChunk) return null;
    parts.push(verifiedChunk);
    total += verifiedChunk.length;
  }
  const full = new Uint8Array(total);
  let off = 0;
  for (const p of parts) { full.set(p, off); off += p.length; }
  if ("blake3:" + blake3Hex(full) !== spec.blake3) return null;
  const out = {contentType: spec.contentType || "application/octet-stream", body: full};
  if (CHUNK_ASSET_CACHE.size >= 32) CHUNK_ASSET_CACHE.delete(CHUNK_ASSET_CACHE.keys().next().value);
  CHUNK_ASSET_CACHE.set(ck, out);
  return out;
}

// [Part 7: algebraic-effect-trampoline — 31 modeled syscalls, 11 modeled effects]
function createHostEnv() {
  const tbl = [null], alloc = v => (v === null || v === undefined) ? 0 : tbl.push(v) - 1, get = h => h ? tbl[h] : null;
  let u8m = new Uint8Array(0);
  const attach = inst => { u8m = new Uint8Array(inst.exports.memory.buffer); };
  const imports = {
    uor_host: {
      mem_to_str: (p, n) => alloc(TD.decode(u8m.subarray(p >>> 0, (p >>> 0) + (n >>> 0)))),
      str_to_mem: (h, p, m) => { const b = TE.encode(String(get(h) ?? "")); const n = Math.min(b.length, m >>> 0); u8m.set(b.subarray(0, n), p >>> 0); return n; },
      mem_to_bytes: (p, n) => alloc(u8m.slice(p >>> 0, (p >>> 0) + (n >>> 0))),
      bytes_to_mem: (h, p, m) => { const b = get(h); if (!(b instanceof Uint8Array)) return 0; const n = Math.min(b.length, m >>> 0); u8m.set(b.subarray(0, n), p >>> 0); return n; },
      val_len: h => { const v = get(h); return v == null ? 0 : typeof v === "string" || Array.isArray(v) ? v.length : v instanceof Uint8Array ? v.byteLength : 0; },
      val_eq: (a, b) => get(a) === get(b) ? 1 : 0,
      str_concat: (a, b) => {
        const va = get(a), vb = get(b);
        if (va instanceof Uint8Array || vb instanceof Uint8Array) {
          const ba = va instanceof Uint8Array ? va : TE.encode(String(va ?? "")), bb = vb instanceof Uint8Array ? vb : TE.encode(String(vb ?? ""));
          const out = new Uint8Array(ba.length + bb.length); out.set(ba, 0); out.set(bb, ba.length); return alloc(out);
        }
        return alloc(String(va ?? "") + String(vb ?? ""));
      },
      str_contains: (a, b) => String(get(a) ?? "").includes(String(get(b) ?? "")) ? 1 : 0,
      str_starts_with: (a, b) => String(get(a) ?? "").startsWith(String(get(b) ?? "")) ? 1 : 0,
      str_slice: (a, s, e) => alloc(String(get(a) ?? "").slice(s, e)),
      str_split_get: (a, sep, i) => { const p = String(get(a) ?? "").split(String(get(sep) ?? "")); const k = i < 0 ? p.length + i : i; return alloc(p[k]); },
      json_parse: h => { try { return alloc(JSON.parse(String(get(h) ?? ""))); } catch { return 0; } },
      json_stringify: (h, c) => alloc(c ? canonicalJson(get(h)) : JSON.stringify(get(h))),
      json_new_obj: () => alloc({}),
      json_new_arr: () => alloc([]),
      json_from_i32: n => alloc(n | 0),
      json_from_bool: b => alloc(Boolean(b)),
      json_get: (o, k) => { const ov = get(o); return (ov && typeof ov === "object") ? alloc(ov[get(k)]) : 0; },
      json_get_path: (o, p) => { let cur = get(o); for (const s of String(get(p) ?? "").split(".")) { if (cur == null || typeof cur !== "object") return 0; cur = cur[s]; } return alloc(cur); },
      json_set: (o, k, v) => { const ov = get(o); if (ov && typeof ov === "object") ov[get(k)] = get(v); return o; },
      json_del: (o, k) => { const ov = get(o); if (ov && typeof ov === "object") delete ov[get(k)]; return o; },
      json_clone: o => alloc(structuredClone(get(o))),
      json_push: (a, v) => { const av = get(a); if (Array.isArray(av)) av.push(get(v)); return a; },
      json_at: (a, i) => { const av = get(a); return Array.isArray(av) ? alloc(av[i]) : 0; },
      json_keys: o => { const ov = get(o); return alloc((ov && typeof ov === "object" && !Array.isArray(ov)) ? Object.keys(ov) : []); },
      json_type: h => { const v = get(h); return v == null ? 0 : typeof v === "boolean" ? 1 : typeof v === "number" ? 2 : typeof v === "string" ? 3 : Array.isArray(v) ? 4 : v instanceof Uint8Array ? 6 : 5; },
      json_to_i32: h => { const v = get(h); return typeof v === "boolean" ? (v ? 1 : 0) : (Number(v) | 0); },
      b64_encode: (h, u) => alloc(bytesToB64(get(h), Boolean(u))),
      b64_decode: (h, u, s) => { try { const b = b64ToBytes(get(h), Boolean(u)); return alloc(s ? TD.decode(b) : b); } catch { return 0; } },
      blake3_hex: h => alloc(blake3Hex(get(h))),
      now_sec: () => Math.floor(Date.now() / 1000) | 0,
    },
  };
  return {alloc, get, attach, imports};
}

/** @param {any} eff @param {string} cidPath @param {any} [kernelOrAssets] @returns {Promise<any>} */
async function execEffect(eff, cidPath, kernelOrAssets = null) {
  if (!eff || !eff.op) throw Error("Malformed kernel effect");
  if (eff.op === "batch") return {results: await Promise.all((eff.ops || []).map(o => execEffect(o, cidPath, kernelOrAssets)))};
  const kernelAssets = kernelOrAssets instanceof Map ? kernelOrAssets : (kernelOrAssets?.assets || null);
  const kernelChunkManifest = kernelOrAssets instanceof Map ? null : (kernelOrAssets?.chunkManifest || null);
  const kernelTrustedKeys = kernelOrAssets instanceof Map ? null : (kernelOrAssets?.trustedKeys || null);
  if (eff.op === "fetch_cid") {
    const assetPath = String(eff.path || "");
    const normPath = assetPath.startsWith("/") ? assetPath : "/" + assetPath;
    const bundled = kernelAssets?.get(normPath);
    if (bundled) {
      const bodyText = TD.decode(bundled.body);
      return {ok: true, status: 200, headers: {"content-type": bundled.contentType}, bodyText, bodyBase64: bytesToB64(bundled.body)};
    }
    const chunkSpec = kernelChunkManifest?.get(normPath);
    if (chunkSpec) {
      const hitChunk = await resolveChunkedAsset(chunkSpec, kernelTrustedKeys || new Set());
      if (hitChunk?.body) {
        return {ok: true, status: 200, headers: {"content-type": hitChunk.contentType}, bodyText: TD.decode(hitChunk.body), bodyBase64: bytesToB64(hitChunk.body)};
      }
    }
    if (!cidPath) return {ok: false, status: 502, headers: {}, bodyText: ""};
    const hit = await fetchImmutable(cidPath, eff.path, eff.method || "GET");
    if (!hit) return {ok: false, status: 502, headers: {}, bodyText: ""};
    const bodyText = hit.body ? TD.decode(hit.body) : "";
    return {ok: true, status: hit.status, headers: {"content-type": hit.contentType}, bodyText, bodyBase64: hit.body ? bytesToB64(new Uint8Array(hit.body)) : null};
  }
  if (eff.op === "fetch_cid_batch") return {results: await Promise.all((eff.paths || []).map(p => execEffect({op: "fetch_cid", path: p}, cidPath, kernelOrAssets)))};
  if (eff.op === "fetch_ipns") {
    const assetPath = String(eff.path || "");
    const normPath = assetPath.startsWith("/") ? assetPath : "/" + assetPath;
    const bundled = kernelAssets?.get(normPath);
    if (bundled) {
      const bodyText = TD.decode(bundled.body);
      return {ok: true, status: 200, headers: {"content-type": bundled.contentType}, bodyText, bodyBase64: bytesToB64(bundled.body)};
    }
    const targetCid = await resolveIpnsCid(eff.ipns);
    const hit = await fetchImmutable(targetCid, eff.path, eff.method || "GET");
    if (hit) {
      const bodyText = hit.body ? TD.decode(hit.body) : "";
      return {ok: true, status: hit.status, headers: {"content-type": hit.contentType}, bodyText, bodyBase64: hit.body ? bytesToB64(new Uint8Array(hit.body)) : null};
    }
    return {ok: false, status: 502, headers: {}, bodyText: ""};
  }
  if (eff.op === "fetch") {
    if (!String(eff.url || "").startsWith("https://")) throw Error("HTTPS required for outbound host effect");
    const init = {method: eff.method || "GET", headers: eff.headers || {}};
    if (eff.bodyBase64) init.body = b64ToBytes(eff.bodyBase64);
    else if (eff.body !== undefined) init.body = eff.body;
    const canRetry = String(init.method).toUpperCase() === "GET" || String(eff.url || "").endsWith("/retrieve");
    let lastErr = null;
    for (let attempt = 0; attempt < (canRetry ? 2 : 1); attempt++) {
      try {
        const r = await fetchWithTimeout(eff.url, init, 15000);
        const bodyText = await r.text().catch(() => "");
        return {ok: r.ok, status: r.status, headers: {location: r.headers.get("location") || "", "content-type": r.headers.get("content-type") || "", "retry-after": r.headers.get("retry-after") || ""}, bodyText};
      } catch (err) {
        lastErr = err;
      }
    }
    return {ok: false, status: 504, headers: {}, bodyText: "outbound_fetch_error:" + String(lastErr?.message || "aborted")};
  }
  if (eff.op === "sha256") { const data = eff.base64 ? b64ToBytes(eff.base64) : TE.encode(String(eff.text ?? "")); return {sha256: await sha256Hex(data)}; }
  if (eff.op === "ed25519_verify") {
    try { const msg = eff.dataBase64 ? b64ToBytes(eff.dataBase64) : TE.encode(String(eff.text ?? "")); return {ok: await verifyEd25519(eff.publicKeyRaw, eff.signatureBase64, msg, Boolean(eff.urlSafeSig))}; }
    catch { return {ok: false}; }
  }
  if (eff.op === "cache_get") { const h = DATA_CACHE.get(eff.key); const ttlMs = Math.max(1000, Math.min(86400000, Number(h?.ttlMs ?? 3000))); return {hit: Boolean(h && Date.now() - h.at < ttlMs), value: (h && Date.now() - h.at < ttlMs) ? h.val : null}; }
  if (eff.op === "cache_set") { const ttlMs = Math.max(1000, Math.min(86400000, (Number(eff.ttlSec) || 3) * 1000)); DATA_CACHE.set(eff.key, {at: Date.now(), ttlMs, val: eff.value}); return {ok: true}; }
  if (eff.op === "cache_del") { DATA_CACHE.delete(eff.key); return {ok: true}; }
  throw Error("Unknown host effect " + eff.op);
}

async function runKernelRequest(kernel, cidPath, request, url) {
  const hostEnv = createHostEnv();
  const inst = await instantiateKernel(kernel.compiled, hostEnv.imports);
  hostEnv.attach(inst);
  /** @type {Record<string, string>} */ const hdrObj = {};
  for (const [k, v] of request.headers.entries()) hdrObj[k.toLowerCase()] = v;
  /** @type {Record<string, string>} */ const queryObj = {};
  for (const [k, v] of url.searchParams.entries()) queryObj[k] = v;
  const method = String(request.method || "GET").toUpperCase();
  const bodyText = (method === "GET" || method === "HEAD" || method === "OPTIONS") ? "" : await request.text().catch(() => "");
  const reqObj = {method, origin: "https://" + (url.hostname.endsWith(".workers.dev") ? "prism.uor.foundation" : url.hostname), pathname: url.pathname, search: url.search, headers: hdrObj, query: queryObj, bodyText};

  const exp = /** @type {any} */ (inst.exports);
  let effH = exp.edge_init(hostEnv.alloc(reqObj));
  for (let step = 0; step < MAX_EFFECT_STEPS; step++) {
    hostEnv.attach(inst);
    const eff = hostEnv.get(effH);
    if (!eff) throw Error("Null effect from edge kernel");
    if (eff.op === "respond") {
      if (eff.invalidateAllCache) DATA_CACHE.clear();
      if (Array.isArray(eff.invalidateCacheKeys)) for (const k of eff.invalidateCacheKeys) DATA_CACHE.delete(k);
      if (eff.invalidateCacheKey) DATA_CACHE.delete(eff.invalidateCacheKey);
      const body = eff.bodyBase64 ? b64ToBytes(eff.bodyBase64) : (eff.body ?? null);
      const resHdrs = eff.headers || HOST_HDR;
      const ct = String(resHdrs["content-type"] || resHdrs["Content-Type"] || "");
      if (ct.includes("text/event-stream") && body != null) {
        const bytes = body instanceof Uint8Array ? body : TE.encode(String(body));
        let ka = null;
        const stop = () => { if (ka !== null) { clearInterval(ka); ka = null; } };
        const stream = new ReadableStream({
          start(ctrl) {
            ctrl.enqueue(bytes);
            if (request.signal?.aborted) { try { ctrl.close(); } catch {} return; }
            ka = setInterval(() => {
              try { ctrl.enqueue(TE.encode(": keepalive\n\n")); } catch { stop(); }
            }, 15000);
            request.signal?.addEventListener?.("abort", () => { stop(); try { ctrl.close(); } catch {} }, {once: true});
          },
          cancel() { stop(); }
        });
        return new Response(stream, {status: eff.status || 200, headers: resHdrs});
      }
      return new Response(body, {status: eff.status || 200, headers: resHdrs});
    }
    const resObj = await execEffect(eff, cidPath, kernel || null);
    effH = exp.edge_step(hostEnv.alloc(resObj));
  }
  throw Error("Effect step limit exceeded");
}

/** @param {string} ipnsName @param {string} ledgerTag @param {string[]} authKeys @param {string} diagHdr */
function renderBootstrapAnchorHtml(ipnsName, ledgerTag, authKeys, diagHdr) {
  const esc = (/** @type {string} */ s) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const authJson = JSON.stringify(authKeys || []);
  return "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>WASM Host Kernel Bootstrap</title>" +
    "<style>body{margin:0;background:#0b0f17;color:#e5edf7;font:14px/1.5 ui-sans-serif,system-ui,sans-serif;padding:24px}main{max-width:820px;margin:0 auto}.card{background:#121a28;border:1px solid #243045;border-radius:10px;padding:18px;margin-bottom:16px}h1{font-size:18px;margin:0 0 8px}code,pre{font:12px/1.45 ui-monospace,monospace;color:#9cc2ff;white-space:pre-wrap;word-break:break-word}.ok{color:#5eead4}.warn{color:#fbbf24}.err{color:#fca5a5}textarea{width:100%;min-height:84px;background:#090d14;color:#e5edf7;border:1px solid #2d4263;border-radius:6px;padding:8px;box-sizing:border-box;font:12px ui-monospace,monospace;margin-top:8px}button{background:#2d6cdf;color:#fff;border:0;border-radius:7px;padding:10px 16px;font-weight:600;cursor:pointer;margin-top:10px}button:disabled{opacity:.5;cursor:not-allowed}</style></head><body><main>" +
    "<div class=\"card\"><h1>WASM Host Kernel Bootstrap</h1><div>Origin has no anchored edge WASM kernel on Sigstore Rekor and all public DHT gateways returned errors.</div>" +
    "<div style=\"margin-top:10px\">IPNS: <code>" + esc(ipnsName) + "</code></div>" +
    "<div>Ledger Tag: <code id=\"lt\">" + esc(ledgerTag) + "</code></div>" +
    "<div>DNS _uor Auth Keys: <code id=\"ak\">" + esc(authKeys.length ? authKeys.join(", ") : "none") + "</code></div>" +
    "<div>Substrate Diag: <code>" + esc(diagHdr) + "</code></div></div>" +
    "<div class=\"card\"><div>Browser IndexedDB Ed25519 Key (<code>uor-identity-custody-v1</code>): <code id=\"bk\">checking...</code></div><div id=\"ks\" style=\"margin-top:6px\"></div></div>" +
    "<div class=\"card\"><div><strong>1. Load Kernel Statement JSON</strong> (<code>edge-kernel-rekor-statement.json</code>)</div>" +
    "<div style=\"margin-top:8px\"><input type=\"file\" id=\"pkgFile\" accept=\".json,application/json\"></div>" +
    "<textarea id=\"pkgText\" placeholder=\"Or paste edge-kernel-rekor-statement.json contents here...\"></textarea>" +
    "<button id=\"anchorBtn\" disabled>Sign &amp; Anchor Kernel to Sigstore Rekor</button>" +
    "<pre id=\"out\"></pre></div>" +
    "<script>(function(){" +
    "var AUTH_KEYS=" + authJson + ",LEDGER_TAG=" + JSON.stringify(ledgerTag) + ",REKOR_URL=" + JSON.stringify(REKOR) + ";" +
    "var keyRec=null,pkgObj=null;" +
    "function el(id){return document.getElementById(id);}" +
    "function log(m,c){var e=el('out');e.className=c||'';e.textContent=m;}" +
    "function b64e(u8){var s='';for(var i=0;i<u8.length;i++)s+=String.fromCharCode(u8[i]);return btoa(s);}" +
    "function b64d(t){var b=atob(String(t||'').replace(/\\s+/g,'')),o=new Uint8Array(b.length);for(var i=0;i<b.length;i++)o[i]=b.charCodeAt(i);return o;}" +
    "function hex(buf){return Array.from(new Uint8Array(buf),function(x){return x.toString(16).padStart(2,'0');}).join('');}" +
    "function pemFromSpki(buf){var b=b64e(new Uint8Array(buf)),l=[];for(var i=0;i<b.length;i+=64)l.push(b.slice(i,i+64));return '-----BEGIN PUBLIC KEY-----\\n'+l.join('\\n')+'\\n-----END PUBLIC KEY-----\\n';}" +
    "function syncBtn(){el('anchorBtn').disabled=!(keyRec&&keyRec.keyPair&&keyRec.keyPair.privateKey&&pkgObj);}" +
    "function parsePkg(txt){if(!txt||!txt.trim()){pkgObj=null;syncBtn();return;}try{var p=JSON.parse(txt);if(!p.payloadBase64||!p.paeBase64||!p.payloadType)throw Error('Missing payloadBase64/paeBase64/payloadType');if(p.edgeKernelLedgerTag&&p.edgeKernelLedgerTag!==LEDGER_TAG)throw Error('Ledger tag mismatch: '+p.edgeKernelLedgerTag);pkgObj=p;log('Loaded package ('+Number(p.totalStatementBytes||0)+' B in-toto statement). Ready to sign.','ok');}catch(err){pkgObj=null;log('Invalid JSON package: '+err.message,'err');}syncBtn();}" +
    "el('pkgFile').addEventListener('change',function(ev){var f=ev.target.files&&ev.target.files[0];if(!f)return;f.text().then(function(t){el('pkgText').value=t;parsePkg(t);});});" +
    "el('pkgText').addEventListener('input',function(ev){parsePkg(ev.target.value);});" +
    "try{var req=indexedDB.open('uor-identity-custody-v1',1);req.onupgradeneeded=function(){var db=req.result;if(!db.objectStoreNames.contains('keys'))db.createObjectStore('keys');};req.onsuccess=function(){var tx=req.result.transaction('keys','readonly').objectStore('keys').get('ed25519-keypair');tx.onsuccess=function(){keyRec=tx.result||null;if(keyRec&&keyRec.publicKeyRaw){el('bk').textContent=keyRec.publicKeyRaw;var m=AUTH_KEYS.indexOf(keyRec.publicKeyRaw)>=0;el('ks').innerHTML=m?'<span class=\"ok\">Matches DNS _uor auth= key. Ready to sign.</span>':'<span class=\"warn\">Browser key '+keyRec.publicKeyRaw+' is not in DNS _uor auth= list.</span>';}else{el('bk').textContent='not found';el('ks').innerHTML='<span class=\"warn\">Open your enrolled Chrome profile holding uor-identity-custody-v1.</span>';}syncBtn();};tx.onerror=function(){el('bk').textContent='read error';};};req.onerror=function(){el('bk').textContent='IndexedDB error';};}catch(e){el('bk').textContent=e.message;}" +
    "el('anchorBtn').addEventListener('click',async function(){" +
    "if(!keyRec||!pkgObj)return;el('anchorBtn').disabled=true;log('Signing statements with Chrome WebCrypto Ed25519 key...','');" +
    "try{var pem=keyRec.publicKeyPem;if(!pem)pem=pemFromSpki(await crypto.subtle.exportKey('spki',keyRec.keyPair.publicKey));" +
    "var blobArr=(pkgObj.kernelBlobStatement&&!pkgObj.kernelBlobStatement.v2ChunkedOnly)?[pkgObj.kernelBlobStatement]:[];" +
    "var items=(pkgObj.kernelHeadStatement)?(Array.isArray(pkgObj.chunkStatements)?pkgObj.chunkStatements:[]).concat(blobArr,[pkgObj.kernelHeadStatement]):(Array.isArray(pkgObj.chunkStatements)?pkgObj.chunkStatements.concat([pkgObj]):[pkgObj]);" +
    "for(var idx=0;idx<items.length;idx++){var it=items[idx],pae=b64d(it.paeBase64),sigBuf=await crypto.subtle.sign('Ed25519',keyRec.keyPair.privateKey,pae),sigB64=b64e(new Uint8Array(sigBuf));" +
    "var envObj={payloadType:it.payloadType||pkgObj.payloadType,payload:btoa(it.payloadBase64),signatures:[{keyid:keyRec.publicKeyRaw,sig:btoa(sigB64),publicKey:btoa(pem)}]};" +
    "var h1=hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(envObj)))),h2=hex(await crypto.subtle.digest('SHA-256',b64d(it.payloadBase64)));" +
    "var body={apiVersion:'0.0.2',kind:'intoto',spec:{content:{envelope:envObj,hash:{algorithm:'sha256',value:h1},payloadHash:{algorithm:'sha256',value:h2}}}};" +
    "log('Posting '+(idx+1)+'/'+items.length+(it.label?' ('+it.label+')':'')+' to Sigstore Rekor...','');" +
    "var r=await fetch(REKOR_URL+'/api/v1/log/entries',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});" +
    "var txt=await r.text();if(r.status!==201&&r.status!==409){log('Rekor returned HTTP '+r.status+' on step '+(idx+1)+': '+txt,'err');el('anchorBtn').disabled=false;return;}}" +
    "log('Anchored all '+items.length+' Rekor attestation(s) cleanly — opening / ...','ok');setTimeout(function(){location.href='/';},1500);return;" +
    "}catch(err){log('Sign/anchor error: '+(err&&err.message||err),'err');el('anchorBtn').disabled=false;}" +
    "});})();</script></main></body></html>";
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const method = String(request.method || "GET").toUpperCase();
    const host = url.hostname.endsWith(".workers.dev") ? "prism.uor.foundation" : url.hostname;
    const dnsAuth = await resolveDnsAuthority(host);
    const ipnsName = dnsAuth.ipns;
    /** @type {string | null} */
    let cidPathVal = null;
    const getCidPath = async () => (cidPathVal ??= await resolveIpnsCid(ipnsName));
    const kernel = await resolveEdgeKernel(ipnsName, getCidPath, dnsAuth);
    const man = kernel?.manifest;
    const isDynamic = man && (
      (method !== "GET" && method !== "HEAD")
      || (man.dynamicPaths || []).includes(url.pathname)
      || (man.dynamicPrefixes || []).some((/** @type {string} */ p) => url.pathname.startsWith(p))
      || (man.previewParam && url.searchParams.has(man.previewParam))
    );
    if (kernel && isDynamic) {
      try {
        const cidForKernel = kernel.assets?.size > 0 ? (cidPathVal || "") : await getCidPath();
        return await runKernelRequest(kernel, cidForKernel, request, url);
      }
      catch (err) { return new Response(JSON.stringify({error: err?.message || String(err)}), {status: 500, headers: {"content-type": "application/json", ...HOST_HDR}}); }
    }
    if (method === "GET" && url.pathname === "/" && url.searchParams.has("bootstrap")) {
      const edgeKernelLedgerTag = await sha256Hex(ipnsName + KERNEL_LEDGER_SUFFIX);
      return new Response(renderBootstrapAnchorHtml(ipnsName, edgeKernelLedgerTag, dnsAuth.authKeys || [], `cid=${cidPathVal || "lazy"};kernel=${kernel ? "ok" : "none"};bootstrap=1`), {
        status: 200,
        headers: {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "no-store",
          "content-security-policy": "default-src 'self' 'unsafe-inline'; connect-src 'self' https://rekor.sigstore.dev",
          ...HOST_HDR,
        },
      });
    }
    const diag = [];
    if (method === "GET" || method === "HEAD") {
      const path = url.pathname === "/" ? "/index.html" : url.pathname;
      const bundled = kernel?.assets?.get(path);
      if (bundled) {
        return new Response(method === "HEAD" ? null : bundled.body, {status: 200, headers: {"content-type": bundled.contentType, "access-control-allow-origin": "*", "x-uor-genesis-substrate": "dns-uor+rekor+uorc", "cache-control": "no-cache", ...(man?.staticHeaders || HOST_HDR)}});
      }
      const chunkSpec = kernel?.chunkManifest?.get(path);
      if (chunkSpec) {
        let hitChunk = null;
        try { hitChunk = await resolveChunkedAsset(chunkSpec, kernel.trustedKeys || new Set()); } catch {}
        if (hitChunk) {
          return new Response(method === "HEAD" ? null : hitChunk.body, {status: 200, headers: {"content-type": hitChunk.contentType, "access-control-allow-origin": "*", "x-uor-genesis-substrate": "dns-uor+rekor+uorc-chunks", "cache-control": "no-cache", ...(man?.staticHeaders || HOST_HDR)}});
        }
      }
      const cidPath = await getCidPath();
      const hit = await fetchImmutable(cidPath, path, method, diag);
      if (hit) {
        const cc = (path.startsWith("/blocks-") && url.searchParams.has("rev")) || path.endsWith(".woff2") ? "public, max-age=31536000, immutable" : "no-cache";
        return new Response(hit.body, {status: hit.status, headers: {"content-type": hit.contentType, ...(hit.etag ? {etag: hit.etag} : {}), "access-control-allow-origin": "*", "x-uor-genesis-substrate": "dns-uor+delegated-ipns", "cache-control": cc, ...(man?.staticHeaders || HOST_HDR)}});
      }
    }
    const diagHdr = `cid=${cidPathVal || "none"};kernel=${kernel ? "ok" : "none"};gw=${diag.length ? diag.join(",") : "none"}`;
    if (method === "GET" && url.pathname === "/" && !kernel && (request.headers.get("accept") || "").includes("text/html")) {
      const edgeKernelLedgerTag = await sha256Hex(ipnsName + KERNEL_LEDGER_SUFFIX);
      return new Response(renderBootstrapAnchorHtml(ipnsName, edgeKernelLedgerTag, dnsAuth.authKeys || [], diagHdr), {
        status: 503,
        headers: {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "no-store",
          "content-security-policy": "default-src 'self' 'unsafe-inline'; connect-src 'self' https://rekor.sigstore.dev",
          "x-uor-host-diag": diagHdr,
          ...HOST_HDR,
        },
      });
    }
    if (method !== "GET" && method !== "HEAD" && !kernel) {
      const edgeKernelLedgerTag = await sha256Hex(ipnsName + KERNEL_LEDGER_SUFFIX);
      return new Response(JSON.stringify({error: "Edge WASM kernel not yet anchored on uor://uor Rekor/IPNS", edgeKernelLedgerTag, ipns: ipnsName}), {status: 503, headers: {"content-type": "application/json", "x-uor-host-diag": diagHdr, ...HOST_HDR}});
    }
    return new Response(JSON.stringify({error: "Resource unavailable from public DHT substrates"}), {status: 502, headers: {"content-type": "application/json", "x-uor-host-diag": diagHdr, ...HOST_HDR}});
  },
};
