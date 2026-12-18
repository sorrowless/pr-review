import { randomUUID } from 'node:crypto';
import type {
  ExistingComment,
  LlmConfig,
  PullRequestDiff,
  PullRequestRef,
  ReviewFinding,
  ReviewMode,
  ReviewResult,
} from '../types.js';
import { chatCompletion } from './client.js';
import type { ContextFile } from '../review/context.js';

interface LlmFindingJson {
  path: string;
  line: number;
  side?: 'LEFT' | 'RIGHT';
  body: string;
  severity?: 'info' | 'suggestion' | 'warning' | 'critical';
  in_reply_to_id?: string | null;
}

interface LlmReviewJson {
  summary?: string;
  findings?: LlmFindingJson[];
}

export async function runAiReview(options: {
  config: LlmConfig;
  pr: PullRequestRef;
  diff: PullRequestDiff;
  mode: ReviewMode;
  existingComments: ExistingComment[];
  contextFiles?: ContextFile[];
}): Promise<ReviewResult> {
  const { config, pr, diff, mode, existingComments, contextFiles = [] } = options;

  const system = `You are a senior code reviewer. Review the pull/merge request diff and return JSON only.
Schema:
{
  "summary": "short overall summary",
  "findings": [
    {
      "path": "file path",
      "line": 123,
      "side": "RIGHT",
      "body": "inline review comment markdown",
      "severity": "info|suggestion|warning|critical",
      "in_reply_to_id": null
    }
  ]
}
Rules:
- Prefer actionable, specific comments tied to lines in the diff.
- Do not invent files/lines not present in the diff.
- If existing comments already cover an issue, either skip or set in_reply_to_id to that comment id when adding nuance.
- You may suggest replies to the current user's own comments via in_reply_to_id.
- Keep findings focused; typically 0–12 items.
- side is usually RIGHT (new file side).`;

  const existingBlock =
    existingComments.length === 0
      ? 'No existing review comments.'
      : existingComments
          .map(
            (c) =>
              `- id=${c.id} author=${c.authorLogin} owned=${c.isOwnedByCurrentUser} path=${c.path ?? '-'} line=${c.line ?? '-'} body=${JSON.stringify(c.body)}`,
          )
          .join('\n');

  const contextBlock =
    mode === 'repo-context' && contextFiles.length > 0
      ? contextFiles
          .map(
            (f) =>
              `### ${f.path} (${f.reason})\n\`\`\`\n${f.content}\n\`\`\``,
          )
          .join('\n\n')
      : '(diff-only mode; no extra files)';

  const user = `PR/MR #${pr.number}: ${pr.title}
Platform: ${pr.platform}
Remote: ${pr.remoteName} (${pr.host}/${pr.owner}/${pr.repo})
Head: ${pr.headSha} — ${pr.headCommitMessage}
Review mode: ${mode}

## Existing comments
${existingBlock}

## Related codebase context
${contextBlock}

## Unified diff
\`\`\`diff
${diff.rawUnifiedDiff.slice(0, 120_000)}
\`\`\`
`;

  const completion = await chatCompletion(config, [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ]);

  const parsed = parseReviewJson(completion.content);
  const findings: ReviewFinding[] = (parsed.findings ?? [])
    .filter((f) => f.path && typeof f.line === 'number' && f.body)
    .map((f) => ({
      localId: randomUUID(),
      path: f.path,
      line: f.line,
      side: f.side === 'LEFT' ? 'LEFT' : 'RIGHT',
      body: f.body.trim(),
      severity: f.severity ?? 'suggestion',
      inReplyToId: f.in_reply_to_id ?? null,
      source: 'ai' as const,
      triage: 'pending' as const,
    }));

  return {
    mode,
    findings,
    summary: parsed.summary ?? 'Review complete.',
    model: completion.model,
  };
}

function parseReviewJson(content: string): LlmReviewJson {
  try {
    return JSON.parse(content) as LlmReviewJson;
  } catch {
    const match = content.match(/\{[\s\S]*\}/);
    if (!match) {
      return { summary: content.slice(0, 500), findings: [] };
    }
    try {
      return JSON.parse(match[0]) as LlmReviewJson;
    } catch {
      return { summary: content.slice(0, 500), findings: [] };
    }
  }
}
