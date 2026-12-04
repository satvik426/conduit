"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { useStudio } from "@/lib/store";

const SHORTCUTS: [string[], string][] = [
  [["Ctrl", "Enter"], "Run the workflow"],
  [["Esc"], "Stop a run, close a dialog or clear the selection"],
  [["Ctrl", "D"], "Duplicate the selected step"],
  [["Del"], "Delete the selected step or connection"],
  [["Shift", "Drag"], "Select several steps"],
  [["Scroll"], "Pan the canvas (Ctrl + scroll to zoom)"],
  [["?"], "Show this list"],
];

export function ShortcutsDialog() {
  const open = useStudio((s) => s.shortcutsOpen);
  const setOpen = useStudio((s) => s.setShortcutsOpen);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) closeRef.current?.focus();
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-6 backdrop-blur-[2px]"
      onClick={() => setOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-title"
    >
      <div
        className="fade-up w-full max-w-[440px] rounded-2xl border border-line-strong bg-panel shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 id="shortcuts-title" className="text-[15px] font-medium">
            Keyboard shortcuts
          </h2>
          <button
            ref={closeRef}
            onClick={() => setOpen(false)}
            className="grid h-7 w-7 place-items-center rounded-lg text-faint hover:bg-panel-2 hover:text-text"
            aria-label="Close"
          >
            <X size={15} />
          </button>
        </div>
        <ul className="divide-y divide-line px-5 py-1">
          {SHORTCUTS.map(([keys, what]) => (
            <li key={what} className="flex items-center justify-between gap-4 py-2.5 text-[13px]">
              <span className="text-muted">{what}</span>
              <span className="flex shrink-0 gap-1">
                {keys.map((k) => (
                  <kbd
                    key={k}
                    className="min-w-6 rounded-md border border-line-strong bg-panel-2 px-1.5 py-0.5 text-center font-mono text-[11px] text-text"
                  >
                    {k}
                  </kbd>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
