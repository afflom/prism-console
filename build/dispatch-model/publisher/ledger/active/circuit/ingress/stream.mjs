import { encodeRequest, decodeRequest, encodeResponse, decodeResponse } from './http.mjs';
import model from './model.json' with { type: 'json' };

const CHUNK_SIZE = 16384;
const MAX_REQ_WIRE = 2 * model.maxRequestBytes + 32768;
const MAX_RES_WIRE = 2 * model.maxResponseBytes + 32768;
const encoder = new TextEncoder();

function assertCurrent(current, signal) {
  if (signal?.aborted) throw signal.reason instanceof Error ? signal.reason : new Error('Aborted');
  if (typeof current !== 'function' || current() !== true) throw new Error('Not current');
}

async function readFrame(stream, maxBytes, signal, current) {
  assertCurrent(current, signal);
  const chunks = [];
  let total = 0;
  for await (const chunk of stream) {
    assertCurrent(current, signal);
    const bytes = chunk instanceof Uint8Array ? chunk : chunk.subarray();
    total += bytes.byteLength;
    if (total > maxBytes) throw new Error('Frame too large');
    chunks.push(bytes);
  }
  assertCurrent(current, signal);
  const buf = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    buf.set(c, offset);
    offset += c.byteLength;
  }
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buf));
}

async function writeFrame(stream, frame, maxBytes, signal, current) {
  assertCurrent(current, signal);
  const bytes = encoder.encode(JSON.stringify(frame));
  if (bytes.byteLength > maxBytes) throw new Error('Frame too large');
  for (let i = 0; i < bytes.byteLength; i += CHUNK_SIZE) {
    assertCurrent(current, signal);
    const slice = bytes.subarray(i, Math.min(i + CHUNK_SIZE, bytes.byteLength));
    if (stream.send(slice) === false) {
      await stream.onDrain({ signal });
      assertCurrent(current, signal);
    }
  }
  assertCurrent(current, signal);
  await stream.close({ signal });
  assertCurrent(current, signal);
}

async function withDeadline(stream, reqSignal, current, fn) {
  if (!stream || stream.protocol !== model.protocol) {
    try { stream?.abort(new Error('Invalid protocol')); } catch {}
    throw new Error('Invalid protocol');
  }
  const ac = new AbortController();
  const onAbort = () => {
    try { stream.abort(ac.signal.reason instanceof Error ? ac.signal.reason : new Error('Aborted')); } catch {}
  };
  ac.signal.addEventListener('abort', onAbort, { once: true });
  const onReqAbort = () => ac.abort(new Error('Request aborted'));
  if (reqSignal) {
    if (reqSignal.aborted) onReqAbort();
    else reqSignal.addEventListener('abort', onReqAbort, { once: true });
  }
  const timer = setTimeout(() => ac.abort(new Error('Deadline exceeded')), model.deadlineMs);
  try {
    assertCurrent(current, ac.signal);
    const aborted = new Promise((_,reject)=>ac.signal.addEventListener('abort',()=>reject(ac.signal.reason),{once:true}));
    return await Promise.race([fn(ac.signal),aborted]);
  } catch (err) {
    const e = err instanceof Error ? err : new Error('Stream error');
    if (!ac.signal.aborted) ac.abort(e);
    else try { stream.abort(e); } catch {}
    throw e;
  } finally {
    clearTimeout(timer);
    ac.signal.removeEventListener('abort', onAbort);
    if (reqSignal) reqSignal.removeEventListener('abort', onReqAbort);
  }
}

export async function exchange(stream, request, current) {
  return withDeadline(stream, request?.signal, current, async (signal) => {
    const reqFrame = await encodeRequest(request);
    assertCurrent(current, signal);
    await writeFrame(stream, reqFrame, MAX_REQ_WIRE, signal, current);
    const resFrame = await readFrame(stream, MAX_RES_WIRE, signal, current);
    const res = decodeResponse(resFrame);
    assertCurrent(current, signal);
    return res;
  });
}

let inflight = 0;
export async function serve(stream, device, current) {
  if (inflight >= model.maxInflight) {
    const err = new Error('Issuer busy');
    stream.abort(err);
    throw err;
  }
  inflight++;
  try {
    return await receive(stream, device, current);
  } finally {
    inflight--;
  }
}

async function receive(stream, device, current) {
  return withDeadline(stream, null, current, async (signal) => {
    if (!device || typeof device.fetch !== 'function') throw new Error('Invalid device');
    const reqFrame = await readFrame(stream, MAX_REQ_WIRE, signal, current);
    const req = decodeRequest(reqFrame);
    assertCurrent(current, signal);
    const res = await device.fetch(new Request(req, { signal }));
    assertCurrent(current, signal);
    const resFrame = await encodeResponse(res);
    assertCurrent(current, signal);
    await writeFrame(stream, resFrame, MAX_RES_WIRE, signal, current);
  });
}
