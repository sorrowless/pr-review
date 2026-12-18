import type {
  AppConfig,
  AuthContext,
  ExistingComment,
  PublishResult,
  PullRequestDiff,
  PullRequestRef,
  ReviewFinding,
  ReviewResult,
} from './types.js';
import { assertLlmConfigured } from './config.js';
import { ensureGitRepo, listGitRemotes } from './git/remotes.js';
import { resolveAuth } from './providers/auth.js';
import { getProvider, listAllOpenPullRequests } from './providers/index.js';
import { chooseReviewMode } from './review/mode.js';
import { loadRelatedContext } from './review/context.js';
import { runAiReview } from './llm/review.js';
import { approvedFindings, createFinding } from './comments/model.js';
import { ensureDeltaAvailable } from './delta.js';

export interface ReviewSession {
  pr: PullRequestRef;
  diff: PullRequestDiff;
  existingComments: ExistingComment[];
  review: ReviewResult;
  findings: ReviewFinding[];
  auth: AuthContext;
  cwd: string;
}

export async function discoverPullRequests(
  cwd = process.cwd(),
  config: AppConfig,
): Promise<{ auth: AuthContext; prs: PullRequestRef[] }> {
  await ensureGitRepo(cwd);
  await ensureDeltaAvailable();
  const auth = await resolveAuth(config);
  const remotes = await listGitRemotes(cwd);
  if (remotes.length === 0) {
    throw new Error('No git remotes found in this repository.');
  }
  const prs = await listAllOpenPullRequests(remotes, auth);
  return { auth, prs };
}

export async function startReviewSession(options: {
  cwd?: string;
  config: AppConfig;
  auth: AuthContext;
  pr: PullRequestRef;
  onProgress?: (message: string) => void;
}): Promise<ReviewSession> {
  const cwd = options.cwd ?? process.cwd();
  const { config, auth, pr, onProgress } = options;
  assertLlmConfigured(config);

  const provider = getProvider(pr.platform);
  onProgress?.('Fetching diff…');
  const diff = await provider.getDiff(pr, auth);

  onProgress?.('Loading existing comments…');
  const existingComments = await provider.listComments(pr, auth);

  const mode = chooseReviewMode(diff);
  onProgress?.(`Review mode: ${mode}`);

  let contextFiles = undefined;
  if (mode === 'repo-context') {
    onProgress?.('Loading related files from working tree…');
    contextFiles = loadRelatedContext(cwd, diff);
  }

  onProgress?.(
    `Running AI review (${config.llm.model}, lang=${config.review.commentLanguage})…`,
  );
  const review = await runAiReview({
    config: config.llm,
    pr,
    diff,
    mode,
    existingComments,
    contextFiles,
    commentLanguage: config.review.commentLanguage,
  });

  // Attach reply stubs for owned comments so the user can reply in triage
  const replySlots: ReviewFinding[] = existingComments
    .filter((c) => c.isOwnedByCurrentUser && c.path && c.line != null)
    .map((c) =>
      createFinding({
        localId: `reply-slot-${c.id}`,
        path: c.path!,
        line: c.line!,
        side: c.side ?? 'RIGHT',
        body: `(reply to your comment) ${c.body.slice(0, 80)}…`,
        severity: 'info',
        inReplyToId: c.id,
        source: 'user',
        triage: 'pending',
      }),
    );

  // AI findings that already target a reply keep inReplyToId; slot placeholders
  // are only useful when user edits them — mark rejected by default so they
  // don't publish empty shells unless edited+approved.
  const slots = replySlots.map((s) => ({ ...s, triage: 'rejected' as const }));

  return {
    pr,
    diff,
    existingComments,
    review,
    findings: [...review.findings, ...slots],
    auth,
    cwd,
  };
}

export async function publishApproved(
  session: ReviewSession,
  findings: ReviewFinding[],
  summaryBody?: string,
): Promise<PublishResult> {
  const toPublish = approvedFindings(findings).filter((f) => f.body.trim().length > 0);
  if (toPublish.length === 0) {
    throw new Error('No approved comments to publish.');
  }
  const provider = getProvider(session.pr.platform);
  return provider.publishReview(
    session.pr,
    session.auth,
    toPublish,
    summaryBody ?? session.review.summary,
  );
}
