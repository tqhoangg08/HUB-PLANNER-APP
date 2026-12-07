import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { appReleaseRepository, legacyReleaseRepository, selectReleaseRepository } from '../scripts/release-repository.mjs';
import { describeS1RepositoryTransition, probeS1Validation, transitionBase, servingBaselineBase } from '../scripts/verify-s1-release-transition.mjs';
import { s1RepositoryCutover, s1ServingBaseline } from './fixtures/hk2-release-freeze.mjs';

const git = (...args) => execFileSync('git', ['--no-replace-objects', ...args]);
const rev = (...args) => git(...args).toString().trim();
const appEnv = { GITHUB_ACTIONS: 'true', GITHUB_REPOSITORY: appReleaseRepository.name,
  GITHUB_REPOSITORY_ID: String(appReleaseRepository.id) };

test('selects a fixed repository ID and denies unexpected GitHub or local release identity', () => {
  assert.equal(selectReleaseRepository({}), legacyReleaseRepository);
  assert.equal(selectReleaseRepository(appEnv), appReleaseRepository);
  assert.equal(selectReleaseRepository({ HUB_RELEASE_REPOSITORY: appReleaseRepository.name }), appReleaseRepository);
  for (const env of [{ ...appEnv, GITHUB_REPOSITORY_ID: '1126820605' },
    { ...appEnv, GITHUB_REPOSITORY_ID: undefined }, { ...appEnv, GITHUB_REPOSITORY: 'unexpected/repo' },
    { ...appEnv, HUB_RELEASE_REPOSITORY: legacyReleaseRepository.name }]) {
    assert.throws(() => selectReleaseRepository(env), /EXACT_RELEASE_REPOSITORY_REQUIRED/);
  }
});

test('clean repository release guard rejects wrong repository, missing owner review and wrong CI provenance', () => {
  const program = [
    "import assert from 'node:assert/strict';",
    "import {validateReleaseApproval,RELEASE_REPOSITORY,RELEASE_WORKFLOW,VALIDATION_WORKFLOW,RELEASE_CHECK} from './scripts/check-public-release-approval.mjs';",
    "const owner={id:252552483,login:'tqhoangg08',type:'User'}; const repository={id:1480575288,full_name:RELEASE_REPOSITORY,default_branch:'main',owner};",
    "const sha='a'.repeat(40); const envId=7; const runId=100;",
    "const environment={name:'public-production',id:envId,can_admins_bypass:false,deployment_branch_policy:{protected_branches:false,custom_branch_policies:true},protection_rules:[{type:'branch_policy'},{type:'wait_timer',wait_timer:5},{type:'required_reviewers',prevent_self_review:false,reviewers:[{type:'User',reviewer:owner}]}]};",
    "const classicProtection={enforce_admins:{enabled:true},allow_force_pushes:{enabled:false},allow_deletions:{enabled:false},required_pull_request_reviews:{required_approving_review_count:0},required_status_checks:{strict:true,checks:[{context:RELEASE_CHECK,app_id:15368}]}};",
    "const run={id:runId,head_sha:sha,head_branch:'main',event:'workflow_dispatch',path:RELEASE_WORKFLOW,repository,actor:owner,triggering_actor:owner,run_attempt:1,created_at:'2026-12-05T06:01:00Z'};",
    "const check={id:8,name:RELEASE_CHECK,started_at:'2026-12-05T06:00:00Z',app:{id:15368},head_sha:sha,status:'completed',conclusion:'success',details_url:'https://github.com/'+RELEASE_REPOSITORY+'/actions/runs/90/job/8'};",
    "const ci={id:90,path:VALIDATION_WORKFLOW,head_sha:sha,head_branch:'main',event:'workflow_dispatch',repository,status:'completed',conclusion:'success',run_attempt:1,actor:owner,triggering_actor:owner};",
    "const context={sha,head:sha,event:'workflow_dispatch',ref:'refs/heads/main',repository,branch:{name:'main',protected:true,commit:{sha}},run,runId:String(runId),attempt:'1',actorId:String(owner.id),triggeringActor:owner.login,workflowRef:RELEASE_REPOSITORY+'/'+RELEASE_WORKFLOW+'@refs/heads/main',environment,deploymentPolicies:{total_count:1,branch_policies:[{type:'branch',name:'main'}]},classicProtection,reviewHistory:[{user:owner,environments:[{id:envId,name:'public-production'}],state:'approved'}],checkRuns:[check],ciRuns:[ci],now:Date.parse('2026-12-05T06:07:00Z')};",
    "assert.equal(RELEASE_REPOSITORY,'tqhoangg08/HUB-PLANNER-APP'); assert.equal(validateReleaseApproval(context),true);",
    "for(const [change,error] of [[{repository:{...repository,id:1126820605}},/EXACT_MAIN/],[{environment:{...environment,protection_rules:environment.protection_rules.slice(0,2)}},/OWNER_GITHUB_REVIEW/],[{ciRuns:[{...ci,run_attempt:2}]},/EXACT_SHA_CI/],[{ciRuns:[{...ci,event:'pull_request'}]},/EXACT_SHA_CI/],[{ciRuns:[{...ci,actor:{id:7}}]},/EXACT_SHA_CI/],[{checkRuns:[{...check,app:{id:6038390}}]},/EXACT_SHA_CI/]]) assert.throws(()=>validateReleaseApproval({...context,...change}),error);",
  ].join('\n');
  execFileSync(process.execPath, ['--input-type=module', '-e', program], {
    env: { ...process.env, ...appEnv, HUB_RELEASE_REPOSITORY: appReleaseRepository.name },
  });
});

test('S1 candidate scope and historical freeze bind exact before and after blobs', () => {
  const parts = rev('rev-list', '--parents', '-1', 'HEAD').split(' ');
  const head = parts.includes(servingBaselineBase) ? '9506a87e85bad19409cac6ff5d8dc518a356cade'
    : parts.length === 3 ? parts[2] : parts[0];
  const candidate = describeS1RepositoryTransition(head);
  assert.equal(candidate.base, transitionBase);
  assert.equal(Object.keys(candidate.entries).length, 14);
  for (const [path, pinned] of Object.entries(s1RepositoryCutover.protectedBlobs)) {
    assert.deepEqual({before:candidate.entries[path].before,after:candidate.entries[path].after}, pinned, path);
  }
  const substitute = (...args) => args[0] === 'diff-tree'
    ? Buffer.from(git(...args).toString().replace(':100644 100644', ':100644 100755')) : git(...args);
  assert.throws(() => describeS1RepositoryTransition(head, substitute), /EXACT_S1_REPOSITORY_ENTRY_REQUIRED/);
  assert.throws(() => describeS1RepositoryTransition(transitionBase), /EXACT_S1_REPOSITORY_BASE_REQUIRED/);
});

test('serving baseline authorizes exactly the new pin and preserves the historical gate', () => {
  const parts = rev('rev-list', '--parents', '-1', 'HEAD').split(' ');
  const head = parts.length === 3 ? parts[2] : parts[0];
  const candidate = describeS1RepositoryTransition(head);
  assert.equal(candidate.base, servingBaselineBase);
  assert.equal(Object.keys(candidate.entries).length, 6);
  for (const [path, pinned] of Object.entries(s1ServingBaseline.protectedBlobs)) {
    assert.deepEqual({before:candidate.entries[path].before,after:candidate.entries[path].after}, pinned, path);
  }
  const guard = 'scripts/check-public-release-state.mjs';
  const old = git('show', servingBaselineBase + ':' + guard).toString().split('\n');
  const current = git('show', head + ':' + guard).toString().split('\n');
  assert.equal(current.length, old.length);
  assert.deepEqual(current.flatMap((line, i) => line === old[i] ? [] : [i + 1]), [13, 14, 15]);
  assert.match(current[14], /906622a0-ca31-49dd-8a4d-27bcda817c70/);
  const receipt = JSON.parse(readFileSync('docs/public-release-baseline-906622a0.json', 'utf8'));
  assert.equal(receipt.authorizesDeployment, false);
  assert.equal(receipt.release.ownerReviewerId, 252552483);
  assert.equal(receipt.release.runId, 47783963130);
  assert.equal(receipt.publicationGateGitBlob, rev('rev-parse', head + ':cloudflare/worker/src/course-publication.ts'));
  assert.deepEqual(receipt.servingTraffic, [{versionId:receipt.version, percentage:100}]);
  for (const change of [
    raw => raw.replace(':100644 100644', ':100644 100755'),
    raw => raw.replace('scripts/check-public-release-state.mjs', 'cloudflare/worker/src/courses.ts'),
  ]) {
    assert.throws(() => describeS1RepositoryTransition(head, (...args) => args[0] === 'diff-tree'
      ? Buffer.from(change(git(...args).toString())) : git(...args)), /EXACT_S1_REPOSITORY_ENTRY_REQUIRED/);
  }
});

test('candidate workflow pins event, current merge and validation-only catalog', async () => {
  const repository = { id: appReleaseRepository.id, full_name: appReleaseRepository.name, owner: { id: 252552483 } };
  const head = 'a'.repeat(40), checkout = 'b'.repeat(40);
  const activation = { event: 'pull_request', pr: 3, checkout: null };
  const env = { GH_TOKEN: 'synthetic', GITHUB_RUN_ID: '7', GITHUB_WORKFLOW_SHA: checkout };
  const workflow = '.github/workflows/ai-advisor-pr-validation.yml';
  const run = { id: 7, repository, head_repository: repository, path: workflow, head_sha: head, run_attempt: 1,
    event: 'pull_request', created_at: '2026-12-05T06:00:00Z' };
  const pr = { number: 3, state: 'open', base: { repo: repository, ref: 'main', sha: transitionBase },
    head: { repo: repository, sha: head }, merge_commit_sha: checkout };
  const catalog = { total_count: 6, workflows: [{ path: workflow, state: 'active' },
    ...['backup-db.yml','deploy-cloudflare-production.yml','hub-notification-crawler.yml',
      'prepare-v478-assets-artifact.yml','public-release-metadata-probe.yml']
      .map(name => ({ path: '.github/workflows/' + name, state: 'disabled_manually' }))] };
  const response = async (url, options) => {
    assert.equal(options.method, 'GET');
    if (url.endsWith('/branches/main')) return Response.json({ name: 'main', protected: true, commit: {sha: transitionBase} });
    if (url.endsWith('/actions/runs/7')) return Response.json(run);
    if (url.endsWith('/actions/workflows?per_page=100')) return Response.json(catalog);
    if (url.endsWith('/pulls/3')) return Response.json(pr);
    assert.fail(url);
  };
  const context = { candidate: {base: transitionBase}, activation, checkout, head };
  await probeS1Validation(env, context, 0, response);
  pr.merge_commit_sha = 'c'.repeat(40);
  await assert.rejects(probeS1Validation(env, context, 0, response), /S1_LIVE_TEST_MERGE_REQUIRED/);
  catalog.workflows[1].state = 'active';
  await assert.rejects(probeS1Validation(env, context, 0, response), /S1_VALIDATION_ONLY_WORKFLOW_REQUIRED/);
});

test('Public release keeps predeploy and the final owner gate ahead of Wrangler', () => {
  const yaml = readFileSync('.github/workflows/deploy-cloudflare-production.yml', 'utf8');
  const [validation, deploy] = yaml.split('  release-public:');
  assert.match(validation, /--preflight[\s\S]*Verify migrated release and packaging regressions[\s\S]*consume dist/);
  assert.match(deploy, /environment: public-production[\s\S]*consume dist[\s\S]*--predeploy[\s\S]*check-public-release-approval\.mjs[\s\S]*wrangler deploy[\s\S]*--postdeploy/);
  assert.doesNotMatch(yaml, /continue-on-error|migrations apply|skip_guard/);
});
