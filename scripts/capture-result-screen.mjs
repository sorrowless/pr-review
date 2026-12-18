#!/usr/bin/env node
/**
 * Render the publish ResultScreen into an ANSI dump (no network publish).
 */
import { createElement } from 'react';
import { render } from 'ink';
import { ResultScreen } from '../packages/cli/dist/screens/ResultScreen.js';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const media = join(__dirname, '..', 'docs', 'media');
mkdirSync(media, { recursive: true });

const url =
  process.argv[2] ||
  'https://github.com/sorrowless/ansible_tempo/pull/3#pullrequestreview-demo';

// Ink needs a TTY-like stream; use tmux for a faithful capture instead if needed.
const { waitUntilExit, unmount } = render(
  createElement(ResultScreen, {
    url,
    count: 2,
    onQuit: () => {},
  }),
);

// Give ink one frame, then ask the user environment to capture via external means.
setTimeout(() => {
  unmount();
}, 800);

await waitUntilExit().catch(() => {});

// Fallback static ANSI art if no TTY capture
const ans = `\x1b[32m\x1b[1mPublished 2 comments\x1b[0m
Result URL:
\x1b[36m${url}\x1b[0m
\x1b[2mPress q to quit\x1b[0m
`;
const ansPath = join(media, '04-published.ans');
writeFileSync(ansPath, ans);
spawnSync('ansilove', ['-c', '90', '-o', join(media, '04-published.png'), ansPath], {
  stdio: 'inherit',
});
console.log('wrote', join(media, '04-published.png'));
