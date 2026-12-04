"use client";

import { useEffect } from "react";
import { ReactFlowProvider } from "@xyflow/react";
import { useStudio } from "@/lib/store";
import { Canvas } from "./Canvas";
import { Inspector } from "./Inspector";
import { NodeLibrary } from "./NodeLibrary";
import { RunConsole } from "./RunConsole";
import { TemplateGallery } from "./TemplateGallery";
import { TopBar } from "./TopBar";

export function Studio() {
  const hydrate = useStudio((s) => s.hydrate);
  const runWorkflow = useStudio((s) => s.runWorkflow);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        if (useStudio.getState().problems.length === 0) void runWorkflow();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [runWorkflow]);

  return (
    <ReactFlowProvider>
      <div className="flex h-full flex-col">
        <TopBar />
        <div className="flex min-h-0 flex-1">
          <NodeLibrary />
          <main className="flex min-w-0 flex-1 flex-col">
            <div className="relative min-h-0 flex-1">
              <Canvas />
            </div>
            <RunConsole />
          </main>
          <Inspector />
        </div>
      </div>
      <TemplateGallery />
    </ReactFlowProvider>
  );
}
