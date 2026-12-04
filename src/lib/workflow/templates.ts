import type { NodeType, Workflow, WorkflowEdge, WorkflowNode } from "./types";
import { NODE_DEFINITIONS } from "./registry";

const X = 300;
const Y = 170;

function step(
  id: string,
  type: NodeType,
  label: string,
  col: number,
  row: number,
  config: Record<string, string> = {},
): WorkflowNode {
  return {
    id,
    type: "step",
    position: { x: col * X, y: row * Y },
    data: { type, label, config: { ...NODE_DEFINITIONS[type].defaults, ...config } },
  };
}

const link = (source: string, target: string, sourceHandle?: "true" | "false"): WorkflowEdge => ({
  id: `${source}-${sourceHandle ?? "out"}-${target}`,
  source,
  target,
  sourceHandle: sourceHandle ?? null,
});

const json = (v: unknown) => JSON.stringify(v, null, 2);

export interface WorkflowTemplate {
  slug: string;
  name: string;
  summary: string;
  tags: string[];
  build: () => Workflow;
}

export const TEMPLATES: WorkflowTemplate[] = [
  {
    slug: "lead-qualification",
    name: "Inbound lead qualification",
    summary: "Enrich a web-form lead, score it, alert sales on hot leads and draft a personal reply.",
    tags: ["Sales", "Branching", "Structured output"],
    build: () => ({
      id: "lead-qualification",
      name: "Inbound lead qualification",
      description: "Webhook → extract → score → route",
      nodes: [
        step("trigger", "webhookTrigger", "New form submission", 0, 1, {
          path: "/hooks/website-lead",
          payload: json({
            name: "Priya Raman",
            email: "priya.raman@northwind.io",
            company: "Northwind Logistics",
            message:
              "Hi, we're a 120-person logistics company and our ops team is drowning in manual order updates. Budget is approved for this quarter and we'd love a demo ASAP. We're comparing two vendors right now.",
          }),
        }),
        step("extract", "aiExtract", "Enrich lead", 1, 1, {
          fields:
            "company: Company name\nteam_size: Number of employees if stated\nbudget: Budget status or amount\ntimeline: When they want to buy\npain_point: The core problem in one short phrase",
          text: "Company: {{trigger.company}}\nMessage: {{trigger.message}}",
        }),
        step("classify", "aiClassify", "Score intent", 2, 1, {
          categories: "hot, warm, cold",
          instructions:
            "hot = budget plus a near-term timeline; warm = clear interest but no timing; cold = no buying intent.",
          text: "{{trigger.message}}\n\nEnriched data: {{input}}",
        }),
        step("is_hot", "condition", "Is it hot?", 3, 1, {
          value: "{{input.category}}",
          operator: "equals",
          compareTo: "hot",
        }),
        step("notify", "slackMessage", "Alert #sales", 4, 0, {
          channel: "#sales",
          message:
            "Hot lead: {{trigger.name}} at {{trigger.company}}\nNeed: {{steps.extract.pain_point}}\nWhy hot: {{steps.classify.reasoning}}",
        }),
        step("draft", "aiPrompt", "Draft personal reply", 4, 1, {
          system:
            "You are an account executive. Write short, specific, human emails. No buzzwords, no exclamation marks. Under 120 words. Sign as Alex.",
          prompt:
            "Write a reply to this inbound lead proposing a demo this week.\n\nName: {{trigger.name}}\nCompany: {{trigger.company}}\nTheir message: {{trigger.message}}\nCore pain point: {{steps.extract.pain_point}}",
        }),
        step("email", "sendEmail", "Send reply", 5, 1, {
          to: "{{trigger.email}}",
          subject: "Re: a demo for {{trigger.company}}",
          body: "{{input.text}}",
        }),
        step("nurture", "transform", "Add to nurture list", 4, 2.1, {
          template: json({
            list: "nurture",
            email: "{{trigger.email}}",
            score: "{{steps.classify.category}}",
            reason: "{{steps.classify.reasoning}}",
          }),
        }),
        step("nurtured", "output", "Nurture queued", 5, 2.1),
      ],
      edges: [
        link("trigger", "extract"),
        link("extract", "classify"),
        link("classify", "is_hot"),
        link("is_hot", "notify", "true"),
        link("is_hot", "draft", "true"),
        link("draft", "email"),
        link("is_hot", "nurture", "false"),
        link("nurture", "nurtured"),
      ],
    }),
  },
  {
    slug: "support-triage",
    name: "Support ticket triage",
    summary: "Classify topic and urgency in parallel, draft a reply and escalate urgent tickets.",
    tags: ["Support", "Parallel", "Escalation"],
    build: () => ({
      id: "support-triage",
      name: "Support ticket triage",
      description: "Parallel classification with escalation",
      nodes: [
        step("trigger", "manualTrigger", "New ticket", 0, 1, {
          payload: json({
            customer: "Dana Kim",
            email: "dana@brightpath.co",
            plan: "Enterprise",
            subject: "Checkout failing for all EU customers",
            body: "Since this morning's deploy every checkout with an EU card returns a 500 error. We're losing orders every minute. Please escalate immediately.",
          }),
        }),
        step("topic", "aiClassify", "Classify topic", 1, 0, {
          categories: "billing, bug, feature_request, account",
          text: "{{trigger.subject}}\n\n{{trigger.body}}",
        }),
        step("urgency", "aiClassify", "Assess urgency", 1, 2, {
          categories: "high, normal, low",
          instructions: "high = revenue loss, outage, security, or an Enterprise customer blocked.",
          text: "Plan: {{trigger.plan}}\n{{trigger.subject}}\n\n{{trigger.body}}",
        }),
        step("reply", "aiPrompt", "Draft reply", 2, 0.6, {
          system:
            "You are a senior support engineer. Acknowledge the impact, say what happens next, and give a realistic update window. Under 100 words. No apologies longer than one sentence.",
          prompt:
            "Customer: {{trigger.customer}} ({{trigger.plan}})\nTopic: {{steps.topic.category}}\nUrgency: {{steps.urgency.category}}\n\nTicket:\n{{trigger.body}}",
        }),
        step("is_urgent", "condition", "Urgent?", 2, 2.1, {
          value: "{{steps.urgency.category}}",
          operator: "equals",
          compareTo: "high",
        }),
        step("page", "slackMessage", "Page on-call", 3, 1.85, {
          channel: "#support-escalations",
          message:
            "URGENT {{steps.topic.category}} from {{trigger.customer}} ({{trigger.plan}}): {{trigger.subject}}\nReason: {{steps.urgency.reasoning}}",
        }),
        step("queue", "output", "Standard queue", 3, 2.85, { value: "Queued for normal SLA" }),
        step("send", "sendEmail", "Reply to customer", 3, 0.6, {
          to: "{{trigger.email}}",
          subject: "Re: {{trigger.subject}}",
          body: "{{input.text}}",
        }),
      ],
      edges: [
        link("trigger", "topic"),
        link("trigger", "urgency"),
        link("topic", "reply"),
        link("urgency", "reply"),
        link("urgency", "is_urgent"),
        link("is_urgent", "page", "true"),
        link("is_urgent", "queue", "false"),
        link("reply", "send"),
      ],
    }),
  },
  {
    slug: "content-repurposer",
    name: "Content repurposing",
    summary: "Turn one article into a summary, a LinkedIn post and an X thread, generated in parallel.",
    tags: ["Marketing", "Fan-out", "Merge"],
    build: () => ({
      id: "content-repurposer",
      name: "Content repurposing",
      description: "One article in, three channel-ready drafts out",
      nodes: [
        step("trigger", "manualTrigger", "Article published", 0, 1, {
          payload: json({
            title: "Why our support team stopped triaging by hand",
            author: "Sam Ortega",
            article:
              "For two years our support team read every ticket before routing it. Median first response was 4 hours. We added an AI triage step that classifies topic and urgency and drafts a first reply for review. Agents still approve every message. Six weeks in, median first response is 11 minutes, escalations reach on-call in under a minute, and the team spends its time on the hard tickets instead of sorting the inbox.",
          }),
        }),
        step("summary", "aiPrompt", "Summarize", 1, 1, {
          system: "You write crisp executive summaries.",
          prompt: "Summarize this article in three bullet points with concrete numbers.\n\n{{trigger.article}}",
        }),
        step("linkedin", "aiPrompt", "LinkedIn post", 2, 0, {
          system:
            "You write LinkedIn posts that sound like a thoughtful practitioner: a strong first line, short paragraphs, one question at the end, no hashtags, no emojis.",
          prompt: "Write a LinkedIn post based on these key points:\n{{input.text}}",
        }),
        step("thread", "aiPrompt", "X thread", 2, 2, {
          system: "You write X threads: 4 numbered posts, each under 260 characters, no hashtags.",
          prompt: "Turn these points into a thread:\n{{input.text}}",
        }),
        step("bundle", "transform", "Bundle drafts", 3, 1, {
          template: json({
            title: "{{trigger.title}}",
            summary: "{{steps.summary.text}}",
            linkedin: "{{steps.linkedin.text}}",
            thread: "{{steps.thread.text}}",
          }),
        }),
        step("review", "output", "Ready for review", 4, 1),
      ],
      edges: [
        link("trigger", "summary"),
        link("summary", "linkedin"),
        link("summary", "thread"),
        link("linkedin", "bundle"),
        link("thread", "bundle"),
        link("bundle", "review"),
      ],
    }),
  },
  {
    slug: "repo-digest",
    name: "Daily repository digest",
    summary: "Fetch live data from the GitHub API every morning and post a plain-English digest.",
    tags: ["Engineering", "HTTP", "Schedule"],
    build: () => ({
      id: "repo-digest",
      name: "Daily repository digest",
      description: "Schedule → HTTP → Claude → Slack",
      nodes: [
        step("trigger", "scheduleTrigger", "Every weekday 9:00", 0, 1, {
          cron: "0 9 * * 1-5",
          payload: json({ repo: "anthropics/anthropic-sdk-typescript" }),
        }),
        step("fetch", "httpRequest", "Fetch repo stats", 1, 1, {
          method: "GET",
          url: "https://api.github.com/repos/{{trigger.repo}}",
        }),
        step("shape", "transform", "Pick key fields", 2, 1, {
          template: json({
            name: "{{input.data.full_name}}",
            stars: "{{input.data.stargazers_count}}",
            forks: "{{input.data.forks_count}}",
            open_issues: "{{input.data.open_issues_count}}",
            last_push: "{{input.data.pushed_at}}",
          }),
        }),
        step("write", "aiPrompt", "Write digest", 3, 1, {
          system: "You write two-sentence engineering digests for a team Slack channel. Plain language, include the numbers.",
          prompt: "Write today's digest for this repository:\n{{input}}",
        }),
        step("post", "slackMessage", "Post to #eng", 4, 1, {
          channel: "#eng",
          message: "{{input.text}}",
        }),
      ],
      edges: [link("trigger", "fetch"), link("fetch", "shape"), link("shape", "write"), link("write", "post")],
    }),
  },
];
