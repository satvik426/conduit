"use client";

import { useId, useMemo, useState } from "react";
import { AlertTriangle, Check, CopyPlus, Copy, Info, Trash2, X } from "lucide-react";
import { useStudio, type FlowNode, type StepResult } from "@/lib/store";
import { KIND_META, NODE_DEFINITIONS, isTrigger, type FieldDef } from "@/lib/workflow/registry";
import { StepIcon } from "./icons";
import { Select } from "./Select";

export function Inspector() {
  const selectedId = useStudio((s) => s.selectedId);
  const node = useStudio((s) => s.nodes.find((n) => n.id === s.selectedId));
  const setInspectorOpen = useStudio((s) => s.setInspectorOpen);
  const select = useStudio((s) => s.select);

  return (
    <aside
      className="relative flex w-[368px] max-w-[100vw] shrink-0 flex-col border-l border-line bg-panel shadow-[-24px_0_48px_-24px_rgb(0_0_0/0.8)] xl:shadow-none"
      aria-label="Inspector"
    >
      <button
        onClick={() => {
          select(null);
          setInspectorOpen(false);
        }}
        className="absolute top-3 right-3 z-10 grid h-7 w-7 place-items-center rounded-lg text-faint hover:bg-panel-2 hover:text-text xl:hidden"
        aria-label="Close inspector"
      >
        <X size={15} />
      </button>
      {node && selectedId ? <StepInspector key={node.id} node={node} /> : <WorkflowOverview />}
    </aside>
  );
}

function StepInspector({ node }: { node: FlowNode }) {
  const def = NODE_DEFINITIONS[node.data.type];
  const updateConfig = useStudio((s) => s.updateConfig);
  const updateLabel = useStudio((s) => s.updateLabel);
  const removeStep = useStudio((s) => s.removeStep);
  const duplicateStep = useStudio((s) => s.duplicateStep);
  const result = useStudio((s) => s.run.results[node.id]);
  const [tab, setTab] = useState<"config" | "output">(result ? "output" : "config");

  return (
    <>
      <div className="border-b border-line px-4 pt-4 pb-3">
        <div className="flex items-center gap-2 pr-8 xl:pr-0">
          <StepIcon type={node.data.type} size={16} />
          <div className="min-w-0 flex-1">
            <input
              value={node.data.label}
              onChange={(e) => updateLabel(node.id, e.target.value)}
              className="-ml-1 w-full rounded px-1 text-[15px] font-medium text-text outline-none hover:bg-panel-2 focus:bg-panel-2"
              aria-label="Step name"
            />
            <div className="text-[11.5px] text-faint">
              <span style={{ color: KIND_META[def.kind].color }}>{def.title}</span>
              <span className="mx-1.5">·</span>
              <span className="font-mono">{node.id}</span>
            </div>
          </div>
          {!isTrigger(node.data.type) && (
            <button
              onClick={() => duplicateStep(node.id)}
              className="grid h-8 w-8 place-items-center rounded-lg text-faint transition-colors hover:bg-panel-2 hover:text-text"
              aria-label="Duplicate step"
              title="Duplicate step (Ctrl+D)"
            >
              <CopyPlus size={15} />
            </button>
          )}
          <button
            onClick={() => removeStep(node.id)}
            className="grid h-8 w-8 place-items-center rounded-lg text-faint transition-colors hover:bg-panel-2 hover:text-danger"
            aria-label="Delete step"
            title="Delete step"
          >
            <Trash2 size={15} />
          </button>
        </div>
        <p className="mt-2 text-[12.5px] leading-5 text-muted">{def.description}</p>

        <div className="mt-3 flex gap-1 rounded-lg bg-panel-2 p-0.5 text-[12px]" role="tablist">
          {(["config", "output"] as const).map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`flex-1 rounded-md py-1 transition-colors ${
                tab === t ? "bg-panel-3 text-text" : "text-muted hover:text-text"
              }`}
            >
              {t === "output" ? "Last run" : "Configure"}
              {t === "output" && result?.error ? <span className="ml-1 text-danger">•</span> : null}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4">
        {tab === "config" ? (
          <div className="space-y-4">
            {def.fields.map((f) => (
              <Field key={f.key} field={f} value={node.data.config[f.key] ?? ""} onChange={(v) => updateConfig(node.id, f.key, v)} />
            ))}
            {!isTrigger(node.data.type) && <Variables nodeId={node.id} />}
          </div>
        ) : (
          <RunOutput result={result} />
        )}
      </div>
    </>
  );
}

function Field({ field, value, onChange }: { field: FieldDef; value: string; onChange: (v: string) => void }) {
  const jsonError = useMemo(() => {
    if (field.type !== "json" || !value.trim()) return null;
    try {
      JSON.parse(value);
      return null;
    } catch {
      return "Not valid JSON yet";
    }
  }, [field.type, value]);

  const labelId = useId();
  const base =
    "w-full rounded-lg border border-line bg-panel-2 px-3 text-[13px] text-text outline-none transition-colors placeholder:text-faint hover:border-line-strong focus:border-line-strong focus:bg-panel-3";

  if (field.type === "select") {
    return (
      <div>
        <span id={labelId} className="mb-1.5 block text-[12px] font-medium text-muted">
          {field.label}
        </span>
        <Select value={value} options={field.options ?? []} onChange={onChange} labelledBy={labelId} />
        {field.help && <span className="mt-1 block text-[11.5px] leading-4 text-faint">{field.help}</span>}
      </div>
    );
  }

  return (
    <label className="block">
      <span className="mb-1.5 block text-[12px] font-medium text-muted">{field.label}</span>
      {field.type === "text" ? (
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={field.placeholder}
          className={`${base} h-9`}
        />
      ) : (
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={field.placeholder}
          rows={field.rows ?? 4}
          spellCheck={field.type === "textarea"}
          className={`${base} resize-y py-2 leading-5 ${field.type === "textarea" ? "" : "font-mono text-[12px]"}`}
        />
      )}
      {jsonError ? (
        <span className="mt-1 block text-[11.5px] text-danger">{jsonError}</span>
      ) : field.help ? (
        <span className="mt-1 block text-[11.5px] leading-4 text-faint">{field.help}</span>
      ) : null}
    </label>
  );
}

/** Lists the template variables this step can reference, with click-to-copy. */
function Variables({ nodeId }: { nodeId: string }) {
  const nodes = useStudio((s) => s.nodes);
  const edges = useStudio((s) => s.edges);
  const results = useStudio((s) => s.run.results);
  const [copied, setCopied] = useState<string | null>(null);

  const vars = useMemo(() => {
    const out: { token: string; hint: string }[] = [{ token: "{{input}}", hint: "upstream output" }];
    const trigger = nodes.find((n) => isTrigger(n.data.type));
    if (trigger) {
      try {
        const payload = JSON.parse(trigger.data.config.payload || "{}");
        for (const k of Object.keys(payload).slice(0, 8)) out.push({ token: `{{trigger.${k}}}`, hint: "trigger" });
      } catch {
        /* ignore */
      }
    }
    // Ancestors of this node.
    const ancestors = new Set<string>();
    const stack = [nodeId];
    while (stack.length) {
      const id = stack.pop()!;
      for (const e of edges.filter((x) => x.target === id)) {
        if (!ancestors.has(e.source)) {
          ancestors.add(e.source);
          stack.push(e.source);
        }
      }
    }
    for (const id of ancestors) {
      const n = nodes.find((x) => x.id === id);
      if (!n || isTrigger(n.data.type)) continue;
      const res = results[id]?.output;
      const keys = res && typeof res === "object" && !Array.isArray(res) ? Object.keys(res).slice(0, 4) : [];
      if (keys.length) for (const k of keys) out.push({ token: `{{steps.${id}.${k}}}`, hint: n.data.label });
      else out.push({ token: `{{steps.${id}}}`, hint: n.data.label });
    }
    return out;
  }, [nodeId, nodes, edges, results]);

  const copy = async (token: string) => {
    await navigator.clipboard.writeText(token).catch(() => undefined);
    setCopied(token);
    setTimeout(() => setCopied(null), 1200);
  };

  return (
    <div className="rounded-xl border border-line bg-panel-2/60 p-3">
      <div className="mb-2 flex items-center gap-1.5 text-[12px] font-medium text-muted">
        <Info size={13} /> Available variables
      </div>
      <div className="flex flex-wrap gap-1.5">
        {vars.map((v) => (
          <button
            key={v.token}
            onClick={() => void copy(v.token)}
            title={`${v.hint}: click to copy`}
            className="flex items-center gap-1 rounded-md border border-line bg-panel px-1.5 py-0.5 font-mono text-[11px] text-muted transition-colors hover:border-line-strong hover:text-text"
          >
            {copied === v.token ? <Check size={11} className="text-success" /> : <Copy size={10} className="opacity-60" />}
            {v.token}
          </button>
        ))}
      </div>
      <p className="mt-2 text-[11px] leading-4 text-faint">Run the workflow once to see the fields each step produces.</p>
    </div>
  );
}

function RunOutput({ result }: { result?: StepResult }) {
  if (!result) {
    return <Empty text="This step has not run yet. Press Run to execute the workflow." />;
  }
  if (result.reason) return <Empty text={`Skipped: ${result.reason}`} />;
  if (result.error) {
    return (
      <div className="rounded-xl border border-danger/30 bg-danger/5 p-3 text-[12.5px] leading-5 text-danger">
        <div className="mb-1 flex items-center gap-1.5 font-medium">
          <AlertTriangle size={14} /> Step failed
        </div>
        <p className="text-text/80">{result.error}</p>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <dl className="grid grid-cols-3 gap-2 text-[11.5px]">
        <Stat label="Duration" value={result.durationMs !== undefined ? `${result.durationMs} ms` : "–"} />
        <Stat
          label="Tokens"
          value={result.usage ? `${result.usage.input} → ${result.usage.output}` : result.simulated ? "simulated" : "–"}
        />
        <Stat label={result.branch ? "Branch" : "Model"} value={result.branch ?? result.model?.replace("claude-", "") ?? "–"} />
      </dl>
      <OutputView value={result.output} />
    </div>
  );
}

function OutputView({ value }: { value: unknown }) {
  const text =
    value && typeof value === "object" && "text" in (value as Record<string, unknown>) && Object.keys(value).length === 1
      ? String((value as { text: string }).text)
      : null;
  return (
    <div className="overflow-hidden rounded-xl border border-line">
      <div className="border-b border-line bg-panel-2 px-3 py-1.5 text-[11px] uppercase tracking-wider text-faint">
        Output
      </div>
      {text !== null ? (
        <p className="whitespace-pre-wrap bg-panel px-3 py-3 text-[13px] leading-6 text-text">{text}</p>
      ) : (
        <pre className="max-h-[480px] overflow-auto bg-panel px-3 py-3 font-mono text-[11.5px] leading-5 text-muted">
          {JSON.stringify(value, null, 2)}
        </pre>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-line bg-panel-2 px-2.5 py-2">
      <dt className="text-faint">{label}</dt>
      <dd className="mt-0.5 truncate font-mono text-text">{value}</dd>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="rounded-xl border border-dashed border-line p-4 text-center text-[12.5px] leading-5 text-faint">{text}</p>;
}

function WorkflowOverview() {
  const nodes = useStudio((s) => s.nodes);
  const edges = useStudio((s) => s.edges);
  const problems = useStudio((s) => s.problems);
  const mode = useStudio((s) => s.serverMode);
  const aiSteps = nodes.filter((n) => NODE_DEFINITIONS[n.data.type].kind === "ai").length;

  return (
    <div className="flex-1 overflow-y-auto p-4">
      <h2 className="font-display text-[24px] leading-8">Workflow</h2>
      <p className="mt-1 text-[12.5px] leading-5 text-muted">Select a step to configure it, or press Run to execute the whole graph.</p>

      <dl className="mt-4 grid grid-cols-3 gap-2 text-[11.5px]">
        <Stat label="Steps" value={String(nodes.length)} />
        <Stat label="Links" value={String(edges.length)} />
        <Stat label="AI steps" value={String(aiSteps)} />
      </dl>

      <section className="mt-5">
        <h3 className="mb-2 text-[12px] font-medium text-muted">Health check</h3>
        {problems.length === 0 ? (
          <p className="flex items-center gap-2 rounded-lg border border-success/25 bg-success/5 px-3 py-2 text-[12.5px] text-success">
            <Check size={14} /> Ready to run
          </p>
        ) : (
          <ul className="space-y-1.5">
            {problems.map((p) => (
              <li key={p} className="flex gap-2 rounded-lg border border-warning/25 bg-warning/5 px-3 py-2 text-[12.5px] leading-5 text-warning">
                <AlertTriangle size={14} className="mt-0.5 shrink-0" /> {p}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-5 space-y-2 text-[12.5px] leading-5 text-muted">
        <h3 className="text-[12px] font-medium text-muted">How it runs</h3>
        <p>
          Steps execute as a dependency graph. Independent branches run in parallel, and if/else steps skip the path
          that was not taken. Every step streams its status, timing and output back to this editor.
        </p>
        <p>
          {mode === "live"
            ? "This server has Claude credentials, so AI steps make real Claude API calls. Token usage and cost appear in the run console."
            : "This server is in demo mode. AI steps return realistic simulated output, so you can explore without an API key."}
        </p>
      </section>
    </div>
  );
}
