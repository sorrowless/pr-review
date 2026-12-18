import { randomUUID } from 'node:crypto';
import type {
  ExistingComment,
  ReviewFinding,
  TriageStatus,
} from '../types.js';

export function existingToFindings(comments: ExistingComment[]): ReviewFinding[] {
  return comments
    .filter((c) => c.path && c.line != null)
    .map((c) => ({
      localId: `existing-${c.id}`,
      path: c.path!,
      line: c.line!,
      side: c.side ?? 'RIGHT',
      body: c.body,
      severity: 'info' as const,
      inReplyToId: c.isOwnedByCurrentUser ? c.id : c.inReplyToId,
      source: 'existing' as const,
      triage: 'pending' as TriageStatus,
    }));
}

export function createFinding(
  partial: Omit<ReviewFinding, 'localId' | 'triage'> & {
    localId?: string;
    triage?: TriageStatus;
  },
): ReviewFinding {
  return {
    localId: partial.localId ?? randomUUID(),
    path: partial.path,
    line: partial.line,
    side: partial.side,
    body: partial.body,
    severity: partial.severity,
    inReplyToId: partial.inReplyToId,
    source: partial.source,
    triage: partial.triage ?? 'pending',
  };
}

export function setTriage(
  findings: ReviewFinding[],
  localId: string,
  triage: TriageStatus,
  body?: string,
): ReviewFinding[] {
  return findings.map((f) => {
    if (f.localId !== localId) return f;
    return {
      ...f,
      triage,
      body: body ?? f.body,
    };
  });
}

export function approvedFindings(findings: ReviewFinding[]): ReviewFinding[] {
  return findings.filter((f) => f.triage === 'approved' || f.triage === 'edited');
}

/** Merge AI findings with reply-capable existing comments owned by the user. */
export function mergeFindings(
  ai: ReviewFinding[],
  existing: ExistingComment[],
): ReviewFinding[] {
  const owned = existing.filter((c) => c.isOwnedByCurrentUser && c.path && c.line != null);
  const replyTargets = owned.map((c) =>
    createFinding({
      localId: `reply-to-${c.id}`,
      path: c.path!,
      line: c.line!,
      side: c.side ?? 'RIGHT',
      body: '',
      severity: 'info',
      inReplyToId: c.id,
      source: 'user',
      triage: 'pending',
    }),
  );
  // Only surface empty reply slots in triage if user navigates to them; AI findings first.
  return [...ai, ...replyTargets.filter((r) => r.body.length > 0)];
}
