import React from 'react';
import { Box, Text } from 'ink';
import type { DiffSnippet, DiffSnippetLine, ReviewFinding } from '@pr-review/core';

function targetColors(severity: ReviewFinding['severity']): {
  bg: string;
  fg: string;
} {
  // Dark red for warnings/criticals, dark amber for suggestions.
  switch (severity) {
    case 'critical':
    case 'warning':
      return { bg: '#6b1e1e', fg: '#ffd6d6' };
    case 'suggestion':
    case 'info':
    default:
      return { bg: '#6b5416', fg: '#fff1c2' };
  }
}

function linePrefix(line: DiffSnippetLine, side: 'LEFT' | 'RIGHT'): string {
  const n = side === 'RIGHT' ? line.newLine : line.oldLine;
  if (n == null) return '     ';
  return String(n).padStart(4, ' ') + ' ';
}

function baseColor(kind: DiffSnippetLine['kind']): string | undefined {
  switch (kind) {
    case 'add':
      return 'green';
    case 'del':
      return 'red';
    case 'hunk':
      return 'cyan';
    case 'meta':
      return 'gray';
    default:
      return undefined;
  }
}

export function HighlightedDiff(props: {
  snippet: DiffSnippet;
  severity: ReviewFinding['severity'];
}): React.ReactElement {
  const { snippet, severity } = props;
  const mark = targetColors(severity);

  if (snippet.lines.length === 0) {
    return <Text dimColor>(no diff context for {snippet.path}:{snippet.targetLine})</Text>;
  }

  return (
    <Box flexDirection="column">
      <Text dimColor>
        {snippet.path}:{snippet.targetLine} ({snippet.side})
        {snippet.found ? '' : ' · target line not found in diff'}
      </Text>
      {snippet.lines.map((line, i) => {
        const prefix = linePrefix(line, snippet.side);
        const content = `${prefix}${line.text}`;
        if (line.isTarget) {
          return (
            <Text key={i} backgroundColor={mark.bg} color={mark.fg} bold>
              {`▶ ${content}`}
            </Text>
          );
        }
        const color = baseColor(line.kind);
        return (
          <Text key={i} color={color} dimColor={line.kind === 'meta'}>
            {`  ${content}`}
          </Text>
        );
      })}
    </Box>
  );
}
