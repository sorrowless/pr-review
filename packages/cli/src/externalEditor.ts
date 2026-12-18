import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export function resolveEditor(configured?: string): string {
  return (
    configured?.trim() ||
    process.env.PR_REVIEW_EDITOR?.trim() ||
    process.env.VISUAL?.trim() ||
    process.env.EDITOR?.trim() ||
    'nano'
  );
}

/** Split a command string into argv (supports simple quotes). */
export function splitEditorCommand(command: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < command.length; i++) {
    const ch = command[i];
    if (quote) {
      if (ch === quote) {
        quote = null;
      } else {
        cur += ch;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (/\s/.test(ch)) {
      if (cur) {
        out.push(cur);
        cur = '';
      }
      continue;
    }
    cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}

/**
 * Open `initial` text in the user's editor and return the saved contents.
 * Releases stdin raw mode so Ink / TUI does not fight the editor.
 */
export async function editInExternalEditor(
  initial: string,
  configuredEditor?: string,
): Promise<string> {
  const editor = resolveEditor(configuredEditor);
  const argv = splitEditorCommand(editor);
  if (argv.length === 0) {
    throw new Error('No editor configured. Set review.editor, PR_REVIEW_EDITOR, VISUAL, or EDITOR.');
  }

  const dir = mkdtempSync(join(tmpdir(), 'pr-review-edit-'));
  const file = join(dir, 'comment.md');
  const seed = initial.startsWith('(reply to') ? '' : initial;
  writeFileSync(file, seed.endsWith('\n') || seed.length === 0 ? seed : seed + '\n', 'utf8');

  const wasRaw =
    process.stdin.isTTY &&
    typeof (process.stdin as NodeJS.ReadStream & { isRaw?: boolean }).isRaw === 'boolean'
      ? (process.stdin as NodeJS.ReadStream & { isRaw?: boolean }).isRaw
      : false;

  if (process.stdin.isTTY && typeof process.stdin.setRawMode === 'function') {
    process.stdin.setRawMode(false);
  }

  // Clear Ink frame so the editor starts on a clean screen.
  process.stdout.write('\n');

  try {
    const code = await new Promise<number>((resolve, reject) => {
      const child = spawn(argv[0], [...argv.slice(1), file], {
        stdio: 'inherit',
        env: process.env,
      });
      child.on('error', (err) => {
        reject(
          new Error(
            `Failed to launch editor \`${argv[0]}\`: ${err.message}. Set review.editor / $EDITOR.`,
          ),
        );
      });
      child.on('close', (c) => resolve(c ?? 1));
    });

    if (code !== 0) {
      throw new Error(`Editor exited with code ${code} (file not applied).`);
    }

    return readFileSync(file, 'utf8').replace(/\s+$/u, '').replace(/^\uFEFF/, '');
  } finally {
    if (process.stdin.isTTY && typeof process.stdin.setRawMode === 'function' && wasRaw) {
      process.stdin.setRawMode(true);
    }
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  }
}
