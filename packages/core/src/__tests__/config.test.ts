import { describe, expect, it } from '@jest/globals';
import {
  assertLlmConfigured,
  requiresLlmApiKey,
} from '../config.js';
import type { AppConfig } from '../types.js';

describe('requiresLlmApiKey', () => {
  it('requires key for official OpenAI hosts', () => {
    expect(requiresLlmApiKey('https://api.openai.com/v1')).toBe(true);
    expect(requiresLlmApiKey('https://api.openai.com/v1/')).toBe(true);
  });

  it('does not require key for custom OpenAI-compatible URLs', () => {
    expect(requiresLlmApiKey('http://127.0.0.1:8080/v1')).toBe(false);
    expect(requiresLlmApiKey('https://llm.example.com/v1')).toBe(false);
    expect(requiresLlmApiKey('http://localhost:11434/v1')).toBe(false);
  });
});

describe('assertLlmConfigured', () => {
  const base = (over: Partial<AppConfig['llm']>): AppConfig => ({
    llm: {
      baseUrl: 'https://api.openai.com/v1',
      apiKey: '',
      model: 'gpt-4o-mini',
      ...over,
    },
  });

  it('rejects missing key on api.openai.com', () => {
    expect(() => assertLlmConfigured(base({}))).toThrow(/API key missing/);
  });

  it('allows missing key on custom base URL', () => {
    expect(() =>
      assertLlmConfigured(
        base({ baseUrl: 'http://127.0.0.1:8080/v1', apiKey: '' }),
      ),
    ).not.toThrow();
  });

  it('allows key when present for OpenAI', () => {
    expect(() =>
      assertLlmConfigured(base({ apiKey: 'sk-test' })),
    ).not.toThrow();
  });
});
