export type FetchKind = 'llm' | 'pr';

/**
 * Flatten Error + cause chain into a user-facing message.
 * Node `fetch` failures are TypeError("fetch failed") with the real
 * network error (ENOTFOUND, ECONNREFUSED, …) on `cause`.
 */
export function describeError(err: unknown): string {
  if (err == null) return String(err);
  if (!(err instanceof Error)) return String(err);

  const parts: string[] = [];
  const seen = new Set<unknown>();
  let current: unknown = err;

  while (current && !seen.has(current)) {
    seen.add(current);
    if (current instanceof Error) {
      const extra = errorExtras(current);
      const msg = current.message?.trim() || current.name;
      parts.push(extra ? `${msg} (${extra})` : msg);
      current = current.cause;
      continue;
    }
    parts.push(String(current));
    break;
  }

  let out = parts[0] ?? '';
  for (const part of parts.slice(1)) {
    if (out.includes(part)) continue;
    out += ` — ${part}`;
  }
  return out;
}

function errorExtras(err: Error): string {
  const any = err as Error & {
    code?: string;
    hostname?: string;
    syscall?: string;
    address?: string;
    port?: number;
  };
  const bits: string[] = [];
  if (any.code && !err.message.includes(any.code)) bits.push(any.code);
  if (any.hostname) bits.push(`host ${any.hostname}`);
  else if (any.address) bits.push(any.address);
  if (any.port != null) bits.push(`port ${any.port}`);
  if (any.syscall && !err.message.includes(any.syscall)) bits.push(any.syscall);
  return bits.join(', ');
}

export function isUnreachableError(err: unknown): boolean {
  const text = describeError(err);
  return /fetch failed|ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EAI_AGAIN|ENETUNREACH|EHOSTUNREACH|EPIPE|socket hang up|certificate/i.test(
    text,
  );
}

function hostFromUrl(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

/** fetch() that rethrows network failures with a labeled, cause-aware message. */
export async function fetchOrThrow(
  url: string,
  init: RequestInit | undefined,
  label: string,
  kind: FetchKind = 'pr',
): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (err) {
    const causeText = describeError(err);
    const safeUrl = redactUrl(url);
    if (kind === 'llm') {
      const host = hostFromUrl(url);
      if (isUnreachableError(err)) {
        throw new Error(
          `Review agent/LLM is unreachable at ${host} (${safeUrl}): ${causeText}. The pull request data was not the problem — check that the LLM endpoint is up and that this host can resolve/reach it.`,
          { cause: err },
        );
      }
      throw new Error(`Review agent/LLM request failed at ${host} (${safeUrl}): ${causeText}`, {
        cause: err,
      });
    }
    throw new Error(`PR/MR data fetch failed (${label}, ${safeUrl}): ${causeText}`, {
      cause: err,
    });
  }
}

function redactUrl(url: string): string {
  try {
    const u = new URL(url);
    u.username = '';
    u.password = '';
    u.search = '';
    return u.toString().replace(/\/$/, url.endsWith('/') ? '/' : '');
  } catch {
    return url.split('?')[0] ?? url;
  }
}
