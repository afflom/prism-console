import { createResolver, readApprovedHead } from './resolver.mjs';
import { createPublisher } from './installation/translator/index.mjs';

const HEAD_ORIGIN = 'https://prism.uor.foundation';
const HEAD_PATH = '/.well-known/prism/issuer-head';

const json = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

export function openPublisher({ assignment, bindings, registerCaller }) {
  const installed = structuredClone(assignment);
  const resolve = createResolver(installed);
  const publisher = createPublisher({ resolve, bindings, registerCaller });

  async function fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === HEAD_PATH) {
      if (
        request.method !== 'GET' ||
        url.origin !== HEAD_ORIGIN ||
        url.href !== HEAD_ORIGIN + HEAD_PATH ||
        (request.headers.has('host') && request.headers.get('host') !== url.host)
      ) {
        return json(400, { error: 'bad request' });
      }
      let head;
      try {
        head = await readApprovedHead(installed.decision.revision);
      } catch {
        head = null;
      }
      if (!head || head.revision !== installed.decision.revision) {
        return json(404, { error: 'not found' });
      }
      const { type, publisher: pub, release, revision, status, commitment } = head;
      return json(200, { type, publisher: pub, release, revision, status, commitment });
    }
    return publisher.fetch(request);
  }

  return Object.freeze({ fetch });
}
