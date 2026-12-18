import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const execFileAsync = promisify(execFile);

export async function ensureDeltaAvailable(): Promise<string> {
  try {
    const { stdout } = await execFileAsync('delta', ['--version'], {
      timeout: 5_000,
    });
    return stdout.trim();
  } catch {
    throw new Error(
      'delta is required on PATH (https://github.com/dandavison/delta). Install e.g. `brew install git-delta`.',
    );
  }
}

/**
 * Render a unified diff with delta into an ANSI string for terminals.
 * Falls back to raw diff text if delta fails mid-render.
 */
export async function renderDiffWithDelta(
  unifiedDiff: string,
  options?: { width?: number },
): Promise<string> {
  await ensureDeltaAvailable();
  const dir = mkdtempSync(join(tmpdir(), 'pr-review-delta-'));
  const diffPath = join(dir, 'pr.diff');
  try {
    writeFileSync(diffPath, unifiedDiff.endsWith('\n') ? unifiedDiff : unifiedDiff + '\n');
    const { stdout } = await execFileAsync(
      'delta',
      [
        '--side-by-side=false',
        '--paging=never',
        '--width',
        String(options?.width ?? 120),
        diffPath,
      ],
      {
        maxBuffer: 20 * 1024 * 1024,
        env: {
          ...process.env,
          BAT_PAGER: '',
          DELTA_PAGER: '',
        },
      },
    );
    return stdout;
  } catch (err) {
    // delta may exit non-zero for empty diffs; return raw
    return unifiedDiff;
  } finally {
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  }
}

/**
 * Stream the raw unified diff through delta to the current TTY (best for full-screen view).
 */
export function pipeDiffThroughDelta(unifiedDiff: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      'delta',
      ['--paging=never', '--side-by-side=false'],
      {
        stdio: ['pipe', 'inherit', 'inherit'],
        env: { ...process.env, BAT_PAGER: '', DELTA_PAGER: '' },
      },
    );
    child.on('error', reject);
    child.stdin.write(unifiedDiff);
    child.stdin.end();
    child.on('close', (code) => resolve(code ?? 0));
  });
}
