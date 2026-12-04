"use client";

import { useEffect, useRef } from "react";
import { ArrowRight, X } from "lucide-react";
import { useStudio } from "@/lib/store";
import { TEMPLATES } from "@/lib/workflow/templates";
import { NODE_DEFINITIONS } from "@/lib/workflow/registry";
import { StepIcon, LogoMark } from "./icons";

export function TemplateGallery() {
  const open = useStudio((s) => s.galleryOpen);
  const setOpen = useStudio((s) => s.setGalleryOpen);
  const loadTemplate = useStudio((s) => s.loadTemplate);
  const loadWorkflow = useStudio((s) => s.loadWorkflow);
  const mode = useStudio((s) => s.serverMode);
  const firstRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) firstRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setOpen]);

  if (!open) return null;

  const startBlank = () => {
    loadWorkflow({
      id: crypto.randomUUID(),
      name: "Untitled workflow",
      nodes: [
        {
          id: "trigger",
          type: "step",
          position: { x: 0, y: 0 },
          data: { type: "manualTrigger", label: "Start", config: { ...NODE_DEFINITIONS.manualTrigger.defaults } },
        },
      ],
      edges: [],
    });
    setOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/65 p-4 backdrop-blur-[3px] sm:p-6"
      onClick={() => setOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-labelledby="gallery-title"
    >
      <div
        className="fade-up w-full max-w-[880px] overflow-hidden rounded-2xl border border-line-strong bg-panel shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-line px-6 pt-6 pb-5">
          <div>
            <div className="mb-4 flex items-center gap-2">
              <LogoMark size={24} />
              <span className="text-[13px] font-semibold">Conduit</span>
              {mode === "demo" && (
                <span className="ml-1 rounded-full border border-line px-2 py-0.5 text-[11px] text-faint">
                  Demo mode · no API key needed
                </span>
              )}
            </div>
            <h2 id="gallery-title" className="font-display text-[30px] leading-9 tracking-[-0.01em] sm:text-[34px] sm:leading-10">
              Automate the busywork. <em className="text-muted">Keep the judgment.</em>
            </h2>
            <p className="mt-2 max-w-[560px] text-[13.5px] leading-6 text-muted">
              Wire triggers, Claude-powered steps, branching logic and real actions together on a canvas, then watch
              every step run. Open a template to see one work end to end.
            </p>
          </div>
          <button
            onClick={() => setOpen(false)}
            className="grid h-8 w-8 place-items-center rounded-lg text-faint hover:bg-panel-2 hover:text-text"
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 p-6 sm:grid-cols-2">
          {TEMPLATES.map((t, idx) => {
            const wf = t.build();
            const types = [...new Set(wf.nodes.map((n) => n.data.type))].slice(0, 6);
            return (
              <button
                key={t.slug}
                ref={idx === 0 ? firstRef : undefined}
                onClick={() => loadTemplate(t.slug)}
                className="group flex flex-col rounded-xl border border-line bg-panel-2 p-4 text-left transition-colors hover:border-line-strong hover:bg-panel-3"
              >
                <div className="mb-3 flex items-center gap-1">
                  {types.map((type, i) => (
                    <span key={type} className="flex items-center gap-1">
                      {i > 0 && <span className="h-px w-2.5 bg-line-strong" />}
                      <StepIcon type={type} size={12} />
                    </span>
                  ))}
                </div>
                <div className="flex items-center justify-between">
                  <h3 className="text-[14.5px] font-medium">{t.name}</h3>
                  <ArrowRight size={15} className="text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-text" />
                </div>
                <p className="mt-1 text-[12.5px] leading-5 text-muted">{t.summary}</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {t.tags.map((tag) => (
                    <span key={tag} className="rounded-md border border-line px-1.5 py-0.5 text-[10.5px] text-faint">
                      {tag}
                    </span>
                  ))}
                  <span className="rounded-md border border-line px-1.5 py-0.5 text-[10.5px] text-faint">
                    {wf.nodes.length} steps
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between border-t border-line px-6 py-4 text-[12.5px]">
          <span className="hidden text-faint sm:inline">Your work is saved in this browser as you go.</span>
          <button onClick={startBlank} className="rounded-lg px-3 py-1.5 text-muted hover:bg-panel-2 hover:text-text">
            Start from a blank canvas
          </button>
        </div>
      </div>
    </div>
  );
}
