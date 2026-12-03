import type { Ask } from "./queries.ts";

// Gemini's text endpoint, the same model family the class's ConceptBox uses
const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";
const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const FALLBACK_MODEL = "gemini-3.5-flash-lite";
// how long to wait for the model, in milliseconds. a slow answer falls back to the plain rule
const TIMEOUT = 15_000;

async function callGemini(
  fetchImpl: typeof globalThis.fetch,
  key: string,
  model: string,
  prompt: string,
): Promise<string> {
  const response = await fetchImpl(`${ENDPOINT}/${model}:generateContent`, {
    method: "POST",
    // the key stays on the server and goes in a header, never in a URL
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (!response.ok) {
    const err = new Error(`Gemini answered with status ${response.status}`) as Error & { status?: number };
    err.status = response.status;
    throw err;
  }
  const body = (await response.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  return (body.candidates?.[0]?.content?.parts ?? []).map((part) => part.text ?? "").join("");
}

function isTransientModelFailure(error: unknown): boolean {
  if (error instanceof Error && error.name === "TimeoutError") return true;
  const status = (error as { status?: number } | null)?.status;
  return status === 429 || status === 503;
}

/**
 * Returns a function that sends a prompt to Gemini and resolves to its text answer, or undefined when no
 * GEMINI_API_KEY is set, in which case suggestions fall back to the plain rule. The returned function raises
 * when the model can't be reached or answers with an error status.
 */
export function geminiFromEnv(
  { key = process.env.GEMINI_API_KEY, model = process.env.GEMINI_MODEL || DEFAULT_MODEL, fetch = globalThis.fetch }: {
    key?: string;
    model?: string;
    fetch?: typeof globalThis.fetch;
  } = {},
): Ask | undefined {
  if (!key) return undefined;
  return async (prompt: string) => {
    try {
      return await callGemini(fetch, key, model, prompt);
    } catch (error) {
      if (model !== FALLBACK_MODEL && isTransientModelFailure(error)) {
        return await callGemini(fetch, key, FALLBACK_MODEL, prompt);
      }
      throw error;
    }
  };
}
