import type { PullRequestDiff, ReviewMode } from '../types.js';

const SMALL_FILE_THRESHOLD = 4;
const SMALL_PATCH_CHARS = 12_000;

/**
 * Heuristic: small/local diffs → diff-only; renames, many files, or large patches → repo-context.
 */
export function chooseReviewMode(diff: PullRequestDiff): ReviewMode {
  const { files } = diff;
  if (files.length === 0) {
    return 'diff-only';
  }

  const hasRename = files.some((f) => f.status === 'renamed');
  const manyFiles = files.length > SMALL_FILE_THRESHOLD;
  const largePatch = diff.rawUnifiedDiff.length > SMALL_PATCH_CHARS;
  const touchesApiSurface = files.some((f) =>
    /(^|\/)(api|routes|controllers|services|providers)\//i.test(f.path) ||
    /\.(proto|graphql|openapi\.(ya?ml|json))$/i.test(f.path),
  );

  if (hasRename || manyFiles || largePatch || touchesApiSurface) {
    return 'repo-context';
  }
  return 'diff-only';
}
