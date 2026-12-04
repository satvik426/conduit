"use client";

import { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { AlertTriangle, Check, CircleSlash, Loader2 } from "lucide-react";
import type { FlowNode } from "@/lib/store";
import { useStudio } from "@/lib/store";
import { KIND_META, MODEL_OPTIONS, NODE_DEFINITIONS } from "@/lib/workflow/registry";
import type { WorkflowNodeData } from "@/lib/workflow/types";
import { StepIcon } from "./icons";

function summarize(data: WorkflowNodeData): string {
  const c = data.config;
  switch (data.type) {
    case "aiPrompt":
    case "aiClassify":
    case "aiExtract": {
      const model = MODEL_OPTIONS.find((m) => m.value === c.model)?.label.replace("Claude ", "") ?? c.model;
      const extra =
        data.type === "aiClassify"
          ? c.categories
          : data.type === "aiExtract"
            ? `${c.fields.split("\n").filter(Boolean).length} fields`
            : `${c.effort} effort`;
      return `${model} · ${extra}`;
    }
    case "condition":
      return `${c.value} ${c.operator.replace("_", " ")} ${c.compareTo}`.trim();
    case "webhookTrigger":
      return `POST ${c.path}`;
    case "scheduleTrigger":
      return `cron ${c.cron}`;
    case "httpRequest":
      return `${c.method} ${c.url.replace(/^https?:\/\//, "")}`;
    case "slackMessage":
      return c.channel;
    case "sendEmail":
      return `to ${c.to}`;
    case "manualTrigger":
      return "Run from the editor";
    case "transform":
      return "JSON template";
    default:
      return NODE_DEFINITIONS[data.type].description;
  }
}

function StepNodeInner({ id, data, selected }: NodeProps<FlowNode>) {
  const def = NODE_DEFINITIONS[data.type];
  const kind = KIND_META[def.kind];
  const status = useStudio((s) => s.run.nodeStatus[id] ?? "idle");
  const result = useStudio((s) => s.run.results[id]);

  const ring =
    status === "error"
      ? "var(--danger)"
      : status === "success"
        ? "color-mix(in oklab, var(--success) 55%, transparent)"
        : status === "running"
          ? "var(--signal)"
          : selected
            ? `color-mix(in oklab, ${kind.color} 75%, transparent)`
            : "var(--line-strong)";

  return (
    <div
      className={`relative w-[236px] rounded-[14px] bg-panel-2 transition-[box-shadow,opacity] duration-200 ${
        status === "running" ? "node-running" : ""
      } ${status === "skipped" ? "opacity-45" : ""}`}
      style={{
        boxShadow: `0 0 0 ${selected && status === "idle" ? 1.5 : 1}px ${ring}, 0 1px 0 rgb(255 255 255 / 0.03) inset, 0 12px 32px -14px rgb(0 0 0 / 0.8)`,
      }}
    >
      <div
        className="absolute inset-x-3 top-0 h-px"
        style={{ background: `linear-gradient(90deg, transparent, ${kind.color}, transparent)`, opacity: 0.7 }}
      />
      <div className="flex items-start gap-2.5 px-3 pt-2.5 pb-2">
        <StepIcon type={data.type} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-medium leading-5 text-text">{data.label}</div>
          <div className="truncate font-mono text-[10.5px] leading-4 text-faint">{summarize(data)}</div>
        </div>
      </div>

      <div className="flex h-7 items-center justify-between border-t border-line px-3 text-[10.5px]">
        <span className="font-medium uppercase tracking-[0.08em]" style={{ color: kind.color, opacity: 0.8 }}>
          {def.title}
        </span>
        <StatusChip status={status} durationMs={result?.durationMs} branch={result?.branch} simulated={result?.simulated} />
      </div>

      {def.hasInput && (
        <Handle type="target" position={Position.Left} aria-label="Input" />
      )}
      {def.outputs ? (
        <div className="border-t border-line">
          {def.outputs.map((o) => {
            const color = o.id === "true" ? "var(--success)" : "var(--danger)";
            const taken = result?.branch === o.id;
            const dimmed = result?.branch !== undefined && !taken;
            return (
              <div
                key={o.id}
                className="relative flex h-6 items-center justify-end gap-1.5 px-3 font-mono text-[10px] uppercase tracking-wider"
                style={{ color, opacity: dimmed ? 0.35 : 1 }}
              >
                {taken && <span className="normal-case tracking-normal text-faint">taken</span>}
                {o.label}
                <Handle
                  type="source"
                  id={o.id}
                  position={Position.Right}
                  style={{ borderColor: color }}
                  aria-label={`${o.label} branch`}
                />
              </div>
            );
          })}
        </div>
      ) : (
        <Handle type="source" position={Position.Right} aria-label="Output" />
      )}
    </div>
  );
}

function StatusChip({
  status,
  durationMs,
  branch,
  simulated,
}: {
  status: string;
  durationMs?: number;
  branch?: string;
  simulated?: boolean;
}) {
  const time = durationMs !== undefined ? (durationMs < 1000 ? `${durationMs}ms` : `${(durationMs / 1000).toFixed(1)}s`) : "";
  switch (status) {
    case "running":
      return (
        <span className="flex items-center gap-1 text-signal">
          <Loader2 size={11} className="animate-spin" /> running
        </span>
      );
    case "success":
      return (
        <span className="flex items-center gap-1 font-mono text-success">
          <Check size={11} strokeWidth={2.5} />
          {branch ? `${branch} · ` : ""}
          {time}
          {simulated ? <span className="text-faint"> · sim</span> : null}
        </span>
      );
    case "error":
      return (
        <span className="flex items-center gap-1 text-danger">
          <AlertTriangle size={11} /> failed
        </span>
      );
    case "skipped":
      return (
        <span className="flex items-center gap-1 text-faint">
          <CircleSlash size={11} /> skipped
        </span>
      );
    case "queued":
      return <span className="text-faint">queued</span>;
    default:
      return <span className="text-faint">ready</span>;
  }
}

export const StepNode = memo(StepNodeInner);
