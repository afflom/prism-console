import model from './model.json' with { type: 'json' };
import {
  startCaller,
  exchange,
  generateKeyPair,
  peerIdFromPrivateKey,
} from './entry.mjs';
import { commissionIssuer } from './commissioning.mjs';

const EXPECTED_ORIGIN = new URL(model.origin);

function jsonError(status, error) {
  return new Response(JSON.stringify({ ok: false, error }), {
    status,
    headers: {
      'content-type': 'application/json',
      'cache-control': 'no-store',
    },
  });
}

function raceAbort(promise, signal) {
  if (signal.aborted) return Promise.reject(signal.reason ?? new Error('Aborted'));
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(signal.reason ?? new Error('Aborted'));
    signal.addEventListener('abort', onAbort, { once: true });
    Promise.resolve(promise).then(
      (v) => {
        signal.removeEventListener('abort', onAbort);
        resolve(v);
      },
      (e) => {
        signal.removeEventListener('abort', onAbort);
        reject(e);
      },
    );
  });
}

function matchIssuerRoute(request, url) {
  const method = request.method.toUpperCase();
  for (const route of model.routes) {
    if (route.path === url.pathname && route.method === method) {
      if (route.bearer) {
        const auth = request.headers.get('authorization');
        if (!auth || !auth.trim()) return null;
      }
      return route;
    }
  }
  return null;
}

export function createIngress({ resolve, fallback, registerCaller }) {
  if (typeof resolve !== 'function' || typeof fallback !== 'function') {
    throw new TypeError('resolve and fallback must be functions');
  }

  let inflight = 0;

  async function fetch(request) {
    let url;
    try {
      url = new URL(request.url);
    } catch {
      return jsonError(400, 'Invalid request URL');
    }

    if (
      url.protocol !== EXPECTED_ORIGIN.protocol ||
      url.origin !== EXPECTED_ORIGIN.origin ||
      url.host !== EXPECTED_ORIGIN.host ||
      url.username ||
      url.password ||
      url.hash
    ) {
      return jsonError(400, 'Invalid origin, host, or fragment');
    }

    const hostHeader = request.headers.get('host');
    if (hostHeader && hostHeader !== EXPECTED_ORIGIN.host) {
      return jsonError(400, 'Invalid host');
    }

    const route = matchIssuerRoute(request, url);
    if (!route) {
      return fallback(request);
    }

    if (request.headers.has('origin') && request.headers.get('origin') !== EXPECTED_ORIGIN.origin) {
      return jsonError(403, 'Invalid origin');
    }
    if (request.signal.aborted) return jsonError(503, 'Service unavailable');
    if (inflight >= model.maxInflight) {
      return jsonError(503, 'Service unavailable');
    }

    inflight += 1;
    const controller = new AbortController();
    const { signal } = controller;
    const onReqAbort = () => controller.abort(request.signal.reason);

    if (request.signal) {
      if (request.signal.aborted) {
        controller.abort(request.signal.reason);
      } else {
        request.signal.addEventListener('abort', onReqAbort, { once: true });
      }
    }

    const timer = setTimeout(() => controller.abort(new Error('Deadline exceeded')), model.deadlineMs);
    let circuit, releaseCaller;
    let closed = false;

    const latchClosed = () => {
      closed = true;
      return false;
    };

    try {
      const resolved = await raceAbort(Promise.resolve().then(() => resolve(signal)), signal);
      const { approval, isApproved } = await raceAbort(commissionIssuer(resolved), signal);

      const checkAuthority = () => {
        if (closed || signal.aborted) return latchClosed();
        try {
          if (isApproved() !== true) return latchClosed();
          return true;
        } catch {
          return latchClosed();
        }
      };

      if (!checkAuthority()) throw new Error('Authority closed');

      const privateKey = await raceAbort(generateKeyPair('Ed25519'), signal);
      if (!checkAuthority()) throw new Error('Authority closed');

      if (registerCaller !== undefined) {
        releaseCaller = registerCaller({
          peer: peerIdFromPrivateKey(privateKey).toString(),
          issuer: approval.issuer, relay: approval.relay, current: checkAuthority, signal,
        });
        if (typeof releaseCaller !== 'function' || !checkAuthority()) throw new Error('Admission closed');
      }
      circuit = await raceAbort(
        startCaller({
          privateKey,
          relay: approval.relay,
          other: approval.issuer,
          authorize: (l, r, role) => role === 'client' && r === approval.issuer && checkAuthority(),
          signal,
        }),
        signal,
      );

      if (!checkAuthority()) throw new Error('Authority closed');
      const stream = await raceAbort(circuit.dial(), signal);

      if (!checkAuthority()) throw new Error('Authority closed');
      const response = await raceAbort(exchange(stream, request, checkAuthority), signal);

      if (!checkAuthority()) throw new Error('Authority closed');
      if (!response || (response.status >= 300 && response.status < 400)) {
        throw new Error('Invalid response');
      }

      return response;
    } catch {
      return jsonError(503, 'Service unavailable');
    } finally {
      clearTimeout(timer);
      if (request.signal) {
        request.signal.removeEventListener('abort', onReqAbort);
      }
      closed = true;
      try { releaseCaller?.(); } catch {}
      inflight -= 1;
      if (circuit) {
        try {
          await circuit.stop();
        } catch {}
      }
    }
  }

  return Object.freeze({ fetch });
}
