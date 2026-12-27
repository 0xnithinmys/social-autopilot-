import "server-only";
import { openai, parseJson } from "../ai/openai";
import type { Meter } from "./meter";

type Part = { type: "input_text"; text: string } | { type: "input_image"; image_url: string; detail: "low" | "high" };

/** One model call that must answer in the given JSON shape. Every call goes through the meter. */
export async function ask<T>(o: { step: string; model: string; meter: Meter; instructions: string; input: string | Part[]; schema: Record<string, unknown>; effort?: "low" | "medium"; maxTokens?: number }): Promise<T> {
  o.meter.guard(o.step);
  const r = await openai().responses.create({
    model: o.model,
    instructions: o.instructions,
    input: [{ role: "user", content: o.input }] as never,
    reasoning: { effort: o.effort ?? "low" },
    max_output_tokens: o.maxTokens ?? 4000,
    text: { format: { type: "json_schema", name: o.step.replace(/\W/g, "_"), strict: true, schema: o.schema } },
    store: false,
  });
  o.meter.text(o.step, o.model, r.usage as never);
  if (r.status === "incomplete") throw new Error(`${o.step}: the answer was cut off (${r.incomplete_details?.reason ?? "unknown"}).`);
  return parseJson<T>(r.output_text);
}
