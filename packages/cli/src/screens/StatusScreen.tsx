import React from 'react';
import { Box, Text } from 'ink';

export function StatusScreen(props: { message: string }): React.ReactElement {
  return (
    <Box flexDirection="column" padding={1}>
      <Text color="cyan">pr-review</Text>
      <Text>{props.message}</Text>
    </Box>
  );
}
