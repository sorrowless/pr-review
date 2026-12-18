import type {
  AuthContext,
  DiffFile,
  ExistingComment,
  PublishResult,
  PullRequestDiff,
  PullRequestRef,
  ReviewFinding,
} from '../types.js';
import type { GitRemote } from '../types.js';

export interface PlatformProvider {
  readonly platform: 'github' | 'gitlab';

  listOpenPullRequests(
    remote: GitRemote,
    auth: AuthContext,
  ): Promise<PullRequestRef[]>;

  getDiff(
    pr: PullRequestRef,
    auth: AuthContext,
  ): Promise<PullRequestDiff>;

  listComments(
    pr: PullRequestRef,
    auth: AuthContext,
  ): Promise<ExistingComment[]>;

  publishReview(
    pr: PullRequestRef,
    auth: AuthContext,
    findings: ReviewFinding[],
    body?: string,
  ): Promise<PublishResult>;
}

export function parseUnifiedDiff(raw: string): DiffFile[] {
  const files: DiffFile[] = [];
  const chunks = raw.split(/^diff --git /m).filter(Boolean);

  for (const chunk of chunks) {
    const text = chunk.startsWith('a/') ? `diff --git ${chunk}` : `diff --git ${chunk}`;
    const header = text.match(/^diff --git a\/(.+?) b\/(.+)$/m);
    if (!header) continue;

    const oldPath = header[1];
    const newPath = header[2];
    let status: DiffFile['status'] = 'modified';
    if (/^new file mode/m.test(text)) status = 'added';
    else if (/^deleted file mode/m.test(text)) status = 'removed';
    else if (/^rename from/m.test(text)) status = 'renamed';

    const patchStart = text.search(/^@@/m);
    const patch = patchStart >= 0 ? text.slice(patchStart) : '';

    files.push({
      path: status === 'removed' ? oldPath : newPath,
      oldPath: oldPath !== newPath ? oldPath : undefined,
      status,
      patch,
    });
  }

  return files;
}
