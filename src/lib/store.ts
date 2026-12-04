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
  status: "idle" | "running" | "success" | "error" | "stopped";
  nodeStatus: Record<string, NodeStatus>;
  results: Record<string, StepResult>;
  events: RunEvent[];
  summary?: Extract<RunEvent, { type: "run_end" }>;
  startedAt?: number;
}

const EMPTY_RUN: RunState = { status: "idle", nodeStatus: {}, results: {}, events: [] };
const STORAGE_KEY = "conduit:workflow:v1";

export interface Toast {
  id: number;
  tone: "info" | "success" | "error";
  text: string;
}

/**
 * Makes an imported or restored workflow safe to render: unknown step types are dropped,
 * missing config keys get their defaults, and edges to missing steps are removed.
 */
export function sanitizeWorkflow(raw: unknown): { workflow: Workflow; dropped: number } | null {
  if (!raw || typeof raw !== "object") return null;
  const wf = raw as Partial<Workflow>;
  if (!Array.isArray(wf.nodes) || !Array.isArray(wf.edges)) return null;
  let dropped = 0;
  const nodes: Workflow["nodes"] = [];
  for (const n of wf.nodes as unknown[]) {
    const node = n as Partial<Workflow["nodes"][number]> | null;
    const type = node?.data?.type;
    const def = type ? NODE_DEFINITIONS[type] : undefined;
    if (!node || typeof node.id !== "string" || !def || !type) {
      dropped++;
      continue;
    }
    const config: Record<string, string> = { ...def.defaults };
    for (const [k, v] of Object.entries(node.data?.config ?? {})) if (typeof v === "string") config[k] = v;
    const x = Number(node.position?.x);
    const y = Number(node.position?.y);
    nodes.push({
      id: node.id,
      type: "step",
      position: { x: Number.isFinite(x) ? x : 0, y: Number.isFinite(y) ? y : 0 },
      data: { type, label: typeof node.data?.label === "string" ? node.data.label : def.title, config },
    });
  }
  const ids = new Set(nodes.map((n) => n.id));
  const edges = (wf.edges as unknown[]).flatMap((e) => {
    const edge = e as Partial<Workflow["edges"][number]> | null;
    if (!edge || typeof edge.source !== "string" || typeof edge.target !== "string") return [];
    if (!ids.has(edge.source) || !ids.has(edge.target)) return [];
    return [
      {
        id: typeof edge.id === "string" ? edge.id : `${edge.source}-${edge.target}`,
        source: edge.source,
        target: edge.target,
        sourceHandle: typeof edge.sourceHandle === "string" ? edge.sourceHandle : null,
      },
    ];
  });
  return {
    workflow: {
      id: typeof wf.id === "string" ? wf.id : crypto.randomUUID(),
      name: typeof wf.name === "string" && wf.name.trim() ? wf.name.slice(0, 200) : "Imported workflow",
      nodes,
      edges,
    },
    dropped,
  };
}

let runController: AbortController | null = null;
let toastSeq = 0;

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
  toasts: Toast[];
  /** Panels that become overlays on narrow screens. */
  libraryOpen: boolean;
  inspectorOpen: boolean;
  shortcutsOpen: boolean;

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
  stopRun: () => void;
  clearRun: () => void;
  duplicateStep: (id: string) => void;
  importWorkflow: (raw: unknown) => boolean;
  toast: (text: string, tone?: Toast["tone"]) => void;
  dismissToast: (id: number) => void;
  setLibraryOpen: (open: boolean) => void;
  setInspectorOpen: (open: boolean) => void;
  setShortcutsOpen: (open: boolean) => void;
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
    toasts: [],
    libraryOpen: false,
    inspectorOpen: false,
    shortcutsOpen: false,

    hydrate: () => {
      let restored: Workflow | null = null;
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) restored = sanitizeWorkflow(JSON.parse(raw))?.workflow ?? null;
      } catch {
        restored = null;
      }
      if (restored && restored.nodes.length) get().loadWorkflow(restored);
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
      runController?.abort();
      runController = null;
      set({
        workflowId: wf.id,
        name: wf.name,
        nodes: toFlowNodes(wf),
        edges: toFlowEdges(wf),
        selectedId: null,
        inspectorOpen: false,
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
        get().toast("A workflow has exactly one trigger. Delete the current one first.", "error");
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
      set({ nodes: [...nodes.map((n) => ({ ...n, selected: false })), node], selectedId: id, libraryOpen: false });
      touch();
    },

    duplicateStep: (id) => {
      const src = get().nodes.find((n) => n.id === id);
      if (!src) return;
      if (isTrigger(src.data.type)) {
        get().toast("Triggers can't be duplicated: a workflow has exactly one.", "error");
        return;
      }
      const copyId = `${src.data.type.replace(/[A-Z]/g, (m) => "_" + m.toLowerCase())}_${Math.random().toString(36).slice(2, 7)}`;
      const copy: FlowNode = {
        id: copyId,
        type: "step",
        position: { x: src.position.x + 40, y: src.position.y + 60 },
        data: { ...src.data, label: `${src.data.label} copy`, config: { ...src.data.config } },
        selected: true,
      };
      set({ nodes: [...get().nodes.map((n) => ({ ...n, selected: false })), copy], selectedId: copyId });
      touch();
    },

    importWorkflow: (raw) => {
      const result = sanitizeWorkflow(raw);
      if (!result || result.workflow.nodes.length === 0) {
        get().toast("That file isn't a Conduit workflow export.", "error");
        return false;
      }
      get().loadWorkflow(result.workflow);
      get().toast(
        result.dropped
          ? `Imported "${result.workflow.name}". ${result.dropped} unsupported step${result.dropped === 1 ? " was" : "s were"} left out.`
          : `Imported "${result.workflow.name}".`,
        result.dropped ? "info" : "success",
      );
      return true;
    },

    toast: (text, tone = "info") => {
      const id = ++toastSeq;
      set({ toasts: [...get().toasts.slice(-2), { id, tone, text }] });
      setTimeout(() => get().dismissToast(id), 4200);
    },
    dismissToast: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
    setLibraryOpen: (open) => set({ libraryOpen: open }),
    setInspectorOpen: (open) => set({ inspectorOpen: open }),
    setShortcutsOpen: (open) => set({ shortcutsOpen: open }),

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

    select: (id) => set({ selectedId: id, inspectorOpen: id !== null }),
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

    stopRun: () => {
      if (!runController) return;
      runController.abort();
      runController = null;
      const run = get().run;
      set({
        run: {
          ...run,
          status: "stopped",
          nodeStatus: Object.fromEntries(
            Object.entries(run.nodeStatus).map(([k, v]) => [k, v === "queued" || v === "running" ? "idle" : v]),
          ),
          events: [...run.events, { type: "log", level: "warn", message: "Run stopped. No further steps were started.", at: Date.now() }],
        },
      });
    },

    runWorkflow: async () => {
      if (get().run.status === "running") return;
      const workflow = get().toWorkflow();
      const queued = Object.fromEntries(workflow.nodes.map((n) => [n.id, "queued" as NodeStatus]));
      set({ run: { ...EMPTY_RUN, status: "running", nodeStatus: queued, startedAt: Date.now() } });
      const controller = new AbortController();
      runController = controller;

      const apply = (event: RunEvent) => {
        // Ignore late events from a run that was stopped or replaced.
        if (controller.signal.aborted) return;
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
          signal: controller.signal,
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
        if (!controller.signal.aborted && get().run.status === "running") set({ run: { ...get().run, status: "error" } });
      } catch (err) {
        if (controller.signal.aborted) return;
        const message =
          err instanceof TypeError ? "Couldn't reach the server. Check your connection and try again." : err instanceof Error ? err.message : String(err);
        apply({ type: "log", level: "warn", message, at: Date.now() });
        set({ run: { ...get().run, status: "error" } });
        get().toast(message, "error");
      } finally {
        if (runController === controller) runController = null;
      }
    },
  };
});
