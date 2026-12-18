import React, { useMemo } from 'react';
import { Box, Text, useInput } from 'ink';
import SelectInput from 'ink-select-input';
import type { PullRequestRef } from '@pr-review/core';

export function PrPicker(props: {
  prs: PullRequestRef[];
  onSelect: (pr: PullRequestRef) => void;
  onQuit: () => void;
}): React.ReactElement {
  const { prs, onSelect, onQuit } = props;

  const items = useMemo(
    () =>
      prs.map((pr) => ({
        label: formatPr(pr),
        value: pr.id + ':' + pr.remoteName + ':' + pr.platform,
        pr,
      })),
    [prs],
  );

  useInput((input) => {
    if (input === 'q') onQuit();
  });

  return (
    <Box flexDirection="column" padding={1}>
      <Text bold color="cyan">
        Open PRs / MRs
      </Text>
      <Text dimColor>
        Enter to review · q to quit · showing number · title · head commit · remote
      </Text>
      <Box marginTop={1}>
        <SelectInput
          items={items}
          onSelect={(item) => {
            const found = items.find((i) => i.value === item.value);
            if (found) onSelect(found.pr);
          }}
        />
      </Box>
    </Box>
  );
}

function formatPr(pr: PullRequestRef): string {
  const title = truncate(pr.title, 48);
  const commit = truncate(pr.headCommitMessage, 40);
  return `#${pr.number}  ${title}  │  ${commit}  │  ${pr.remoteName}@${pr.platform}`;
}

function truncate(s: string, n: number): string {
  return s.length <= n ? s : s.slice(0, n - 1) + '…';
}
