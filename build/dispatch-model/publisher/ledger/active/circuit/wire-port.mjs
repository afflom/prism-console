const MAX = 2048;
const enc = new TextEncoder();
const dec = new TextDecoder('utf-8', { fatal: true });

export function wirePort(stream, current) {
  const buf = new Uint8Array(MAX + 2);
  let len = 0, started = false, dead = false;
  const alive = () => { try { return current() === true; } catch { return false; } };
  function fail() {
    if (dead) return;
    dead = true;
    try { stream.abort(new Error('closed')); } catch {}
    const h = port.onmessageerror;
    if (typeof h === 'function') {
      const ev = typeof MessageEvent === 'function' ? new MessageEvent('messageerror') : { type: 'messageerror' };
      try { h(ev); } catch {}
    }
  }
  function deliver(bytes) {
    let data;
    try { data = JSON.parse(dec.decode(bytes)); } catch { return fail(); }
    if (typeof data !== 'object' || data === null || Array.isArray(data)) return fail();
    if (dead) return;
    if (!alive()) return fail();
    const h = port.onmessage;
    if (typeof h !== 'function') return fail();
    let r;
    try { r = h({ data }); } catch { return fail(); }
    if (r && typeof r.catch === 'function') r.catch(() => fail());
  }
  function feed(bytes) {
    let off = 0;
    while (!dead && off < bytes.length) {
      const need = len < 2 ? 2 - len : ((buf[0] << 8) | buf[1]) + 2 - len;
      const take = Math.min(need, bytes.length - off);
      buf.set(bytes.subarray(off, off + take), len);
      len += take;
      off += take;
      if (len < 2) continue;
      const size = (buf[0] << 8) | buf[1];
      if (size < 1 || size > MAX) return fail();
      if (len === size + 2) {
        const body = buf.subarray(2, len);
        len = 0;
        deliver(body);
      }
    }
  }
  async function run() {
    try {
      for await (const chunk of stream) {
        if (dead) return;
        if (!alive()) return fail();
        feed(chunk instanceof Uint8Array ? chunk : chunk.subarray());
      }
      fail();
    } catch { fail(); }
  }
  const port = {
    onmessage: null,
    onmessageerror: null,
    start() {
      if (started || dead) return;
      if (!alive()) return fail();
      started = true;
      run();
    },
    postMessage(value) {
      if (dead || !alive()) { fail(); throw new Error('port unavailable'); }
      let frame;
      try {
        if (typeof value !== 'object' || value === null || Array.isArray(value)) throw 0;
        const body = enc.encode(JSON.stringify(value));
        if (body.length < 1 || body.length > MAX || body[0] !== 123) throw 0;
        frame = new Uint8Array(body.length + 2);
        frame[0] = body.length >>> 8;
        frame[1] = body.length & 255;
        frame.set(body, 2);
      } catch { fail(); throw new Error('port unavailable'); }
      let sent = false;
      try { sent = stream.send(frame) === true; } catch {}
      if (!sent) { fail(); throw new Error('port unavailable'); }
    },
    close() {
      if (dead) return;
      dead = true;
      try { stream.abort(new Error('closed')); } catch {}
    }
  };
  try { stream.addEventListener('close', () => fail()); } catch { fail(); }
  return port;
}
