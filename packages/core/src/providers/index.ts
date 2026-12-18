import type { AuthContext, Platform, PullRequestRef } from '../types.js';
import type { GitRemote } from '../types.js';
import { GitHubProvider } from './github.js';
import { GitLabProvider } from './gitlab.js';
import type { PlatformProvider } from './types.js';
import { selectRemotesForListing } from '../git/remotes.js';

const github = new GitHubProvider();
const gitlab = new GitLabProvider();

export function getProvider(platform: Platform): PlatformProvider {
  return platform === 'github' ? github : gitlab;
}

export async function listAllOpenPullRequests(
  remotes: GitRemote[],
  auth: AuthContext,
): Promise<PullRequestRef[]> {
  const selected = selectRemotesForListing(remotes);
  const results: PullRequestRef[] = [];
  const errors: string[] = [];

  for (const remote of selected) {
    if (!remote.platform || !remote.owner || !remote.repo || !remote.host) {
      continue;
    }
    try {
      const provider = getProvider(remote.platform);
      const prs = await provider.listOpenPullRequests(remote, auth);
      results.push(...prs);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(`${remote.name} (${remote.platform}): ${msg}`);
    }
  }

  if (results.length === 0 && errors.length > 0) {
    throw new Error(`Failed to list PRs/MRs:\n${errors.join('\n')}`);
  }

  return results.sort((a, b) => b.number - a.number);
}

export { GitHubProvider, GitLabProvider };
export type { PlatformProvider };
export { parseUnifiedDiff } from './types.js';
