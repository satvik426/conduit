// Core domain types shared by the editor (client) and the execution engine (server).

export type NodeKind = "trigger" | "ai" | "logic" | "action";

export type NodeType =
  | "manualTrigger"
  | "webhookTrigger"
  | "scheduleTrigger"
  | "aiPrompt"
  | "aiClassify"
  | "aiExtract"
  | "condition"
  | "transform"
  | "httpRequest"
  | "slackMessage"
  | "sendEmail"
  | "output";

export type NodeConfig = Record<string, string>;

export interface WorkflowNodeData {
  type: NodeType;
  label: string;
  config: NodeConfig;
  [key: string]: unknown;
}

export interface WorkflowNode {
  id: string;
  type: "step";
  position: { x: number; y: number };
  data: WorkflowNodeData;
}

export interface WorkflowEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string | null;
}

export interface Workflow {
  id: string;
  name: string;
  description?: string;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
}

export type NodeStatus = "idle" | "queued" | "running" | "success" | "error" | "skipped";

export interface TokenUsage {
  input: number;
  output: number;
}

/** Events streamed from /api/run to the editor as NDJSON, one per line. */
export type RunEvent =
  | { type: "run_start"; runId: string; mode: "live" | "demo"; at: number }
  | { type: "node_start"; nodeId: string; at: number }
  | {
      type: "node_success";
      nodeId: string;
      output: unknown;
      durationMs: number;
      usage?: TokenUsage;
      model?: string;
      simulated?: boolean;
      branch?: "true" | "false";
      at: number;
    }
  | { type: "node_error"; nodeId: string; error: string; durationMs: number; at: number }
  | { type: "node_skipped"; nodeId: string; reason: string; at: number }
  | {
      type: "run_end";
      status: "success" | "error";
      durationMs: number;
      usage: TokenUsage;
      costUsd: number;
      at: number;
    }
  | { type: "log"; level: "info" | "warn"; message: string; at: number };
