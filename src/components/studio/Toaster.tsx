"use client";

import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { useStudio } from "@/lib/store";

const TONE = {
  info: { icon: Info, color: "var(--muted)" },
  success: { icon: CheckCircle2, color: "var(--success)" },
  error: { icon: AlertCircle, color: "var(--danger)" },
} as const;

export function Toaster() {
  const toasts = useStudio((s) => s.toasts);
  const dismiss = useStudio((s) => s.dismissToast);

  return (
    <div
      className="pointer-events-none fixed bottom-4 left-1/2 z-[60] flex w-[min(420px,calc(100vw-2rem))] -translate-x-1/2 flex-col gap-2"
      role="status"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const { icon: Icon, color } = TONE[t.tone];
        return (
          <div
            key={t.id}
            className="toast-in pointer-events-auto flex items-start gap-2.5 rounded-xl border border-line-strong bg-panel-2/95 px-3.5 py-2.5 text-[13px] leading-5 text-text shadow-[0_12px_40px_-12px_rgb(0_0_0/0.8)] backdrop-blur"
          >
            <Icon size={15} className="mt-0.5 shrink-0" style={{ color }} />
            <span className="flex-1">{t.text}</span>
            <button onClick={() => dismiss(t.id)} className="mt-0.5 text-faint hover:text-text" aria-label="Dismiss">
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
