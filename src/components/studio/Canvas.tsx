"use client";

import { useCallback, useEffect, useMemo, type DragEvent } from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  getOutgoers,
  useReactFlow,
  type Connection,
  type Edge,
} from "@xyflow/react";
import { LayoutTemplate, MousePointerClick } from "lucide-react";
import { useStudio, type FlowNode } from "@/lib/store";
import { KIND_META, NODE_DEFINITIONS } from "@/lib/workflow/registry";
import type { NodeType } from "@/lib/workflow/types";
import { StepNode } from "./StepNode";

const nodeTypes = { step: StepNode };
export const DRAG_MIME = "application/x-conduit-step";

export function Canvas() {
  const nodes = useStudio((s) => s.nodes);
  const edges = useStudio((s) => s.edges);
  const run = useStudio((s) => s.run);
  const onNodesChange = useStudio((s) => s.onNodesChange);
  const onEdgesChange = useStudio((s) => s.onEdgesChange);
  const onConnect = useStudio((s) => s.onConnect);
  const addStep = useStudio((s) => s.addStep);
  const select = useStudio((s) => s.select);
  const loadSeq = useStudio((s) => s.loadSeq);
  const setGalleryOpen = useStudio((s) => s.setGalleryOpen);
  const setLibraryOpen = useStudio((s) => s.setLibraryOpen);
  const { screenToFlowPosition, fitView } = useReactFlow();

  // Re-frame the graph when the window changes size (rotation, resizing, panels docking).
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const onResize = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void fitView({ padding: "8%", maxZoom: 1, duration: 200 }), 150);
    };
    window.addEventListener("resize", onResize);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("resize", onResize);
    };
  }, [fitView]);

  const styledEdges = useMemo<Edge[]>(() => {
    if (run.status === "idle") return edges;
    return edges.map((e) => {
      const src = run.nodeStatus[e.source];
      const tgt = run.nodeStatus[e.target];
      const branch = run.results[e.source]?.branch;
      const notTaken = branch !== undefined && e.sourceHandle !== branch;
      let className = "";
      if (notTaken) className = "edge-idle-branch";
      else if (src === "success" && tgt === "running") className = "edge-running";
      else if (src === "success" && (tgt === "success" || tgt === "error")) className = "edge-done";
      return { ...e, className, animated: false };
    });
  }, [edges, run]);

  const isValidConnection = useCallback(
    (c: Connection | Edge) => {
      if (c.source === c.target) return false;
      const target = nodes.find((n) => n.id === c.target);
      if (!target || !NODE_DEFINITIONS[target.data.type].hasInput) return false;
      // Reject connections that would create a cycle.
      const seen = new Set<string>();
      const walk = (node: FlowNode): boolean => {
        if (seen.has(node.id)) return false;
        seen.add(node.id);
        for (const out of getOutgoers(node, nodes, edges)) {
          if (out.id === c.source || walk(out)) return true;
        }
        return false;
      };
      return !walk(target);
    },
    [nodes, edges],
  );

  const onDrop = useCallback(
    (event: DragEvent) => {
      event.preventDefault();
      const type = event.dataTransfer.getData(DRAG_MIME) as NodeType;
      if (!type || !NODE_DEFINITIONS[type]) return;
      const pos = screenToFlowPosition({ x: event.clientX, y: event.clientY });
      addStep(type, { x: pos.x - 118, y: pos.y - 30 });
    },
    [screenToFlowPosition, addStep],
  );

  return (
    <>
    <ReactFlow
      key={loadSeq}
      fitView
      fitViewOptions={{ padding: "8%", maxZoom: 1 }}
      nodes={nodes}
      edges={styledEdges}
      nodeTypes={nodeTypes}
      onNodesChange={onNodesChange}
      onEdgesChange={onEdgesChange}
      onConnect={onConnect}
      isValidConnection={isValidConnection}
      onNodeClick={(_, n) => select(n.id)}
      onPaneClick={() => select(null)}
      onDrop={onDrop}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
      }}
      deleteKeyCode={["Backspace", "Delete"]}
      snapToGrid
      snapGrid={[11, 11]}
      panOnScroll
      zoomOnPinch
      defaultEdgeOptions={{ type: "smoothstep" }}
      minZoom={0.3}
      maxZoom={1.75}
      proOptions={{ hideAttribution: true }}
      aria-label="Workflow canvas"
    >
      <Background variant={BackgroundVariant.Dots} gap={22} size={1.1} color="#2a2a30" />
      <Controls showInteractive={false} position="bottom-left" />
      <MiniMap
        position="bottom-right"
        pannable
        zoomable
        nodeColor={(n) => KIND_META[NODE_DEFINITIONS[(n as FlowNode).data.type].kind].color}
        nodeBorderRadius={6}
        maskColor="rgb(11 11 12 / 0.72)"
        style={{ width: 144, height: 90 }}
        className="!hidden md:!block"
      />
    </ReactFlow>
    {nodes.length === 0 && (
      <div className="pointer-events-none absolute inset-0 grid place-items-center p-6">
        <div className="pointer-events-auto max-w-[340px] text-center">
          <div className="mx-auto mb-4 grid h-11 w-11 place-items-center rounded-xl border border-line-strong bg-panel-2 text-muted">
            <MousePointerClick size={18} />
          </div>
          <h2 className="font-display text-[26px] leading-8 text-text">An empty canvas</h2>
          <p className="mt-2 text-[13px] leading-5 text-muted">
            Start with a trigger from the step library, or open a template that already runs end to end.
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <button
              onClick={() => setGalleryOpen(true)}
              className="flex h-8 items-center gap-1.5 rounded-lg bg-accent px-3 text-[12.5px] font-semibold text-accent-ink hover:brightness-95"
            >
              <LayoutTemplate size={14} /> Browse templates
            </button>
            <button
              onClick={() => {
                addStep("manualTrigger", { x: 0, y: 0 });
                requestAnimationFrame(() => void fitView({ padding: "40%", maxZoom: 1 }));
              }}
              className="h-8 rounded-lg border border-line-strong px-3 text-[12.5px] text-muted hover:bg-panel-2 hover:text-text"
            >
              Add a manual trigger
            </button>
          </div>
          <button onClick={() => setLibraryOpen(true)} className="mt-3 text-[12px] text-faint underline-offset-2 hover:underline lg:hidden">
            Open the step library
          </button>
        </div>
      </div>
    )}
    </>
  );
}
