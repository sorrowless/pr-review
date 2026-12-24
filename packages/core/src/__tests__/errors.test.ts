import { describe, expect, it } from '@jest/globals';
import { describeError, fetchOrThrow } from '../errors.js';

describe('describeError', () => {
  it('includes fetch failed cause (ENOTFOUND host)', () => {
    const cause = Object.assign(new Error('getaddrinfo ENOTFOUND windows-pc'), {
      code: 'ENOTFOUND',
      syscall: 'getaddrinfo',
      hostname: 'windows-pc',
    });
    const err = new TypeError('fetch failed', { cause });
    const text = describeError(err);
    expect(text).toMatch(/fetch failed/);
    expect(text).toMatch(/ENOTFOUND/);
    expect(text).toMatch(/windows-pc/);
  });

  it('does not repeat a cause already present in the parent message', () => {
    const cause = Object.assign(new Error('getaddrinfo ENOTFOUND windows-pc'), {
      code: 'ENOTFOUND',
      hostname: 'windows-pc',
    });
    const inner = new TypeError('fetch failed', { cause });
    const wrapped = new Error(
      'LLM request failed (http://windows-pc:8882/v1/chat/completions)',
      { cause: inner },
    );
    const text = describeError(wrapped);
    expect(text.match(/ENOTFOUND/g)?.length).toBe(1);
    expect(text).toMatch(/windows-pc:8882/);
  });

  it('handles non-Error values', () => {
    expect(describeError('boom')).toBe('boom');
  });
});

describe('fetchOrThrow labels', () => {
  it('labels LLM DNS failures as agent unreachable, not PR fetch', async () => {
    const original = globalThis.fetch;
    globalThis.fetch = (async () => {
      const cause = Object.assign(new Error('getaddrinfo ENOTFOUND windows-pc'), {
        code: 'ENOTFOUND',
        syscall: 'getaddrinfo',
        hostname: 'windows-pc',
      });
      throw new TypeError('fetch failed', { cause });
    }) as typeof fetch;
    try {
      await fetchOrThrow(
        'http://windows-pc:8882/v1/chat/completions',
        { method: 'POST' },
        'LLM test',
        'llm',
      );
      throw new Error('expected throw');
    } catch (err) {
      const text = describeError(err);
      expect(text).toMatch(/Review agent\/LLM is unreachable/);
      expect(text).toMatch(/windows-pc/);
      expect(text).toMatch(/ENOTFOUND/);
      expect(text).not.toMatch(/PR\/MR data fetch failed/);
    } finally {
      globalThis.fetch = original;
    }
  });

  it('labels GitHub network failures as PR/MR data fetch', async () => {
    const original = globalThis.fetch;
    globalThis.fetch = (async () => {
      throw new TypeError('fetch failed', {
        cause: Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' }),
      });
    }) as typeof fetch;
    try {
      await fetchOrThrow(
        'https://api.github.com/repos/o/r/pulls/1',
        undefined,
        'GitHub API',
        'pr',
      );
      throw new Error('expected throw');
    } catch (err) {
      const text = describeError(err);
      expect(text).toMatch(/PR\/MR data fetch failed/);
      expect(text).toMatch(/ECONNREFUSED/);
      expect(text).not.toMatch(/Review agent\/LLM/);
    } finally {
      globalThis.fetch = original;
    }
  });
});
