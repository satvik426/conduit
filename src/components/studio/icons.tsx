import {
  Braces,
  Clock,
  Flag,
  GitBranch,
  Globe,
  Mail,
  MessageSquare,
  Play,
  Shuffle,
  Sparkles,
  Tags,
  Webhook,
  type LucideIcon,
} from "lucide-react";
import type { NodeType } from "@/lib/workflow/types";
import { NODE_DEFINITIONS, KIND_META } from "@/lib/workflow/registry";

const ICONS: Record<string, LucideIcon> = {
  Braces,
  Clock,
  Flag,
  GitBranch,
  Globe,
  Mail,
  MessageSquare,
  Play,
  Shuffle,
  Sparkles,
  Tags,
  Webhook,
};

export function StepIcon({ type, size = 15 }: { type: NodeType; size?: number }) {
  const def = NODE_DEFINITIONS[type];
  const Icon = ICONS[def.icon] ?? Sparkles;
  const color = KIND_META[def.kind].color;
  return (
    <span
      className="grid shrink-0 place-items-center rounded-lg"
      style={{
        width: size + 13,
        height: size + 13,
        color,
        background: `color-mix(in oklab, ${color} 14%, transparent)`,
        boxShadow: `inset 0 0 0 1px color-mix(in oklab, ${color} 28%, transparent)`,
      }}
    >
      <Icon size={size} strokeWidth={1.9} />
    </span>
  );
}

/** The Conduit mark: a "C" drawn as a pipeline, with a trigger, an AI step and an action on it. */
export function LogoMark({ size = 22, framed = true }: { size?: number; framed?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden>
      {framed && (
        <>
          <rect width="32" height="32" rx="8" fill="var(--panel-2)" />
          <rect x="0.5" y="0.5" width="31" height="31" rx="7.5" stroke="var(--line-strong)" />
        </>
      )}
      <path d="M21.95 10.65A8 8 0 1 0 21.95 21.35" stroke="var(--text)" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="21.95" cy="10.65" r="2.6" fill="var(--kind-ai)" />
      <circle cx="21.95" cy="21.35" r="2.6" fill="var(--kind-action)" />
      <circle cx="8" cy="16" r="2.6" fill="var(--kind-trigger)" />
    </svg>
  );
}
