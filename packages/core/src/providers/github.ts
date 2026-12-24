import type {
  AuthContext,
  ExistingComment,
  PublishResult,
  PullRequestDiff,
  PullRequestRef,
  ReviewFinding,
} from '../types.js';
import type { GitRemote } from '../types.js';
import { parseUnifiedDiff, type PlatformProvider } from './types.js';
import { currentUserForPlatform, tokenForPlatform } from './auth.js';
import { fetchOrThrow } from '../errors.js';

interface GhPr {
  number: number;
  title: string;
  html_url: string;
  head: { sha: string; ref: string };
  base: { ref: string };
}

interface GhCommit {
  commit: { message: string };
}

interface GhReviewComment {
  id: number;
  body: string;
  path: string | null;
  line: number | null;
  original_line?: number | null;
  side?: 'LEFT' | 'RIGHT';
  user: { login: string; id: number };
  in_reply_to_id?: number | null;
  html_url: string;
  created_at: string;
}

function apiBase(host: string): string {
  if (host === 'github.com' || host === 'www.github.com') {
    return 'https://api.github.com';
  }
  return `https://${host}/api/v3`;
}

async function ghFetch<T>(
  url: string,
  token: string,
  init?: RequestInit,
): Promise<T> {
  const res = await fetchOrThrow(
    url,
    {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'pr-review',
        ...(init?.headers ?? {}),
      },
    },
    'GitHub API',
    'pr',
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`PR/MR data fetch failed (GitHub API ${res.status}): ${text.slice(0, 400)}`);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

export class GitHubProvider implements PlatformProvider {
  readonly platform = 'github' as const;

  async listOpenPullRequests(
    remote: GitRemote,
    auth: AuthContext,
  ): Promise<PullRequestRef[]> {
    const token = requireToken(auth);
    const host = remote.host!;
    const owner = remote.owner!;
    const repo = remote.repo!;
    const base = apiBase(host);

    const prs = await ghFetch<GhPr[]>(
      `${base}/repos/${owner}/${repo}/pulls?state=open&per_page=50`,
      token,
    );

    const out: PullRequestRef[] = [];
    for (const pr of prs) {
      let headCommitMessage = '(unknown)';
      try {
        const commit = await ghFetch<GhCommit>(
          `${base}/repos/${owner}/${repo}/commits/${pr.head.sha}`,
          token,
        );
        headCommitMessage = commit.commit.message.split('\n')[0] ?? headCommitMessage;
      } catch {
        // keep placeholder
      }

      out.push({
        id: String(pr.number),
        number: pr.number,
        title: pr.title,
        url: pr.html_url,
        headSha: pr.head.sha,
        headRef: pr.head.ref,
        baseRef: pr.base.ref,
        headCommitMessage,
        remoteName: remote.name,
        platform: 'github',
        owner,
        repo,
        host,
      });
    }
    return out;
  }

  async getDiff(pr: PullRequestRef, auth: AuthContext): Promise<PullRequestDiff> {
    const token = requireToken(auth);
    const base = apiBase(pr.host);
    const res = await fetchOrThrow(
      `${base}/repos/${pr.owner}/${pr.repo}/pulls/${pr.number}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github.v3.diff',
          'User-Agent': 'pr-review',
        },
      },
      'GitHub diff',
      'pr',
    );
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`PR/MR data fetch failed (GitHub diff ${res.status}): ${text.slice(0, 400)}`);
    }
    const rawUnifiedDiff = await res.text();
    return {
      rawUnifiedDiff,
      files: parseUnifiedDiff(rawUnifiedDiff),
    };
  }

  async listComments(
    pr: PullRequestRef,
    auth: AuthContext,
  ): Promise<ExistingComment[]> {
    const token = requireToken(auth);
    const base = apiBase(pr.host);
    const me = currentUserForPlatform(auth, 'github')?.toLowerCase();
    const comments = await ghFetch<GhReviewComment[]>(
      `${base}/repos/${pr.owner}/${pr.repo}/pulls/${pr.number}/comments?per_page=100`,
      token,
    );

    return comments.map((c) => ({
      id: String(c.id),
      body: c.body,
      path: c.path,
      line: c.line ?? c.original_line ?? null,
      side: c.side ?? 'RIGHT',
      authorLogin: c.user.login,
      authorId: String(c.user.id),
      isOwnedByCurrentUser: Boolean(me && c.user.login.toLowerCase() === me),
      inReplyToId: c.in_reply_to_id != null ? String(c.in_reply_to_id) : null,
      url: c.html_url,
      createdAt: c.created_at,
    }));
  }

  async publishReview(
    pr: PullRequestRef,
    auth: AuthContext,
    findings: ReviewFinding[],
    body = 'Reviewed with pr-review',
  ): Promise<PublishResult> {
    const token = requireToken(auth);
    const base = apiBase(pr.host);
    const approved = findings.filter((f) => f.triage === 'approved' || f.triage === 'edited');

    const replies = approved.filter((f) => f.inReplyToId);
    const news = approved.filter((f) => !f.inReplyToId);

    for (const reply of replies) {
      await ghFetch(
        `${base}/repos/${pr.owner}/${pr.repo}/pulls/${pr.number}/comments/${reply.inReplyToId}/replies`,
        token,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ body: reply.body }),
        },
      );
    }

    let reviewUrl = pr.url;
    if (news.length > 0) {
      const payload = {
        commit_id: pr.headSha,
        body,
        event: 'COMMENT' as const,
        comments: news.map((f) => ({
          path: f.path,
          line: f.line,
          side: f.side,
          body: f.body,
        })),
      };
      const review = await ghFetch<{ html_url: string }>(
        `${base}/repos/${pr.owner}/${pr.repo}/pulls/${pr.number}/reviews`,
        token,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
      );
      reviewUrl = review.html_url || pr.url;
    }

    return {
      url: reviewUrl,
      publishedCount: approved.length,
      platform: 'github',
    };
  }
}

function requireToken(auth: AuthContext): string {
  const token = tokenForPlatform(auth, 'github');
  if (!token) {
    throw new Error(
      'GitHub auth missing. Install/login with `gh`, or set GITHUB_TOKEN / PR_REVIEW_GITHUB_TOKEN.',
    );
  }
  return token;
}
