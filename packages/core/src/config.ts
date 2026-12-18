import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import * as TOML from '@iarna/toml';
import type { AppConfig, LlmConfig } from './types.js';

export const DEFAULT_BASE_URL = 'https://api.openai.com/v1';
const DEFAULT_MODEL = 'gpt-4o-mini';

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
  const llm: LlmConfig = {
    baseUrl:
      process.env.PR_REVIEW_BASE_URL ||
      fileConfig.llm?.base_url ||
      DEFAULT_BASE_URL,
    apiKey:
      process.env.PR_REVIEW_API_KEY ||
      process.env.OPENAI_API_KEY ||
      fileConfig.llm?.api_key ||
      '',
    model:
      process.env.PR_REVIEW_MODEL ||
      fileConfig.llm?.model ||
      DEFAULT_MODEL,
  };

  return {
    llm,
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
  };
  auth?: {
    github_token?: string;
    gitlab_token?: string;
  };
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
# Env vars override these values: PR_REVIEW_API_KEY, PR_REVIEW_BASE_URL, PR_REVIEW_MODEL
# api_key is required for api.openai.com; optional for custom OpenAI-compatible base_url

[llm]
base_url = "https://api.openai.com/v1"
# api_key = "sk-..."
model = "gpt-4o-mini"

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
