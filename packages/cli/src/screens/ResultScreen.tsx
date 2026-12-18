import React from 'react';
import { Box, Text, useInput } from 'ink';

export function ResultScreen(props: {
  url: string;
  count: number;
  onQuit: () => void;
}): React.ReactElement {
  useInput((input) => {
    if (input === 'q' || input === '\r') props.onQuit();
  });

  return (
    <Box flexDirection="column" padding={1}>
      <Text color="green" bold>
        Published {props.count} comment{props.count === 1 ? '' : 's'}
      </Text>
      <Text>Result URL:</Text>
      <Text color="cyan">{props.url}</Text>
      <Text dimColor>Press q to quit</Text>
    </Box>
  );
}
