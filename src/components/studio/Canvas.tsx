"use client";

import { useCallback, useMemo, type DragEvent } from "react";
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
  const { screenToFlowPosition } = useReactFlow();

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
      defaultEdgeOptions={{ type: "smoothstep" }}
      minZoom={0.3}
      maxZoom={1.75}
      proOptions={{ hideAttribution: true }}
      aria-label="Workflow canvas"
    >
      <Background variant={BackgroundVariant.Dots} gap={22} size={1.2} color="#262a31" />
      <Controls showInteractive={false} position="bottom-left" />
      <MiniMap
        position="bottom-right"
        pannable
        zoomable
        nodeColor={(n) => KIND_META[NODE_DEFINITIONS[(n as FlowNode).data.type].kind].color}
        nodeBorderRadius={6}
        maskColor="rgb(10 11 13 / 0.72)"
        style={{ width: 144, height: 90 }}
      />
    </ReactFlow>
  );
}
