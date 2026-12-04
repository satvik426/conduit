import type { TokenUsage } from "./types";

// USD per 1M tokens (input, output). Source: Anthropic pricing, Dec 2026.
const PRICES: Record<string, [number, number]> = {
  "claude-opus-5-5": [4, 20],
  "claude-sonnet-5-5": [2, 10],
  "claude-haiku-5-5": [0.1, 0.5],
};

export function costFor(model: string, usage: TokenUsage): number {
  const [inp, out] = PRICES[model] ?? PRICES["claude-opus-5-5"];
  return (usage.input * inp + usage.output * out) / 1_000_000;
}
