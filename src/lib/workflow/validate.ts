import type { Workflow } from "./types";
import { NODE_DEFINITIONS, isTrigger } from "./registry";

export const MAX_NODES = 40;

/** Returns human-readable problems; an empty array means the workflow can run. */
export function validateWorkflow(wf: Workflow): string[] {
  const problems: string[] = [];
  if (wf.nodes.length === 0) return ["The workflow is empty. Add a trigger to get started."];
  if (wf.nodes.length > MAX_NODES) problems.push(`Workflows are limited to ${MAX_NODES} steps.`);

  for (const n of wf.nodes) {
    if (!NODE_DEFINITIONS[n.data.type]) problems.push(`Unknown step type "${n.data.type}".`);
  }

  const triggers = wf.nodes.filter((n) => isTrigger(n.data.type));
  if (triggers.length === 0) problems.push("Add a trigger step so the workflow knows how to start.");
  if (triggers.length > 1) problems.push("Use exactly one trigger per workflow.");

  const ids = new Set(wf.nodes.map((n) => n.id));
  for (const e of wf.edges) {
    if (!ids.has(e.source) || !ids.has(e.target)) problems.push("A connection points to a missing step.");
  }

  // Cycle detection (Kahn's algorithm).
  const indeg = new Map(wf.nodes.map((n) => [n.id, 0]));
  for (const e of wf.edges) indeg.set(e.target, (indeg.get(e.target) ?? 0) + 1);
  const queue = [...indeg.entries()].filter(([, d]) => d === 0).map(([id]) => id);
  let seen = 0;
  while (queue.length) {
    const id = queue.shift()!;
    seen++;
    for (const e of wf.edges.filter((x) => x.source === id)) {
      indeg.set(e.target, indeg.get(e.target)! - 1);
      if (indeg.get(e.target) === 0) queue.push(e.target);
    }
  }
  if (seen < wf.nodes.length) problems.push("The workflow contains a loop. Steps must flow in one direction.");

  const orphans = wf.nodes.filter(
    (n) => !isTrigger(n.data.type) && !wf.edges.some((e) => e.target === n.id),
  );
  for (const o of orphans) problems.push(`"${o.data.label}" is not connected to anything upstream.`);

  return [...new Set(problems)];
}
