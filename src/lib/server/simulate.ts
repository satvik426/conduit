import "server-only";

// Deterministic stand-ins for Claude, used in demo mode so anyone can try the
// editor (e.g. on a public portfolio deployment) without an API key or cost.

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function simulatedLatency() {
  await sleep(450 + Math.random() * 900);
}

const KEYWORD_HINTS: Record<string, string[]> = {
  hot: ["budget", "asap", "this quarter", "this month", "demo", "contract", "approved", "urgent", "ready to"],
  warm: ["interested", "exploring", "next quarter", "evaluate", "compare", "pricing"],
  cold: ["student", "just curious", "no budget", "someday", "newsletter"],
  billing: ["invoice", "charge", "refund", "payment", "billing", "card", "subscription"],
  bug: ["error", "crash", "broken", "bug", "doesn't work", "not working", "500", "fails"],
  feature_request: ["would be great", "feature", "could you add", "wish", "suggestion"],
  account: ["login", "password", "account", "2fa", "locked", "sso"],
  high: ["urgent", "asap", "production", "down", "outage", "losing", "immediately", "critical"],
  low: ["whenever", "no rush", "minor", "small"],
  positive: ["love", "great", "thanks", "awesome", "happy"],
  negative: ["angry", "terrible", "worst", "disappointed", "cancel"],
};

export function simulateClassify(text: string, categories: string[]) {
  const lower = text.toLowerCase();
  const scored = categories.map((cat) => {
    const key = cat.toLowerCase().trim();
    const hints = [key.replace(/_/g, " "), ...(KEYWORD_HINTS[key] ?? [])];
    const hits = hints.filter((h) => lower.includes(h));
    return { cat, score: hits.length, hits };
  });
  scored.sort((a, b) => b.score - a.score);
  const best = scored[0];
  const confidence = best.score === 0 ? 0.55 : Math.min(0.97, 0.7 + best.score * 0.08);
  return {
    category: best.cat,
    confidence: Number(confidence.toFixed(2)),
    reasoning:
      best.hits.length > 0
        ? `Signals found: ${best.hits.map((h) => `"${h}"`).join(", ")}.`
        : "No strong signals; defaulted to the closest category.",
  };
}

const PATTERNS: Record<string, RegExp> = {
  email: /[\w.+-]+@[\w-]+\.[\w.-]+/,
  phone: /\+?\d[\d\s().-]{7,}\d/,
  url: /https?:\/\/\S+/,
  budget: /\$\s?\d[\d,.]*\s?(k|m)?/i,
  amount: /\$\s?\d[\d,.]*\s?(k|m)?/i,
  timeline: /\b(this|next) (week|month|quarter|year)\b|\bq[1-4]\b|\basap\b/i,
};

function findInObject(obj: unknown, field: string): unknown {
  if (!obj || typeof obj !== "object") return undefined;
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    if (k.toLowerCase() === field.toLowerCase()) return v;
    const nested = findInObject(v, field);
    if (nested !== undefined) return nested;
  }
  return undefined;
}

export function simulateExtract(text: string, source: unknown, fields: string[]) {
  const out: Record<string, string> = {};
  for (const field of fields) {
    const direct = findInObject(source, field);
    if (direct !== undefined && typeof direct !== "object") {
      out[field] = String(direct);
      continue;
    }
    const pattern = Object.entries(PATTERNS).find(([k]) => field.toLowerCase().includes(k))?.[1];
    const match = pattern ? text.match(pattern) : null;
    out[field] = match ? match[0].trim() : "unknown";
  }
  return out;
}

export function simulatePrompt(system: string, prompt: string) {
  const all = `${system}\n${prompt}`.toLowerCase();
  const subject = prompt
    .replace(/\s+/g, " ")
    .replace(/[{}"]/g, "")
    .slice(0, 160)
    .trim();

  if (all.includes("digest")) {
    const field = (key: string) => prompt.match(new RegExp(`"?${key}"?\\s*:\\s*"?([^",}\\n]+)`))?.[1]?.trim();
    const repo = field("name") ?? "The repository";
    const stars = Number(field("stars")) || 0;
    const issues = Number(field("open_issues")) || 0;
    const forks = Number(field("forks")) || 0;
    return `${repo} is at ${stars.toLocaleString("en-US")} stars and ${forks.toLocaleString("en-US")} forks, with the latest push a few hours ago. There are ${issues} open issues, so a short triage pass this week would keep the backlog in check.`;
  }
  if (all.includes("linkedin")) {
    return `Most teams don't have an AI problem. They have a hand-off problem.\n\nWe mapped every manual step in our pipeline and found that the slowest part wasn't the work, it was waiting for someone to move it forward.\n\nThree changes made the difference:\n1. Let the system triage, and let people decide.\n2. Keep every automated step visible and reversible.\n3. Measure time-to-first-response, not volume.\n\nWhat is the one hand-off you would automate first?`;
  }
  if (all.includes("thread") || all.includes(" x ") || all.includes("tweet")) {
    return `1/ We cut response time from hours to minutes. No new hires. Here is the workflow.\n\n2/ Every inbound message is classified, enriched and routed before a person sees it.\n\n3/ People only touch what needs judgment. Everything else is drafted for review.\n\n4/ The result: faster replies, calmer team, nothing falls through the cracks.`;
  }
  if (all.includes("support") || all.includes("ticket")) {
    const name = prompt.match(/Customer:\s*([^(\n]+)/)?.[1]?.trim().split(" ")[0] ?? "there";
    return `Hi ${name},\n\nThanks for flagging this so quickly. We've confirmed the issue and it's now with our on-call engineering team as a top priority.\n\nWe're rolling back the change we believe caused it and will verify the fix with test transactions. You'll get your next update from me within 30 minutes, sooner if it's resolved.\n\nSorry for the disruption.\nJordan, Support Engineering`;
  }
  if (all.includes("email") || all.includes("reply")) {
    return `Hi there,\n\nThanks for getting in touch. I read through your note and the short answer is yes, we can help.\n\nI've pulled together a couple of options that fit what you described. Would a 20-minute call this week work to walk through them? If it's easier, just reply with a time and I'll send an invite.\n\nBest,\nAlex`;
  }
  if (all.includes("summar")) {
    return `- Main point: ${subject || "the input describes a request that needs follow-up"}\n- Action needed: review and respond within one business day\n- Risk: low; no blockers identified`;
  }
  return `Here is a draft based on your input:\n\n${subject || "(empty input)"}\n\nNext step: review, adjust the tone, and send.`;
}

// Stand-in for the HTTP step when outbound requests are disabled (public demo).
// GitHub repository URLs get a realistic repo payload so the digest template
// runs end to end; any other URL gets a small, clearly labelled sample.
export function simulateHttp(url: URL, method: string) {
  const repo = url.hostname === "api.github.com" ? url.pathname.match(/^\/repos\/([^/]+)\/([^/]+)\/?$/) : null;
  if (repo && method === "GET") {
    const [, owner, name] = repo;
    return {
      status: 200,
      data: {
        full_name: `${owner}/${name}`,
        description: "Sample repository data (HTTP requests are disabled on this deployment).",
        stargazers_count: 2841,
        forks_count: 312,
        open_issues_count: 47,
        watchers_count: 2841,
        default_branch: "main",
        pushed_at: new Date(Date.now() - 3 * 3600_000).toISOString(),
        html_url: `https://github.com/${owner}/${name}`,
      },
    };
  }
  return {
    status: 200,
    data: {
      ok: true,
      method,
      url: url.toString(),
      note: "Sample response. HTTP requests are disabled on this deployment.",
    },
  };
}
