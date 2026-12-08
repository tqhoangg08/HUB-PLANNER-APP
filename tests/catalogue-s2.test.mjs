import assert from 'node:assert/strict';
import test from 'node:test';
import worker from '../cloudflare/worker/src/index.ts';

const userId = 'b42a6f01-a58e-4046-b90c-73ffa2aeee26';
const paths = ['/courses', '/api/courses'].map(path => path + '?semester=HK1_2026_2027');
const cookie = '__Secure-hubplanner_auth.session_token=fixture-only';
const context = { waitUntil() {} };

test('both catalogue aliases authenticate and rate limit before cache or Public D1', async t => {
  const calls = [];
  const cache = Object.getOwnPropertyDescriptor(globalThis, 'caches');
  Object.defineProperty(globalThis, 'caches', { configurable: true, value: {
    default: { async match(key) {
      calls.push('cache');
      assert.match(new URL(key.url).pathname, /^\/__hub_cache\/authenticated-catalogue-v1\/(?:api\/)?courses$/);
      assert.equal(key.headers.get('Cookie'), null);
      return Response.json({ data: [], total: 0 });
    } },
  } });
  t.after(() => cache ? Object.defineProperty(globalThis, 'caches', cache) : delete globalThis.caches);
  const cases = [
    { status: 401, calls: [], guest: true },
    { status: 401, calls: ['auth'], authStatus: 401 },
    { status: 403, calls: ['auth'], authStatus: 403 },
    { status: 503, calls: ['auth'], authStatus: 503 },
    { status: 503, calls: ['auth'], missingLimiter: true },
    { status: 503, calls: ['auth', 'limit'], limiterOutage: true },
    { status: 429, calls: ['auth', 'limit'], limited: true },
    { status: 200, calls: ['auth', 'limit', 'cache'] },
  ];
  for (const path of paths) {
    for (const scenario of cases) {
      calls.length = 0;
      const env = {
        AUTH_SERVICE: { async fetch(request) {
          calls.push('auth');
          assert.equal(request.url, 'https://auth-service.internal/internal/auth/catalogue-session');
          assert.equal(request.headers.get('Cookie'), cookie);
          if (scenario.authStatus) return new Response(null, { status: scenario.authStatus });
          return Response.json({ userId, email: 'fixture@st.buh.edu.vn', role: 'user' });
        } },
        CATALOGUE_ACCOUNT_RATE_LIMIT: scenario.missingLimiter ? undefined : { async limit({ key }) {
          calls.push('limit');
          assert.equal(key, userId);
          if (scenario.limiterOutage) throw Error('Mock limiter outage');
          return { success: !scenario.limited };
        } },
        DB: { prepare() { calls.push('D1'); return assert.fail('Unexpected Public D1'); } },
      };
      const response = await worker.fetch(new Request('https://example.test' + path, {
        headers: scenario.guest ? { Accept: 'application/json' } : { Cookie: cookie, Accept: 'application/json' },
      }), env, context);
      assert.equal(response.status, scenario.status);
      assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
      assert.equal(response.headers.get('CDN-Cache-Control'), 'no-store');
      assert.deepEqual(calls, scenario.calls);
    }
  }
});
