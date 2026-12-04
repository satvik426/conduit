"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Eraser, TerminalSquare } from "lucide-react";
import { useStudio } from "@/lib/store";
import type { RunEvent } from "@/lib/workflow/types";

export function RunConsole() {
  const run = useStudio((s) => s.run);
  const nodes = useStudio((s) => s.nodes);
  const select = useStudio((s) => s.select);
  const clearRun = useStudio((s) => s.clearRun);
  const [collapsed, setCollapsed] = useState(false);
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [run.events.length]);

  const open = !collapsed || run.status === "running";
  const label = (id: string) => nodes.find((n) => n.id === id)?.data.label ?? id;
  const t0 = run.startedAt ?? 0;
  const s = run.summary;

  return (
    <section
      className={`flex shrink-0 flex-col border-t border-line bg-panel transition-[height] duration-200 ${open ? "h-[168px] md:h-[232px]" : "h-[38px]"}`}
      aria-label="Run console"
    >
      <div className="flex h-[38px] shrink-0 items-center gap-3 px-3 text-[12px]">
        <button onClick={() => setCollapsed(open)} className="flex items-center gap-1.5 font-medium text-muted hover:text-text">
          <TerminalSquare size={14} /> Run console
          {open ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
          {!open && run.events.length > 0 && <span className="font-mono text-[11px] text-faint">{run.events.length} events</span>}
        </button>
        <RunBadge status={run.status} />
        {s && (
          <div className="hidden items-center gap-4 font-mono text-[11.5px] text-faint md:flex">
            <span>
              <span className="text-muted">{(s.durationMs / 1000).toFixed(2)}s</span> total
            </span>
            {s.usage.input + s.usage.output > 0 ? (
              <>
                <span>
                  <span className="text-muted">{s.usage.input.toLocaleString()}</span> in ·{" "}
                  <span className="text-muted">{s.usage.output.toLocaleString()}</span> out tokens
                </span>
                <span>
                  <span className="text-muted">${s.costUsd.toFixed(4)}</span> est. cost
                </span>
              </>
            ) : (
              <span>no API calls · $0 cost</span>
            )}
          </div>
        )}
        {run.events.length > 0 && run.status !== "running" && (
          <button onClick={clearRun} className="ml-auto flex items-center gap-1 text-faint hover:text-text" title="Clear run">
            <Eraser size={13} /> Clear
          </button>
        )}
      </div>

      {open && (
        <ol ref={listRef} className="min-h-0 flex-1 overflow-y-auto border-t border-line px-3 py-2 font-mono text-[11.5px] leading-6">
          {run.events.length === 0 ? (
            <li className="pt-2 text-faint">
              Nothing has run yet. Press <span className="text-muted">Run</span> or{" "}
              <span className="text-muted">Ctrl + Enter</span> and each step will report here as it starts, finishes or
              gets skipped.
            </li>
          ) : (
            run.events.map((e, i) => (
              <EventRow key={i} event={e} t0={t0} label={label} onSelect={select} />
            ))
          )}
        </ol>
      )}
    </section>
  );
}

function EventRow({
  event,
  t0,
  label,
  onSelect,
}: {
  event: RunEvent;
  t0: number;
  label: (id: string) => string;
  onSelect: (id: string) => void;
}) {
  const rel = `+${(Math.max(0, event.at - t0) / 1000).toFixed(2)}s`.padStart(8, " ");
  const node = "nodeId" in event ? event.nodeId : null;
  const name = node ? (
    <button onClick={() => onSelect(node)} className="text-text underline-offset-2 hover:underline">
      {label(node)}
    </button>
  ) : null;

  let tag: React.ReactNode;
  let body: React.ReactNode;
  switch (event.type) {
    case "run_start":
      tag = <Tag color="var(--muted)">START</Tag>;
      body = <>Run {event.runId.slice(0, 8)} started in {event.mode} mode</>;
      break;
    case "node_start":
      tag = <Tag color="var(--signal)">RUN</Tag>;
      body = name;
      break;
    case "node_success":
      tag = <Tag color="var(--success)">OK</Tag>;
      body = (
        <>
          {name} <span className="text-faint">in {event.durationMs}ms</span>
          {event.branch && <span className="text-faint"> → {event.branch} branch</span>}
          {event.usage && (
            <span className="text-faint">
              {" "}
              · {event.usage.input}/{event.usage.output} tok · {event.model}
            </span>
          )}
          {event.simulated && <span className="text-faint"> · simulated</span>}
        </>
      );
      break;
    case "node_error":
      tag = <Tag color="var(--danger)">FAIL</Tag>;
      body = (
        <>
          {name} <span className="text-danger">{event.error}</span>
        </>
      );
      break;
    case "node_skipped":
      tag = <Tag color="var(--faint)">SKIP</Tag>;
      body = (
        <>
          {name} <span className="text-faint">{event.reason}</span>
        </>
      );
      break;
    case "run_end":
      tag = <Tag color={event.status === "success" ? "var(--success)" : "var(--danger)"}>END</Tag>;
      body = <>Run {event.status === "success" ? "completed" : "finished with errors"}</>;
      break;
    case "log":
      tag = <Tag color="var(--warning)">{event.level.toUpperCase()}</Tag>;
      body = <span className="text-warning">{event.message}</span>;
      break;
  }

  return (
    <li className="fade-up flex gap-3 whitespace-pre text-muted">
      <span className="text-faint">{rel}</span>
      {tag}
      <span className="min-w-0 truncate whitespace-normal">{body}</span>
    </li>
  );
}

function Tag({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <span className="w-11 shrink-0 font-semibold" style={{ color }}>
      {children}
    </span>
  );
}

function RunBadge({ status }: { status: string }) {
  if (status === "idle") return null;
  const map: Record<string, [string, string]> = {
    running: ["Running", "var(--signal)"],
    stopped: ["Stopped", "var(--warning)"],
    success: ["Succeeded", "var(--success)"],
    error: ["Failed", "var(--danger)"],
  };
  const [text, color] = map[status] ?? ["", ""];
  return (
    <span
      className="rounded-full px-2 py-0.5 text-[11px] font-medium"
      style={{ color, background: `color-mix(in oklab, ${color} 12%, transparent)` }}
    >
      {text}
    </span>
  );
}
