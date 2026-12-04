"use client";

import { useRef } from "react";
import { Download, LayoutTemplate, Loader2, Play, Upload } from "lucide-react";
import { useStudio } from "@/lib/store";
import type { Workflow } from "@/lib/workflow/types";
import { LogoMark } from "./icons";

export function TopBar() {
  const name = useStudio((s) => s.name);
  const setName = useStudio((s) => s.setName);
  const running = useStudio((s) => s.run.status === "running");
  const problems = useStudio((s) => s.problems);
  const mode = useStudio((s) => s.serverMode);
  const runWorkflow = useStudio((s) => s.runWorkflow);
  const setGalleryOpen = useStudio((s) => s.setGalleryOpen);
  const toWorkflow = useStudio((s) => s.toWorkflow);
  const loadWorkflow = useStudio((s) => s.loadWorkflow);
  const fileRef = useRef<HTMLInputElement>(null);

  const exportJson = () => {
    const wf = toWorkflow();
    const blob = new Blob([JSON.stringify(wf, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement("a"), {
      href: url,
      download: `${wf.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.workflow.json`,
    });
    a.click();
    URL.revokeObjectURL(url);
  };

  const importJson = async (file: File) => {
    try {
      const wf = JSON.parse(await file.text()) as Workflow;
      if (!Array.isArray(wf.nodes) || !Array.isArray(wf.edges)) throw new Error();
      loadWorkflow({ ...wf, id: wf.id ?? crypto.randomUUID(), name: wf.name ?? file.name });
    } catch {
      alert("That file is not a Conduit workflow export.");
    }
  };

  const blocked = problems.length > 0;

  return (
    <header className="flex h-[52px] shrink-0 items-center gap-3 border-b border-line bg-panel px-3">
      <div className="flex items-center gap-2 pr-2">
        <LogoMark />
        <span className="text-[14px] font-semibold tracking-tight">Conduit</span>
      </div>
      <span className="h-5 w-px bg-line" />
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        className="w-[280px] truncate rounded-md bg-transparent px-2 py-1 text-[13.5px] text-text outline-none hover:bg-panel-2 focus:bg-panel-2"
        aria-label="Workflow name"
      />

      <div className="ml-auto flex items-center gap-1.5">
        <ModePill mode={mode} />
        <span className="mx-1 h-5 w-px bg-line" />
        <GhostButton onClick={() => setGalleryOpen(true)} icon={<LayoutTemplate size={14} />}>
          Templates
        </GhostButton>
        <GhostButton onClick={() => fileRef.current?.click()} icon={<Upload size={14} />}>
          Import
        </GhostButton>
        <GhostButton onClick={exportJson} icon={<Download size={14} />}>
          Export
        </GhostButton>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void importJson(f);
            e.target.value = "";
          }}
        />
        <button
          onClick={() => void runWorkflow()}
          disabled={running || blocked}
          title={blocked ? problems[0] : "Run workflow (Ctrl+Enter)"}
          className="ml-1.5 flex h-8 items-center gap-2 rounded-lg bg-accent px-3.5 text-[13px] font-semibold text-accent-ink transition-[filter,opacity] hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {running ? <Loader2 size={14} className="animate-spin" /> : <Play size={13} fill="currentColor" />}
          {running ? "Running" : "Run"}
          <kbd className="hidden rounded bg-black/10 px-1 font-mono text-[10px] font-medium md:inline">Ctrl ⏎</kbd>
        </button>
      </div>
    </header>
  );
}

function ModePill({ mode }: { mode: "live" | "demo" | null }) {
  if (!mode) return null;
  const live = mode === "live";
  return (
    <span
      className="flex h-7 items-center gap-1.5 rounded-full border border-line px-2.5 text-[11.5px] text-muted"
      title={
        live
          ? "AI steps call the Claude API."
          : "No API key on the server: AI steps return realistic simulated output, at no cost."
      }
    >
      <span className={`h-1.5 w-1.5 rounded-full ${live ? "bg-success" : "bg-[var(--kind-trigger)]"}`} />
      {live ? "Live · Claude API" : "Demo mode"}
    </span>
  );
}

function GhostButton({
  children,
  icon,
  onClick,
}: {
  children: React.ReactNode;
  icon: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] text-muted transition-colors hover:bg-panel-2 hover:text-text"
    >
      {icon}
      <span className="hidden lg:inline">{children}</span>
    </button>
  );
}
