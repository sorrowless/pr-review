#!/usr/bin/env node
import { createElement } from 'react';
import { render } from 'ink';
import { App } from './app.js';
import {
  ensureExampleConfig,
  loadConfig,
  defaultConfigPath,
  discoverPullRequests,
} from '@pr-review/core';

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    printHelp();
    process.exit(0);
  }
  if (args.includes('--version') || args.includes('-v')) {
    console.log('pr-review 0.1.0');
    process.exit(0);
  }

  ensureExampleConfig();
  const config = loadConfig();

  if (args.includes('--list')) {
    const { prs } = await discoverPullRequests(process.cwd(), config);
    if (prs.length === 0) {
      console.log('No open PRs/MRs found.');
      process.exit(0);
    }
    for (const pr of prs) {
      console.log(
        `#${pr.number}\t${pr.title}\t${pr.headCommitMessage}\t${pr.remoteName}@${pr.platform}\t${pr.url}`,
      );
    }
    process.exit(0);
  }

  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    console.error(
      'Interactive TUI requires a TTY. Use `pr-review --list` for a non-interactive PR listing, or run in a real terminal.',
    );
    process.exit(1);
  }

  const { waitUntilExit } = render(
    createElement(App, { config, cwd: process.cwd() }),
  );
  await waitUntilExit();
}

function printHelp(): void {
  console.log(`pr-review — AI-assisted PR/MR review with human triage

Usage:
  pr-review              Run interactive review in the current git repo
  pr-review --list       List open PRs/MRs (non-interactive)
  pr-review --help       Show help
  pr-review --version    Show version

Config: ${defaultConfigPath()}
Env:    PR_REVIEW_API_KEY, PR_REVIEW_BASE_URL, PR_REVIEW_MODEL
        PR_REVIEW_COMMENT_LANGUAGE (or PR_REVIEW_LANGUAGE)
        PR_REVIEW_EDITOR / VISUAL / EDITOR
        GITHUB_TOKEN / GITLAB_TOKEN (or gh / glab auth)

Requires: delta on PATH, Node 20+, git remotes for GitHub and/or GitLab
`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
