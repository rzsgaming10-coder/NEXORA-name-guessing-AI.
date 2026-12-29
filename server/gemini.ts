import { GoogleGenAI } from "@google/genai";

/**
 * Shared server-side Gemini helper with:
 * - Multi-model fallback chain: gemini-3.5-flash-lite (primary, highest throughput /
 *   lowest quota usage) -> gemini-helium (secondary fallback).
 * - Optional multi-key rotation if extra keys are added in Settings > Secrets
 *   (GEMINI_API_KEY, GEMINI_API_KEY_2, GEMINI_API_KEY_3, or comma-separated GEMINI_API_KEYS).
 * - Per-model retry with backoff on transient RPM/5xx errors so we stay on
 *   gemini-3.5-flash-lite instead of spilling prematurely onto gemini-helium's
 *   smaller free-tier daily quota.
 * - Cooldown tracking when a model reports a daily quota limit.
 */

export const MODEL_CHAIN = ["gemini-3.5-flash-lite", "gemini-helium"] as const;

const modelKeyCooldown = new Map<string, number>();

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

function getErrorStatus(err: unknown): number | undefined {
  const e = err as { status?: number; code?: number; message?: string };
  if (typeof e?.status === "number") return e.status;
  if (typeof e?.code === "number") return e.code;
  const msg = (e?.message || "").toLowerCase();
  if (msg.includes("429") || msg.includes("resource_exhausted") || msg.includes("rate limit")) {
    return 429;
  }
  if (msg.includes("403") || msg.includes("permission_denied")) return 403;
  if (msg.includes("400") || msg.includes("api_key_invalid")) return 400;
  return undefined;
}

function isDailyQuotaError(err: unknown): boolean {
  const msg = ((err as { message?: string })?.message || "").toLowerCase();
  return (
    msg.includes("per day") ||
    msg.includes("requests per day") ||
    /retry in \d+h/i.test(msg)
  );
}

function parseRetryMs(err: unknown): number | null {
  const msg = (err as { message?: string })?.message || "";
  const hMatch = msg.match(/retry in\s*(\d+)h/i);
  if (hMatch) {
    return Math.min(30 * 60 * 1000, Number(hMatch[1]) * 60 * 60 * 1000);
  }
  const sMatch = msg.match(/retry in\s*([\d.]+)s/i);
  if (sMatch) {
    return Math.min(10_000, Math.ceil(Number(sMatch[1]) * 1000));
  }
  return null;
}

function isRetryableStatus(err: unknown): boolean {
  const status = getErrorStatus(err);
  if (status === 429 || status === 500 || status === 502 || status === 503 || status === 504) {
    return true;
  }
  const msg = ((err as { message?: string })?.message || "").toLowerCase();
  return (
    msg.includes("rate limit") ||
    msg.includes("resource_exhausted") ||
    msg.includes("unavailable") ||
    msg.includes("timeout") ||
    msg.includes("overloaded")
  );
}

function buildUserFriendlyError(err: unknown): { status: number; message: string } {
  const status = getErrorStatus(err) ?? 503;
  const rawMsg = ((err as { message?: string })?.message || "").trim();

  if (status === 429) {
    if (isDailyQuotaError(err)) {
      return {
        status: 429,
        message:
          "Free Tier daily Gemini quota is exhausted right now. Please try again later, add a backup key in Settings > Secrets, or upgrade to a billing-enabled API key.",
      };
    }
    return {
      status: 429,
      message:
        "Gemini rate limit reached (too many requests in a row). Please wait a few seconds and try again.",
    };
  }

  if (status === 403 || status === 400) {
    return {
      status,
      message:
        rawMsg ||
        "Please verify your GEMINI_API_KEY in Settings > Secrets.",
    };
  }

  return {
    status,
    message:
      rawMsg || "All Gemini models failed to respond. Please try again in a moment.",
  };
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
  let allCoolingDown = true;

  // Try each model in priority order, retrying primary model on transient RPM/5xx errors
  // before falling back to secondary models with tighter daily limits.
  for (const model of MODEL_CHAIN) {
    const retriesPerClient = model === "gemini-3.5-flash-lite" ? 2 : 1;

    for (let attempt = 0; attempt < clients.length; attempt++) {
      const idx = (clientCursor + attempt) % clients.length;
      const cooldownKey = `${model}:${idx}`;
      const coolUntil = modelKeyCooldown.get(cooldownKey) ?? 0;
      if (Date.now() < coolUntil) {
        continue;
      }
      allCoolingDown = false;

      const client = clients[idx];
      for (let retry = 0; retry < retriesPerClient; retry++) {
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
          const status = getErrorStatus(err);
          const daily = isDailyQuotaError(err);

          console.warn(
            `Gemini attempt failed (${model}, key#${idx + 1}, try ${retry + 1}/${retriesPerClient}, status=${status ?? "unknown"}):`,
            (err as { message?: string })?.message || err
          );

          if (daily) {
            const coolMs = parseRetryMs(err) ?? 10 * 60 * 1000;
            modelKeyCooldown.set(cooldownKey, Date.now() + coolMs);
            break; // Skip further retries on this daily-exhausted model+key
          }

          const hasMoreRetries = retry + 1 < retriesPerClient;
          if (hasMoreRetries && (isRetryableStatus(err) || String(err).includes("Invalid JSON"))) {
            const waitMs = parseRetryMs(err) ?? 750 + retry * 1000;
            await sleep(Math.min(waitMs, 3000));
            continue;
          }
          break;
        }
      }
    }
  }

  if (allCoolingDown && !lastError) {
    const wrapped = new Error(
      "Free Tier daily Gemini quota is temporarily exhausted. Please retry later or add a billing-enabled API key in Settings > Secrets."
    ) as Error & { status?: number };
    wrapped.status = 429;
    throw wrapped;
  }

  const friendly = buildUserFriendlyError(lastError);
  const wrapped = new Error(friendly.message) as Error & { status?: number };
  wrapped.status = friendly.status;
  throw wrapped;
}
