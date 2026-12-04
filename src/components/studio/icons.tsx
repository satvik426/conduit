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

export function LogoMark({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="1" y="1" width="22" height="22" rx="6" fill="var(--accent)" />
      <circle cx="7" cy="12" r="2.2" fill="var(--accent-ink)" />
      <circle cx="17" cy="7.5" r="2.2" fill="var(--accent-ink)" />
      <circle cx="17" cy="16.5" r="2.2" fill="var(--accent-ink)" />
      <path d="M9 12h2.5c1.5 0 2-4.5 3.8-4.5M11.5 12c1.5 0 2 4.5 3.8 4.5" stroke="var(--accent-ink)" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
