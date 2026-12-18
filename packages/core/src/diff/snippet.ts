export type DiffLineKind = 'meta' | 'hunk' | 'context' | 'add' | 'del' | 'other';

export interface DiffSnippetLine {
  text: string;
  kind: DiffLineKind;
  /** Line number in the new file (RIGHT), if known. */
  newLine: number | null;
  /** Line number in the old file (LEFT), if known. */
  oldLine: number | null;
  isTarget: boolean;
}

export interface DiffSnippet {
  path: string;
  targetLine: number;
  side: 'LEFT' | 'RIGHT';
  lines: DiffSnippetLine[];
  /** True when the target line was found in the diff. */
  found: boolean;
}

/**
 * Extract a focused window of a unified diff around path:line for UI highlighting.
 */
export function extractDiffSnippet(
  rawUnifiedDiff: string,
  path: string,
  targetLine: number,
  side: 'LEFT' | 'RIGHT' = 'RIGHT',
  contextLines = 12,
): DiffSnippet {
  const fileBlocks = splitByFile(rawUnifiedDiff);
  const block =
    fileBlocks.find((b) => pathsMatch(b.path, path)) ??
    fileBlocks.find((b) => pathsMatch(b.oldPath, path));

  if (!block) {
    return { path, targetLine, side, lines: [], found: false };
  }

  const annotated = annotateFileDiff(block.body);
  const targetIdx = annotated.findIndex((l) =>
    side === 'RIGHT'
      ? l.newLine === targetLine && (l.kind === 'add' || l.kind === 'context')
      : l.oldLine === targetLine && (l.kind === 'del' || l.kind === 'context'),
  );

  if (targetIdx < 0) {
    // Fall back: show start of file diff with no highlight
    const lines = annotated.slice(0, contextLines * 2 + 1).map((l) => ({
      ...l,
      isTarget: false,
    }));
    return { path, targetLine, side, lines, found: false };
  }

  const start = Math.max(0, targetIdx - contextLines);
  const end = Math.min(annotated.length, targetIdx + contextLines + 1);
  const lines = annotated.slice(start, end).map((l, i) => ({
    ...l,
    isTarget: start + i === targetIdx,
  }));

  return { path, targetLine, side, lines, found: true };
}

interface FileBlock {
  path: string;
  oldPath: string;
  body: string;
}

function splitByFile(raw: string): FileBlock[] {
  const parts = raw.split(/^diff --git /m).filter(Boolean);
  const out: FileBlock[] = [];
  for (const part of parts) {
    const text = part.startsWith('a/') ? `diff --git ${part}` : `diff --git ${part}`;
    const header = text.match(/^diff --git a\/(.+?) b\/(.+)$/m);
    if (!header) continue;
    out.push({
      oldPath: header[1],
      path: header[2],
      body: text,
    });
  }
  return out;
}

function pathsMatch(a: string | null | undefined, b: string): boolean {
  if (!a) return false;
  const na = a.replace(/^\.\//, '');
  const nb = b.replace(/^\.\//, '');
  return na === nb || na.endsWith('/' + nb) || nb.endsWith('/' + na);
}

function annotateFileDiff(body: string): DiffSnippetLine[] {
  const lines: DiffSnippetLine[] = [];
  let oldLine = 0;
  let newLine = 0;

  for (const raw of body.split('\n')) {
    if (raw.startsWith('@@')) {
      const m = raw.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
      if (m) {
        oldLine = Number(m[1]);
        newLine = Number(m[2]);
      }
      lines.push({
        text: raw,
        kind: 'hunk',
        oldLine: null,
        newLine: null,
        isTarget: false,
      });
      continue;
    }

    if (
      raw.startsWith('diff --git') ||
      raw.startsWith('index ') ||
      raw.startsWith('--- ') ||
      raw.startsWith('+++ ') ||
      raw.startsWith('new file') ||
      raw.startsWith('deleted file') ||
      raw.startsWith('old mode') ||
      raw.startsWith('new mode') ||
      raw.startsWith('similarity index') ||
      raw.startsWith('rename from') ||
      raw.startsWith('rename to')
    ) {
      lines.push({
        text: raw,
        kind: 'meta',
        oldLine: null,
        newLine: null,
        isTarget: false,
      });
      continue;
    }

    if (raw.startsWith('+')) {
      lines.push({
        text: raw,
        kind: 'add',
        oldLine: null,
        newLine,
        isTarget: false,
      });
      newLine += 1;
      continue;
    }

    if (raw.startsWith('-')) {
      lines.push({
        text: raw,
        kind: 'del',
        oldLine,
        newLine: null,
        isTarget: false,
      });
      oldLine += 1;
      continue;
    }

    if (raw.startsWith(' ') || raw === '') {
      lines.push({
        text: raw === '' ? ' ' : raw,
        kind: 'context',
        oldLine,
        newLine,
        isTarget: false,
      });
      oldLine += 1;
      newLine += 1;
      continue;
    }

    lines.push({
      text: raw,
      kind: 'other',
      oldLine: null,
      newLine: null,
      isTarget: false,
    });
  }

  return lines;
}
