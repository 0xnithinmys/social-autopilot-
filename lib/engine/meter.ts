import "server-only";

/**
 * What every post costs, in rupees. Rates are what Azure billed this account in December 2026 (before GST).
 * `write` is the rate for prompt tokens that are not a cache hit: gpt-6.2-sol bills those as cache writes, so the
 * meter assumes the dearer rate and never under-reports.
 */
const RATES: Record<string, { input: number; write: number; cached: number; output: number }> = {
  "gpt-5.4-mini": { input: 62.4, write: 62.4, cached: 6.24, output: 374.4 },
  "gpt-6.2-sol": { input: 166.4, write: 208, cached: 8.32, output: 832 },
};
/** An unknown model is priced like the dearest one. */
const FALLBACK = RATES["gpt-6.2-sol"];
const PICTURE_PER_MEGAPIXEL = 2.5;

export type CostLine = { step: string; model: string; input: number; cached: number; output: number; inr: number };
type Usage = { input_tokens?: number; output_tokens?: number; input_tokens_details?: { cached_tokens?: number } };

export class BudgetError extends Error {}

/** Adds up one post's spend and refuses the next paid call once the limit is reached. */
export class Meter {
  lines: CostLine[] = [];
  constructor(readonly limitInr: number) {}
  get total() {
    return this.lines.reduce((s, l) => s + l.inr, 0);
  }
  /** Call before every paid request. */
  guard(step: string) {
    if (this.total >= this.limitInr) throw new BudgetError(`Stopped before "${step}": this post already cost ₹${this.total.toFixed(2)} (limit ₹${this.limitInr}).`);
  }
  text(step: string, model: string, u: Usage | undefined) {
    const r = RATES[model] ?? FALLBACK;
    const input = u?.input_tokens ?? 0;
    const cached = u?.input_tokens_details?.cached_tokens ?? 0;
    const output = u?.output_tokens ?? 0;
    this.lines.push({ step, model, input, cached, output, inr: ((input - cached) * r.write + cached * r.cached + output * r.output) / 1e6 });
  }
  /** The bill shows fractions of a megapixel, so smaller pictures cost less. */
  picture(step: string, model: string, width: number, height: number) {
    this.lines.push({ step, model, input: 0, cached: 0, output: 0, inr: ((width * height) / 1_048_576) * PICTURE_PER_MEGAPIXEL });
  }
  summary() {
    return { totalInr: Number(this.total.toFixed(2)), lines: this.lines.map((l) => ({ ...l, inr: Number(l.inr.toFixed(3)) })) };
  }
}
