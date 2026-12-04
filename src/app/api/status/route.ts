import { connection } from "next/server";
import { resolveMode } from "@/lib/server/claude";

export async function GET() {
  await connection(); // evaluate at request time, not at build time
  return Response.json({
    mode: resolveMode(),
    slack: Boolean(process.env.SLACK_WEBHOOK_URL),
  });
}
