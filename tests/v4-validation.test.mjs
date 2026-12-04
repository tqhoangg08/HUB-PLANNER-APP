import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import test from 'node:test';
import { base, describeCandidate, hash, historicalV472, ownerId, priorQualification, privateInputs, probeRun, repository, targetId, v4Tree,
  verifyCheckout, verifyQualification, wire, workflow } from '../scripts/verify-v4-validation.mjs';

const head = 'a'.repeat(40);
const checkout = 'b'.repeat(40);
const tree = 'c'.repeat(40);
const blob = 'd'.repeat(40);
const zero = '0'.repeat(40);
const groupHash = 'e'.repeat(64);
const projection = 'f'.repeat(64);
const now = Date.parse('2026-12-03T02:00:00Z');
const repo = { id: targetId, full_name: repository, owner: { id: ownerId } };
const workflowBefore = 'af273c9cd3fca7fc7aaa3d6e55af0e94d0df963b';
const workflowAfter = '74046525912a53bbd81ed59c234684bac470cdb4';
const verifierPath = 'scripts/verify-v4-validation.mjs';
const paths = [workflow, verifierPath, 'tests/announcement-release-schema.test.mjs', 'tests/fixtures/hk2-release-freeze.mjs',
  'tests/public-release-v2-rollout.test.mjs', 'tests/v4-validation.test.mjs'];
const modification = (before, after) => ':100644 100644 ' + before + ' ' + after + ' M';
const addition = after => ':000000 100644 ' + zero + ' ' + after + ' A';
const records = [modification(workflowBefore, workflowAfter), addition(blob), modification(head, blob),
  modification(head, blob), modification(head, blob), addition(blob)];
const raw = paths.map((path, i) => records[i] + '\0' + path + '\0').join('');
const git = ({ diff = raw, parent = base, checkoutTree = tree, v472Blob = historicalV472.blob } = {}) => (...args) => {
  if (args[0] === 'diff-tree') return Buffer.from(diff);
  if (args[0] === 'rev-list') {
    return Buffer.from(args[3] === head ? head + ' ' + parent : checkout + ' ' + base + ' ' + head);
  }
  const lookup = args[1];
  if (lookup === head + ':' + historicalV472.path) return Buffer.from(v472Blob);
  if (lookup === head + ':' + workflow || lookup === checkout + ':' + workflow) return Buffer.from(workflowAfter);
  return Buffer.from(lookup === 'HEAD' ? checkout : lookup === base + '^{tree}' ? v4Tree :
    lookup === head + '^{tree}' ? tree : lookup === checkout + '^{tree}' ? checkoutTree : blob);
};
const candidate = describeCandidate(head, git());
const keys = [generateKeyPairSync('ed25519'), generateKeyPairSync('ed25519')];
const version = 'hub-v4-ci-qualification/v2';
const activation = { event: 'pull_request', pr: 42, checkout: null };
const policy = { version, candidate, projectionSha256: projection,
  ownerPublicKey: keys[0].publicKey.export({ format: 'pem', type: 'spki' }),
  witnessPublicKey: keys[1].publicKey.export({ format: 'pem', type: 'spki' }) };
const binding = { head: priorQualification.head, tree: priorQualification.tree, privateInputsSha256: privateInputs,
  suitePlanSha256: '984f95435035c8191ce9a910464fc528187bc750028582bf09487587fb6fdb01' };
const ids = ['hk2.import.freeze', 'hk2.publication.freeze', 'hk2.operator.freeze', 'release.s1.exact-scope',
  'release.v475.history', 'release.v476.history', 'release.v476.scope', 'release.0060.history'];
function envelope(edit = () => {}) {
  const receipt = {
    version, candidate: structuredClone(candidate), releaseAuthorized: false, activation, historicalV472: { ...historicalV472 },
    issuedAt: now - 1000, expiresAt: now + 1000, challenge: '3'.repeat(64),
    evidence: { binding: structuredClone(binding), projectionSha256: projection, historicalReplay: 'BLOCKED',
      historicalScopeSha256: 'd0b84c57ff6f78948b05e9d09ac3690d6ac7f78b6e668f60aa58ad7a0dc9adfe',
      groups: Array.from({ length: 19 }, (_, i) => ({ id: i + 1, exit: 0, logSha256: groupHash, binding: { ...binding } })),
      assertions: ids.map(id => ({ id, sourceBlob: blob, exit: 0, testCount: 1, logSha256: '7'.repeat(64),
        parentLogSha256: groupHash, binding: { ...binding } })) },
  };
  edit(receipt);
  const signature = (index, role) => sign(null, wire({ role, receipt }), keys[index].privateKey).toString('base64');
  return { receipt, ownerSignature: signature(0, 'owner'), witnessSignature: signature(1, 'witness') };
}
const priorEvidenceSha256 = hash(wire(envelope().receipt.evidence));
const qualification = (receipt = envelope(), approval = policy, runGit = git()) =>
  verifyQualification(approval, receipt, candidate, { runGit, now, priorEvidenceSha256 });
const ref = 'refs/pull/42/merge';
const env = { GITHUB_REPOSITORY: repository, GITHUB_REPOSITORY_ID: String(targetId), GITHUB_REPOSITORY_OWNER_ID: String(ownerId),
  GITHUB_WORKFLOW_REF: repository + '/' + workflow + '@' + ref, GITHUB_WORKFLOW_SHA: checkout, GITHUB_SHA: checkout,
  GITHUB_EVENT_NAME: 'pull_request', GITHUB_RUN_ATTEMPT: '1', GITHUB_RUN_ID: '81', GITHUB_REF: ref, GH_TOKEN: 'synthetic' };
const event = { repository: repo, number: 42,
  pull_request: { base: { ref: 'main', repo, sha: base }, head: { repo, sha: head } } };

test('describes exactly six paths and pins base, SHA, tree, modes and blobs', () => {
  assert.deepEqual(Object.keys(candidate.entries), paths);
  assert.equal(candidate.tree, tree);
  assert.equal(candidate.workflowBlob, workflowAfter);
  assert.throws(() => describeCandidate(head, git({ diff: raw + raw })), /EXACT_V4_DIFF_REQUIRED/);
  assert.throws(() => describeCandidate(head, git({ diff: raw.replace('100644 100644', '100644 100755') })), /DIFF_ENTRY/);
  assert.throws(() => describeCandidate(head, git({ diff: raw.replace(paths[3], 'README.md') })), /DIFF_ENTRY/);
  assert.throws(() => describeCandidate(head, git({ parent: '9'.repeat(40) })), /V4_PARENT/);
});

test('workflow and verifier substitution cannot inherit an existing approval', () => {
  assert.throws(() => describeCandidate(head, git({ diff: raw.replace(workflowAfter, blob) })),
    /EXACT_V4_WORKFLOW_BLOB_REQUIRED/);
  const changedVerifier = raw.replace(addition(blob) + '\0' + verifierPath, addition(tree) + '\0' + verifierPath);
  const changed = describeCandidate(head, git({ diff: changedVerifier }));
  assert.notEqual(changed.diffSha256, candidate.diffSha256);
  assert.throws(() => verifyQualification(policy, envelope(), changed, { runGit: git(), now }),
    /PINNED_V4_CANDIDATE_REQUIRED/);
});

test('qualifies separate owner and witness signatures and the exact target suite evidence', () => {
  assert.deepEqual(qualification().activation, activation);
  assert.throws(() => qualification(envelope(), { ...policy, witnessPublicKey: policy.ownerPublicKey }), /INDEPENDENT_ED25519/);
  const bad = envelope();
  bad.ownerSignature = bad.witnessSignature;
  assert.throws(() => qualification(bad), /SIGNATURE/);
  assert.throws(() => qualification(envelope(r => { r.candidate.entries[workflow].after = head; })), /QUALIFICATION_BINDING/);
  assert.throws(() => qualification(envelope(r => { r.candidate.head = checkout; })), /QUALIFICATION_BINDING/);
  assert.throws(() => qualification(envelope(r => { r.expiresAt = now; })), /WINDOW/);
  assert.throws(() => qualification(envelope(r => { r.evidence.groups.pop(); })), /GROUP_COVERAGE/);
  assert.throws(() => qualification(envelope(r => { r.evidence.groups[18].binding.head = base; })), /GROUP_EVIDENCE/);
  assert.throws(() => qualification(envelope(r => { r.evidence.assertions[0].parentLogSha256 = projection; })), /GOLDEN_EVIDENCE/);
  assert.throws(() => qualification(envelope(r => { r.evidence.assertions[0].sourceBlob = base; })), /GOLDEN_EVIDENCE/);
  assert.throws(() => qualification(envelope(r => { r.releaseAuthorized = true; })), /QUALIFICATION_BINDING/);
  assert.throws(() => qualification(envelope(r => { r.historicalV472.anchor = base; })), /V472_HISTORICAL_BLOB/);
  assert.throws(() => qualification(envelope(), policy, git({ v472Blob: head })), /V472_HISTORICAL_BLOB/);
  assert.throws(() => qualification(envelope(r => { r.evidence.groups[18].logSha256 = '8'.repeat(64); })),
    /EXACT_PRIOR_QUALIFICATION/);
});

test('binds same-repository PR and exact owner dispatch to the checked tree', () => {
  assert.deepEqual(verifyCheckout(env, event, git()).activation, activation);
  assert.throws(() => verifyCheckout({ ...env, GITHUB_RUN_ATTEMPT: '2' }, event, git()), /REPOSITORY/);
  assert.throws(() => verifyCheckout({ ...env, GITHUB_REPOSITORY_ID: '1126820605' }, event, git()), /REPOSITORY/);
  assert.throws(() => verifyCheckout(env, event, git({ checkoutTree: v4Tree })), /CHECKOUT_TREE/);
  assert.throws(() => verifyCheckout(env, { ...event, pull_request: { ...event.pull_request,
    head: { ...event.pull_request.head, repo: { ...repo, id: 7 } } } }, git()), /SAME_REPOSITORY/);
  const dispatch = { ...env, GITHUB_REF: 'refs/heads/main', GITHUB_WORKFLOW_REF: repository + '/' + workflow + '@refs/heads/main',
    GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_ACTOR_ID: String(ownerId), GITHUB_TRIGGERING_ACTOR: 'tqhoangg08' };
  assert.equal(verifyCheckout(dispatch, { repository: repo }, git()).activation.checkout, checkout);
  assert.throws(() => verifyCheckout({ ...dispatch, GITHUB_ACTOR_ID: '9' }, { repository: repo }, git()), /OWNER_MAIN/);
});

test('metadata gate uses fixed GET endpoints and fails when any writer workflow is available', async () => {
  const context = verifyCheckout(env, event, git());
  const catalog = { total_count: 6, workflows: [{ path: workflow, state: 'active' },
    ...['backup-db.yml', 'deploy-cloudflare-production.yml', 'hub-notification-crawler.yml',
      'prepare-v478-assets-artifact.yml', 'public-release-metadata-probe.yml']
      .map(file => ({ path: '.github/workflows/' + file, state: 'disabled_manually' }))] };
  const run = { id: 81, run_attempt: 1, repository: repo, head_repository: repo, path: workflow, head_sha: head,
    event: 'pull_request', created_at: new Date(now).toISOString() };
  const pull = { number: 42, state: 'open', merge_commit_sha: checkout, ...structuredClone(event.pull_request) };
  const eventSha = '8'.repeat(40);
  const eventMerge = { sha: eventSha, tree: { sha: tree }, parents: [{ sha: base }, { sha: head }] };
  const fake = async (url, request) => {
    assert.match(new URL(url).pathname, /^\/repos\/tqhoangg08\/HUB-PLANNER-APP\//);
    assert.equal(request.method, 'GET');
    assert.equal(request.redirect, 'error');
    const data = url.endsWith('/runs/81') ? run : url.endsWith('/branches/main') ?
      { name: 'main', protected: true, commit: { sha: base } } :
      url.endsWith('/pulls/42') ? pull : url.endsWith('/git/commits/' + eventSha) ? eventMerge :
      url.endsWith('/workflows?per_page=100') ? catalog : null;
    assert.ok(data, url);
    return Response.json(data);
  };
  await probeRun(env, context, now - 1000, fake);
  const changedEvent = { ...env, GITHUB_SHA: eventSha, GITHUB_WORKFLOW_SHA: eventSha };
  const rechecked = verifyCheckout(changedEvent, event, git());
  await probeRun(changedEvent, rechecked, now - 1000, fake);
  eventMerge.tree.sha = v4Tree;
  await assert.rejects(probeRun(changedEvent, rechecked, now - 1000, fake), /PINNED_EVENT_WORKFLOW_TREE/);
  pull.merge_commit_sha = eventSha;
  await assert.rejects(probeRun(env, context, now - 1000, fake), /LIVE_TEST_MERGE/);
  pull.merge_commit_sha = checkout;
  await assert.rejects(probeRun(env, context, now + 1, fake), /RUN_PROVENANCE/);
  catalog.workflows[1].state = 'active';
  await assert.rejects(probeRun(env, context, now - 1000, fake), /ONLY_VALIDATION/);
});
