import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import * as TOML from '@iarna/toml';
import type { AppConfig, LlmConfig } from './types.js';

const DEFAULT_BASE_URL = 'https://api.openai.com/v1';
const DEFAULT_MODEL = 'gpt-4o-mini';

export function defaultConfigPath(): string {
  return join(homedir(), '.config', 'pr-review', 'config.toml');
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
  if (!config.llm.apiKey) {
    throw new Error(
      'LLM API key missing. Set PR_REVIEW_API_KEY (or OPENAI_API_KEY), or add llm.api_key in ~/.config/pr-review/config.toml',
    );
  }
}
