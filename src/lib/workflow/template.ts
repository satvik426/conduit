// Tiny, dependency-free template language used in node configs.
//   {{input}}              output of the upstream step(s)
//   {{input.lead.email}}   dotted path into that output
//   {{trigger.field}}      the trigger payload
//   {{steps.<nodeId>.x}}   output of any earlier step by id

export interface TemplateScope {
  input: unknown;
  trigger: unknown;
  steps: Record<string, unknown>;
}

const TOKEN = /\{\{\s*([\w.-]+)\s*\}\}/g;

export function resolvePath(scope: TemplateScope, path: string): unknown {
  const [head, ...rest] = path.split(".");
  let cur: unknown = (scope as unknown as Record<string, unknown>)[head];
  for (const key of rest) {
    if (cur == null) return undefined;
    if (typeof cur === "string") {
      // Allow drilling into JSON strings produced by earlier steps.
      try {
        cur = JSON.parse(cur);
      } catch {
        return undefined;
      }
    }
    cur = (cur as Record<string, unknown>)[key];
  }
  return cur;
}

export function stringify(value: unknown): string {
  if (value === undefined || value === null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return JSON.stringify(value, null, 2);
}

/** Interpolate into plain text. Objects are rendered as pretty JSON. */
export function render(template: string, scope: TemplateScope): string {
  return (template ?? "").replace(TOKEN, (_, path: string) => stringify(resolvePath(scope, path)));
}

/**
 * Interpolate into a JSON template and parse it. A token that is the whole
 * string value ("{{input}}") is replaced by the raw JSON value, so objects and
 * numbers keep their type; tokens inside longer strings are escaped as text.
 */
export function renderJson(template: string, scope: TemplateScope): unknown {
  const whole = template.replace(/"\{\{\s*([\w.-]+)\s*\}\}"/g, (_, path: string) => {
    const v = resolvePath(scope, path);
    return v === undefined ? "null" : JSON.stringify(v);
  });
  const inner = whole.replace(TOKEN, (_, path: string) =>
    JSON.stringify(stringify(resolvePath(scope, path))).slice(1, -1),
  );
  return JSON.parse(inner);
}

export function parseJsonSafe(text: string, fallback: unknown = {}): unknown {
  if (!text?.trim()) return fallback;
  try {
    return JSON.parse(text);
  } catch {
    throw new Error("Invalid JSON. Check for trailing commas or unquoted keys.");
  }
}
