import "server-only";
import type { RunEvent, TokenUsage, Workflow, WorkflowEdge } from "@/lib/workflow/types";
import { isTrigger } from "@/lib/workflow/registry";
import { costFor } from "@/lib/workflow/pricing";
import { validateWorkflow } from "@/lib/workflow/validate";
import { EXECUTORS } from "./nodes";
import type { RunMode } from "./claude";

type Status = "pending" | "success" | "error" | "skipped";

/**
 * Executes a workflow as a DAG. Steps whose inputs are all settled run
 * together in a wave, so independent branches execute in parallel.
 * Events are pushed to `emit` as they happen.
 */
export async function runWorkflow(
  workflow: Workflow,
  mode: RunMode,
  emit: (e: RunEvent) => void,
  signal?: AbortSignal,
) {
  const started = Date.now();
  const runId = crypto.randomUUID();
  emit({ type: "run_start", runId, mode, at: started });

  const problems = validateWorkflow(workflow);
  if (problems.length > 0) {
    for (const p of problems) emit({ type: "log", level: "warn", message: p, at: Date.now() });
    emit({ type: "run_end", status: "error", durationMs: 0, usage: { input: 0, output: 0 }, costUsd: 0, at: Date.now() });
    return;
  }

  const nodes = new Map(workflow.nodes.map((n) => [n.id, n]));
  const incoming = new Map<string, WorkflowEdge[]>();
  for (const n of workflow.nodes) incoming.set(n.id, []);
  for (const e of workflow.edges) incoming.get(e.target)?.push(e);

  const status = new Map<string, Status>(workflow.nodes.map((n) => [n.id, "pending"]));
  const outputs: Record<string, unknown> = {};
  const branches = new Map<string, "true" | "false">();
  const usage: TokenUsage = { input: 0, output: 0 };
  let cost = 0;
  let failed = false;

  const trigger = workflow.nodes.find((n) => isTrigger(n.data.type))!;

  const edgeActive = (e: WorkflowEdge) => {
    if (status.get(e.source) !== "success") return false;
    const branch = branches.get(e.source);
    return branch === undefined || (e.sourceHandle ?? "true") === branch;
  };

  while ([...status.values()].includes("pending")) {
    // The client stopped the run or disconnected: start no new steps (and spend no more tokens).
    if (signal?.aborted) break;
    const wave = [...status.entries()]
      .filter(([id, s]) => s === "pending" && incoming.get(id)!.every((e) => status.get(e.source) !== "pending"))
      .map(([id]) => id);

    if (wave.length === 0) break; // unreachable after validation (no cycles)

    await Promise.all(
      wave.map(async (id) => {
        const node = nodes.get(id)!;
        const edges = incoming.get(id)!;
        const active = edges.filter(edgeActive);

        if (edges.length > 0 && active.length === 0) {
          status.set(id, "skipped");
          const upstreamFailed = edges.some((e) => status.get(e.source) === "error");
          emit({
            type: "node_skipped",
            nodeId: id,
            reason: upstreamFailed ? "An upstream step failed." : "Branch not taken.",
            at: Date.now(),
          });
          return;
        }

        const input =
          active.length === 0
            ? undefined
            : active.length === 1
              ? outputs[active[0].source]
              : Object.fromEntries(active.map((e) => [nodes.get(e.source)!.data.label, outputs[e.source]]));

        const t0 = Date.now();
        emit({ type: "node_start", nodeId: id, at: t0 });
        try {
          const result = await EXECUTORS[node.data.type]({
            config: node.data.config,
            mode,
            scope: { input, trigger: outputs[trigger.id], steps: outputs },
          });
          outputs[id] = result.output;
          if (result.branch) branches.set(id, result.branch);
          if (result.usage) {
            usage.input += result.usage.input;
            usage.output += result.usage.output;
            cost += costFor(result.model ?? node.data.config.model, result.usage);
          }
          status.set(id, "success");
          emit({
            type: "node_success",
            nodeId: id,
            output: result.output,
            durationMs: Date.now() - t0,
            usage: result.usage,
            model: result.model,
            simulated: result.simulated,
            branch: result.branch,
            at: Date.now(),
          });
        } catch (err) {
          failed = true;
          status.set(id, "error");
          emit({
            type: "node_error",
            nodeId: id,
            error: err instanceof Error ? err.message : String(err),
            durationMs: Date.now() - t0,
            at: Date.now(),
          });
        }
      }),
    );
  }

  emit({
    type: "run_end",
    status: failed ? "error" : "success",
    durationMs: Date.now() - started,
    usage,
    costUsd: Number(cost.toFixed(6)),
    at: Date.now(),
  });
}
