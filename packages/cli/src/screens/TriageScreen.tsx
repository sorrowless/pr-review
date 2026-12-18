import React, { useMemo, useState } from 'react';
import { Box, Text, useInput } from 'ink';
import TextInput from 'ink-text-input';
import type { ReviewFinding, ReviewSession } from '@pr-review/core';
import { approvedFindings, extractDiffSnippet } from '@pr-review/core';
import { HighlightedDiff } from '../components/HighlightedDiff.js';

type Mode = 'navigate' | 'edit';

export function TriageScreen(props: {
  session: ReviewSession;
  findings: ReviewFinding[];
  onUpdate: (localId: string, triage: ReviewFinding['triage'], body?: string) => void;
  onPublish: () => void;
  onQuit: () => void;
}): React.ReactElement {
  const { session, findings, onUpdate, onPublish, onQuit } = props;
  const [index, setIndex] = useState(0);
  const [showDiff, setShowDiff] = useState(true);
  const [mode, setMode] = useState<Mode>('navigate');
  const [editDraft, setEditDraft] = useState('');

  const actionable = useMemo(
    () => findings.filter((f) => f.source === 'ai' || (f.source === 'user' && f.inReplyToId)),
    [findings],
  );

  const current = actionable[index] ?? null;
  const approvedCount = approvedFindings(findings).filter((f) => f.body.trim()).length;

  useInput((input, key) => {
    if (mode === 'edit') {
      if (key.escape) {
        setMode('navigate');
      }
      return;
    }

    if (input === 'q') {
      onQuit();
      return;
    }
    if (input === 'd') {
      setShowDiff((v) => !v);
      return;
    }
    if (input === 'n' || key.rightArrow || key.downArrow) {
      setIndex((i) => Math.min(i + 1, Math.max(actionable.length - 1, 0)));
      return;
    }
    if (input === 'p' || key.leftArrow || key.upArrow) {
      setIndex((i) => Math.max(i - 1, 0));
      return;
    }
    if (!current) return;

    if (input === 'a') {
      onUpdate(current.localId, 'approved');
      return;
    }
    if (input === 'r') {
      onUpdate(current.localId, 'rejected');
      return;
    }
    if (input === 'e') {
      setEditDraft(current.body.startsWith('(reply to') ? '' : current.body);
      setMode('edit');
      return;
    }
    if (input === 'P' || (key.return && key.shift)) {
      onPublish();
      return;
    }
    if (input === 'x') {
      onPublish();
    }
  });

  const snippet = useMemo(() => {
    if (!current || !showDiff) return null;
    return extractDiffSnippet(
      session.diff.rawUnifiedDiff,
      current.path,
      current.line,
      current.side,
      14,
    );
  }, [current, showDiff, session.diff.rawUnifiedDiff]);

  return (
    <Box flexDirection="column" paddingX={1}>
      <Box>
        <Text bold color="cyan">
          Review #{session.pr.number}
        </Text>
        <Text> — {session.pr.title}</Text>
      </Box>
      <Text dimColor>
        mode={session.review.mode} · model={session.review.model} · existing comments=
        {session.existingComments.length}
      </Text>
      <Text>{session.review.summary}</Text>

      {showDiff && snippet && (
        <Box flexDirection="column" marginY={1} borderStyle="single" borderColor="gray" paddingX={1}>
          <Text dimColor>
            focused diff · target highlighted · d toggles
          </Text>
          <HighlightedDiff snippet={snippet} severity={current?.severity ?? 'suggestion'} />
        </Box>
      )}

      <Box flexDirection="column" marginTop={1} borderStyle="round" borderColor="cyan" paddingX={1}>
        <Text bold>
          Comment {actionable.length === 0 ? 0 : index + 1}/{actionable.length} · approved{' '}
          {approvedCount}
        </Text>
        {!current && <Text dimColor>No AI findings. You can still quit (q).</Text>}
        {current && (
          <>
            <Text>
              [{current.severity}] {current.path}:{current.line} ({current.side}) ·{' '}
              {current.source}
              {current.inReplyToId ? ` · reply→${current.inReplyToId}` : ''} · triage=
              <Text
                color={
                  current.triage === 'approved' || current.triage === 'edited'
                    ? 'green'
                    : current.triage === 'rejected'
                      ? 'red'
                      : 'yellow'
                }
              >
                {current.triage}
              </Text>
            </Text>
            {mode === 'edit' ? (
              <Box>
                <Text>Edit: </Text>
                <TextInput
                  value={editDraft}
                  onChange={setEditDraft}
                  onSubmit={(value) => {
                    onUpdate(current.localId, 'edited', value);
                    setMode('navigate');
                  }}
                />
              </Box>
            ) : (
              <Text wrap="wrap">{current.body}</Text>
            )}
          </>
        )}
      </Box>

      <Box marginTop={1}>
        <Text dimColor>
          n/p next/prev · a approve · r reject · e edit · d toggle diff · x publish approved · q
          quit
        </Text>
      </Box>
    </Box>
  );
}
