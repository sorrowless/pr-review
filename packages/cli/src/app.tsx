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
} from '@pr-review/core';
import { PrPicker } from './screens/PrPicker.js';
import { StatusScreen } from './screens/StatusScreen.js';
import { TriageScreen } from './screens/TriageScreen.js';
import { ResultScreen } from './screens/ResultScreen.js';
import { editInExternalEditor, resolveEditor } from './externalEditor.js';

type Phase =
  | 'loading-prs'
  | 'pick-pr'
  | 'reviewing'
  | 'triage'
  | 'external-edit'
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
  const [editTarget, setEditTarget] = useState<ReviewFinding | null>(null);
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
        setPhase('triage');
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
        setPhase('error');
      }
    },
    [auth, config, cwd],
  );

  const onUpdateFinding = useCallback(
    (localId: string, triage: ReviewFinding['triage'], body?: string) => {
      setFindings((prev) => setTriage(prev, localId, triage, body));
    },
    [],
  );

  const onEditExternal = useCallback(
    (finding: ReviewFinding) => {
      const editor = resolveEditor(config.review.editor);
      setEditTarget(finding);
      setStatus(`Opening editor: ${editor}`);
      setPhase('external-edit');
    },
    [config.review.editor],
  );

  useEffect(() => {
    if (phase !== 'external-edit' || !editTarget) return;
    let cancelled = false;
    (async () => {
      // Let Ink paint the status frame and release the event loop before spawn.
      await new Promise((r) => setTimeout(r, 80));
      if (cancelled) return;
      try {
        const text = await editInExternalEditor(editTarget.body, config.review.editor);
        if (cancelled) return;
        setFindings((prev) => setTriage(prev, editTarget.localId, 'edited', text));
        setEditTarget(null);
        setPhase('triage');
      } catch (err) {
        if (cancelled) return;
        // Editor cancel / non-zero exit: keep previous text and return to triage.
        setEditTarget(null);
        setStatus(
          err instanceof Error
            ? `Edit cancelled: ${err.message}`
            : 'Edit cancelled',
        );
        setPhase('triage');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [phase, editTarget, config.review.editor]);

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

  useInput(
    (input, key) => {
      if (phase === 'external-edit') return;
      if (key.ctrl && input === 'c') {
        exit();
      }
      if (phase === 'error' || phase === 'done') {
        if (input === 'q' || key.escape) {
          exit();
        }
      }
    },
    { isActive: phase !== 'external-edit' },
  );

  if (
    phase === 'loading-prs' ||
    phase === 'reviewing' ||
    phase === 'publishing' ||
    phase === 'external-edit'
  ) {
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
        onUpdate={onUpdateFinding}
        onEditExternal={onEditExternal}
        onPublish={onPublish}
        onQuit={() => exit()}
      />
    );
  }

  if (phase === 'done') {
    return (
      <ResultScreen url={resultUrl ?? ''} count={publishedCount} onQuit={() => exit()} />
    );
  }

  return <StatusScreen message="…" />;
}
