import type { Ask } from "./queries.ts";

// Gemini's text endpoint, the same model family the class's ConceptBox uses
const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";
const DEFAULT_MODEL = "gemini-3.7-flash";
// how long to wait for the model, in milliseconds. a slow answer falls back to the plain rule
const TIMEOUT = 15_000;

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
    const response = await fetch(`${ENDPOINT}/${model}:generateContent`, {
      method: "POST",
      // the key stays on the server and goes in a header, never in a URL
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
      signal: AbortSignal.timeout(TIMEOUT),
    });
    if (!response.ok) throw new Error(`Gemini answered with status ${response.status}`);
    const body = (await response.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    return (body.candidates?.[0]?.content?.parts ?? []).map((part) => part.text ?? "").join("");
  };
}
