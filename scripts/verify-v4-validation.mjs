import { execFileSync } from 'node:child_process';
import { createHash, createPublicKey, verify } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const originId = 1126820605;
export const targetId = 1480575288;
export const ownerId = 252552483;
export const repository = 'tqhoangg08/HUB-PLANNER-APP';
export const base = 'fa579309d4eec7a3f050a51cb6d01cc79ba70971';
export const v4Tree = '53f44589ed279fdb6dfffeb52d2d504829cf1cb2';
export const workflow = '.github/workflows/ai-advisor-pr-validation.yml';
export const checkName = 'AI Advisor independent validation';
export const privateInputs = '78975336ea1a9571beac058ad2d244432e3572780b858ed334ea9e1ac8602b71';
const suitePlan = '984f95435035c8191ce9a910464fc528187bc750028582bf09487587fb6fdb01';
const manifest = '5244f64767e552c3789088cc3a39809be749f22eb6a5afa751edbd4b78d8c335';
export const historicalV472 = Object.freeze({
  anchor: 'bba1b6f357077646b9ce16070e4abf8fc0ac0304',
  path: 'docs/public-release-baseline-2a898cfc.json',
  blob: '26097c31b3075ed6e5cc503eaebd70273d04db4c',
});
export const priorQualification = Object.freeze({
  head: 'a14ef785a730a69af644b90d5cb0b2685bd8cb08',
  tree: '8840df3314d6acb7f9d3e4ebe403da51c1066131',
  evidenceSha256: 'b05771cdb229c0fdad71c5300b5d2c8fd401aa98d9896d5bcc5bc4b49224b617',
});
const historicalScope = 'd0b84c57ff6f78948b05e9d09ac3690d6ac7f78b6e668f60aa58ad7a0dc9adfe';
const assertions = new Map([
  ['hk2.import.freeze', [1, 'tests/hk2-production-transport.test.mjs']],
  ['hk2.publication.freeze', [1, 'tests/hk2-publication-transport.test.mjs']],
  ['hk2.operator.freeze', [1, 'tests/hk2-publication-session.test.mjs']],
  ['release.s1.exact-scope', [17, 'tests/release-baseline-transition.test.mjs']],
  ...['release.v475.history', 'release.v476.history', 'release.v476.scope', 'release.0060.history']
    .map(id => [id, [17, 'tests/public-release-v2-rollout.test.mjs']]),
]);
const changes = new Map([
  [workflow, 'M'],
  ['tests/announcement-release-schema.test.mjs', 'M'],
  ['scripts/verify-v4-validation.mjs', 'A'],
  ['tests/fixtures/hk2-release-freeze.mjs', 'M'],
  ['tests/public-release-v2-rollout.test.mjs', 'M'],
  ['tests/v4-validation.test.mjs', 'A'],
]);
const workflowBefore = 'af273c9cd3fca7fc7aaa3d6e55af0e94d0df963b';
const workflowAfter = '74046525912a53bbd81ed59c234684bac470cdb4';
const sha = /^[0-9a-f]{40}$/;
const digest = /^[0-9a-f]{64}$/;
const zero = '0'.repeat(40);
const version = 'hub-v4-ci-qualification/v2';
export const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const require = (condition, code) => { if (!condition) throw new Error(code); };
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
  }
  return value;
}
export const wire = value => Buffer.from(JSON.stringify(canonical(value)));
const equal = (a, b) => wire(a).equals(wire(b));
const git = (...args) => execFileSync('git', ['--no-replace-objects', ...args], { maxBuffer: 2 ** 23 });
const rev = (runGit, ...args) => runGit(...args).toString().trim();
const gitBlob = (runGit, commit, path) => rev(runGit, 'rev-parse', commit + ':' + path);
const validId = id => Number.isSafeInteger(id) && id > 0;

export function describeCandidate(head, runGit = git) {
  require(sha.test(head || '') &&
    rev(runGit, 'rev-list', '--parents', '-1', head) === head + ' ' + base &&
    rev(runGit, 'rev-parse', base + '^{tree}') === v4Tree, 'EXACT_V4_PARENT_REQUIRED');
  const tree = rev(runGit, 'rev-parse', head + '^{tree}');
  const raw = runGit('diff-tree', '--no-commit-id', '-r', '--raw', '-z', '--no-abbrev', '--no-renames', base, head, '--');
  const parts = raw.toString().split('\0');
  require(sha.test(tree) && parts.pop() === '' && parts.length === 2 * changes.size, 'EXACT_V4_DIFF_REQUIRED');
  const entries = {};
  for (let i = 0; i < parts.length; i += 2) {
    const [metadata, path] = parts.slice(i, i + 2);
    const match = /^:(000000|100644) 100644 ([a-f0-9]{40}) ([a-f0-9]{40}) ([AM])$/.exec(metadata);
    require(match && changes.get(path) === match[4] && !Object.hasOwn(entries, path) &&
      (match[4] === 'A' ? match[1] === '000000' && match[2] === zero : match[1] === '100644' && match[2] !== zero) &&
      match[3] !== zero && match[3] !== match[2], 'EXACT_V4_DIFF_ENTRY_REQUIRED');
    entries[path] = { before: match[2], after: match[3], status: match[4], beforeMode: match[1], afterMode: '100644' };
  }
  const workflowBlob = gitBlob(runGit, head, workflow);
  require(entries[workflow].before === workflowBefore && entries[workflow].after === workflowAfter &&
    workflowBlob === workflowAfter, 'EXACT_V4_WORKFLOW_BLOB_REQUIRED');
  return {
    originRepositoryId: originId, repositoryId: targetId, ownerId,
    base, v4Tree, manifestSha256: manifest, head, tree, diffSha256: hash(raw), entries,
    workflow, workflowBlob,
  };
}

export function verifyQualification(policy, envelope, candidate, {
  runGit = git, now = Date.now(), priorEvidenceSha256 = priorQualification.evidenceSha256,
} = {}) {
  require(policy?.version === version && equal(policy.candidate, candidate), 'PINNED_V4_CANDIDATE_REQUIRED');
  const { receipt, ownerSignature, witnessSignature } = envelope ?? {};
  require(receipt?.version === version && equal(receipt.candidate, candidate) &&
    receipt.releaseAuthorized === false, 'QUALIFICATION_BINDING_REQUIRED');
  const owner = createPublicKey(policy.ownerPublicKey);
  const witness = createPublicKey(policy.witnessPublicKey);
  require(owner.asymmetricKeyType === 'ed25519' && witness.asymmetricKeyType === 'ed25519' &&
    !owner.equals(witness), 'INDEPENDENT_ED25519_KEYS_REQUIRED');
  const signed = (key, role, value) => {
    const bytes = typeof value === 'string' ? Buffer.from(value, 'base64') : Buffer.alloc(0);
    return bytes.length === 64 && bytes.toString('base64') === value &&
      verify(null, wire({ role, receipt }), key, bytes);
  };
  require(signed(owner, 'owner', ownerSignature) && signed(witness, 'witness', witnessSignature), 'QUALIFICATION_SIGNATURE_REQUIRED');
  const { issuedAt, expiresAt, challenge, evidence, activation } = receipt;
  require(Number.isSafeInteger(issuedAt) && Number.isSafeInteger(expiresAt) &&
    issuedAt <= now && now < expiresAt && expiresAt - issuedAt <= 86400000 &&
    digest.test(challenge || '') &&
    ((activation?.event === 'pull_request' && validId(activation.pr) && activation.checkout === null) ||
      (activation?.event === 'workflow_dispatch' && activation.pr === null && sha.test(activation.checkout || ''))),
    'QUALIFICATION_WINDOW_REQUIRED');
  require(equal(receipt.historicalV472, historicalV472) &&
    gitBlob(runGit, candidate.head, historicalV472.path) === historicalV472.blob,
    'V472_HISTORICAL_BLOB_REQUIRED');
  // The prior runs keep their original binding. Repaired validation and the v472 assertion run
  // separately on this candidate, so the previous full suite is never attributed to the repair.
  const bound = { head: priorQualification.head, tree: priorQualification.tree,
    privateInputsSha256: privateInputs, suitePlanSha256: suitePlan };
  require(equal(evidence?.binding, bound) && evidence.historicalScopeSha256 === historicalScope &&
    evidence.projectionSha256 === policy.projectionSha256 && digest.test(evidence.projectionSha256 || '') &&
    evidence.historicalReplay === 'BLOCKED', 'PRIVATE_EVIDENCE_BINDING_REQUIRED');
  const groups = new Map();
  require(Array.isArray(evidence.groups) && evidence.groups.length === 19, 'GROUP_COVERAGE_REQUIRED');
  for (const group of evidence.groups) {
    require(Number.isSafeInteger(group.id) && group.id >= 1 && group.id <= 19 && !groups.has(group.id) &&
      equal(group.binding, bound) && group.exit === 0 && digest.test(group.logSha256 || ''), 'GROUP_EVIDENCE_REQUIRED');
    groups.set(group.id, group.logSha256);
  }
  const seen = new Set();
  require(Array.isArray(evidence.assertions) && evidence.assertions.length === assertions.size, 'GOLDEN_COVERAGE_REQUIRED');
  for (const assertion of evidence.assertions) {
    const spec = assertions.get(assertion.id);
    require(spec && !seen.has(assertion.id) && equal(assertion.binding, bound) &&
      assertion.parentLogSha256 === groups.get(spec[0]) && assertion.sourceBlob === gitBlob(runGit, candidate.head, spec[1]) &&
      assertion.exit === 0 && assertion.testCount === 1 && digest.test(assertion.logSha256 || ''), 'GOLDEN_EVIDENCE_REQUIRED');
    seen.add(assertion.id);
  }
  require(hash(wire(evidence)) === priorEvidenceSha256, 'EXACT_PRIOR_QUALIFICATION_REQUIRED');
  return { challenge, issuedAt, activation };
}

const targetRepo = repo => repo?.id === targetId && repo.full_name === repository && repo.owner?.id === ownerId;
export function verifyCheckout(env, event, runGit = git) {
  require(env.GITHUB_REPOSITORY === repository && env.GITHUB_REPOSITORY_ID === String(targetId) &&
    env.GITHUB_REPOSITORY_OWNER_ID === String(ownerId) && targetRepo(event.repository) &&
    env.GITHUB_RUN_ATTEMPT === '1' && /^\d+$/.test(env.GITHUB_RUN_ID || ''), 'VALIDATION_REPOSITORY_REQUIRED');
  const checkout = rev(runGit, 'rev-parse', 'HEAD');
  require(sha.test(checkout) && sha.test(env.GITHUB_SHA || '') &&
    env.GITHUB_WORKFLOW_REF === repository + '/' + workflow + '@' + env.GITHUB_REF &&
    env.GITHUB_WORKFLOW_SHA === env.GITHUB_SHA, 'VALIDATION_WORKFLOW_REF_REQUIRED');
  const parents = rev(runGit, 'rev-list', '--parents', '-1', checkout).split(' ');
  require(parents.length === 3 && parents[0] === checkout && parents[1] === base, 'VALIDATION_MERGE_PARENTS_REQUIRED');
  const head = parents[2];
  const candidate = describeCandidate(head, runGit);
  require(rev(runGit, 'rev-parse', checkout + '^{tree}') === candidate.tree &&
    gitBlob(runGit, checkout, workflow) === candidate.workflowBlob, 'VALIDATION_CHECKOUT_TREE_REQUIRED');
  const pr = event.pull_request;
  if (env.GITHUB_EVENT_NAME === 'pull_request') {
    require(validId(event.number) && env.GITHUB_REF === 'refs/pull/' + event.number + '/merge' &&
      targetRepo(pr?.base?.repo) && targetRepo(pr?.head?.repo) &&
      pr.base.ref === 'main' && pr.base.sha === base && pr.head.sha === head, 'SAME_REPOSITORY_V4_PR_REQUIRED');
    return { candidate, checkout, head, activation: { event: 'pull_request', pr: event.number, checkout: null } };
  }
  require(env.GITHUB_EVENT_NAME === 'workflow_dispatch' && checkout === env.GITHUB_SHA && env.GITHUB_REF === 'refs/heads/main' &&
    env.GITHUB_ACTOR_ID === String(ownerId) && env.GITHUB_TRIGGERING_ACTOR === 'tqhoangg08', 'OWNER_MAIN_DISPATCH_REQUIRED');
  return { candidate, checkout, head: checkout, activation: { event: 'workflow_dispatch', pr: null, checkout } };
}

export async function probeRun(env, context, issuedAt, fetchImpl = fetch) {
  const token = env.GH_TOKEN;
  require(typeof token === 'string' && token.trim() && !/[\r\n]/.test(token), 'VALIDATION_READ_TOKEN_REQUIRED');
  const get = async suffix => {
    const response = await fetchImpl('https://api.github.com/repos/' + repository + suffix, {
      method: 'GET', redirect: 'error', signal: AbortSignal.timeout(15000),
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' },
    });
    require(response.ok, 'VALIDATION_METADATA_UNAVAILABLE');
    return response.json();
  };
  const [run, branch, catalog] = await Promise.all([
    get('/actions/runs/' + env.GITHUB_RUN_ID), get('/branches/main'), get('/actions/workflows?per_page=100'),
  ]);
  const expectedMain = context.activation.event === 'pull_request' ? base : context.checkout;
  require(branch.name === 'main' && branch.commit?.sha === expectedMain && branch.protected === true, 'PROTECTED_EXACT_MAIN_REQUIRED');
  require(String(run.id) === env.GITHUB_RUN_ID && run.run_attempt === 1 && run.event === context.activation.event &&
    run.head_sha === context.head && run.path === workflow && targetRepo(run.repository) && targetRepo(run.head_repository) &&
    Number.isFinite(Date.parse(run.created_at)) && Date.parse(run.created_at) >= issuedAt, 'VALIDATION_RUN_PROVENANCE_REQUIRED');
  if (run.event === 'pull_request') {
    const pull = await get('/pulls/' + context.activation.pr);
    require(pull.number === context.activation.pr && pull.state === 'open' &&
      targetRepo(pull.base?.repo) && targetRepo(pull.head?.repo) &&
      pull.base.ref === 'main' && pull.base.sha === base && pull.head.sha === context.head &&
      pull.merge_commit_sha === context.checkout, 'LIVE_TEST_MERGE_REQUIRED');
    if (env.GITHUB_WORKFLOW_SHA !== context.checkout) {
      const eventMerge = await get('/git/commits/' + env.GITHUB_WORKFLOW_SHA);
      require(eventMerge.sha === env.GITHUB_WORKFLOW_SHA &&
        eventMerge.tree?.sha === context.candidate.tree && eventMerge.parents?.length === 2 &&
        eventMerge.parents[0]?.sha === base && eventMerge.parents[1]?.sha === context.head,
        'PINNED_EVENT_WORKFLOW_TREE_REQUIRED');
    }
  }
  if (run.event === 'workflow_dispatch') {
    require(run.actor?.id === ownerId && run.triggering_actor?.id === ownerId && run.head_branch === 'main',
      'OWNER_RUN_PROVENANCE_REQUIRED');
  }
  const disabled = ['backup-db.yml', 'deploy-cloudflare-production.yml', 'hub-notification-crawler.yml',
    'prepare-v478-assets-artifact.yml', 'public-release-metadata-probe.yml'];
  const expected = new Map(disabled.map(name => ['.github/workflows/' + name, 'disabled_manually']));
  expected.set(workflow, 'active');
  require(catalog.total_count === expected.size && Array.isArray(catalog.workflows) &&
    catalog.workflows.length === expected.size && new Set(catalog.workflows.map(entry => entry.path)).size === expected.size &&
    catalog.workflows.every(entry => expected.get(entry.path) === entry.state), 'ONLY_VALIDATION_WORKFLOW_ALLOWED');
}

async function main(env, args) {
  require(args.length === 0 || (args.length === 1 && args[0] === '--final'), 'VALIDATION_ARGUMENTS_REQUIRED');
  // The historical repo follows its existing validation path and release probe.
  if (env.GITHUB_REPOSITORY_ID === String(originId) && env.GITHUB_REPOSITORY === 'tqhoangg08/HUB-PLANNER') return;
  const event = JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, 'utf8'));
  const context = verifyCheckout(env, event);
  const policy = JSON.parse(env.V4_VALIDATION_POLICY || 'null');
  const envelope = JSON.parse(env.V4_VALIDATION_RECEIPT || 'null');
  const qualification = verifyQualification(policy, envelope, context.candidate);
  require(equal(context.activation, qualification.activation), 'VALIDATION_ACTIVATION_BINDING_REQUIRED');
  await probeRun(env, context, qualification.issuedAt);
  if (args.length) {
    require(git('status', '--porcelain', '--untracked-files=no').toString().trim() === '',
      'VALIDATED_TRACKED_TREE_DIRTY');
    console.log('V4_VALIDATED_CHECKOUT=' + context.checkout);
    return;
  }
  console.log('V4_TRUSTED_VALIDATION=PASS; RELEASE_AUTHORIZED=false');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.env, process.argv.slice(2)).catch(error => {
    const code = /^[A-Z_]+$/.test(error?.message) ? error.message : 'V4_VALIDATION_EVIDENCE_INVALID';
    console.error('V4_TRUSTED_VALIDATION=BLOCKED; ' + code);
    process.exitCode = 1;
  });
}
