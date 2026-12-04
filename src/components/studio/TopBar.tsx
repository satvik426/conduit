"use client";

import { useRef } from "react";
import {
  AlertTriangle,
  Download,
  Keyboard,
  LayoutTemplate,
  Loader2,
  PanelLeft,
  Play,
  Square,
  Upload,
} from "lucide-react";
import { useStudio } from "@/lib/store";
import { LogoMark } from "./icons";

export function TopBar() {
  const name = useStudio((s) => s.name);
  const setName = useStudio((s) => s.setName);
  const running = useStudio((s) => s.run.status === "running");
  const problems = useStudio((s) => s.problems);
  const mode = useStudio((s) => s.serverMode);
  const runWorkflow = useStudio((s) => s.runWorkflow);
  const stopRun = useStudio((s) => s.stopRun);
  const setGalleryOpen = useStudio((s) => s.setGalleryOpen);
  const setShortcutsOpen = useStudio((s) => s.setShortcutsOpen);
  const libraryOpen = useStudio((s) => s.libraryOpen);
  const setLibraryOpen = useStudio((s) => s.setLibraryOpen);
  const select = useStudio((s) => s.select);
  const setInspectorOpen = useStudio((s) => s.setInspectorOpen);
  const toWorkflow = useStudio((s) => s.toWorkflow);
  const importWorkflow = useStudio((s) => s.importWorkflow);
  const toast = useStudio((s) => s.toast);
  const fileRef = useRef<HTMLInputElement>(null);

  const exportJson = () => {
    const wf = toWorkflow();
    const blob = new Blob([JSON.stringify(wf, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const slug = wf.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "workflow";
    const a = Object.assign(document.createElement("a"), { href: url, download: `${slug}.workflow.json` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(`Exported ${slug}.workflow.json`, "success");
  };

  const importJson = async (file: File) => {
    try {
      importWorkflow(JSON.parse(await file.text()));
    } catch {
      toast("That file isn't valid JSON.", "error");
    }
  };

  const showProblems = () => {
    select(null);
    setInspectorOpen(true);
  };

  const blocked = problems.length > 0;

  return (
    <header className="relative z-20 flex h-[52px] shrink-0 items-center gap-2 border-b border-line bg-panel px-2.5 sm:gap-3 sm:px-3">
      <button
        onClick={() => setLibraryOpen(!libraryOpen)}
        className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-panel-2 hover:text-text lg:hidden"
        aria-label="Toggle step library"
        aria-pressed={libraryOpen}
      >
        <PanelLeft size={16} />
      </button>
      <a href="https://github.com/satvik426/conduit" target="_blank" rel="noreferrer" className="flex items-center gap-2 pr-1" title="Conduit on GitHub">
        <LogoMark size={24} />
        <span className="hidden text-[14px] font-semibold tracking-tight sm:inline">Conduit</span>
      </a>
      <span className="hidden h-5 w-px bg-line sm:block" />
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={120}
        className="min-w-0 max-w-[280px] flex-1 truncate rounded-md bg-transparent px-2 py-1 text-[13.5px] text-text outline-none hover:bg-panel-2 focus:bg-panel-2"
        aria-label="Workflow name"
      />

      <div className="ml-auto flex shrink-0 items-center gap-1">
        <ModePill mode={mode} />
        {blocked && (
          <button
            onClick={showProblems}
            className="flex h-7 items-center gap-1.5 rounded-full border border-warning/30 bg-warning/10 px-2.5 text-[11.5px] font-medium text-warning hover:bg-warning/15"
            title={problems[0]}
          >
            <AlertTriangle size={12} />
            {problems.length} {problems.length === 1 ? "issue" : "issues"}
          </button>
        )}
        <span className="mx-1 hidden h-5 w-px bg-line md:block" />
        <GhostButton onClick={() => setGalleryOpen(true)} icon={<LayoutTemplate size={15} />} label="Templates" />
        <GhostButton onClick={() => fileRef.current?.click()} icon={<Upload size={15} />} label="Import" />
        <GhostButton onClick={exportJson} icon={<Download size={15} />} label="Export" />
        <GhostButton onClick={() => setShortcutsOpen(true)} icon={<Keyboard size={15} />} label="Shortcuts" iconOnly />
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
        {running ? (
          <button
            onClick={stopRun}
            className="ml-1 flex h-8 items-center gap-2 rounded-lg border border-line-strong bg-panel-2 px-3 text-[13px] font-medium text-text transition-colors hover:bg-panel-3"
            title="Stop the run"
          >
            <Loader2 size={14} className="animate-spin text-muted" />
            <span className="hidden sm:inline">Running</span>
            <Square size={10} fill="currentColor" className="text-danger" />
          </button>
        ) : (
          <button
            onClick={() => void runWorkflow()}
            disabled={blocked}
            title={blocked ? problems[0] : "Run workflow (Ctrl+Enter)"}
            className="ml-1 flex h-8 items-center gap-2 rounded-lg bg-accent px-3.5 text-[13px] font-semibold text-accent-ink shadow-[inset_0_-1px_0_rgb(0_0_0/0.15)] transition-[filter,opacity] hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Play size={12} fill="currentColor" />
            Run
            <kbd className="hidden rounded bg-black/[0.07] px-1 font-mono text-[10px] font-medium text-accent-ink/70 md:inline">
              Ctrl ↵
            </kbd>
          </button>
        )}
      </div>
    </header>
  );
}

function ModePill({ mode }: { mode: "live" | "demo" | null }) {
  if (!mode) return null;
  const live = mode === "live";
  return (
    <span
      className="hidden h-7 items-center gap-1.5 rounded-full border border-line px-2.5 text-[11.5px] text-muted sm:flex"
      title={
        live
          ? "AI steps call the Claude API. Token usage and cost appear in the run console."
          : "No API key on this server: AI steps return realistic simulated output, at no cost."
      }
    >
      <span className={`h-1.5 w-1.5 rounded-full ${live ? "bg-success" : "bg-warning"}`} />
      {live ? "Live · Claude API" : "Demo mode"}
    </span>
  );
}

function GhostButton({
  label,
  icon,
  onClick,
  iconOnly = false,
}: {
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  iconOnly?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      title={label}
      aria-label={label}
      className="flex h-8 items-center gap-1.5 rounded-lg px-2 text-[12.5px] text-muted transition-colors hover:bg-panel-2 hover:text-text"
    >
      {icon}
      {!iconOnly && <span className="hidden xl:inline">{label}</span>}
    </button>
  );
}
