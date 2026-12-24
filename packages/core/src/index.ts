export type * from './types.js';

export {
  loadConfig,
  defaultConfigPath,
  ensureExampleConfig,
  assertLlmConfigured,
  requiresLlmApiKey,
  resolveJsonMode,
  DEFAULT_BASE_URL,
  DEFAULT_MAX_TOKENS,
  DEFAULT_COMMENT_LANGUAGE,
} from './config.js';

export {
  parseRemoteUrl,
  guessPlatform,
  listGitRemotes,
  selectRemotesForListing,
  ensureGitRepo,
} from './git/remotes.js';

export { resolveAuth, tokenForPlatform, currentUserForPlatform } from './providers/auth.js';
export {
  getProvider,
  listAllOpenPullRequests,
  GitHubProvider,
  GitLabProvider,
  parseUnifiedDiff,
} from './providers/index.js';
export type { PlatformProvider } from './providers/index.js';

export { chooseReviewMode } from './review/mode.js';
export { loadRelatedContext } from './review/context.js';
export type { ContextFile } from './review/context.js';

export { chatCompletion, isStructuredOutputFailure } from './llm/client.js';
export type { ChatMessage, ChatCompletionResult } from './llm/client.js';
export { runAiReview, languageInstruction } from './llm/review.js';
export { parseReviewJson, extractBalancedObject } from './llm/parseReviewJson.js';

export {
  existingToFindings,
  createFinding,
  setTriage,
  approvedFindings,
  mergeFindings,
} from './comments/model.js';

export {
  ensureDeltaAvailable,
  renderDiffWithDelta,
  pipeDiffThroughDelta,
} from './delta.js';

export { extractDiffSnippet } from './diff/snippet.js';
export type { DiffSnippet, DiffSnippetLine, DiffLineKind } from './diff/snippet.js';

export {
  discoverPullRequests,
  startReviewSession,
  publishApproved,
} from './workflow.js';
export type { ReviewSession } from './workflow.js';

export { describeError, fetchOrThrow, isUnreachableError } from './errors.js';
export type { FetchKind } from './errors.js';
