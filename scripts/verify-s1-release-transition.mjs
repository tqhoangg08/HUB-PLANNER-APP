// Exact S1 repository and serving-baseline transitions. Historical proof stays bound to its original Git blobs.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { appReleaseRepository, releaseOwner } from './release-repository.mjs';
import { base as v4Root, historicalV472, verifyQualification, hash, wire, workflow } from './verify-v4-validation.mjs';

export const transitionBase = 'a7cb28d17374cd7153ab0cf4431f6298b9b3eb6d';
export const transitionTree = '3a027f369a43e40c1bedf59bdab5712f0292b7ee';
export const servingBaselineBase = '165f1ea85efbd2d581c6f15d865243bc34f503ca';
const servingBaselineTree = '54a24f4858a5774684d8f0130e99264c94afaf26';
const legacyProofTest = 'tests/public-release-v2-rollout.test.mjs';
const scope = new Map([
  [workflow, 'M'],
  ['.github/workflows/deploy-cloudflare-production.yml', 'M'],
  ['.github/workflows/prepare-v478-assets-artifact.yml', 'M'],
  ['docs/catalogue-s1-repository-transition.md', 'A'],
  ['scripts/check-public-release-approval.mjs', 'M'],
  ['scripts/release-repository.mjs', 'A'],
  ['scripts/verify-and-package-v478-artifact.py', 'M'],
  ['scripts/verify-s1-release-transition.mjs', 'A'],
  ['tests/fixtures/hk2-release-freeze.mjs', 'M'],
  [legacyProofTest, 'M'],
  ['tests/public-release-metadata-probe.test.mjs', 'M'],
  ['tests/release-assistant.test.mjs', 'M'],
  ['tests/s1-release-repository.test.mjs', 'A'],
  ['tests/v478-artifact-packaging.test.py', 'M'],
]);
const servingBaselineScope = new Map([
  ['docs/public-release-baseline-906622a0.json', 'A'],
  ['scripts/check-public-release-state.mjs', 'M'],
  ['scripts/verify-s1-release-transition.mjs', 'M'],
  ['tests/fixtures/hk2-release-freeze.mjs', 'M'],
  [legacyProofTest, 'M'],
  ['tests/s1-release-repository.test.mjs', 'M'],
]);
const catalogueS2Base = '1cc2cccd70d39906cbe1385bcd7a4f94dda2a1fe';
const catalogueS2Tree = 'def189da6e4620fce0f8d058922b9014b2b14855';
const catalogueS2Scope = new Map([
  ['cloudflare/auth-production-worker/src/auth-production.ts', 'M'],
  ['cloudflare/worker-configuration.d.ts', 'M'],
  ['cloudflare/worker/src/better-auth-identity.ts', 'M'],
  ['cloudflare/worker/src/index.ts', 'M'],
  ['cloudflare/wrangler.jsonc', 'M'],
  ['docs/catalogue-s2-release.md', 'A'],
  ['docs/catalogue-s2-transition.json', 'A'],
  ['package.json', 'M'],
  ['scripts/catalogue-s2-release.mjs', 'A'],
  ['scripts/release-assistant.mjs', 'M'],
  ['scripts/check-public-release-state.mjs', 'M'],
  ['scripts/verify-s1-release-transition.mjs', 'M'],
  ['tests/catalogue-s2-release.test.mjs', 'A'],
  ['tests/catalogue-s2.test.mjs', 'A'],
  ['tests/fixtures/hk2-release-freeze.mjs', 'M'],
  [legacyProofTest, 'M'],
  ['tests/s1-release-repository.test.mjs', 'M'],
]);
const catalogueS2NamespaceBase = '2e5ca19d3c25db90f6a65c40499ebf3e9d904a05';
const catalogueS2NamespaceTree = 'e8b7278a3014a0a483840a02b0f9b9d890a312bf';
const catalogueS2NamespaceScope = new Map([
  ['cloudflare/wrangler.jsonc', 'M'],
  ['docs/catalogue-s2-namespace-transition.json', 'A'],
  ['docs/catalogue-s2-release.md', 'M'],
  ['scripts/catalogue-s2-release.mjs', 'M'],
  ['scripts/verify-s1-release-transition.mjs', 'M'],
  ['tests/catalogue-s2-release.test.mjs', 'M'],
  ['tests/fixtures/hk2-release-freeze.mjs', 'M'],
]);
const transitionSpecs = new Map([
  [catalogueS2NamespaceBase, { tree: catalogueS2NamespaceTree, scope: catalogueS2NamespaceScope,
    workflowBefore: '067db52f00006c0634901f87b52c2c9305451a75', workflowChange: false }],
  [catalogueS2Base, { tree: catalogueS2Tree, scope: catalogueS2Scope,
    workflowBefore: '067db52f00006c0634901f87b52c2c9305451a75', workflowChange: false }],
  [transitionBase, { tree: transitionTree, scope, workflowBefore: '74046525912a53bbd81ed59c234684bac470cdb4', workflowChange: true }],
  [servingBaselineBase, { tree: servingBaselineTree, scope: servingBaselineScope,
    workflowBefore: '067db52f00006c0634901f87b52c2c9305451a75', workflowChange: false }],
]);
const disposition = new Map([
  [workflow, 'active'],
  ...['backup-db.yml', 'deploy-cloudflare-production.yml', 'hub-notification-crawler.yml',
    'prepare-v478-assets-artifact.yml', 'public-release-metadata-probe.yml']
    .map(name => ['.github/workflows/' + name, 'disabled_manually']),
]);
const sha = /^[a-f0-9]{40}$/;
const zero = '0'.repeat(40);
const require = (condition, code) => { if (!condition) throw new Error(code); };
const equal = (a, b) => wire(a).equals(wire(b));
const git = (...args) => execFileSync('git', ['--no-replace-objects', ...args], { maxBuffer: 2 ** 23 });
const rev = (runGit, ...args) => runGit(...args).toString().trim();
const blob = (runGit, commit, path) => rev(runGit, 'rev-parse', commit + ':' + path);
const target = r => r?.id === appReleaseRepository.id && r.full_name === appReleaseRepository.name &&
  r.owner?.id === releaseOwner.id;
const validId = n => Number.isSafeInteger(n) && n > 0;

export function describeS1RepositoryTransition(head, runGit = git) {
  require(sha.test(head || ''), 'EXACT_S1_REPOSITORY_BASE_REQUIRED');
  const [commit, base, ...extra] = rev(runGit, 'rev-list', '--parents', '-1', head).split(' ');
  const spec = transitionSpecs.get(base);
  require(commit === head && extra.length === 0 && spec &&
    rev(runGit, 'rev-parse', base + '^{tree}') === spec.tree, 'EXACT_S1_REPOSITORY_BASE_REQUIRED');
  const tree = rev(runGit, 'rev-parse', head + '^{tree}');
  const raw = runGit('diff-tree', '--no-commit-id', '-r', '--raw', '-z', '--no-abbrev', '--no-renames', base, head, '--');
  const parts = raw.toString().split('\0');
  require(sha.test(tree) && parts.pop() === '' && parts.length === 2 * spec.scope.size, 'EXACT_S1_REPOSITORY_SCOPE_REQUIRED');
  const entries = {};
  for (let i = 0; i < parts.length; i += 2) {
    const [metadata, path] = parts.slice(i, i + 2);
    const match = /^:(000000|100644) 100644 ([a-f0-9]{40}) ([a-f0-9]{40}) ([AM])$/.exec(metadata);
    require(match && spec.scope.get(path) === match[4] && !Object.hasOwn(entries, path) &&
      (match[4] === 'A' ? match[1] === '000000' && match[2] === zero : match[1] === '100644' && match[2] !== zero) &&
      match[3] !== zero && match[3] !== match[2], 'EXACT_S1_REPOSITORY_ENTRY_REQUIRED');
    entries[path] = { before: match[2], after: match[3], status: match[4], beforeMode: match[1], afterMode: '100644' };
  }
  const workflowBlob = blob(runGit, head, workflow);
  require(spec.workflowChange
    ? workflowBlob === entries[workflow]?.after && entries[workflow]?.before === spec.workflowBefore
    : workflowBlob === spec.workflowBefore && blob(runGit, base, workflow) === spec.workflowBefore,
    'EXACT_S1_VALIDATION_WORKFLOW_REQUIRED');
  return { originRepositoryId: 1126820605, repositoryId: appReleaseRepository.id, ownerId: releaseOwner.id,
    base, v4Tree: transitionTree, historicalRoot: v4Root,
    manifestSha256: '5244f64767e552c3789088cc3a39809be749f22eb6a5afa751edbd4b78d8c335',
    head, tree, diffSha256: hash(raw), entries, workflow, workflowBlob };
}

export function verifyS1RepositoryQualification(policy, envelope, candidate, { runGit = git, now = Date.now() } = {}) {
  // The prior signed suite refers to the original golden assertion source. The current assertion
  // preserves those historical comparisons and is independently bound by the exact whole-PR digest.
  const priorTest = candidate.head + ':' + legacyProofTest;
  const historicalGit = (...args) => args[0] === 'rev-parse' && args[1] === priorTest
    ? runGit('rev-parse', transitionBase + ':' + legacyProofTest) : runGit(...args);
  require(blob(runGit, candidate.head, historicalV472.path) === historicalV472.blob,
    'V472_HISTORICAL_BLOB_REQUIRED');
  return verifyQualification(policy, envelope, candidate, { runGit: historicalGit, now });
}

export function verifyS1Checkout(env, event, runGit = git) {
  require(env.GITHUB_REPOSITORY === appReleaseRepository.name &&
    env.GITHUB_REPOSITORY_ID === String(appReleaseRepository.id) &&
    env.GITHUB_REPOSITORY_OWNER_ID === String(releaseOwner.id) && target(event.repository) &&
    env.GITHUB_RUN_ATTEMPT === '1' && /^\d+$/.test(env.GITHUB_RUN_ID || ''), 'S1_VALIDATION_REPOSITORY_REQUIRED');
  const checkout = rev(runGit, 'rev-parse', 'HEAD');
  const parents = rev(runGit, 'rev-list', '--parents', '-1', checkout).split(' ');
  require(sha.test(checkout) && parents[0] === checkout && parents.length === 3 && transitionSpecs.has(parents[1]) &&
    sha.test(env.GITHUB_SHA || '') && env.GITHUB_WORKFLOW_SHA === env.GITHUB_SHA &&
    env.GITHUB_WORKFLOW_REF === appReleaseRepository.name + '/' + workflow + '@' + env.GITHUB_REF,
    'S1_VALIDATION_CHECKOUT_REQUIRED');
  const head = parents[2];
  const candidate = describeS1RepositoryTransition(head, runGit);
  require(parents[1] === candidate.base && rev(runGit, 'rev-parse', checkout + '^{tree}') === candidate.tree &&
    blob(runGit, checkout, workflow) === candidate.workflowBlob, 'S1_VALIDATION_CHECKOUT_TREE_REQUIRED');
  const pr = event.pull_request;
  if (env.GITHUB_EVENT_NAME === 'pull_request') {
    require(validId(event.number) && env.GITHUB_REF === 'refs/pull/' + event.number + '/merge' &&
      target(pr?.base?.repo) && target(pr?.head?.repo) && pr.base.ref === 'main' &&
      pr.base.sha === candidate.base && pr.head.sha === head, 'SAME_REPOSITORY_S1_PR_REQUIRED');
    return { candidate, checkout, head, activation: { event: 'pull_request', pr: event.number, checkout: null } };
  }
  require(env.GITHUB_EVENT_NAME === 'workflow_dispatch' && checkout === env.GITHUB_SHA &&
    env.GITHUB_REF === 'refs/heads/main' && env.GITHUB_ACTOR_ID === String(releaseOwner.id) &&
    env.GITHUB_TRIGGERING_ACTOR === releaseOwner.login, 'S1_OWNER_MAIN_DISPATCH_REQUIRED');
  return { candidate, checkout, head: checkout, activation: { event: 'workflow_dispatch', pr: null, checkout } };
}

export async function probeS1Validation(env, context, issuedAt, fetchImpl = fetch) {
  const token = env.GH_TOKEN;
  require(typeof token === 'string' && token.trim() && !/[\r\n]/.test(token), 'VALIDATION_READ_TOKEN_REQUIRED');
  const get = async suffix => {
    const response = await fetchImpl('https://api.github.com/repos/' + appReleaseRepository.name + suffix, {
      method: 'GET', redirect: 'error', signal: AbortSignal.timeout(15000),
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' },
    });
    require(response.ok, 'S1_VALIDATION_METADATA_UNAVAILABLE');
    return response.json();
  };
  const [run, branch, catalog] = await Promise.all([
    get('/actions/runs/' + env.GITHUB_RUN_ID), get('/branches/main'), get('/actions/workflows?per_page=100'),
  ]);
  const expectedMain = context.activation.event === 'pull_request' ? context.candidate.base : context.checkout;
  require(branch.name === 'main' && branch.commit?.sha === expectedMain && branch.protected === true, 'S1_PROTECTED_EXACT_MAIN_REQUIRED');
  require(String(run.id) === env.GITHUB_RUN_ID && run.run_attempt === 1 && run.event === context.activation.event &&
    run.head_sha === context.head && run.path === workflow && target(run.repository) && target(run.head_repository) &&
    Date.parse(run.created_at) >= issuedAt, 'S1_VALIDATION_RUN_PROVENANCE_REQUIRED');
  require(catalog.total_count === disposition.size && Array.isArray(catalog.workflows) &&
    catalog.workflows.length === disposition.size && new Set(catalog.workflows.map(item => item.path)).size === disposition.size &&
    catalog.workflows.every(item => disposition.get(item.path) === item.state), 'S1_VALIDATION_ONLY_WORKFLOW_REQUIRED');
  if (run.event === 'workflow_dispatch') {
    require(run.actor?.id === releaseOwner.id && run.triggering_actor?.id === releaseOwner.id &&
      run.head_branch === 'main', 'S1_OWNER_RUN_REQUIRED');
    return;
  }
  const pr = await get('/pulls/' + context.activation.pr);
  require(pr.number === context.activation.pr && pr.state === 'open' && target(pr.base?.repo) && target(pr.head?.repo) &&
    pr.base.ref === 'main' && pr.base.sha === context.candidate.base && pr.head.sha === context.head &&
    pr.merge_commit_sha === context.checkout, 'S1_LIVE_TEST_MERGE_REQUIRED');
  if (env.GITHUB_WORKFLOW_SHA !== context.checkout) {
    const eventMerge = await get('/git/commits/' + env.GITHUB_WORKFLOW_SHA);
    require(eventMerge.sha === env.GITHUB_WORKFLOW_SHA && eventMerge.tree?.sha === context.candidate.tree &&
      equal(eventMerge.parents?.map(p => p.sha), [context.candidate.base, context.head]), 'S1_EVENT_WORKFLOW_TREE_REQUIRED');
  }
}

async function main(env, args) {
  require(args.length === 0 || (args.length === 1 && args[0] === '--final'), 'S1_VALIDATION_ARGUMENTS_REQUIRED');
  const event = JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, 'utf8'));
  const context = verifyS1Checkout(env, event);
  const policy = JSON.parse(env.V4_VALIDATION_POLICY || 'null');
  const envelope = JSON.parse(env.V4_VALIDATION_RECEIPT || 'null');
  const proof = verifyS1RepositoryQualification(policy, envelope, context.candidate);
  require(equal(context.activation, proof.activation), 'S1_VALIDATION_ACTIVATION_REQUIRED');
  await probeS1Validation(env, context, proof.issuedAt);
  if (args.length) {
    require(git('status', '--porcelain', '--untracked-files=no').toString().trim() === '', 'VALIDATED_TRACKED_TREE_DIRTY');
    console.log('V4_VALIDATED_CHECKOUT=' + context.checkout);
  } else {
    console.log('V4_TRUSTED_VALIDATION=PASS; RELEASE_AUTHORIZED=false');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.env, process.argv.slice(2)).catch(error => {
    console.error('S1_REPOSITORY_VALIDATION=BLOCKED; ' + (/^[A-Z_]+$/.test(error?.message) ? error.message : 'INVALID_INPUT'));
    process.exitCode = 1;
  });
}
