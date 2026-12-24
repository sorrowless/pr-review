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

interface GlMr {
  iid: number;
  title: string;
  web_url: string;
  sha: string;
  source_branch: string;
  target_branch: string;
  diff_refs?: {
    base_sha?: string;
    start_sha?: string;
    head_sha?: string;
  };
}

interface GlCommit {
  title: string;
  message: string;
}

interface GlNote {
  id: number;
  body: string;
  author: { username: string; id: number };
  created_at: string;
  system?: boolean;
  type?: string | null;
  position?: {
    new_path?: string;
    old_path?: string;
    new_line?: number | null;
    old_line?: number | null;
  } | null;
}

function apiBase(host: string): string {
  return `https://${host}/api/v4`;
}

function projectPath(owner: string, repo: string): string {
  return encodeURIComponent(`${owner}/${repo}`);
}

async function glFetch<T>(
  url: string,
  token: string,
  init?: RequestInit,
): Promise<T> {
  const res = await fetchOrThrow(
    url,
    {
      ...init,
      headers: {
        'PRIVATE-TOKEN': token,
        'User-Agent': 'pr-review',
        ...(init?.headers ?? {}),
      },
    },
    'GitLab API',
    'pr',
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`PR/MR data fetch failed (GitLab API ${res.status}): ${text.slice(0, 400)}`);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

export class GitLabProvider implements PlatformProvider {
  readonly platform = 'gitlab' as const;

  async listOpenPullRequests(
    remote: GitRemote,
    auth: AuthContext,
  ): Promise<PullRequestRef[]> {
    const token = requireToken(auth);
    const host = remote.host!;
    const owner = remote.owner!;
    const repo = remote.repo!;
    const base = apiBase(host);
    const project = projectPath(owner, repo);

    const mrs = await glFetch<GlMr[]>(
      `${base}/projects/${project}/merge_requests?state=opened&per_page=50`,
      token,
    );

    const out: PullRequestRef[] = [];
    for (const mr of mrs) {
      let headCommitMessage = '(unknown)';
      try {
        const commits = await glFetch<GlCommit[]>(
          `${base}/projects/${project}/merge_requests/${mr.iid}/commits`,
          token,
        );
        const first = commits[0];
        if (first) {
          headCommitMessage = (first.title || first.message).split('\n')[0];
        }
      } catch {
        // keep placeholder
      }

      out.push({
        id: String(mr.iid),
        number: mr.iid,
        title: mr.title,
        url: mr.web_url,
        headSha: mr.diff_refs?.head_sha || mr.sha,
        baseSha: mr.diff_refs?.base_sha,
        startSha: mr.diff_refs?.start_sha,
        headRef: mr.source_branch,
        baseRef: mr.target_branch,
        headCommitMessage,
        remoteName: remote.name,
        platform: 'gitlab',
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
    const project = projectPath(pr.owner, pr.repo);
    // GitLab returns changes JSON; also request raw diffs via compare when needed.
    const data = await glFetch<{
      changes: Array<{
        old_path: string;
        new_path: string;
        diff: string;
        new_file: boolean;
        deleted_file: boolean;
        renamed_file: boolean;
      }>;
    }>(`${base}/projects/${project}/merge_requests/${pr.number}/changes`, token);

    const parts: string[] = [];
    for (const c of data.changes) {
      parts.push(
        `diff --git a/${c.old_path} b/${c.new_path}\n` +
          (c.new_file ? 'new file mode 100644\n' : '') +
          (c.deleted_file ? 'deleted file mode 100644\n' : '') +
          (c.renamed_file ? `rename from ${c.old_path}\nrename to ${c.new_path}\n` : '') +
          (c.diff.startsWith('@@') || c.diff.startsWith('---')
            ? c.diff
            : `--- a/${c.old_path}\n+++ b/${c.new_path}\n${c.diff}`),
      );
    }
    const rawUnifiedDiff = parts.join('\n');
    return {
      rawUnifiedDiff,
      files: parseUnifiedDiff(rawUnifiedDiff).length
        ? parseUnifiedDiff(rawUnifiedDiff)
        : data.changes.map((c) => ({
            path: c.deleted_file ? c.old_path : c.new_path,
            oldPath: c.old_path !== c.new_path ? c.old_path : undefined,
            status: c.new_file
              ? ('added' as const)
              : c.deleted_file
                ? ('removed' as const)
                : c.renamed_file
                  ? ('renamed' as const)
                  : ('modified' as const),
            patch: c.diff,
          })),
    };
  }

  async listComments(
    pr: PullRequestRef,
    auth: AuthContext,
  ): Promise<ExistingComment[]> {
    const token = requireToken(auth);
    const base = apiBase(pr.host);
    const project = projectPath(pr.owner, pr.repo);
    const me = currentUserForPlatform(auth, 'gitlab')?.toLowerCase();
    const notes = await glFetch<GlNote[]>(
      `${base}/projects/${project}/merge_requests/${pr.number}/notes?per_page=100`,
      token,
    );

    return notes
      .filter((n) => !n.system)
      .map((n) => {
        const pos = n.position;
        const line = pos?.new_line ?? pos?.old_line ?? null;
        return {
          id: String(n.id),
          body: n.body,
          path: pos?.new_path ?? pos?.old_path ?? null,
          line,
          side: (pos?.new_line != null ? 'RIGHT' : pos?.old_line != null ? 'LEFT' : null) as
            | 'LEFT'
            | 'RIGHT'
            | null,
          authorLogin: n.author.username,
          authorId: String(n.author.id),
          isOwnedByCurrentUser: Boolean(
            me && n.author.username.toLowerCase() === me,
          ),
          inReplyToId: null,
          url: `${pr.url}#note_${n.id}`,
          createdAt: n.created_at,
        };
      });
  }

  async publishReview(
    pr: PullRequestRef,
    auth: AuthContext,
    findings: ReviewFinding[],
    body = 'Reviewed with pr-review',
  ): Promise<PublishResult> {
    const token = requireToken(auth);
    const base = apiBase(pr.host);
    const project = projectPath(pr.owner, pr.repo);
    const approved = findings.filter((f) => f.triage === 'approved' || f.triage === 'edited');

    // Discussion note as summary
    if (body) {
      await glFetch(`${base}/projects/${project}/merge_requests/${pr.number}/notes`, token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body }),
      });
    }

    for (const f of approved) {
      if (f.inReplyToId) {
        await glFetch(
          `${base}/projects/${project}/merge_requests/${pr.number}/discussions/${f.inReplyToId}/notes`,
          token,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ body: f.body }),
          },
        );
        continue;
      }

      // Inline note via discussions API (requires accurate diff_refs when available)
      await glFetch(
        `${base}/projects/${project}/merge_requests/${pr.number}/discussions`,
        token,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            body: f.body,
            position: {
              position_type: 'text',
              base_sha: pr.baseSha || pr.headSha,
              start_sha: pr.startSha || pr.baseSha || pr.headSha,
              head_sha: pr.headSha,
              new_path: f.path,
              old_path: f.path,
              new_line: f.side === 'RIGHT' ? f.line : null,
              old_line: f.side === 'LEFT' ? f.line : null,
            },
          }),
        },
      );
    }

    return {
      url: pr.url,
      publishedCount: approved.length,
      platform: 'gitlab',
    };
  }
}

function requireToken(auth: AuthContext): string {
  const token = tokenForPlatform(auth, 'gitlab');
  if (!token) {
    throw new Error(
      'GitLab auth missing. Install/login with `glab`, or set GITLAB_TOKEN / PR_REVIEW_GITLAB_TOKEN.',
    );
  }
  return token;
}
