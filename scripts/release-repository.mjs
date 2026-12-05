// Active GitHub identity only. Historical receipts retain their original repository IDs.
export const legacyReleaseRepository = Object.freeze({ name: 'tqhoangg08/HUB-PLANNER', id: 1126820605 });
export const appReleaseRepository = Object.freeze({ name: 'tqhoangg08/HUB-PLANNER-APP', id: 1480575288 });
export const releaseOwner = Object.freeze({ id: 252552483, login: 'tqhoangg08' });

export function selectReleaseRepository(env = process.env) {
  const githubName = env.GITHUB_REPOSITORY;
  const requested = env.HUB_RELEASE_REPOSITORY;
  const name = githubName ?? requested ?? legacyReleaseRepository.name;
  const identity = [legacyReleaseRepository, appReleaseRepository].find(repo => repo.name === name);
  if (!identity || (githubName !== undefined && requested !== undefined && githubName !== requested) ||
      (env.GITHUB_REPOSITORY_ID !== undefined && String(identity.id) !== env.GITHUB_REPOSITORY_ID) ||
      (env.GITHUB_ACTIONS === 'true' && (!githubName || env.GITHUB_REPOSITORY_ID !== String(identity.id)))) {
    throw new Error('EXACT_RELEASE_REPOSITORY_REQUIRED');
  }
  return identity;
}
