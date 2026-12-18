import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { GitLabProvider } from '../providers/gitlab.js';
import type { AuthContext, PullRequestRef, ReviewFinding } from '../types.js';

describe('GitLabProvider (mocked fetch)', () => {
  const provider = new GitLabProvider();
  const auth: AuthContext = { gitlabToken: 'test-token', gitlabUsername: 'stan' };
  const remote = {
    name: 'origin',
    url: 'https://gitlab.com/acme/app.git',
    platform: 'gitlab' as const,
    owner: 'acme',
    repo: 'app',
    host: 'gitlab.com',
  };

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('lists open MRs', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/merge_requests?')) {
        return new Response(
          JSON.stringify([
            {
              iid: 7,
              title: 'Fix login',
              web_url: 'https://gitlab.com/acme/app/-/merge_requests/7',
              sha: 'abc123',
              source_branch: 'fix',
              target_branch: 'main',
            },
          ]),
          { status: 200 },
        );
      }
      if (url.includes('/commits')) {
        return new Response(JSON.stringify([{ title: 'fix: login', message: 'fix: login' }]), {
          status: 200,
        });
      }
      return new Response('not found', { status: 404 });
    });

    const prs = await provider.listOpenPullRequests(remote, auth);
    expect(prs).toHaveLength(1);
    expect(prs[0].number).toBe(7);
    expect(prs[0].headCommitMessage).toBe('fix: login');
    expect(fetchMock).toHaveBeenCalled();
  });

  it('publishes approved inline comments', async () => {
    const calls: string[] = [];
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      calls.push(`${(init as RequestInit | undefined)?.method ?? 'GET'} ${String(input)}`);
      return new Response(JSON.stringify({ id: 1 }), { status: 200 });
    });

    const pr: PullRequestRef = {
      id: '7',
      number: 7,
      title: 'Fix',
      url: 'https://gitlab.com/acme/app/-/merge_requests/7',
      headSha: 'abc',
      headRef: 'fix',
      baseRef: 'main',
      headCommitMessage: 'fix',
      remoteName: 'origin',
      platform: 'gitlab',
      owner: 'acme',
      repo: 'app',
      host: 'gitlab.com',
    };

    const findings: ReviewFinding[] = [
      {
        localId: '1',
        path: 'src/a.ts',
        line: 10,
        side: 'RIGHT',
        body: 'Consider null check',
        severity: 'suggestion',
        inReplyToId: null,
        source: 'ai',
        triage: 'approved',
      },
    ];

    const result = await provider.publishReview(pr, auth, findings, 'summary');
    expect(result.publishedCount).toBe(1);
    expect(result.platform).toBe('gitlab');
    expect(calls.some((c) => c.includes('/notes'))).toBe(true);
    expect(calls.some((c) => c.includes('/discussions'))).toBe(true);
  });
});
