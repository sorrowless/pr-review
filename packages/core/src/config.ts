import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import * as TOML from '@iarna/toml';
import type { AppConfig, LlmConfig } from './types.js';

export const DEFAULT_BASE_URL = 'https://api.openai.com/v1';
const DEFAULT_MODEL = 'gpt-4o-mini';
/** High enough for thinking/local models; override via config/env. `0` omits the limit. */
export const DEFAULT_MAX_TOKENS = 65536;
export const DEFAULT_COMMENT_LANGUAGE = 'en';

export function defaultConfigPath(): string {
  return join(homedir(), '.config', 'pr-review', 'config.toml');
}

/** Official OpenAI host requires a key; custom OpenAI-compatible URLs may be open. */
export function requiresLlmApiKey(baseUrl: string): boolean {
  try {
    const host = new URL(baseUrl).hostname.toLowerCase();
    return host === 'api.openai.com' || host.endsWith('.openai.com');
  } catch {
    return false;
  }
}

export function loadConfig(configPath = defaultConfigPath()): AppConfig {
  const fileConfig = readTomlConfig(configPath);
  const baseUrl =
    process.env.PR_REVIEW_BASE_URL ||
    fileConfig.llm?.base_url ||
    DEFAULT_BASE_URL;
  const llm: LlmConfig = {
    baseUrl,
    apiKey:
      process.env.PR_REVIEW_API_KEY ||
      process.env.OPENAI_API_KEY ||
      fileConfig.llm?.api_key ||
      '',
    model:
      process.env.PR_REVIEW_MODEL ||
      fileConfig.llm?.model ||
      DEFAULT_MODEL,
    maxTokens: resolveMaxTokens(
      process.env.PR_REVIEW_MAX_TOKENS ??
        (fileConfig.llm?.max_tokens != null
          ? String(fileConfig.llm.max_tokens)
          : undefined),
      baseUrl,
    ),
    jsonMode: resolveJsonMode(
      process.env.PR_REVIEW_JSON_MODE ??
        (fileConfig.llm?.json_mode != null
          ? String(fileConfig.llm.json_mode)
          : undefined),
      baseUrl,
    ),
  };

  const commentLanguage =
    (
      process.env.PR_REVIEW_COMMENT_LANGUAGE ||
      process.env.PR_REVIEW_LANGUAGE ||
      fileConfig.review?.comment_language ||
      fileConfig.review?.language ||
      DEFAULT_COMMENT_LANGUAGE
    ).trim() || DEFAULT_COMMENT_LANGUAGE;

  const editor =
    process.env.PR_REVIEW_EDITOR?.trim() ||
    fileConfig.review?.editor?.trim() ||
    undefined;

  return {
    llm,
    review: { commentLanguage, editor },
    githubToken:
      process.env.PR_REVIEW_GITHUB_TOKEN ||
      process.env.GITHUB_TOKEN ||
      fileConfig.auth?.github_token,
    gitlabToken:
      process.env.PR_REVIEW_GITLAB_TOKEN ||
      process.env.GITLAB_TOKEN ||
      fileConfig.auth?.gitlab_token,
  };
}

interface TomlShape {
  llm?: {
    base_url?: string;
    api_key?: string;
    model?: string;
    max_tokens?: number | string;
    /** Send response_format json_object (true/false). */
    json_mode?: boolean | string;
  };
  review?: {
    /** Preferred: language for AI comments (en, ru, "Russian", …). */
    comment_language?: string;
    /** Alias for comment_language. */
    language?: string;
    /** External editor for comment edits, e.g. "nvim" or "code --wait". */
    editor?: string;
  };
  auth?: {
    github_token?: string;
    gitlab_token?: string;
  };
}

function resolveMaxTokens(raw: string | undefined, baseUrl: string): number {
  if (raw == null || raw.trim() === '') {
    // Custom/local endpoints: omit max_tokens by default so thinking models
    // are not truncated by a small client-side budget.
    return requiresLlmApiKey(baseUrl) ? DEFAULT_MAX_TOKENS : 0;
  }
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) {
    return requiresLlmApiKey(baseUrl) ? DEFAULT_MAX_TOKENS : 0;
  }
  return Math.floor(n);
}

/**
 * Official OpenAI: json_mode on by default.
 * Custom/local gateways: off by default — they often return 502
 * structured_output_failed when the model emits near-JSON with bad escapes.
 */
export function resolveJsonMode(raw: string | undefined, baseUrl: string): boolean {
  if (raw == null || raw.trim() === '') {
    return requiresLlmApiKey(baseUrl);
  }
  const v = raw.trim().toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(v)) return true;
  if (['0', 'false', 'no', 'off'].includes(v)) return false;
  return requiresLlmApiKey(baseUrl);
}

function readTomlConfig(path: string): TomlShape {
  if (!existsSync(path)) {
    return {};
  }
  try {
    const raw = readFileSync(path, 'utf8');
    return TOML.parse(raw) as TomlShape;
  } catch {
    return {};
  }
}

/** Write a starter config if missing. Does not overwrite secrets. */
export function ensureExampleConfig(configPath = defaultConfigPath()): string {
  if (existsSync(configPath)) {
    return configPath;
  }
  mkdirSync(dirname(configPath), { recursive: true });
  const body = `# pr-review configuration
# Env vars: PR_REVIEW_API_KEY, PR_REVIEW_BASE_URL, PR_REVIEW_MODEL, PR_REVIEW_MAX_TOKENS
#           PR_REVIEW_COMMENT_LANGUAGE (or PR_REVIEW_LANGUAGE)
# api_key is required for api.openai.com; optional for custom OpenAI-compatible base_url
# max_tokens: completion budget. Default 65536 on api.openai.com; 0 (omit) on custom URLs.
# json_mode: response_format json_object. Default on for api.openai.com, off for custom URLs.

[llm]
base_url = "https://api.openai.com/v1"
# api_key = "sk-..."
model = "gpt-4o-mini"
# max_tokens = 65536
# json_mode = true

[review]
# Language for AI summary + inline comments (en, ru, "Russian", "Deutsch", …)
comment_language = "en"
# External editor for multi-line comment edits (else $VISUAL / $EDITOR / nano)
# editor = "nvim"
# editor = "code --wait"

[auth]
# github_token = "ghp_..."
# gitlab_token = "glpat-..."
`;
  writeFileSync(configPath, body, 'utf8');
  return configPath;
}

export function assertLlmConfigured(config: AppConfig): void {
  if (!config.llm.baseUrl?.trim()) {
    throw new Error(
      'LLM base URL missing. Set PR_REVIEW_BASE_URL or llm.base_url in ~/.config/pr-review/config.toml',
    );
  }
  if (!config.llm.model?.trim()) {
    throw new Error(
      'LLM model missing. Set PR_REVIEW_MODEL or llm.model in ~/.config/pr-review/config.toml',
    );
  }
  // Custom OpenAI-compatible endpoints often allow unauthenticated access.
  if (requiresLlmApiKey(config.llm.baseUrl) && !config.llm.apiKey) {
    throw new Error(
      'LLM API key missing for api.openai.com. Set PR_REVIEW_API_KEY (or OPENAI_API_KEY), or add llm.api_key in ~/.config/pr-review/config.toml. Custom base_url endpoints may omit the key.',
    );
  }
}
