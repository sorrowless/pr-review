import React, { useCallback, useEffect, useState } from 'react';
import { Box, Text, useApp, useInput } from 'ink';
import type {
  AppConfig,
  AuthContext,
  PullRequestRef,
  ReviewFinding,
  ReviewSession,
} from '@pr-review/core';
import {
  discoverPullRequests,
  startReviewSession,
  publishApproved,
  setTriage,
  renderDiffWithDelta,
} from '@pr-review/core';
import { PrPicker } from './screens/PrPicker.js';
import { StatusScreen } from './screens/StatusScreen.js';
import { TriageScreen } from './screens/TriageScreen.js';
import { ResultScreen } from './screens/ResultScreen.js';

type Phase =
  | 'loading-prs'
  | 'pick-pr'
  | 'reviewing'
  | 'showing-diff'
  | 'triage'
  | 'publishing'
  | 'done'
  | 'error';

export function App(props: { config: AppConfig; cwd: string }): React.ReactElement {
  const { config, cwd } = props;
  const { exit } = useApp();
  const [phase, setPhase] = useState<Phase>('loading-prs');
  const [status, setStatus] = useState('Discovering remotes and open PRs/MRs…');
  const [error, setError] = useState<string | null>(null);
  const [auth, setAuth] = useState<AuthContext | null>(null);
  const [prs, setPrs] = useState<PullRequestRef[]>([]);
  const [session, setSession] = useState<ReviewSession | null>(null);
  const [findings, setFindings] = useState<ReviewFinding[]>([]);
  const [deltaDiff, setDeltaDiff] = useState<string>('');
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [publishedCount, setPublishedCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { auth: a, prs: list } = await discoverPullRequests(cwd, config);
        if (cancelled) return;
        setAuth(a);
        setPrs(list);
        if (list.length === 0) {
          setError('No open PRs/MRs found on GitHub/GitLab remotes.');
          setPhase('error');
          return;
        }
        setPhase('pick-pr');
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : String(err));
        setPhase('error');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [cwd, config]);

  const onSelectPr = useCallback(
    async (pr: PullRequestRef) => {
      if (!auth) return;
      setPhase('reviewing');
      setStatus(`Starting review for #${pr.number}…`);
      try {
        const s = await startReviewSession({
          cwd,
          config,
          auth,
          pr,
          onProgress: (m) => setStatus(m),
        });
        setSession(s);
        setFindings(s.findings);
        setStatus('Rendering diff with delta…');
        setPhase('showing-diff');
        const rendered = await renderDiffWithDelta(s.diff.rawUnifiedDiff);
        setDeltaDiff(rendered);
        setPhase('triage');
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
        setPhase('error');
      }
    },
    [auth, config, cwd],
  );

  const onUpdateFinding = useCallback((localId: string, triage: ReviewFinding['triage'], body?: string) => {
    setFindings((prev) => setTriage(prev, localId, triage, body));
  }, []);

  const onPublish = useCallback(async () => {
    if (!session) return;
    setPhase('publishing');
    setStatus('Publishing approved comments…');
    try {
      const result = await publishApproved(session, findings);
      setResultUrl(result.url);
      setPublishedCount(result.publishedCount);
      setPhase('done');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setPhase('error');
    }
  }, [session, findings]);

  useInput((input, key) => {
    if (key.ctrl && input === 'c') {
      exit();
    }
    if (phase === 'error' || phase === 'done') {
      if (input === 'q' || key.escape) {
        exit();
      }
    }
  });

  if (phase === 'loading-prs' || phase === 'reviewing' || phase === 'publishing' || phase === 'showing-diff') {
    return <StatusScreen message={status} />;
  }

  if (phase === 'error') {
    return (
      <Box flexDirection="column" padding={1}>
        <Text color="red">Error: {error}</Text>
        <Text dimColor>Press q to quit</Text>
      </Box>
    );
  }

  if (phase === 'pick-pr') {
    return <PrPicker prs={prs} onSelect={onSelectPr} onQuit={() => exit()} />;
  }

  if (phase === 'triage' && session) {
    return (
      <TriageScreen
        session={session}
        findings={findings}
        deltaDiff={deltaDiff}
        onUpdate={onUpdateFinding}
        onPublish={onPublish}
        onQuit={() => exit()}
      />
    );
  }

  if (phase === 'done') {
    return (
      <ResultScreen
        url={resultUrl ?? ''}
        count={publishedCount}
        onQuit={() => exit()}
      />
    );
  }

  return <StatusScreen message="…" />;
}
