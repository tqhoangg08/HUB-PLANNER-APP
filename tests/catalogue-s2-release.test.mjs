import assert from 'node:assert/strict';
import test from 'node:test';
import { CATALOGUE_LIMITER, validateCatalogueLimiter, verifyServingCatalogueAuth } from '../scripts/catalogue-s2-release.mjs';

const authVersion = '33333333-3333-4333-8333-333333333333';
const sha = 'a'.repeat(40);
const liveLimit = { type: 'ratelimit', ...CATALOGUE_LIMITER };
const config = { ratelimits: [CATALOGUE_LIMITER] };

test('only the pinned catalogue binding is excluded from the previous serving config', () => {
  assert.deepEqual(validateCatalogueLimiter(config, [], 'predeploy'), []);
  assert.deepEqual(validateCatalogueLimiter(config, [liveLimit], 'postdeploy'), [CATALOGUE_LIMITER]);
  for (const unexpected of [liveLimit, { name: liveLimit.name, type: 'secret_text' },
    { ...liveLimit, name: 'different', namespace: liveLimit.namespace_id, namespace_id: undefined }]) {
    assert.throws(() => validateCatalogueLimiter(config, [unexpected], 'predeploy'),
      /PREDEPLOY_CATALOGUE_LIMITER_ALREADY_PRESENT/);
  }
  for (const ratelimits of [[], [CATALOGUE_LIMITER, CATALOGUE_LIMITER],
    [CATALOGUE_LIMITER, { ...CATALOGUE_LIMITER, name: 'other' }],
    [{ ...CATALOGUE_LIMITER, namespace_id: '45871913' }],
    [{ ...CATALOGUE_LIMITER, simple: { limit: 97, period: 60 } }]]) {
    assert.throws(() => validateCatalogueLimiter({ ratelimits }, [], 'postdeploy'), /CATALOGUE_LIMITER_CONFIG_DRIFT/);
  }
});

function mockAuth(overrides = {}) {
  const calls = [];
  const traffic = [{ version_id: authVersion, percentage: 100 }];
  const current = { created_on: '2026-12-07T09:00:01Z', versions: traffic };
  const bindings = [{ name: 'AUTH_DB', type: 'd1', id: '4f42d86e-f924-4ecc-b3af-fc947b48810b' }];
  const cf = async path => {
    calls.push(path);
    if (path.endsWith('/subdomain')) return overrides.subdomain ?? { enabled: false, previews_enabled: false };
    if (path.endsWith('/deployments')) return { deployments: overrides.deployments ?? [current] };
    assert.equal(path, 'workers/scripts/hub-planner-auth-production/versions/' + authVersion);
    return { id: authVersion, annotations: { 'workers/tag': 's2-' + sha }, resources: { bindings }, ...overrides.version };
  };
  return { cf, calls, current };
}

test('Auth rollout dependency reads the exact tagged version currently serving 100%', async () => {
  const { cf, calls } = mockAuth();
  assert.equal(await verifyServingCatalogueAuth(cf, sha), authVersion);
  assert.deepEqual(calls, ['/subdomain', '/deployments', '/versions/' + authVersion]
    .map(suffix => 'workers/scripts/hub-planner-auth-production' + suffix));
});

test('Auth dependency rejects missing evidence, hostname, split traffic, wrong tag and wrong binding', async () => {
  const { current } = mockAuth();
  const cases = [
    [{ subdomain: { enabled: false, previews_enabled: true } }, /AUTH_LIVE_HOSTNAMES_NOT_DISABLED/],
    [{ deployments: [] }, /CATALOGUE_AUTH_TRAFFIC_UNVERIFIED/],
    [{ deployments: [current, current] }, /SINGLE_CATALOGUE_AUTH_VERSION_REQUIRED/],
    [{ deployments: [{ ...current, versions: [{ version_id: authVersion, percentage: 50 }] }] }, /SINGLE_CATALOGUE_AUTH_VERSION_REQUIRED/],
    [{ version: { annotations: { 'workers/tag': 's2-' + 'b'.repeat(40) } } }, /CATALOGUE_AUTH_EXACT_SHA_NOT_SERVING/],
    [{ version: { annotations: null } }, /CATALOGUE_AUTH_EXACT_SHA_NOT_SERVING/],
    [{ version: { resources: { bindings: [{ name: 'AUTH_DB', type: 'd1', id: authVersion }] } } }, /CATALOGUE_AUTH_D1_BINDING_DRIFT/],
  ];
  for (const [overrides, error] of cases) await assert.rejects(verifyServingCatalogueAuth(mockAuth(overrides).cf, sha), error);
  const { cf, calls } = mockAuth();
  await assert.rejects(verifyServingCatalogueAuth(cf, ''), /EXACT_CATALOGUE_AUTH_SHA_REQUIRED/);
  assert.deepEqual(calls, []);
});
