"use client";

import { create } from "zustand";
import { addEdge, type Connection, type Edge, type EdgeChangeset, type Node, type NodeChangeset } from "@xyflow/react";
import type { NodeStatus, NodeType, RunEvent, TokenUsage, Workflow, WorkflowNodeData } from "./workflow/types";
import { NODE_DEFINITIONS, isTrigger } from "./workflow/registry";
import { TEMPLATES } from "./workflow/templates";
import { validateWorkflow } from "./workflow/validate";

export type FlowNode = Node<WorkflowNodeData, "step">;

export interface StepResult {
  output?: unknown;
  error?: string;
  reason?: string;
  durationMs?: number;
  usage?: TokenUsage;
  model?: string;
  simulated?: boolean;
  branch?: "true" | "false";
}

export interface RunState {
  status: "idle" | "running" | "success" | "error";
  nodeStatus: Record<string, NodeStatus>;
  results: Record<string, StepResult>;
  events: RunEvent[];
  summary?: Extract<RunEvent, { type: "run_end" }>;
  startedAt?: number;
}

const EMPTY_RUN: RunState = { status: "idle", nodeStatus: {}, results: {}, events: [] };
const STORAGE_KEY = "conduit:workflow:v1";

interface StudioState {
  workflowId: string;
  name: string;
  nodes: FlowNode[];
  edges: Edge[];
  selectedId: string | null;
  run: RunState;
  serverMode: "live" | "demo" | null;
  galleryOpen: boolean;
  problems: string[];
  /** Increments on every load so the canvas remounts and re-frames. */
  loadSeq: number;

  hydrate: () => void;
  loadWorkflow: (wf: Workflow) => void;
  loadTemplate: (slug: string) => void;
  setName: (name: string) => void;
  onNodesChange: (changes: NodeChangeset<FlowNode>) => void;
  onEdgesChange: (changes: EdgeChangeset<Edge>) => void;
  onConnect: (c: Connection) => void;
  addStep: (type: NodeType, position?: { x: number; y: number }) => void;
  updateConfig: (id: string, key: string, value: string) => void;
  updateLabel: (id: string, label: string) => void;
  removeStep: (id: string) => void;
  select: (id: string | null) => void;
  setGalleryOpen: (open: boolean) => void;
  toWorkflow: () => Workflow;
  runWorkflow: () => Promise<void>;
  clearRun: () => void;
}

const toFlowNodes = (wf: Workflow): FlowNode[] =>
  wf.nodes.map((n) => ({ id: n.id, type: "step", position: n.position, data: n.data }));

const toFlowEdges = (wf: Workflow): Edge[] =>
  wf.edges.map((e) => ({ id: e.id, source: e.source, target: e.target, sourceHandle: e.sourceHandle ?? undefined }));

let saveTimer: ReturnType<typeof setTimeout> | undefined;

export const useStudio = create<StudioState>()((set, get) => {
  const persist = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(get().toWorkflow()));
      } catch {
        /* storage full or disabled */
      }
    }, 300);
  };

  const touch = () => {
    set({ problems: validateWorkflow(get().toWorkflow()) });
    persist();
  };

  return {
    workflowId: "untitled",
    name: "Untitled workflow",
    nodes: [],
    edges: [],
    selectedId: null,
    run: EMPTY_RUN,
    serverMode: null,
    galleryOpen: false,
    problems: [],
    loadSeq: 0,

    hydrate: () => {
      let restored: Workflow | null = null;
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) restored = JSON.parse(raw) as Workflow;
      } catch {
        restored = null;
      }
      if (restored && restored.nodes?.length) get().loadWorkflow(restored);
      else {
        get().loadTemplate(TEMPLATES[0].slug);
        set({ galleryOpen: true });
      }
      fetch("/api/status")
        .then((r) => r.json())
        .then((s: { mode: "live" | "demo" }) => set({ serverMode: s.mode }))
        .catch(() => set({ serverMode: null }));
    },

    loadWorkflow: (wf) => {
      set({
        workflowId: wf.id,
        name: wf.name,
        nodes: toFlowNodes(wf),
        edges: toFlowEdges(wf),
        selectedId: null,
        run: EMPTY_RUN,
        loadSeq: get().loadSeq + 1,
      });
      touch();
    },

    loadTemplate: (slug) => {
      const t = TEMPLATES.find((x) => x.slug === slug);
      if (t) get().loadWorkflow(t.build());
      set({ galleryOpen: false });
    },

    setName: (name) => {
      set({ name });
      persist();
    },

    onNodesChange: (changes) => {
      set({ nodes: changes.applyTo(get().nodes) });
      const structural = changes.toArray().some((c) => c.type === "remove" || c.type === "add");
      if (structural) touch();
      else persist();
      const sel = get().selectedId;
      if (sel && !get().nodes.some((n) => n.id === sel)) set({ selectedId: null });
    },

    onEdgesChange: (changes) => {
      set({ edges: changes.applyTo(get().edges) });
      touch();
    },

    onConnect: (c) => {
      set({ edges: addEdge({ ...c, id: `${c.source}-${c.sourceHandle ?? "out"}-${c.target}` }, get().edges) });
      touch();
    },

    addStep: (type, position) => {
      const def = NODE_DEFINITIONS[type];
      const nodes = get().nodes;
      if (isTrigger(type) && nodes.some((n) => isTrigger(n.data.type))) {
        set({ problems: ["A workflow can only have one trigger. Delete the current trigger first.", ...get().problems] });
        return;
      }
      const id = `${type.replace(/[A-Z]/g, (m) => "_" + m.toLowerCase())}_${Math.random().toString(36).slice(2, 7)}`;
      const maxX = nodes.reduce((m, n) => Math.max(m, n.position.x), -300);
      const node: FlowNode = {
        id,
        type: "step",
        position: position ?? { x: maxX + 300, y: 170 },
        data: { type, label: def.title, config: { ...def.defaults } },
        selected: true,
      };
      set({ nodes: [...nodes.map((n) => ({ ...n, selected: false })), node], selectedId: id });
      touch();
    },

    updateConfig: (id, key, value) => {
      set({
        nodes: get().nodes.map((n) =>
          n.id === id ? { ...n, data: { ...n.data, config: { ...n.data.config, [key]: value } } } : n,
        ),
      });
      persist();
    },

    updateLabel: (id, label) => {
      set({ nodes: get().nodes.map((n) => (n.id === id ? { ...n, data: { ...n.data, label } } : n)) });
      persist();
    },

    removeStep: (id) => {
      set({
        nodes: get().nodes.filter((n) => n.id !== id),
        edges: get().edges.filter((e) => e.source !== id && e.target !== id),
        selectedId: get().selectedId === id ? null : get().selectedId,
      });
      touch();
    },

    select: (id) => set({ selectedId: id }),
    setGalleryOpen: (open) => set({ galleryOpen: open }),

    toWorkflow: () => {
      const { workflowId, name, nodes, edges } = get();
      return {
        id: workflowId,
        name,
        nodes: nodes.map((n) => ({
          id: n.id,
          type: "step" as const,
          position: { x: Math.round(n.position.x), y: Math.round(n.position.y) },
          data: { type: n.data.type, label: n.data.label, config: n.data.config },
        })),
        edges: edges.map((e) => ({ id: e.id, source: e.source, target: e.target, sourceHandle: e.sourceHandle ?? null })),
      };
    },

    clearRun: () => set({ run: EMPTY_RUN }),

    runWorkflow: async () => {
      if (get().run.status === "running") return;
      const workflow = get().toWorkflow();
      const queued = Object.fromEntries(workflow.nodes.map((n) => [n.id, "queued" as NodeStatus]));
      set({ run: { ...EMPTY_RUN, status: "running", nodeStatus: queued, startedAt: Date.now() } });

      const apply = (event: RunEvent) => {
        const run = get().run;
        const next: RunState = { ...run, events: [...run.events, event] };
        switch (event.type) {
          case "node_start":
            next.nodeStatus = { ...run.nodeStatus, [event.nodeId]: "running" };
            break;
          case "node_success":
            next.nodeStatus = { ...run.nodeStatus, [event.nodeId]: "success" };
            next.results = {
              ...run.results,
              [event.nodeId]: {
                output: event.output,
                durationMs: event.durationMs,
                usage: event.usage,
                model: event.model,
                simulated: event.simulated,
                branch: event.branch,
              },
            };
            break;
          case "node_error":
            next.nodeStatus = { ...run.nodeStatus, [event.nodeId]: "error" };
            next.results = { ...run.results, [event.nodeId]: { error: event.error, durationMs: event.durationMs } };
            break;
          case "node_skipped":
            next.nodeStatus = { ...run.nodeStatus, [event.nodeId]: "skipped" };
            next.results = { ...run.results, [event.nodeId]: { reason: event.reason } };
            break;
          case "run_end":
            next.status = event.status;
            next.summary = event;
            next.nodeStatus = Object.fromEntries(
              Object.entries(next.nodeStatus).map(([k, v]) => [k, v === "queued" ? "idle" : v]),
            );
            break;
          case "run_start":
            set({ serverMode: event.mode });
            break;
        }
        set({ run: next });
      };

      try {
        const res = await fetch("/api/run", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ workflow }),
        });
        if (!res.ok || !res.body) {
          const msg = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
          throw new Error(msg.error ?? `HTTP ${res.status}`);
        }
        const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
        let buffer = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += value;
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) if (line.trim()) apply(JSON.parse(line) as RunEvent);
        }
        if (get().run.status === "running") set({ run: { ...get().run, status: "error" } });
      } catch (err) {
        apply({ type: "log", level: "warn", message: err instanceof Error ? err.message : String(err), at: Date.now() });
        set({ run: { ...get().run, status: "error" } });
      }
    },
  };
});
