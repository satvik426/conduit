import "server-only";
import type { NodeConfig, NodeType, TokenUsage } from "@/lib/workflow/types";
import { parseJsonSafe, render, renderJson, stringify, type TemplateScope } from "@/lib/workflow/template";
import { callClaude, type RunMode } from "./claude";
import { simulateClassify, simulateExtract, simulatedLatency, simulatePrompt } from "./simulate";

export interface NodeResult {
  output: unknown;
  usage?: TokenUsage;
  model?: string;
  simulated?: boolean;
  branch?: "true" | "false";
}

export interface NodeContext {
  config: NodeConfig;
  scope: TemplateScope;
  mode: RunMode;
}

type Executor = (ctx: NodeContext) => Promise<NodeResult>;

const effortOf = (c: NodeConfig) =>
  (["low", "medium", "high"].includes(c.effort) ? c.effort : "low") as "low" | "medium" | "high";

const parseFieldSpec = (spec: string) =>
  spec
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [name, ...desc] = line.split(":");
      return { name: name.trim().replace(/\s+/g, "_"), description: desc.join(":").trim() };
    })
    .filter((f) => f.name);

const triggerExecutor: Executor = async ({ config }) => ({
  output: parseJsonSafe(config.payload, {}),
});

const PRIVATE_HOST =
  /^(localhost|0\.0\.0\.0|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1\]?|.*\.internal$|.*\.local$)/i;

export const EXECUTORS: Record<NodeType, Executor> = {
  manualTrigger: triggerExecutor,
  webhookTrigger: triggerExecutor,
  scheduleTrigger: triggerExecutor,

  async aiPrompt({ config, scope, mode }) {
    const system = render(config.system, scope);
    const prompt = render(config.prompt, scope);
    if (!prompt.trim()) throw new Error("Prompt is empty.");
    if (mode === "demo") {
      await simulatedLatency();
      return { output: { text: simulatePrompt(system, prompt) }, simulated: true, model: config.model };
    }
    const res = await callClaude({ model: config.model, effort: effortOf(config), system, prompt });
    return { output: { text: res.text }, usage: res.usage, model: res.model };
  },

  async aiClassify({ config, scope, mode }) {
    const categories = config.categories
      .split(",")
      .map((c) => c.trim())
      .filter(Boolean);
    if (categories.length < 2) throw new Error("Add at least two categories.");
    const text = render(config.text, scope);

    if (mode === "demo") {
      await simulatedLatency();
      return { output: simulateClassify(text, categories), simulated: true, model: config.model };
    }

    const res = await callClaude({
      model: config.model,
      effort: effortOf(config),
      system:
        "You are a precise classifier inside an automation pipeline. Pick exactly one category. " +
        "Confidence is your calibrated probability that the category is correct. Keep reasoning to one sentence.",
      prompt: `Categories: ${categories.join(", ")}\n${
        config.instructions ? `Guidance: ${render(config.instructions, scope)}\n` : ""
      }\n<text>\n${text}\n</text>`,
      schema: {
        type: "object",
        properties: {
          category: { type: "string", enum: categories },
          confidence: { type: "number" },
          reasoning: { type: "string" },
        },
        required: ["category", "confidence", "reasoning"],
        additionalProperties: false,
      },
    });
    return { output: JSON.parse(res.text), usage: res.usage, model: res.model };
  },

  async aiExtract({ config, scope, mode }) {
    const fields = parseFieldSpec(config.fields);
    if (fields.length === 0) throw new Error("Define at least one field to extract.");
    const text = render(config.text, scope);

    if (mode === "demo") {
      await simulatedLatency();
      return {
        output: simulateExtract(text, scope.input, fields.map((f) => f.name)),
        simulated: true,
        model: config.model,
      };
    }

    const res = await callClaude({
      model: config.model,
      effort: effortOf(config),
      system:
        "You extract structured data for an automation pipeline. Use only information present in the text. " +
        'When a value is not stated, return "unknown". Never invent contact details.',
      prompt: `Extract these fields:\n${fields
        .map((f) => `- ${f.name}: ${f.description || f.name}`)
        .join("\n")}\n\n<text>\n${text}\n</text>`,
      schema: {
        type: "object",
        properties: Object.fromEntries(
          fields.map((f) => [f.name, { type: "string", description: f.description || f.name }]),
        ),
        required: fields.map((f) => f.name),
        additionalProperties: false,
      },
    });
    return { output: JSON.parse(res.text), usage: res.usage, model: res.model };
  },

  async condition({ config, scope }) {
    const raw = render(config.value, scope).trim();
    const cmp = render(config.compareTo, scope).trim();
    const a = raw.toLowerCase();
    const b = cmp.toLowerCase();
    let result: boolean;
    switch (config.operator) {
      case "not_equals":
        result = a !== b;
        break;
      case "contains":
        result = a.includes(b);
        break;
      case "gt":
        result = Number(raw) > Number(cmp);
        break;
      case "lt":
        result = Number(raw) < Number(cmp);
        break;
      case "exists":
        result = a.length > 0 && a !== "unknown" && a !== "null";
        break;
      default:
        result = a === b;
    }
    return {
      output: { result, evaluated: `${raw || '""'} ${config.operator} ${cmp || '""'}`, passthrough: scope.input },
      branch: result ? "true" : "false",
    };
  },

  async transform({ config, scope }) {
    try {
      return { output: renderJson(config.template, scope) };
    } catch {
      throw new Error("Template did not produce valid JSON after substitution.");
    }
  },

  async httpRequest({ config, scope }) {
    const url = new URL(render(config.url, scope).trim());
    if (url.protocol !== "https:") throw new Error("Only https:// URLs are allowed.");
    if (PRIVATE_HOST.test(url.hostname)) throw new Error("Private and local network addresses are blocked.");

    const method = config.method || "GET";
    const body = config.body?.trim() && method !== "GET" ? JSON.stringify(renderJson(config.body, scope)) : undefined;
    const res = await fetch(url, {
      method,
      body,
      headers: { "content-type": "application/json", "user-agent": "conduit-workflow/1.0" },
      signal: AbortSignal.timeout(10_000),
      redirect: "error",
    });
    const text = (await res.text()).slice(0, 20_000);
    let data: unknown = text;
    try {
      data = JSON.parse(text);
    } catch {
      /* keep text */
    }
    if (!res.ok) throw new Error(`HTTP ${res.status} from ${url.hostname}`);
    return { output: { status: res.status, data } };
  },

  async slackMessage({ config, scope }) {
    const message = render(config.message, scope);
    const channel = render(config.channel, scope);
    const webhook = process.env.SLACK_WEBHOOK_URL;
    if (!webhook) {
      return { output: { delivered: false, sandboxed: true, channel, message } };
    }
    const res = await fetch(webhook, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: message }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Slack returned HTTP ${res.status}`);
    return { output: { delivered: true, channel, message } };
  },

  async sendEmail({ config, scope }) {
    // Deliberately sandboxed: the email is rendered for review, never sent.
    return {
      output: {
        delivered: false,
        sandboxed: true,
        to: render(config.to, scope),
        subject: render(config.subject, scope),
        body: render(config.body, scope),
      },
    };
  },

  async output({ config, scope }) {
    const value = render(config.value, scope);
    try {
      return { output: JSON.parse(value) };
    } catch {
      return { output: value };
    }
  },
};

export { stringify };
