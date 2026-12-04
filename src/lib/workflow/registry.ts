import type { NodeConfig, NodeKind, NodeType } from "./types";

export type FieldType = "text" | "textarea" | "select" | "json" | "code";

export interface FieldDef {
  key: string;
  label: string;
  type: FieldType;
  placeholder?: string;
  help?: string;
  options?: { value: string; label: string; hint?: string }[];
  rows?: number;
}

export interface NodeDefinition {
  type: NodeType;
  kind: NodeKind;
  title: string;
  description: string;
  icon: string; // lucide icon name, resolved in the UI
  fields: FieldDef[];
  defaults: NodeConfig;
  /** Named output handles. Most nodes have a single default output. */
  outputs?: { id: string; label: string }[];
  /** Trigger nodes have no inputs. */
  hasInput: boolean;
}

export const MODEL_OPTIONS = [
  { value: "claude-opus-5-5", label: "Claude Opus 5.5", hint: "Most capable, best for nuanced writing" },
  { value: "claude-sonnet-5-5", label: "Claude Sonnet 5.5", hint: "Balanced speed, quality and cost" },
  { value: "claude-haiku-5-5", label: "Claude Haiku 5.5", hint: "Fastest and cheapest, great for routing" },
];

const EFFORT_OPTIONS = [
  { value: "low", label: "Low", hint: "Quick answers, fewest tokens" },
  { value: "medium", label: "Medium", hint: "A good default for most steps" },
  { value: "high", label: "High", hint: "Most thorough reasoning, slower" },
];

const modelField: FieldDef = {
  key: "model",
  label: "Model",
  type: "select",
  options: MODEL_OPTIONS,
};

const effortField: FieldDef = {
  key: "effort",
  label: "Effort",
  type: "select",
  options: EFFORT_OPTIONS,
  help: "Controls how much Claude reasons before answering.",
};

const TEMPLATE_HELP =
  "Supports {{input}}, {{input.field}}, {{trigger.field}} and {{steps.<nodeId>.field}}.";

export const NODE_DEFINITIONS: Record<NodeType, NodeDefinition> = {
  manualTrigger: {
    type: "manualTrigger",
    kind: "trigger",
    title: "Manual trigger",
    description: "Start the workflow by hand with a test payload.",
    icon: "Play",
    hasInput: false,
    fields: [
      {
        key: "payload",
        label: "Test payload (JSON)",
        type: "json",
        rows: 8,
        help: "Becomes {{trigger}} for every downstream step.",
      },
    ],
    defaults: { payload: '{\n  "text": "Hello from Conduit"\n}' },
  },
  webhookTrigger: {
    type: "webhookTrigger",
    kind: "trigger",
    title: "Webhook",
    description: "Runs when an HTTP POST hits the workflow endpoint.",
    icon: "Webhook",
    hasInput: false,
    fields: [
      { key: "path", label: "Path", type: "text", placeholder: "/hooks/new-lead" },
      {
        key: "payload",
        label: "Sample request body (JSON)",
        type: "json",
        rows: 10,
        help: "Used when you run the workflow from the editor.",
      },
    ],
    defaults: { path: "/hooks/incoming", payload: "{}" },
  },
  scheduleTrigger: {
    type: "scheduleTrigger",
    kind: "trigger",
    title: "Schedule",
    description: "Runs on a cron schedule.",
    icon: "Clock",
    hasInput: false,
    fields: [
      { key: "cron", label: "Cron expression", type: "text", placeholder: "0 9 * * 1-5" },
      { key: "payload", label: "Payload (JSON)", type: "json", rows: 6 },
    ],
    defaults: { cron: "0 9 * * 1-5", payload: "{}" },
  },
  aiPrompt: {
    type: "aiPrompt",
    kind: "ai",
    title: "Claude prompt",
    description: "Generate text: drafts, summaries, rewrites, replies.",
    icon: "Sparkles",
    hasInput: true,
    fields: [
      modelField,
      effortField,
      {
        key: "system",
        label: "System instructions",
        type: "textarea",
        rows: 4,
        placeholder: "You are a concise B2B copywriter...",
      },
      {
        key: "prompt",
        label: "Prompt",
        type: "textarea",
        rows: 6,
        help: TEMPLATE_HELP,
      },
    ],
    defaults: {
      model: "claude-opus-5-5",
      effort: "low",
      system: "You are a helpful assistant. Be concise.",
      prompt: "Summarize the following:\n\n{{input}}",
    },
  },
  aiClassify: {
    type: "aiClassify",
    kind: "ai",
    title: "Claude classify",
    description: "Route data into one of your categories, with a reason.",
    icon: "Tags",
    hasInput: true,
    fields: [
      modelField,
      effortField,
      {
        key: "categories",
        label: "Categories (comma separated)",
        type: "text",
        placeholder: "billing, bug, feature_request",
      },
      { key: "instructions", label: "Guidance", type: "textarea", rows: 3 },
      { key: "text", label: "Text to classify", type: "textarea", rows: 4, help: TEMPLATE_HELP },
    ],
    defaults: {
      model: "claude-opus-5-5",
      effort: "low",
      categories: "positive, neutral, negative",
      instructions: "",
      text: "{{input}}",
    },
  },
  aiExtract: {
    type: "aiExtract",
    kind: "ai",
    title: "Claude extract",
    description: "Turn messy text into clean, typed JSON fields.",
    icon: "Braces",
    hasInput: true,
    fields: [
      modelField,
      effortField,
      {
        key: "fields",
        label: "Fields (one per line: name: description)",
        type: "textarea",
        rows: 6,
        placeholder: "company: Company name\nbudget: Stated budget, or unknown",
      },
      { key: "text", label: "Source text", type: "textarea", rows: 4, help: TEMPLATE_HELP },
    ],
    defaults: {
      model: "claude-opus-5-5",
      effort: "low",
      fields: "name: Person's full name\nemail: Email address",
      text: "{{input}}",
    },
  },
  condition: {
    type: "condition",
    kind: "logic",
    title: "If / else",
    description: "Branch on a value from an earlier step.",
    icon: "GitBranch",
    hasInput: true,
    outputs: [
      { id: "true", label: "True" },
      { id: "false", label: "False" },
    ],
    fields: [
      { key: "value", label: "Value", type: "text", placeholder: "{{input.category}}", help: TEMPLATE_HELP },
      {
        key: "operator",
        label: "Operator",
        type: "select",
        options: [
          { value: "equals", label: "equals" },
          { value: "not_equals", label: "does not equal" },
          { value: "contains", label: "contains" },
          { value: "gt", label: "is greater than" },
          { value: "lt", label: "is less than" },
          { value: "exists", label: "is not empty" },
        ],
      },
      { key: "compareTo", label: "Compare to", type: "text", placeholder: "hot" },
    ],
    defaults: { value: "{{input}}", operator: "equals", compareTo: "" },
  },
  transform: {
    type: "transform",
    kind: "logic",
    title: "Transform",
    description: "Reshape data with a JSON template.",
    icon: "Shuffle",
    hasInput: true,
    fields: [
      {
        key: "template",
        label: "Output template (JSON)",
        type: "code",
        rows: 8,
        help: TEMPLATE_HELP,
      },
    ],
    defaults: { template: '{\n  "result": "{{input}}"\n}' },
  },
  httpRequest: {
    type: "httpRequest",
    kind: "action",
    title: "HTTP request",
    description: "Call any public HTTPS API.",
    icon: "Globe",
    hasInput: true,
    fields: [
      {
        key: "method",
        label: "Method",
        type: "select",
        options: ["GET", "POST", "PUT", "PATCH", "DELETE"].map((m) => ({ value: m, label: m })),
      },
      { key: "url", label: "URL", type: "text", placeholder: "https://api.example.com/items", help: TEMPLATE_HELP },
      { key: "body", label: "JSON body", type: "code", rows: 5 },
    ],
    defaults: { method: "GET", url: "https://api.github.com/repos/anthropics/anthropic-sdk-typescript", body: "" },
  },
  slackMessage: {
    type: "slackMessage",
    kind: "action",
    title: "Slack message",
    description: "Post to a channel (real when SLACK_WEBHOOK_URL is set).",
    icon: "MessageSquare",
    hasInput: true,
    fields: [
      { key: "channel", label: "Channel", type: "text", placeholder: "#sales" },
      { key: "message", label: "Message", type: "textarea", rows: 5, help: TEMPLATE_HELP },
    ],
    defaults: { channel: "#general", message: "New event: {{input}}" },
  },
  sendEmail: {
    type: "sendEmail",
    kind: "action",
    title: "Send email",
    description: "Compose an email (sandboxed: rendered, never sent).",
    icon: "Mail",
    hasInput: true,
    fields: [
      { key: "to", label: "To", type: "text", placeholder: "{{trigger.email}}" },
      { key: "subject", label: "Subject", type: "text" },
      { key: "body", label: "Body", type: "textarea", rows: 6, help: TEMPLATE_HELP },
    ],
    defaults: { to: "{{trigger.email}}", subject: "Thanks for reaching out", body: "{{input}}" },
  },
  output: {
    type: "output",
    kind: "action",
    title: "Output",
    description: "Collect the final result of a branch.",
    icon: "Flag",
    hasInput: true,
    fields: [{ key: "value", label: "Value", type: "textarea", rows: 3, help: TEMPLATE_HELP }],
    defaults: { value: "{{input}}" },
  },
};

export const KIND_META: Record<NodeKind, { label: string; color: string }> = {
  trigger: { label: "Triggers", color: "var(--kind-trigger)" },
  ai: { label: "AI steps", color: "var(--kind-ai)" },
  logic: { label: "Logic", color: "var(--kind-logic)" },
  action: { label: "Actions", color: "var(--kind-action)" },
};

export const isTrigger = (type: NodeType) => NODE_DEFINITIONS[type].kind === "trigger";
