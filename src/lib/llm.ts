const MODEL = process.env.GEMINI_MODEL || "gemini-flash-lite-latest";
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;
const CALL_TIMEOUT_MS = 9_000;

export type LlmFailureCode =
  | "no_key"
  | "demo"
  | "timeout"
  | "upstream"
  | "bad_json"
  | "budget"
  | "network";

export interface LlmSuccess<T> {
  ok: true;
  data: T;
  model: string;
  attempts: number;
}

export interface LlmFailure {
  ok: false;
  code: LlmFailureCode;
  error: string;
  attempts: number;
}

export type LlmResult<T> = LlmSuccess<T> | LlmFailure;

export interface LlmRequest {
  system: string;
  prompt: string;
  schema: Record<string, unknown>;
  temperature?: number;
  maxOutputTokens?: number;
  /** Absolute epoch ms after which the pipeline must stop calling the model. */
  deadline?: number;
}

export function llmConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY);
}

export function isDemoMode(): boolean {
  return !llmConfigured() || process.env.CIVICPULSE_DEMO === "1";
}

export function llmLabel(): string {
  if (isDemoMode()) return "deterministic demo";
  return MODEL;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Calls Gemini with a JSON response schema. It never throws: every failure is
 * returned so an agent can fall back to its deterministic path and still leave
 * an honest trace. Two retries cover transient 429/5xx and network errors; the
 * wait grows a little each time so a busy spell has a chance to clear.
 */
export async function geminiJson<T>(request: LlmRequest): Promise<LlmResult<T>> {
  if (isDemoMode()) {
    return {
      ok: false,
      code: "demo",
      error: "Deterministic demo mode is on",
      attempts: 0,
    };
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return {
      ok: false,
      code: "no_key",
      error: "GEMINI_API_KEY is not set",
      attempts: 0,
    };
  }

  const MAX_ATTEMPTS = 3;
  let attempts = 0;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    attempts = attempt;

    if (request.deadline && Date.now() > request.deadline - 2_500) {
      return {
        ok: false,
        code: "budget",
        error: "The pipeline time budget ran out",
        attempts,
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CALL_TIMEOUT_MS);

    try {
      const response = await fetch(ENDPOINT, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": apiKey,
        },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: request.system }] },
          contents: [{ role: "user", parts: [{ text: request.prompt }] }],
          generationConfig: {
            temperature: request.temperature ?? 0.2,
            maxOutputTokens: request.maxOutputTokens ?? 900,
            responseMimeType: "application/json",
            responseSchema: request.schema,
          },
        }),
      });

      clearTimeout(timer);

      if (response.status === 429 || response.status >= 500) {
        if (attempt < MAX_ATTEMPTS) {
          await sleep(500 * attempt + Math.random() * 250);
          continue;
        }
        return {
          ok: false,
          code: "upstream",
          error: `Gemini returned ${response.status}`,
          attempts,
        };
      }

      if (!response.ok) {
        return {
          ok: false,
          code: "upstream",
          error: `Gemini returned ${response.status}`,
          attempts,
        };
      }

      const payload = (await response.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };

      const raw =
        payload.candidates?.[0]?.content?.parts
          ?.map((part) => part.text ?? "")
          .join("") ?? "";

      if (!raw.trim()) {
        return {
          ok: false,
          code: "bad_json",
          error: "Gemini returned an empty answer",
          attempts,
        };
      }

      try {
        return {
          ok: true,
          data: JSON.parse(raw) as T,
          model: MODEL,
          attempts,
        };
      } catch {
        return {
          ok: false,
          code: "bad_json",
          error: "Gemini returned unreadable JSON",
          attempts,
        };
      }
    } catch (error) {
      clearTimeout(timer);
      const aborted =
        error instanceof Error && error.name === "AbortError";

      if (attempt < MAX_ATTEMPTS) {
        await sleep(500 * attempt + Math.random() * 250);
        continue;
      }

      return {
        ok: false,
        code: aborted ? "timeout" : "network",
        error: aborted ? "Gemini timed out" : "Gemini request failed",
        attempts,
      };
    }
  }

  return {
    ok: false,
    code: "network",
    error: "Gemini request failed",
    attempts,
  };
}
