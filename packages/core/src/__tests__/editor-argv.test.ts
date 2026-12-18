import { describe, expect, it } from '@jest/globals';

/** Mirror of cli splitEditorCommand — keep in sync for pure argv parsing tests. */
function splitEditorCommand(command: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < command.length; i++) {
    const ch = command[i];
    if (quote) {
      if (ch === quote) quote = null;
      else cur += ch;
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

describe('splitEditorCommand', () => {
  it('parses simple and multi-arg editors', () => {
    expect(splitEditorCommand('nvim')).toEqual(['nvim']);
    expect(splitEditorCommand('code --wait')).toEqual(['code', '--wait']);
    expect(splitEditorCommand("vim -f")).toEqual(['vim', '-f']);
  });
});
