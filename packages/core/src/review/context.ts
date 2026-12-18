import { existsSync, readFileSync } from 'node:fs';
import { join, dirname, basename, extname } from 'node:path';
import type { DiffFile, PullRequestDiff } from '../types.js';

export interface ContextFile {
  path: string;
  content: string;
  reason: string;
}

const MAX_FILES = 12;
const MAX_BYTES_PER_FILE = 24_000;

/**
 * Load related files from the working tree for repo-context mode.
 * Heuristic: siblings in the same directory, and imported/nearby same-extension files.
 */
export function loadRelatedContext(
  cwd: string,
  diff: PullRequestDiff,
): ContextFile[] {
  const out: ContextFile[] = [];
  const seen = new Set<string>();

  for (const file of diff.files) {
    if (file.status === 'removed') continue;
    maybeAdd(cwd, file.path, 'changed in PR', out, seen);

    const dir = dirname(file.path);
    const ext = extname(file.path);
    // sibling index / module files
    for (const sibling of [`index${ext}`, `mod${ext}`, `__init__.py`, 'package.json']) {
      const p = join(dir, sibling).replace(/\\/g, '/');
      if (p !== file.path) {
        maybeAdd(cwd, p, `sibling of ${file.path}`, out, seen);
      }
    }

    // imports mentioned in the patch
    for (const related of extractImportHints(file)) {
      maybeAdd(cwd, related, `import hint from ${file.path}`, out, seen);
    }

    if (out.length >= MAX_FILES) break;
  }

  return out.slice(0, MAX_FILES);
}

function maybeAdd(
  cwd: string,
  relPath: string,
  reason: string,
  out: ContextFile[],
  seen: Set<string>,
): void {
  const normalized = relPath.replace(/^\.\//, '');
  if (seen.has(normalized)) return;
  const abs = join(cwd, normalized);
  if (!existsSync(abs)) return;
  try {
    let content = readFileSync(abs, 'utf8');
    if (content.length > MAX_BYTES_PER_FILE) {
      content = content.slice(0, MAX_BYTES_PER_FILE) + '\n/* truncated */\n';
    }
    seen.add(normalized);
    out.push({ path: normalized, content, reason });
  } catch {
    // ignore unreadable
  }
}

function extractImportHints(file: DiffFile): string[] {
  const hints: string[] = [];
  const dir = dirname(file.path);
  const lines = file.patch.split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++'));

  for (const line of lines) {
    const m =
      line.match(/from ['"](\.[^'"]+)['"]/) ||
      line.match(/import\s+['"](\.[^'"]+)['"]/) ||
      line.match(/require\(['"](\.[^'"]+)['"]\)/);
    if (!m) continue;
    const rel = m[1];
    const resolved = join(dir, rel).replace(/\\/g, '/');
    const base = basename(resolved);
    if (!extname(base)) {
      // try common extensions
      for (const ext of ['.ts', '.tsx', '.js', '.jsx', '.py', '.go']) {
        hints.push(resolved + ext);
      }
    } else {
      hints.push(resolved);
    }
  }
  return hints;
}
