export interface LlmFindingJson {
  path: string;
  line: number;
  side?: 'LEFT' | 'RIGHT';
  body: string;
  severity?: 'info' | 'suggestion' | 'warning' | 'critical';
  in_reply_to_id?: string | null;
}

export interface LlmReviewJson {
  summary?: string;
  findings?: LlmFindingJson[];
}

/**
 * Parse model output into review JSON, tolerating markdown fences,
 * trailing commas, and minor near-JSON glitches.
 */
export function parseReviewJson(content: string): LlmReviewJson {
  const candidates = buildCandidates(content);
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate) as LlmReviewJson;
      if (parsed && typeof parsed === 'object') {
        return normalize(parsed);
      }
    } catch {
      // try next
    }
  }

  // Last resort: scrape summary-ish text so the UI still opens.
  return {
    summary: stripFences(content).slice(0, 500) || 'Review complete (unparseable model JSON).',
    findings: [],
  };
}

function normalize(parsed: LlmReviewJson): LlmReviewJson {
  const findings = Array.isArray(parsed.findings)
    ? parsed.findings.filter(
        (f) =>
          f &&
          typeof f.path === 'string' &&
          typeof f.line === 'number' &&
          typeof f.body === 'string',
      )
    : [];
  return {
    summary: typeof parsed.summary === 'string' ? parsed.summary : undefined,
    findings,
  };
}

function buildCandidates(content: string): string[] {
  const stripped = stripFences(content).trim();
  const out: string[] = [];
  const push = (s: string | null | undefined) => {
    if (!s) return;
    const t = s.trim();
    if (!t || out.includes(t)) return;
    out.push(t);
    const repaired = repairLooseJson(t);
    if (repaired !== t && !out.includes(repaired)) out.push(repaired);
  };

  push(stripped);
  const braced = extractBalancedObject(stripped);
  push(braced);
  // Also try first {...} greedy match as fallback
  const greedy = stripped.match(/\{[\s\S]*\}/);
  push(greedy?.[0]);

  return out;
}

function stripFences(content: string): string {
  let t = content.trim();
  // ```json ... ``` or ``` ... ```
  const full = t.match(/^```(?:json|JSON)?\s*\n?([\s\S]*?)\n?```$/);
  if (full) return full[1].trim();
  // leading fence without clean close
  t = t.replace(/^```(?:json|JSON)?\s*\n?/, '');
  t = t.replace(/\n?```\s*$/, '');
  return t.trim();
}

function repairLooseJson(input: string): string {
  let t = input;
  // Remove trailing commas before } or ]
  t = t.replace(/,\s*([}\]])/g, '$1');
  // Replace smart quotes that break JSON
  t = t.replace(/[\u201C\u201D]/g, '"').replace(/[\u2018\u2019]/g, "'");
  return t;
}

/** Extract the first top-level `{...}` with brace balancing (string-aware). */
export function extractBalancedObject(text: string): string | null {
  const start = text.indexOf('{');
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escape = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escape) {
        escape = false;
        continue;
      }
      if (ch === '\\') {
        escape = true;
        continue;
      }
      if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}
