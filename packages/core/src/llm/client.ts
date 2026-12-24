import type { LlmConfig } from '../types.js';
import { DEFAULT_MAX_TOKENS } from '../config.js';
import { fetchOrThrow } from '../errors.js';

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
  options?: {
    temperature?: number;
    maxTokens?: number;
    /** Override config.jsonMode for this call. */
    jsonMode?: boolean;
  },
): Promise<ChatCompletionResult> {
  const wantJson = options?.jsonMode ?? config.jsonMode;
  try {
    return await requestChatCompletion(config, messages, {
      ...options,
      jsonMode: wantJson,
    });
  } catch (err) {
    // Local/custom gateways often fail structured JSON enforcement even when
    // the model produced usable near-JSON. Retry once without response_format.
    if (wantJson && isStructuredOutputFailure(err)) {
      return await requestChatCompletion(config, messages, {
        ...options,
        jsonMode: false,
      });
    }
    throw err;
  }
}

async function requestChatCompletion(
  config: LlmConfig,
  messages: ChatMessage[],
  options?: {
    temperature?: number;
    maxTokens?: number;
    jsonMode?: boolean;
  },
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
  const jsonMode = options?.jsonMode ?? config.jsonMode;

  const body: Record<string, unknown> = {
    model: config.model,
    messages,
    temperature: options?.temperature ?? 0.2,
  };
  if (jsonMode) {
    body.response_format = { type: 'json_object' };
  }
  // `0` means "do not send max_tokens" — let local/provider defaults apply.
  if (maxTokens > 0) {
    body.max_tokens = maxTokens;
  }

  const res = await fetchOrThrow(
    url,
    {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    },
    `LLM ${config.model}`,
    'llm',
  );

  if (!res.ok) {
    const text = await res.text();
    throw new Error(
      `Review agent/LLM API error ${res.status} from ${config.baseUrl}: ${text.slice(0, 500)}`,
    );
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

export function isStructuredOutputFailure(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    /structured_output_failed/i.test(msg) ||
    (/(?:LLM API|Review agent\/LLM API error) 502/.test(msg) &&
      /valid JSON|json_object|response_format/i.test(msg))
  );
}
