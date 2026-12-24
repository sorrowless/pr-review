import { describe, expect, it } from '@jest/globals';
import { extractBalancedObject, parseReviewJson } from '../llm/parseReviewJson.js';
import { isStructuredOutputFailure } from '../llm/client.js';

describe('parseReviewJson', () => {
  it('parses clean JSON', () => {
    const parsed = parseReviewJson(
      JSON.stringify({
        summary: 'ok',
        findings: [{ path: 'a.ts', line: 1, body: 'hi' }],
      }),
    );
    expect(parsed.summary).toBe('ok');
    expect(parsed.findings).toHaveLength(1);
  });

  it('strips markdown fences and trailing commas', () => {
    const raw = `\`\`\`json
{
  "summary": "done",
  "findings": [
    { "path": "x.sh", "line": 3, "body": "fix", },
  ],
}
\`\`\``;
    const parsed = parseReviewJson(raw);
    expect(parsed.summary).toBe('done');
    expect(parsed.findings?.[0]?.path).toBe('x.sh');
  });

  it('extracts balanced object from prose wrapper', () => {
    const raw = `Here you go:\n{"summary":"s","findings":[]}\nThanks`;
    expect(extractBalancedObject(raw)).toBe('{"summary":"s","findings":[]}');
    expect(parseReviewJson(raw).summary).toBe('s');
  });
});

describe('isStructuredOutputFailure', () => {
  it('detects gateway structured_output errors', () => {
    expect(
      isStructuredOutputFailure(
        new Error(
          'Review agent/LLM API error 502 from http://windows-pc:8882/v1: {"error": {"type": "structured_output_failed", "message": "model did not return valid JSON"}}',
        ),
      ),
    ).toBe(true);
    expect(isStructuredOutputFailure(new Error('LLM API 500: boom'))).toBe(false);
  });
});
