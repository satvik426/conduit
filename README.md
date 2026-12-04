<p align="center">
  <img src="docs/logo.svg" width="64" height="64" alt="Conduit logo" />
</p>

<h1 align="center">Conduit</h1>

<p align="center">
  <strong>A visual workflow builder for AI automation.</strong><br />
  Drag triggers, Claude-powered steps, branching logic and real actions onto a canvas, then run the whole graph and watch every step execute live.
</p>

<p align="center">
  <a href="https://conduit-six-omega.vercel.app"><strong>Live demo</strong></a>
  &nbsp;·&nbsp;
  <a href="#run-it-locally">Run it locally</a>
</p>

![Conduit editor after running the inbound lead qualification workflow](docs/screenshot.png)

> Built with Next.js 16, React 19, TypeScript, React Flow and the Anthropic SDK.

---

## Why I built it

Most "AI automation" demos are a single prompt behind a button. Real automation is a pipeline: something happens, data gets cleaned up, a decision is made, and different things happen depending on that decision. I wanted a tool that makes those pipelines visible and debuggable, so you can see exactly what each step received, what it produced, how long it took and what it cost.

## What it does

- **Visual editor.** Drag steps from the library, connect outputs to inputs, configure each step in the inspector. Connections that would create a loop are rejected as you draw them.
- **Claude-powered steps.**
  - *Prompt*: generate drafts, summaries and replies.
  - *Classify*: pick one of your categories, returned as schema-validated JSON with a confidence score and a reason.
  - *Extract*: turn messy text into typed fields using structured outputs.
- **Real control flow.** If/else steps route data down one branch and skip the other. Independent branches run **in parallel**. Steps with several inputs wait for all of them, then merge.
- **Live execution trace.** The server streams each step's status, output, latency, token usage and cost to the editor as it happens.
- **Template variables.** Any field can reference earlier data: `{{trigger.email}}`, `{{input.category}}`, `{{steps.extract.budget}}`. The inspector lists the variables a step can use, and you click one to copy it.
- **Actions.** HTTPS requests to any public API, Slack messages (real when a webhook is configured) and email composition (sandboxed by design).
- **Demo mode.** Without an API key, AI steps return realistic simulated output, so anyone can try the deployed app at no cost.
- **Portable.** Workflows autosave in the browser and export or import as JSON. Imports are sanitized, so a hand-edited or outdated file can't break the editor. Any exported workflow can be run headlessly with a `POST` to `/api/run`.
- **In control.** Stop a run at any time (the server stops scheduling new steps, so no more tokens are spent). Keyboard shortcuts cover running, stopping, duplicating and deleting; press `?` to see them.
- **Works on any screen.** On laptops and phones the step library and inspector become slide-over panels, so the canvas keeps its room.

## Templates

![Template gallery](docs/templates.png)

| Template | What it shows |
| --- | --- |
| **Inbound lead qualification** | Webhook → extract fields → score intent → hot leads alert Slack and get a personal draft reply; others join a nurture list |
| **Support ticket triage** | Topic and urgency classified in parallel, a merged reply draft, and urgent tickets paged to on-call |
| **Content repurposing** | One article fans out into a LinkedIn post and an X thread, then everything is bundled for review |
| **Daily repository digest** | Scheduled HTTP call to the GitHub API, data reshaping, a Claude-written digest posted to Slack |

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    E[React Flow editor] --> S[Zustand store]
    S -->|POST workflow JSON| R
    R -->|NDJSON event stream| S
  end
  subgraph Server [Next.js route handler]
    R[/api/run] --> V[Validate: schema, one trigger, no cycles]
    V --> X[DAG executor: parallel waves, branch skipping]
    X --> N[Step executors]
    N --> C[Claude API: structured outputs, effort, refusal fallback]
    N --> H[HTTPS / Slack / email]
  end
```

**Execution model.** The executor treats the workflow as a directed acyclic graph. Each wave runs every step whose upstream steps have all settled, using `Promise.all`, so independent branches execute concurrently. An edge is *active* when its source succeeded and, for branching steps, when its handle matches the branch taken. A step with no active inbound edges is skipped, and the skip propagates. A failed step marks downstream steps as skipped and the run as failed, but parallel branches still finish.

**Streaming.** `/api/run` returns `application/x-ndjson`, with one event per line (`node_start`, `node_success`, `node_error`, `node_skipped`, `run_end`). The client reads it with a `ReadableStream` reader and updates the canvas as each line arrives. No WebSocket infrastructure is needed.

**Claude integration** (`src/lib/server/claude.ts`):
- Classify and Extract use **structured outputs** (`output_config.format` with a JSON schema), so downstream steps can rely on the shape. Classify constrains the category with an `enum`.
- Each AI step exposes **model** (Opus 5.5, Sonnet 5.5, Haiku 5.5) and **effort**, so you can trade quality against cost per step.
- Requests opt into **server-side refusal fallback**, and `stop_reason` is checked before output is used.
- SDK errors are mapped to plain-language messages with the SDK's typed error classes.

### Project layout

```
src/
  app/
    api/run/route.ts      streaming execution endpoint (zod-validated)
    api/status/route.ts   reports live vs demo mode
    page.tsx              editor entry
  components/studio/      Canvas, StepNode, NodeLibrary, Inspector, RunConsole, TemplateGallery, TopBar
  lib/
    workflow/             shared types, step registry, templates, validation, template language, pricing
    server/               engine, step executors, Claude client, demo simulator, rate limiter
    store.ts              editor state and run-stream consumer
```

## Run it locally

Requires Node.js 20 or later.

```bash
npm install
npm run dev
```

Open http://localhost:3000. With no credentials the app runs in **demo mode**.

To use real Claude calls, either sign in with the Anthropic CLI:

```bash
ant auth login
```

and set `CONDUIT_MODE=live` in `.env.local`, or copy `.env.example` to `.env.local` and set `ANTHROPIC_API_KEY`. Restart the dev server. The top bar switches to **Live · Claude API** and the run console shows tokens and estimated cost.

| Variable | Purpose |
| --- | --- |
| `ANTHROPIC_API_KEY` | Enables live mode |
| `CONDUIT_MODE` | Force `live` or `demo` |
| `SLACK_WEBHOOK_URL` | Lets Slack steps really post |
| `CONDUIT_MAX_RUNS_PER_10_MIN` | Per-IP live-run limit (default 20) |
| `CONDUIT_DISABLE_HTTP_STEP` | Set to `1` so HTTP steps return sample data instead of making real requests |
| `NEXT_PUBLIC_SITE_URL` | Public URL, used for social preview images |

### Run a workflow headlessly

Export a workflow from the editor, then send it a real payload. The payload replaces the trigger's sample data:

```bash
curl -N http://localhost:3000/api/run \
  -H "content-type: application/json" \
  -d "{\"workflow\": $(cat inbound-lead-qualification.workflow.json), \"payload\": {\"name\": \"Ana\", \"email\": \"ana@example.com\", \"company\": \"Acme\", \"message\": \"We need this live next month\"}}"
```

## Deploy

The app deploys to Vercel with no configuration. Set `NEXT_PUBLIC_SITE_URL` to your deployment URL so link previews (LinkedIn, Slack, X) show the social card. For a public portfolio link, deploy **without** an API key: visitors get the full experience in demo mode and you pay nothing. If you do add a key, keep the per-IP rate limit on and set a spend limit in the Claude Console.

## Security notes

- Request bodies are validated with zod, and workflows are capped at 40 steps.
- HTTP steps are hardened against SSRF (`src/lib/server/safe-fetch.ts`):
  - Only `https://` URLs, with no credentials embedded in the URL.
  - Every address a hostname resolves to must be public unicast; loopback, private, link-local, CGNAT and IPv4-mapped forms are all rejected (checked with `ipaddr.js`).
  - The connection is pinned to the address that was validated, so DNS rebinding cannot swap it.
  - Redirects are refused, requests time out after 10 seconds, and responses are capped at 1 MB.
  - Set `CONDUIT_DISABLE_HTTP_STEP=1` on a public deployment: the step then makes no outbound requests and returns sample data (marked `sim`), so templates still run end to end.
- Secrets live only in server environment variables, never in workflow JSON.
- Email steps never send. Slack steps send only when the operator configures a webhook.

## Roadmap

- Persist workflows and run history in a database (Postgres via Drizzle)
- Real cron scheduling and per-workflow webhook URLs
- A loop step for processing lists item by item
- Per-step retries and timeouts
- More integrations: Google Sheets, Notion, HubSpot

## License

MIT. See [LICENSE](LICENSE).
