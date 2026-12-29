import { GoogleGenAI } from "@google/genai";

/**
 * Shared server-side Gemini helper with:
 * - Multi-model fallback chain: gemini-3.5-flash-lite (primary, highest throughput /
 *   lowest quota usage) -> gemini-helium (secondary fallback).
 * - Optional multi-key rotation if extra keys are added in Settings > Secrets
 *   (GEMINI_API_KEY, GEMINI_API_KEY_2, GEMINI_API_KEY_3, or comma-separated GEMINI_API_KEYS).
 * - Automatic retry with short exponential backoff on 429 / 5xx transient errors.
 */

export const MODEL_CHAIN = ["gemini-3.5-flash-lite", "gemini-helium"] as const;

function collectApiKeys(): string[] {
  const keys: string[] = [];
  const push = (val: string | undefined) => {
    if (!val) return;
    for (const part of val.split(",")) {
      const k = part.trim();
      if (k && !keys.includes(k)) keys.push(k);
    }
  };
  push(process.env.GEMINI_API_KEY);
  push(process.env.GEMINI_API_KEYS);
  push(process.env.GEMINI_API_KEY_2);
  push(process.env.GEMINI_API_KEY_3);
  return keys;
}

let clientCursor = 0;

function getClients(): GoogleGenAI[] {
  const keys = collectApiKeys();
  if (keys.length === 0) return [];
  return keys.map(
    (apiKey) =>
      new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { "User-Agent": "aistudio-build" } },
      })
  );
}

export function hasAnyGeminiKey(): boolean {
  return collectApiKeys().length > 0;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableStatus(err: unknown): boolean {
  const e = err as { status?: number; code?: number; message?: string };
  const status = e?.status ?? e?.code;
  if (status === 429 || status === 500 || status === 502 || status === 503 || status === 504) {
    return true;
  }
  const msg = (e?.message || "").toLowerCase();
  return (
    msg.includes("429") ||
    msg.includes("rate limit") ||
    msg.includes("resource_exhausted") ||
    msg.includes("unavailable") ||
    msg.includes("timeout") ||
    msg.includes("overloaded")
  );
}

export interface JsonInteractionRequest {
  input: string;
  systemInstruction: string;
  schema: Record<string, unknown>;
}

export interface JsonInteractionResult<T> {
  data: T;
  modelUsed: string;
}

function parseJsonSafe<T>(raw: string | undefined): T | null {
  if (!raw) return null;
  const trimmed = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "");
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    return null;
  }
}

export async function runGeminiJsonWithFallback<T>(
  req: JsonInteractionRequest
): Promise<JsonInteractionResult<T>> {
  const clients = getClients();
  if (clients.length === 0) {
    const err = new Error(
      "Gemini API key is not configured on the server. Please check Settings > Secrets."
    ) as Error & { status?: number };
    err.status = 500;
    throw err;
  }

  let lastError: unknown = null;

  // Try each model in priority order, rotating across all configured API keys
  for (const model of MODEL_CHAIN) {
    for (let attempt = 0; attempt < clients.length; attempt++) {
      const idx = (clientCursor + attempt) % clients.length;
      const client = clients[idx];
      try {
        const interaction = await client.interactions.create({
          model,
          input: req.input,
          system_instruction: req.systemInstruction,
          generation_config: {
            thinking_level: "minimal",
          },
          store: false,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: req.schema,
          },
        });

        const parsed = parseJsonSafe<T>(interaction.output_text);
        if (!parsed) {
          throw new Error(`Invalid JSON output from ${model}`);
        }
        clientCursor = (idx + 1) % clients.length;
        return { data: parsed, modelUsed: model };
      } catch (err) {
        lastError = err;
        // Brief backoff on transient rate limit / 5xx before rotating or falling back
        if (isRetryableStatus(err)) {
          await sleep(250 + attempt * 200);
          continue;
        }
        // Non-retryable client error (like 400/403) — try next key/model just in case
        continue;
      }
    }
  }

  const finalErr = lastError as { status?: number; message?: string } | null;
  const wrapped = new Error(
    finalErr?.message ||
      "All Gemini models failed to respond. Please try again in a moment."
  ) as Error & { status?: number };
  wrapped.status = finalErr?.status || 503;
  throw wrapped;
}
