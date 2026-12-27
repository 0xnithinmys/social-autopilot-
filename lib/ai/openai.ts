import "server-only";
import OpenAI from "openai";
import { env, envOr } from "../env";

const g = globalThis as unknown as { __saOpenAI?: { key: string; client: OpenAI } };

/** One client per key and address, so a changed OPENAI_API_KEY or OPENAI_BASE_URL takes effect without a restart. */
export function openai(): OpenAI {
  const apiKey = env("OPENAI_API_KEY");
  const baseURL = process.env.OPENAI_BASE_URL?.trim() || undefined;
  const key = `${apiKey}|${baseURL ?? ""}`;
  if (g.__saOpenAI?.key !== key) g.__saOpenAI = { key, client: new OpenAI({ apiKey, baseURL, timeout: 180_000, maxRetries: 2 }) };
  return g.__saOpenAI.client;
}

/** A plain-English explanation of an OpenAI error, with what to do about it. */
export function explainAiError(e: unknown): string {
  const status = (e as { status?: number })?.status;
  const msg = String((e as Error)?.message ?? e);
  if (status === 429 && /credit|quota|billing/i.test(msg))
    return "Your OpenAI account has no credit left. Add credit at platform.openai.com, Settings, Billing, then press \"Write today again\".";
  if (status === 429) return "OpenAI is rate-limiting requests right now. Kite will try again on the next run.";
  if (status === 401)
    return "OpenAI rejected the API key. Check OPENAI_API_KEY: an OpenAI key starts with sk-. An Azure OpenAI key also needs OPENAI_BASE_URL and a deployed model.";
  if (status === 403) return "This OpenAI key is not allowed to use that model or feature. Check the project's permissions on platform.openai.com.";
  if (status === 404) return `The model "${model()}" is not available with this key. Set OPENAI_MODEL to a model your account can use.`;
  return msg.length > 300 ? `${msg.slice(0, 300)}...` : msg;
}

/** Model for research and writing. Set OPENAI_MODEL to switch, e.g. to the newest model on your OpenAI account. */
export function model(): string {
  return envOr("OPENAI_MODEL", "gpt-6.2-sol");
}

/**
 * Model for the agents that look at images (Designer, Art Director). Set OPENAI_DESIGN_MODEL to a stronger vision model
 * than OPENAI_MODEL: design quality depends on it, while research and writing can stay on the cheaper model.
 */
export function designModel(): string {
  return process.env.OPENAI_DESIGN_MODEL?.trim() || model();
}

/** Parses the JSON a structured-output response returns. */
export function parseJson<T>(text: string): T {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```$/, "");
  return JSON.parse(trimmed) as T;
}
