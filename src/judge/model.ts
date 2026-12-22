// Model clients for semantic constraint checking (task L3; docs/ARCHITECTURE.md,
// section 5). Supports the Google Gemini REST API and a fake client for tests.
import type { ModelClient, ModelReply } from "./types.ts";

const DEFAULT_GEMINI_BASE_URL = "https://generativelanguage.googleapis.com";

/**
 * Estimates list-price USD cost from token counts for Gemini models.
 * The lab cap uses the estimate before billing credits and discounts.
 */
export function estimateCostUsd(
  model: string,
  promptTokens: number | null,
  completionTokens: number | null,
): number {
  if (promptTokens === null && completionTokens === null) return 0;
  const inTok = promptTokens ?? 0;
  const outTok = completionTokens ?? 0;

  let inputPerMillion = 0.3;
  let outputPerMillion = 2.5;
  // https://ai.google.dev/gemini-api/docs/models/gemini-helium#pricing
  if (model === "gemini-helium") {
    inputPerMillion = 1.5;
    outputPerMillion = 7.5;
  } else if (model.includes("pro")) {
    inputPerMillion = 1.25;
    outputPerMillion = 10.0;
  } else if (model.includes("flash-lite") || model.includes("2.0-flash")) {
    inputPerMillion = 0.1;
    outputPerMillion = 0.4;
  }

  return (
    (inTok / 1_000_000) * inputPerMillion +
    (outTok / 1_000_000) * outputPerMillion
  );
}

interface GeminiResponsePayload {
  responseId?: string;
  candidates?: {
    content?: {
      parts?: { text?: string; thought?: boolean }[];
    };
  }[];
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    thoughtsTokenCount?: number;
  };
}

/**
 * Creates a Google Gemini REST client using `x-goog-api-key` and structured JSON
 * output matching the verdict/evidence schema.
 */
export function createGeminiModelClient(options: {
  apiKey: string;
  model: string;
  baseUrl?: string;
  fetchFn?: typeof fetch;
  /**
   * Waits before each new try after HTTP 429 or 5xx, which the API sends for a short
   * overload or the per-minute limit. Empty (the default) means no retry. The caller's
   * timeout still bounds the whole call, so a retry never outlives it.
   */
  retryDelaysMs?: number[];
}): ModelClient {
  const baseUrl = (options.baseUrl ?? DEFAULT_GEMINI_BASE_URL).replace(
    /\/+$/,
    "",
  );
  const fetchImpl = options.fetchFn ?? fetch;
  const retryDelaysMs = options.retryDelaysMs ?? [];

  return {
    provider: "google-gemini",
    model: options.model,
    async complete(
      prompt: string,
      signal: AbortSignal,
      httpStatuses: (number | null)[] = [],
    ): Promise<ModelReply> {
      const url = `${baseUrl}/v1beta/models/${encodeURIComponent(options.model)}:generateContent`;
      const send = async () => {
        const index = httpStatuses.push(null) - 1;
        const response = await fetchImpl(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": options.apiKey,
          },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0,
              responseMimeType: "application/json",
              responseSchema: {
                type: "OBJECT",
                properties: {
                  verdict: {
                    type: "STRING",
                    enum: ["pass", "violation", "unsure"],
                  },
                  evidence: {
                    type: "ARRAY",
                    items: {
                      type: "OBJECT",
                      properties: {
                        line: { type: "INTEGER" },
                        text: { type: "STRING" },
                      },
                      required: ["line", "text"],
                    },
                  },
                },
                required: ["verdict", "evidence"],
              },
            },
          }),
          signal,
        });

        httpStatuses[index] = response.status;
        return response;
      };
      let response = await send();
      for (const delayMs of retryDelaysMs) {
        if (response.status !== 429 && response.status < 500) break;
        // The daily quota lasts hours: retrying only slows every call down until unsure.
        if (
          response.status === 429 &&
          /PerDay/.test(await response.clone().text())
        ) {
          break;
        }
        await waitOrAbort(delayMs, signal);
        response = await send();
      }

      if (!response.ok) {
        // Never leak the API key in error messages.
        throw new Error(
          `Gemini API error ${response.status} (${response.statusText})`,
        );
      }

      const data = (await response.json()) as GeminiResponsePayload;
      const parts = data.candidates?.[0]?.content?.parts ?? [];
      const text = parts
        .filter((p) => p.thought !== true)
        .map((p) => p.text ?? "")
        .join("");
      const requestId =
        data.responseId ??
        response.headers.get("x-request-id") ??
        response.headers.get("x-goog-request-id") ??
        null;
      const promptTokens = data.usageMetadata?.promptTokenCount ?? null;
      const candidatesTokens = data.usageMetadata?.candidatesTokenCount;
      const thoughtsTokens = data.usageMetadata?.thoughtsTokenCount;
      const completionTokens =
        candidatesTokens === undefined && thoughtsTokens === undefined
          ? null
          : (candidatesTokens ?? 0) + (thoughtsTokens ?? 0);

      return {
        text,
        requestId,
        promptTokens,
        completionTokens,
        costUsd: estimateCostUsd(options.model, promptTokens, completionTokens),
      };
    },
  };
}

/** Resolves after ms, or rejects with an AbortError as soon as the signal aborts. */
function waitOrAbort(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      reject(new DOMException("Model call aborted", "AbortError"));
    };
    if (signal.aborted) return abort();
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", abort);
      resolve();
    }, ms);
    signal.addEventListener("abort", abort, { once: true });
  });
}

/** Creates an in-memory fake model client for tests. */
export function createFakeModelClient(
  completeFn: (prompt: string, signal: AbortSignal) => Promise<ModelReply>,
  meta?: { provider?: string; model?: string },
): ModelClient {
  return {
    provider: meta?.provider ?? "fake",
    model: meta?.model ?? "fake-model",
    complete: completeFn,
  };
}
