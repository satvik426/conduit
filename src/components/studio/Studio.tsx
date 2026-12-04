"use client";

import { useEffect } from "react";
import { ReactFlowProvider } from "@xyflow/react";
import { useStudio } from "@/lib/store";
import { Canvas } from "./Canvas";
import { Inspector } from "./Inspector";
import { NodeLibrary } from "./NodeLibrary";
import { RunConsole } from "./RunConsole";
import { ShortcutsDialog } from "./ShortcutsDialog";
import { TemplateGallery } from "./TemplateGallery";
import { Toaster } from "./Toaster";
import { TopBar } from "./TopBar";

const isTyping = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));

export function Studio() {
  const hydrate = useStudio((s) => s.hydrate);
  const libraryOpen = useStudio((s) => s.libraryOpen);
  const inspectorOpen = useStudio((s) => s.inspectorOpen);
  const setLibraryOpen = useStudio((s) => s.setLibraryOpen);
  const setInspectorOpen = useStudio((s) => s.setInspectorOpen);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useStudio.getState();
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key === "Enter") {
        e.preventDefault();
        if (s.run.status === "running") return;
        if (s.problems.length === 0) void s.runWorkflow();
        else s.toast(s.problems[0], "error");
        return;
      }
      if (e.key === "Escape") {
        if (s.galleryOpen) s.setGalleryOpen(false);
        else if (s.shortcutsOpen) s.setShortcutsOpen(false);
        else if (s.run.status === "running") s.stopRun();
        else if (s.libraryOpen) s.setLibraryOpen(false);
        else if (s.selectedId) s.select(null);
        else if (s.inspectorOpen) s.setInspectorOpen(false);
        return;
      }
      if (isTyping(e.target)) return;
      if (mod && e.key.toLowerCase() === "d" && s.selectedId) {
        e.preventDefault();
        s.duplicateStep(s.selectedId);
      } else if (e.key === "?" && !mod) {
        s.setShortcutsOpen(!s.shortcutsOpen);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <ReactFlowProvider>
      <div className="flex h-full flex-col">
        <TopBar />
        <div className="relative flex min-h-0 flex-1">
          {/* Below lg the library and inspector float over the canvas instead of squeezing it. */}
          {(libraryOpen || inspectorOpen) && (
            <button
              aria-label="Close panel"
              className="absolute inset-0 z-20 bg-black/40 xl:hidden"
              onClick={() => {
                setLibraryOpen(false);
                setInspectorOpen(false);
              }}
            />
          )}
          <div
            className={`absolute inset-y-0 left-0 z-30 lg:static lg:z-auto lg:flex ${
              libraryOpen ? "slide-in-right flex" : "hidden"
            }`}
          >
            <NodeLibrary />
          </div>
          <main className="flex min-w-0 flex-1 flex-col">
            <div className="relative min-h-0 flex-1">
              <Canvas />
            </div>
            <RunConsole />
          </main>
          <div
            className={`absolute inset-y-0 right-0 z-30 max-w-full xl:static xl:z-auto xl:flex ${
              inspectorOpen ? "slide-in-right flex" : "hidden"
            }`}
          >
            <Inspector />
          </div>
        </div>
      </div>
      <TemplateGallery />
      <ShortcutsDialog />
      <Toaster />
    </ReactFlowProvider>
  );
}
