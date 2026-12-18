import { afterEach, describe, expect, it } from '@jest/globals';
import {
  assertLlmConfigured,
  loadConfig,
  requiresLlmApiKey,
  resolveJsonMode,
} from '../config.js';
import type { AppConfig } from '../types.js';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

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
      maxTokens: 65536,
      jsonMode: true,
      ...over,
    },
    review: { commentLanguage: 'en' },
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

describe('loadConfig maxTokens defaults', () => {
  const prev = { ...process.env };

  afterEach(() => {
    process.env = { ...prev };
  });

  it('defaults to 0 (omit) for custom base URL', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pr-review-cfg-'));
    const path = join(dir, 'config.toml');
    writeFileSync(
      path,
      `[llm]\nbase_url = "http://127.0.0.1:8080/v1"\nmodel = "local"\n`,
    );
    delete process.env.PR_REVIEW_MAX_TOKENS;
    delete process.env.PR_REVIEW_BASE_URL;
    const cfg = loadConfig(path);
    expect(cfg.llm.maxTokens).toBe(0);
  });

  it('honors explicit max_tokens including 0', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pr-review-cfg-'));
    const path = join(dir, 'config.toml');
    writeFileSync(
      path,
      `[llm]\nbase_url = "https://api.openai.com/v1"\napi_key = "sk"\nmodel = "gpt"\nmax_tokens = 0\n`,
    );
    delete process.env.PR_REVIEW_MAX_TOKENS;
    const cfg = loadConfig(path);
    expect(cfg.llm.maxTokens).toBe(0);
  });
});

describe('loadConfig comment language', () => {
  const prev = { ...process.env };

  afterEach(() => {
    process.env = { ...prev };
  });

  it('defaults to en', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pr-review-cfg-'));
    const path = join(dir, 'config.toml');
    writeFileSync(path, `[llm]\nbase_url = "http://127.0.0.1:1/v1"\nmodel = "x"\n`);
    delete process.env.PR_REVIEW_COMMENT_LANGUAGE;
    delete process.env.PR_REVIEW_LANGUAGE;
    expect(loadConfig(path).review.commentLanguage).toBe('en');
  });

  it('reads review.comment_language from toml', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pr-review-cfg-'));
    const path = join(dir, 'config.toml');
    writeFileSync(
      path,
      `[llm]\nbase_url = "http://127.0.0.1:1/v1"\nmodel = "x"\n\n[review]\ncomment_language = "ru"\n`,
    );
    delete process.env.PR_REVIEW_COMMENT_LANGUAGE;
    delete process.env.PR_REVIEW_LANGUAGE;
    expect(loadConfig(path).review.commentLanguage).toBe('ru');
  });

  it('env overrides toml', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pr-review-cfg-'));
    const path = join(dir, 'config.toml');
    writeFileSync(
      path,
      `[llm]\nbase_url = "http://127.0.0.1:1/v1"\nmodel = "x"\n\n[review]\ncomment_language = "en"\n`,
    );
    process.env.PR_REVIEW_COMMENT_LANGUAGE = 'Russian';
    expect(loadConfig(path).review.commentLanguage).toBe('Russian');
  });

  it('reads review.editor', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pr-review-cfg-'));
    const path = join(dir, 'config.toml');
    writeFileSync(
      path,
      `[llm]\nbase_url = "http://127.0.0.1:1/v1"\nmodel = "x"\n\n[review]\neditor = "code --wait"\n`,
    );
    delete process.env.PR_REVIEW_EDITOR;
    expect(loadConfig(path).review.editor).toBe('code --wait');
  });
});

describe('resolveJsonMode / loadConfig jsonMode', () => {
  const prev = { ...process.env };

  afterEach(() => {
    process.env = { ...prev };
  });

  it('defaults on for OpenAI and off for custom hosts', () => {
    expect(resolveJsonMode(undefined, 'https://api.openai.com/v1')).toBe(true);
    expect(resolveJsonMode(undefined, 'http://windows-pc:8882/v1')).toBe(false);
  });

  it('loads json_mode=false from toml for custom URL', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pr-review-cfg-'));
    const path = join(dir, 'config.toml');
    writeFileSync(
      path,
      `[llm]\nbase_url = "http://127.0.0.1:1/v1"\nmodel = "x"\njson_mode = false\n`,
    );
    delete process.env.PR_REVIEW_JSON_MODE;
    expect(loadConfig(path).llm.jsonMode).toBe(false);
  });
});
