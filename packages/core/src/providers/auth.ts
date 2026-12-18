import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { AppConfig, AuthContext, Platform } from '../types.js';

const execFileAsync = promisify(execFile);

async function tryCommand(
  cmd: string,
  args: string[],
): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync(cmd, args, {
      timeout: 15_000,
      maxBuffer: 1024 * 1024,
    });
    return stdout.trim() || null;
  } catch {
    return null;
  }
}

export async function resolveAuth(config: AppConfig): Promise<AuthContext> {
  const ctx: AuthContext = {
    githubToken: config.githubToken,
    gitlabToken: config.gitlabToken,
  };

  if (!ctx.githubToken) {
    const token = await tryCommand('gh', ['auth', 'token']);
    if (token) {
      ctx.githubToken = token;
    }
  }

  if (!ctx.gitlabToken) {
    // glab stores token; try config get then auth status parse
    const token =
      (await tryCommand('glab', ['config', 'get', 'token'])) ||
      (await tryCommand('glab', ['auth', 'token']));
    if (token && !token.includes(' ')) {
      ctx.gitlabToken = token;
    }
  }

  if (ctx.githubToken) {
    ctx.githubLogin = await fetchGithubLogin(ctx.githubToken);
  }
  if (ctx.gitlabToken) {
    ctx.gitlabUsername = await fetchGitlabUsername(ctx.gitlabToken);
  }

  return ctx;
}

async function fetchGithubLogin(token: string): Promise<string | undefined> {
  try {
    const res = await fetch('https://api.github.com/user', {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'pr-review',
      },
    });
    if (!res.ok) return undefined;
    const data = (await res.json()) as { login?: string };
    return data.login;
  } catch {
    return undefined;
  }
}

async function fetchGitlabUsername(
  token: string,
  host = 'gitlab.com',
): Promise<string | undefined> {
  try {
    const res = await fetch(`https://${host}/api/v4/user`, {
      headers: {
        'PRIVATE-TOKEN': token,
        'User-Agent': 'pr-review',
      },
    });
    if (!res.ok) return undefined;
    const data = (await res.json()) as { username?: string };
    return data.username;
  } catch {
    return undefined;
  }
}

export function tokenForPlatform(
  auth: AuthContext,
  platform: Platform,
): string | undefined {
  return platform === 'github' ? auth.githubToken : auth.gitlabToken;
}

export function currentUserForPlatform(
  auth: AuthContext,
  platform: Platform,
): string | undefined {
  return platform === 'github' ? auth.githubLogin : auth.gitlabUsername;
}
