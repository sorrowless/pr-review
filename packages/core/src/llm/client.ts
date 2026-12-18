import type { LlmConfig } from '../types.js';
import { DEFAULT_MAX_TOKENS } from '../config.js';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ChatCompletionResult {
  content: string;
  model: string;
}

export async function chatCompletion(
  config: LlmConfig,
  messages: ChatMessage[],
  options?: { temperature?: number; maxTokens?: number },
): Promise<ChatCompletionResult> {
  const base = config.baseUrl.replace(/\/+$/, '');
  const url = `${base}/chat/completions`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  // Only send Authorization when a key is configured — many local/custom
  // OpenAI-compatible servers reject empty Bearer tokens or need no auth.
  if (config.apiKey.trim()) {
    headers.Authorization = `Bearer ${config.apiKey.trim()}`;
  }

  const maxTokens = options?.maxTokens ?? config.maxTokens ?? DEFAULT_MAX_TOKENS;

  const body: Record<string, unknown> = {
    model: config.model,
    messages,
    temperature: options?.temperature ?? 0.2,
    response_format: { type: 'json_object' },
  };
  // `0` means "do not send max_tokens" — let local/provider defaults apply.
  if (maxTokens > 0) {
    body.max_tokens = maxTokens;
  }

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`LLM API ${res.status}: ${text.slice(0, 500)}`);
  }

  const data = (await res.json()) as {
    model?: string;
    choices?: Array<{ message?: { content?: string } }>;
  };

  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error('LLM returned empty content');
  }

  return {
    content,
    model: data.model ?? config.model,
  };
}
