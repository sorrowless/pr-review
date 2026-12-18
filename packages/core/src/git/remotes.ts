import { simpleGit } from 'simple-git';
import type { GitRemote, Platform } from '../types.js';

export interface ParsedRemoteUrl {
  platform: Platform | null;
  host: string | null;
  owner: string | null;
  repo: string | null;
}

/**
 * Parse common git remote URL shapes into host/owner/repo + platform guess.
 * Supports HTTPS and SSH for github.com, gitlab.com, and self-hosted hosts
 * that look like gitlab.* or github.*.
 */
export function parseRemoteUrl(url: string): ParsedRemoteUrl {
  const cleaned = url.trim().replace(/\.git$/i, '');

  // git@host:owner/repo
  const ssh = cleaned.match(/^git@([^:]+):(.+)$/);
  if (ssh) {
    return fromHostAndPath(ssh[1], ssh[2]);
  }

  // ssh://git@host[:port]/owner/repo
  const sshUrl = cleaned.match(/^ssh:\/\/(?:git@)?([^/]+)\/(.+)$/);
  if (sshUrl) {
    const host = sshUrl[1].replace(/:\d+$/, '');
    return fromHostAndPath(host, sshUrl[2]);
  }

  // https://host/owner/repo
  try {
    if (/^https?:\/\//i.test(cleaned)) {
      const u = new URL(cleaned);
      const parts = u.pathname.replace(/^\/+/, '').split('/').filter(Boolean);
      if (parts.length >= 2) {
        return fromHostAndPath(u.host, parts.slice(0, 2).join('/'));
      }
      return { platform: guessPlatform(u.host), host: u.host, owner: null, repo: null };
    }
  } catch {
    // fall through
  }

  return { platform: null, host: null, owner: null, repo: null };
}

function fromHostAndPath(host: string, path: string): ParsedRemoteUrl {
  const parts = path.replace(/^\/+/, '').split('/').filter(Boolean);
  const owner = parts[0] ?? null;
  const repo = parts[1] ?? null;
  return {
    platform: guessPlatform(host),
    host,
    owner,
    repo,
  };
}

export function guessPlatform(host: string): Platform | null {
  const h = host.toLowerCase();
  if (h === 'github.com' || h.endsWith('.github.com') || h.includes('github')) {
    return 'github';
  }
  if (h === 'gitlab.com' || h.endsWith('.gitlab.com') || h.includes('gitlab')) {
    return 'gitlab';
  }
  return null;
}

export async function listGitRemotes(cwd = process.cwd()): Promise<GitRemote[]> {
  const git = simpleGit(cwd);
  const remotes = await git.getRemotes(true);
  return remotes.map((r) => {
    const url = r.refs.fetch || r.refs.push || '';
    const parsed = parseRemoteUrl(url);
    return {
      name: r.name,
      url,
      platform: parsed.platform,
      owner: parsed.owner,
      repo: parsed.repo,
      host: parsed.host,
    };
  });
}

/** Prefer a single origin-like remote when only one forge remote exists. */
export function selectRemotesForListing(remotes: GitRemote[]): GitRemote[] {
  const forge = remotes.filter((r) => r.platform && r.owner && r.repo);
  if (forge.length === 0) {
    return [];
  }
  if (forge.length === 1) {
    return forge;
  }
  const originLike = forge.filter((r) =>
    ['origin', 'upstream'].includes(r.name.toLowerCase()),
  );
  // Product rule: if multiple remotes, search all GitHub/GitLab remotes.
  return forge.length > 1 ? forge : originLike.length ? originLike : forge;
}

export async function ensureGitRepo(cwd = process.cwd()): Promise<void> {
  const git = simpleGit(cwd);
  const isRepo = await git.checkIsRepo();
  if (!isRepo) {
    throw new Error(`Not a git repository: ${cwd}`);
  }
}
