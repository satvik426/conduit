import { z } from "zod";
import { runWorkflow } from "@/lib/server/engine";
import { resolveMode } from "@/lib/server/claude";
import { allowRequest } from "@/lib/server/rate-limit";
import { MAX_NODES } from "@/lib/workflow/validate";
import { NODE_DEFINITIONS } from "@/lib/workflow/registry";
import type { NodeType, RunEvent, Workflow } from "@/lib/workflow/types";

const nodeTypes = Object.keys(NODE_DEFINITIONS) as [NodeType, ...NodeType[]];

const WorkflowSchema = z.object({
  id: z.string(),
  name: z.string().max(200),
  nodes: z
    .array(
      z.object({
        id: z.string().max(100),
        type: z.literal("step"),
        position: z.object({ x: z.number(), y: z.number() }),
        data: z.object({
          type: z.enum(nodeTypes),
          label: z.string().max(200),
          config: z.record(z.string(), z.string().max(20_000)),
        }),
      }),
    )
    .max(MAX_NODES),
  edges: z
    .array(
      z.object({
        id: z.string(),
        source: z.string(),
        target: z.string(),
        sourceHandle: z.string().nullish(),
      }),
    )
    .max(MAX_NODES * 4),
});

const BodySchema = z.object({
  workflow: WorkflowSchema,
  /** Optional payload that replaces the trigger's sample payload (webhook-style use). */
  payload: z.unknown().optional(),
});

/**
 * POST /api/run
 * Body: { workflow, payload? }
 * Response: newline-delimited JSON stream of RunEvent objects.
 */
export async function POST(request: Request) {
  const mode = resolveMode();
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";

  if (mode === "live" && !allowRequest(ip)) {
    return Response.json({ error: "Too many runs. Try again in a few minutes." }, { status: 429 });
  }

  let parsed: z.infer<typeof BodySchema>;
  try {
    parsed = BodySchema.parse(await request.json());
  } catch {
    return Response.json({ error: "Request body is not a valid workflow." }, { status: 400 });
  }

  const workflow = parsed.workflow as Workflow;
  if (parsed.payload !== undefined) {
    for (const n of workflow.nodes) {
      if (NODE_DEFINITIONS[n.data.type].kind === "trigger") {
        n.data.config = { ...n.data.config, payload: JSON.stringify(parsed.payload) };
      }
    }
  }

  const encoder = new TextEncoder();
  // Once the client goes away, writing to the stream would throw, so drop events instead.
  let closed = false;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (event: RunEvent) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
        } catch {
          closed = true;
        }
      };
      try {
        await runWorkflow(workflow, mode, emit, request.signal);
      } catch (err) {
        emit({ type: "log", level: "warn", message: `Engine error: ${String(err)}`, at: Date.now() });
      } finally {
        if (!closed) {
          closed = true;
          controller.close();
        }
      }
    },
    cancel() {
      closed = true;
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
