import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { TokenUsage } from "@/lib/workflow/types";

export type RunMode = "live" | "demo";

/**
 * CONDUIT_MODE=live  always call Claude (credentials from env or `ant auth login`)
 * CONDUIT_MODE=demo  never call Claude; AI steps are simulated locally
 * unset              live when ANTHROPIC_API_KEY / ANTHROPIC_AUTH_TOKEN is set
 */
export function resolveMode(): RunMode {
  const forced = process.env.CONDUIT_MODE?.toLowerCase();
  if (forced === "live" || forced === "demo") return forced;
  return process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN ? "live" : "demo";
}

let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic());

type Effort = "low" | "medium" | "high";

export interface ClaudeCall {
  model: string;
  effort: Effort;
  system?: string;
  prompt: string;
  /** When set, Claude's answer is constrained to this JSON schema. */
  schema?: Record<string, unknown>;
}

export interface ClaudeResult {
  text: string;
  usage: TokenUsage;
  model: string;
}

export async function callClaude(call: ClaudeCall): Promise<ClaudeResult> {
  // Haiku has no server-side refusal fallback; the larger models fall back
  // automatically (and transparently) if a safety classifier declines.
  const supportsFallback = !call.model.startsWith("claude-haiku");

  try {
    const response = await getClient().beta.messages.create({
      model: call.model,
      max_tokens: 16000,
      ...(supportsFallback
        ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }
        : {}),
      ...(call.system ? { system: call.system } : {}),
      output_config: {
        effort: call.effort,
        ...(call.schema ? { format: { type: "json_schema" as const, schema: call.schema } } : {}),
      },
      messages: [{ role: "user", content: call.prompt }],
    });

    if (response.stop_reason === "refusal") {
      throw new Error(
        `Claude declined this request${response.stop_details?.category ? ` (${response.stop_details.category})` : ""}.`,
      );
    }
    if (response.stop_reason === "max_tokens") {
      throw new Error("Response hit the max_tokens limit. Narrow the prompt or split the step.");
    }

    const text = response.content
      .flatMap((block) => (block.type === "text" ? [block.text] : []))
      .join("")
      .trim();

    return {
      text,
      model: response.model,
      usage: { input: response.usage.input_tokens, output: response.usage.output_tokens },
    };
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) {
      throw new Error("Claude rejected the credentials. Check ANTHROPIC_API_KEY or run `ant auth login`.");
    }
    if (error instanceof Anthropic.RateLimitError) {
      throw new Error("Rate limited by the Claude API. Wait a moment and run again.");
    }
    if (error instanceof Anthropic.BadRequestError) {
      throw new Error(`Claude API rejected the request: ${error.message}`);
    }
    if (error instanceof Anthropic.APIConnectionError) {
      throw new Error("Could not reach the Claude API. Check your network connection.");
    }
    if (error instanceof Anthropic.APIError) {
      throw new Error(`Claude API error ${error.status ?? ""}: ${error.message}`.trim());
    }
    throw error;
  }
}
