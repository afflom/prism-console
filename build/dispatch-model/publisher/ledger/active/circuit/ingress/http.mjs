import model from './model.json' with { type: 'json' };

const ORIGIN_URL = new URL(model.origin);
if (
  ORIGIN_URL.protocol !== 'https:' ||
  ORIGIN_URL.pathname !== '/' ||
  ORIGIN_URL.search !== '' ||
  ORIGIN_URL.hash !== '' ||
  ORIGIN_URL.username !== '' ||
  ORIGIN_URL.password !== ''
) {
  throw new Error('Invalid model configuration');
}

const EXPECTED_ORIGIN = ORIGIN_URL.origin;
const EXPECTED_HOST = ORIGIN_URL.host.toLowerCase();

const ROUTES = new Map();
for (const route of model.routes) {
  if (
    !route ||
    typeof route.path !== 'string' ||
    typeof route.method !== 'string' ||
    typeof route.media !== 'string' ||
    typeof route.bearer !== 'boolean'
  ) {
    throw new Error('Invalid model configuration');
  }
  ROUTES.set(route.path, Object.freeze({ ...route }));
}

const REQUEST_HEADERS = new Set(model.requestHeaders.map((h) => h.toLowerCase()));
const RESPONSE_HEADERS = new Set(model.responseHeaders.map((h) => h.toLowerCase()));
const MAX_REQUEST_BYTES = model.maxRequestBytes;
const MAX_RESPONSE_BYTES = model.maxResponseBytes;

const EMPTY_STATUSES = new Set([204, 205]);
const REQUEST_FRAME_KEYS = ['path', 'headers', 'body'];
const RESPONSE_FRAME_KEYS = ['status', 'headers', 'body'];

const textEncoder = new TextEncoder();

function fail(message) {
  throw new Error(message);
}

function isPlainObject(value) {
  if (value === null || typeof value !== 'object') {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function assertExactKeys(obj, expectedKeys, errorMessage) {
  if (!isPlainObject(obj)) {
    fail(errorMessage);
  }
  const keys = Object.keys(obj);
  if (keys.length !== expectedKeys.length) {
    fail(errorMessage);
  }
  for (const key of expectedKeys) {
    if (!Object.hasOwn(obj, key)) {
      fail(errorMessage);
    }
  }
}

function isValidHeaderValue(value) {
  return typeof value === 'string' && !/[\r\n\0]/.test(value);
}

function parseMediaEssence(contentType) {
  if (typeof contentType !== 'string') {
    return '';
  }
  const semi = contentType.indexOf(';');
  const essence = (semi === -1 ? contentType : contentType.slice(0, semi)).trim().toLowerCase();
  return essence;
}

function isValidBearer(value) {
  if (typeof value !== 'string') {
    return false;
  }
  const match = /^Bearer\s+(\S+)$/.exec(value.trim());
  return match !== null && match[1].length > 0;
}

function isAllowedStatus(status) {
  return (
    Number.isInteger(status) &&
    ((status >= 200 && status <= 299) || (status >= 400 && status <= 599))
  );
}

function assertUtf8ByteLimit(text, maxBytes, errorMessage) {
  if (typeof text !== 'string') {
    fail(errorMessage);
  }
  if (textEncoder.encode(text).byteLength > maxBytes) {
    fail(errorMessage);
  }
}

async function readBoundedUtf8(stream, maxBytes, errorMessage) {
  if (stream === null || stream === undefined) {
    return '';
  }
  const reader = stream.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let totalBytes = 0;
  let result = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      if (!(value instanceof Uint8Array)) {
        fail(errorMessage);
      }
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        fail(errorMessage);
      }
      result += decoder.decode(value, { stream: true });
    }
    result += decoder.decode();
    return result;
  } catch {
    fail(errorMessage);
  } finally {
    reader.releaseLock();
  }
}

function validateRouteHeaders(route, headers, errorMessage) {
  if (Object.hasOwn(headers, 'origin') && headers.origin !== EXPECTED_ORIGIN) {
    fail(errorMessage);
  }

  const contentType = headers['content-type'];
  if (parseMediaEssence(contentType) !== route.media) {
    fail(errorMessage);
  }

  const hasAuth = Object.hasOwn(headers, 'authorization');
  if (route.bearer) {
    if (!hasAuth || !isValidBearer(headers.authorization)) {
      fail(errorMessage);
    }
  } else if (hasAuth) {
    fail(errorMessage);
  }
}

function validateInboundHeaders(rawHeaders, allowlist, errorMessage) {
  if (!isPlainObject(rawHeaders)) {
    fail(errorMessage);
  }
  const clean = {};
  for (const key of Object.keys(rawHeaders)) {
    if (key !== key.toLowerCase() || !allowlist.has(key)) {
      fail(errorMessage);
    }
    const value = rawHeaders[key];
    if (!isValidHeaderValue(value)) {
      fail(errorMessage);
    }
    clean[key] = value;
  }
  return clean;
}

export async function encodeRequest(request) {
  if (!(request instanceof Request)) {
    fail('Invalid request');
  }

  if (request.url.includes('?') || request.url.includes('#')) {
    fail('Invalid request');
  }

  let url;
  try {
    url = new URL(request.url);
  } catch {
    fail('Invalid request');
  }

  if (
    url.protocol !== 'https:' ||
    url.origin !== EXPECTED_ORIGIN ||
    url.search !== '' ||
    url.hash !== '' ||
    url.username !== '' ||
    url.password !== ''
  ) {
    fail('Invalid request');
  }

  const route = ROUTES.get(url.pathname);
  if (!route || request.method !== route.method) {
    fail('Invalid request');
  }

  const headers = {};
  for (const [rawKey, value] of request.headers.entries()) {
    const key = rawKey.toLowerCase();
    if (!isValidHeaderValue(value)) {
      fail('Invalid request');
    }
    if (key === 'host') {
      if (value.trim().toLowerCase() !== EXPECTED_HOST) {
        fail('Invalid request');
      }
      continue;
    }
    if (key === 'origin' && value !== EXPECTED_ORIGIN) {
      fail('Invalid request');
    }
    if (REQUEST_HEADERS.has(key)) {
      headers[key] = value;
    }
  }

  validateRouteHeaders(route, headers, 'Invalid request');

  const body = await readBoundedUtf8(request.body, MAX_REQUEST_BYTES, 'Invalid request');

  return {
    path: route.path,
    headers,
    body,
  };
}

export function decodeRequest(frame) {
  assertExactKeys(frame, REQUEST_FRAME_KEYS, 'Invalid request frame');

  if (typeof frame.path !== 'string' || frame.path.includes('?') || frame.path.includes('#')) {
    fail('Invalid request frame');
  }

  const route = ROUTES.get(frame.path);
  if (!route) {
    fail('Invalid request frame');
  }

  const headers = validateInboundHeaders(frame.headers, REQUEST_HEADERS, 'Invalid request frame');
  validateRouteHeaders(route, headers, 'Invalid request frame');

  assertUtf8ByteLimit(frame.body, MAX_REQUEST_BYTES, 'Invalid request frame');

  return new Request(`${EXPECTED_ORIGIN}${route.path}`, {
    method: route.method,
    headers,
    body: frame.body,
  });
}

export async function encodeResponse(response) {
  if (!(response instanceof Response)) {
    fail('Invalid response');
  }

  const status = response.status;
  if (!isAllowedStatus(status)) {
    fail('Invalid response');
  }

  const headers = {};
  for (const [rawKey, value] of response.headers.entries()) {
    const key = rawKey.toLowerCase();
    if (!isValidHeaderValue(value)) {
      fail('Invalid response');
    }
    if (RESPONSE_HEADERS.has(key)) {
      headers[key] = value;
    }
  }

  headers['cache-control'] = 'no-store';

  const isEmpty = EMPTY_STATUSES.has(status);
  if (isEmpty) {
    if (Object.hasOwn(headers, 'content-type') && parseMediaEssence(headers['content-type']) !== 'application/json') {
      fail('Invalid response');
    }
    const text = await readBoundedUtf8(response.body, MAX_RESPONSE_BYTES, 'Invalid response');
    if (text.length !== 0) {
      fail('Invalid response');
    }
    return {
      status,
      headers,
      body: null,
    };
  }

  if (parseMediaEssence(headers['content-type']) !== 'application/json') {
    fail('Invalid response');
  }

  const body = await readBoundedUtf8(response.body, MAX_RESPONSE_BYTES, 'Invalid response');

  return {
    status,
    headers,
    body,
  };
}

export function decodeResponse(frame) {
  assertExactKeys(frame, RESPONSE_FRAME_KEYS, 'Invalid response frame');

  const status = frame.status;
  if (!isAllowedStatus(status)) {
    fail('Invalid response frame');
  }

  const headers = validateInboundHeaders(frame.headers, RESPONSE_HEADERS, 'Invalid response frame');

  if (headers['cache-control'] !== 'no-store') {
    fail('Invalid response frame');
  }

  const isEmpty = EMPTY_STATUSES.has(status);
  if (isEmpty) {
    if (frame.body !== null) {
      fail('Invalid response frame');
    }
    if (Object.hasOwn(headers, 'content-type') && parseMediaEssence(headers['content-type']) !== 'application/json') {
      fail('Invalid response frame');
    }
    return new Response(null, { status, headers });
  }

  if (parseMediaEssence(headers['content-type']) !== 'application/json') {
    fail('Invalid response frame');
  }

  assertUtf8ByteLimit(frame.body, MAX_RESPONSE_BYTES, 'Invalid response frame');

  return new Response(frame.body, { status, headers });
}
