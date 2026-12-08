// Checks the rollout dependency through Cloudflare metadata only.
import { isDeepStrictEqual } from 'node:util';

export const CATALOGUE_LIMITER = Object.freeze({
  name: 'CATALOGUE_ACCOUNT_RATE_LIMIT',
  namespace_id: '45871913',
  simple: Object.freeze({ limit: 96, period: 60 }),
});

const authWorker = 'workers/scripts/hub-planner-auth-production';
const authDb = '4f42d86e-f924-4ecc-b3af-fc947b48810b';
const candidateSha = /^[a-f0-9]{40}$/;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;

export function validateCatalogueLimiter(config, live, phase) {
  const catalogue = config.ratelimits?.filter(binding => binding.name === CATALOGUE_LIMITER.name);
  if (catalogue?.length !== 1 || !isDeepStrictEqual(catalogue[0], CATALOGUE_LIMITER) ||
      config.ratelimits.some(binding => binding.name !== CATALOGUE_LIMITER.name &&
        binding.namespace_id === CATALOGUE_LIMITER.namespace_id)) {
    throw Error('CATALOGUE_LIMITER_CONFIG_DRIFT');
  }
  if (phase === 'predeploy' && live.some(binding => binding.name === CATALOGUE_LIMITER.name ||
      (binding.type === 'ratelimit' && [binding.namespace_id, binding.namespace].includes(CATALOGUE_LIMITER.namespace_id)))) {
    throw Error('PREDEPLOY_CATALOGUE_LIMITER_ALREADY_PRESENT');
  }
  return config.ratelimits.filter(binding => phase !== 'predeploy' || binding.name !== CATALOGUE_LIMITER.name);
}

export async function verifyServingCatalogueAuth(cf, sha) {
  if (!candidateSha.test(sha ?? '') || /^0+$/.test(sha)) throw Error('EXACT_CATALOGUE_AUTH_SHA_REQUIRED');

  const subdomain = await cf(authWorker + '/subdomain');
  if (subdomain.enabled !== false || subdomain.previews_enabled !== false) throw Error('AUTH_LIVE_HOSTNAMES_NOT_DISABLED');

  const { deployments } = await cf(authWorker + '/deployments');
  if (!Array.isArray(deployments) || deployments.length === 0 ||
      deployments.some(deployment => !Number.isFinite(Date.parse(deployment.created_on)))) {
    throw Error('CATALOGUE_AUTH_TRAFFIC_UNVERIFIED');
  }
  const [current, previous] = [...deployments].sort((a, b) => Date.parse(b.created_on) - Date.parse(a.created_on));
  const traffic = current.versions;
  if ((previous && Date.parse(current.created_on) === Date.parse(previous.created_on)) ||
      traffic?.length !== 1 || traffic[0]?.percentage !== 100 || !uuid.test(traffic[0]?.version_id ?? '')) {
    throw Error('SINGLE_CATALOGUE_AUTH_VERSION_REQUIRED');
  }

  const versionId = traffic[0].version_id;
  const serving = await cf(authWorker + '/versions/' + versionId);
  if (serving.id !== versionId || serving.annotations?.['workers/tag'] !== 's2-' + sha) {
    throw Error('CATALOGUE_AUTH_EXACT_SHA_NOT_SERVING');
  }
  const bindings = serving.resources?.bindings;
  if (!Array.isArray(bindings) || bindings.filter(binding => binding?.name === 'AUTH_DB').length !== 1 ||
      !bindings.some(binding => binding?.name === 'AUTH_DB' && binding.type === 'd1' && binding.id === authDb)) {
    throw Error('CATALOGUE_AUTH_D1_BINDING_DRIFT');
  }
  return versionId;
}
