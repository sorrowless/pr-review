import { describe, expect, it } from '@jest/globals';
import { guessPlatform, parseRemoteUrl, selectRemotesForListing } from '../git/remotes.js';
import type { GitRemote } from '../types.js';
import { chooseReviewMode } from '../review/mode.js';
import { parseUnifiedDiff } from '../providers/types.js';

describe('parseRemoteUrl', () => {
  it('parses GitHub SSH', () => {
    expect(parseRemoteUrl('git@github.com:sorrowless/pr-review.git')).toEqual({
      platform: 'github',
      host: 'github.com',
      owner: 'sorrowless',
      repo: 'pr-review',
    });
  });

  it('parses GitLab HTTPS', () => {
    expect(parseRemoteUrl('https://gitlab.com/group/project.git')).toEqual({
      platform: 'gitlab',
      host: 'gitlab.com',
      owner: 'group',
      repo: 'project',
    });
  });
});

describe('guessPlatform', () => {
  it('detects github and gitlab', () => {
    expect(guessPlatform('github.com')).toBe('github');
    expect(guessPlatform('gitlab.com')).toBe('gitlab');
    expect(guessPlatform('example.com')).toBeNull();
  });
});

describe('selectRemotesForListing', () => {
  it('returns all forge remotes when multiple', () => {
    const remotes: GitRemote[] = [
      {
        name: 'origin',
        url: 'git@github.com:a/b.git',
        platform: 'github',
        owner: 'a',
        repo: 'b',
        host: 'github.com',
      },
      {
        name: 'gitlab',
        url: 'git@gitlab.com:a/b.git',
        platform: 'gitlab',
        owner: 'a',
        repo: 'b',
        host: 'gitlab.com',
      },
    ];
    expect(selectRemotesForListing(remotes)).toHaveLength(2);
  });
});

describe('chooseReviewMode', () => {
  it('uses diff-only for small patches', () => {
    const mode = chooseReviewMode({
      rawUnifiedDiff: 'x'.repeat(100),
      files: [
        { path: 'src/a.ts', status: 'modified', patch: '@@' },
      ],
    });
    expect(mode).toBe('diff-only');
  });

  it('uses repo-context for renames', () => {
    const mode = chooseReviewMode({
      rawUnifiedDiff: 'x',
      files: [{ path: 'b.ts', oldPath: 'a.ts', status: 'renamed', patch: '' }],
    });
    expect(mode).toBe('repo-context');
  });
});

describe('parseUnifiedDiff', () => {
  it('parses a simple diff', () => {
    const raw = `diff --git a/foo.ts b/foo.ts
index 111..222 100644
--- a/foo.ts
+++ b/foo.ts
@@ -1,1 +1,2 @@
 line
+added
`;
    const files = parseUnifiedDiff(raw);
    expect(files).toHaveLength(1);
    expect(files[0].path).toBe('foo.ts');
    expect(files[0].status).toBe('modified');
  });
});
