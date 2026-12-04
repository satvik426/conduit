"use client";

import { useMemo, useState } from "react";
import { Plus, Search } from "lucide-react";
import { useStudio } from "@/lib/store";
import { KIND_META, NODE_DEFINITIONS } from "@/lib/workflow/registry";
import type { NodeKind } from "@/lib/workflow/types";
import { StepIcon } from "./icons";
import { DRAG_MIME } from "./Canvas";

const ORDER: NodeKind[] = ["trigger", "ai", "logic", "action"];

export function NodeLibrary() {
  const addStep = useStudio((s) => s.addStep);
  const [query, setQuery] = useState("");

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const defs = Object.values(NODE_DEFINITIONS).filter(
      (d) => !q || d.title.toLowerCase().includes(q) || d.description.toLowerCase().includes(q),
    );
    return ORDER.map((kind) => ({ kind, items: defs.filter((d) => d.kind === kind) })).filter((g) => g.items.length);
  }, [query]);

  return (
    <aside className="flex h-full w-[256px] shrink-0 flex-col border-r border-line bg-panel shadow-[24px_0_48px_-24px_rgb(0_0_0/0.8)] lg:shadow-none" aria-label="Step library">
      <div className="p-3">
        <label className="flex h-8 items-center gap-2 rounded-lg border border-line bg-panel-2 px-2.5 text-muted focus-within:border-line-strong">
          <Search size={14} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search steps"
            className="w-full bg-transparent text-[13px] text-text outline-none placeholder:text-faint"
            aria-label="Search steps"
          />
        </label>
      </div>

      <div className="flex-1 overflow-y-auto px-2 pb-4">
        {groups.map(({ kind, items }) => (
          <section key={kind} className="mb-3">
            <h3 className="flex items-center gap-2 px-2 pb-1.5 pt-2 text-[10.5px] font-medium uppercase tracking-[0.1em] text-faint">
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: KIND_META[kind].color }} />
              {KIND_META[kind].label}
            </h3>
            <ul className="space-y-0.5">
              {items.map((def) => (
                <li key={def.type}>
                  <button
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData(DRAG_MIME, def.type);
                      e.dataTransfer.effectAllowed = "move";
                    }}
                    onClick={() => addStep(def.type)}
                    className="group flex w-full cursor-grab items-start gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-panel-2 active:cursor-grabbing"
                    title="Drag onto the canvas or click to add"
                  >
                    <StepIcon type={def.type} size={13} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] leading-5 text-text">{def.title}</span>
                      <span className="line-clamp-2 block text-[11.5px] leading-4 text-faint">{def.description}</span>
                    </span>
                    <Plus size={14} className="mt-1 text-faint opacity-0 transition-opacity group-hover:opacity-100" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <div className="border-t border-line p-3 text-[11.5px] leading-4 text-faint">
        Drag a step onto the canvas, then connect an output dot to an input dot. Press{" "}
        <kbd className="rounded border border-line bg-panel-2 px-1 font-mono text-[10px] text-muted">?</kbd> for shortcuts.
      </div>
    </aside>
  );
}
