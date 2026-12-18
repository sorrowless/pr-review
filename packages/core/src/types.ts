/** Platform hosting the pull/merge request. */
export type Platform = 'github' | 'gitlab';

/** How much codebase context to send to the LLM. */
export type ReviewMode = 'diff-only' | 'repo-context';

export type CommentSeverity = 'info' | 'suggestion' | 'warning' | 'critical';

export type TriageStatus = 'pending' | 'approved' | 'rejected' | 'edited';

export interface GitRemote {
  name: string;
  url: string;
  platform: Platform | null;
  owner: string | null;
  repo: string | null;
  host: string | null;
}

export interface PullRequestRef {
  id: string;
  number: number;
  title: string;
  url: string;
  headSha: string;
  /** GitLab diff position helpers; GitHub may leave these unset. */
  baseSha?: string;
  startSha?: string;
  headRef: string;
  baseRef: string;
  headCommitMessage: string;
  remoteName: string;
  platform: Platform;
  owner: string;
  repo: string;
  host: string;
}

export interface DiffFile {
  path: string;
  oldPath?: string;
  status: 'added' | 'modified' | 'removed' | 'renamed';
  patch: string;
}

export interface PullRequestDiff {
  files: DiffFile[];
  rawUnifiedDiff: string;
}

export interface ExistingComment {
  id: string;
  body: string;
  path: string | null;
  line: number | null;
  side: 'LEFT' | 'RIGHT' | null;
  authorLogin: string;
  authorId: string;
  isOwnedByCurrentUser: boolean;
  inReplyToId: string | null;
  url: string | null;
  createdAt: string;
}

export interface ReviewFinding {
  /** Temporary local id before publish. */
  localId: string;
  path: string;
  line: number;
  side: 'LEFT' | 'RIGHT';
  body: string;
  severity: CommentSeverity;
  /** When set, this finding replies to an existing thread. */
  inReplyToId: string | null;
  source: 'ai' | 'existing' | 'user';
  triage: TriageStatus;
}

export interface ReviewResult {
  mode: ReviewMode;
  findings: ReviewFinding[];
  summary: string;
  model: string;
}

export interface LlmConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  /**
   * Completion output budget (`max_tokens`).
   * Use `0` to omit the field and let the provider decide (useful for local models).
   */
  maxTokens: number;
  /**
   * When true, send OpenAI `response_format: { type: "json_object" }`.
   * Default: true for api.openai.com, false for custom/local endpoints
   * (many local gateways fail with structured_output_failed on near-JSON).
   */
  jsonMode: boolean;
}

export interface ReviewConfig {
  /**
   * Language for AI summary and inline comments (e.g. "en", "ru", "Russian").
   * Default: English.
   */
  commentLanguage: string;
  /**
   * External editor command for multi-line comment edits
   * (e.g. "nvim", "code --wait"). Falls back to $VISUAL / $EDITOR / nano.
   */
  editor?: string;
}

export interface AppConfig {
  llm: LlmConfig;
  review: ReviewConfig;
  githubToken?: string;
  gitlabToken?: string;
}

export interface PublishResult {
  url: string;
  publishedCount: number;
  platform: Platform;
}

export interface AuthContext {
  githubToken?: string;
  gitlabToken?: string;
  githubLogin?: string;
  gitlabUsername?: string;
}
