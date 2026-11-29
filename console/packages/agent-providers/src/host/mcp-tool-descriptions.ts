import type { ToolDefinition } from '@sandboxaq/switch-agent-runtime/hosted';
import type { ProviderKind } from '../events';

/** How a session's MCP tools are described to its CLI. */
export type DescribeTools = (tools: ToolDefinition[]) => ToolDefinition[];

/** The most of a tool's first paragraph a brief description keeps. */
export const BRIEF_DESCRIPTION_MAX = 400;

/**
 * A tool's description cut to its first paragraph, and to
 * `BRIEF_DESCRIPTION_MAX` characters at a word boundary.
 */
export function briefDescription(description: string): string {
  const first = description
    .trim()
    .split(/\n\s*\n/, 1)[0]!
    .replace(/\s+/g, ' ');
  if (first.length <= BRIEF_DESCRIPTION_MAX) return first;
  const cut = first.slice(0, BRIEF_DESCRIPTION_MAX - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > 0 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/** Whether `value` is the `{ type: 'null' }` arm of an optional field. */
function isNullType(value: unknown): boolean {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.keys(value).length === 1 &&
    (value as { type?: unknown }).type === 'null'
  );
}

/**
 * agent-lives fork: a tool's input schema without what only restates it:
 * `title`s (the field name again), `default`s (what leaving the field out
 * already means), `additionalProperties: false`, and the `{ type: 'null' }`
 * arm of an optional field (`anyOf: [X, null]` becomes X; leaving the field
 * out is how a model says null). What a model can pass, and what each field
 * is, stay. A property that is itself named `title` or `default` is kept:
 * only the keywords go.
 */
export function slimSchema(schema: unknown): unknown {
  if (Array.isArray(schema)) return schema.map(slimSchema);
  if (typeof schema !== 'object' || schema === null) return schema;
  let out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(schema as Record<string, unknown>)) {
    if (key === 'properties' && typeof value === 'object' && value !== null) {
      out[key] = Object.fromEntries(
        Object.entries(value as Record<string, unknown>).map(([name, prop]) => [
          name,
          slimSchema(prop),
        ])
      );
      continue;
    }
    if (key === 'title' || key === 'default') continue;
    if (key === 'additionalProperties' && value === false) continue;
    out[key] = slimSchema(value);
  }
  const anyOf = out.anyOf;
  if (Array.isArray(anyOf) && anyOf.length === 2 && anyOf.some(isNullType)) {
    const other = anyOf.find((arm) => !isNullType(arm));
    if (typeof other === 'object' && other !== null && !Array.isArray(other)) {
      const { anyOf: _dropped, ...rest } = out;
      out = { ...(other as Record<string, unknown>), ...rest };
    }
  }
  return out;
}

/**
 * agent-lives fork: the most characters one tool's definition may take, as
 * agy writes it (`{"name","description","parameters"}`, compact JSON), for
 * agy to offer it. Measured, not documented: agy 1.5.x offered every Switch
 * tool up to 734 characters and none from 748 up, whatever their total.
 */
export const ANTIGRAVITY_TOOL_MAX = 730;

/** The first sentence of `text`, or all of it when it has one. */
function firstSentence(text: string): string {
  const match = /^(.+?[.!?])(\s|$)/s.exec(text.trim());
  return match ? match[1]! : text.trim();
}

/** A tool's length as agy measures it (see `ANTIGRAVITY_TOOL_MAX`). */
export function antigravityToolSize(tool: ToolDefinition): number {
  return JSON.stringify({
    name: tool.name,
    description: tool.description,
    parameters: tool.inputSchema,
  }).length;
}

/** `schema` with each top-level property's description passed through `cut`. */
function withPropertyDescriptions(
  schema: Record<string, unknown>,
  cut: (description: string) => string | undefined
): Record<string, unknown> {
  const properties = schema.properties;
  if (typeof properties !== 'object' || properties === null) return schema;
  return {
    ...schema,
    properties: Object.fromEntries(
      Object.entries(properties as Record<string, unknown>).map(([name, prop]) => {
        if (typeof prop !== 'object' || prop === null) return [name, prop];
        const { description, ...rest } = prop as Record<string, unknown>;
        if (typeof description !== 'string') return [name, prop];
        const kept = cut(description);
        return [name, kept === undefined ? rest : { ...rest, description: kept }];
      })
    ),
  };
}

/**
 * `tool` with only its required fields and the optional ones that fit
 * `ANTIGRAVITY_TOOL_MAX`, in schema order, its description naming the ones
 * left out. Leaving an optional field out of a call is always valid, so the
 * tool still works for every call that does not need those fields.
 */
function withFieldsThatFit(tool: ToolDefinition): ToolDefinition {
  const schema = tool.inputSchema;
  const properties = (schema.properties ?? {}) as Record<string, unknown>;
  const required = new Set(Array.isArray(schema.required) ? (schema.required as string[]) : []);
  const names = Object.keys(properties);
  const build = (kept: string[]): ToolDefinition => {
    const left = names.filter((name) => !kept.includes(name));
    return {
      ...tool,
      description: left.length
        ? `${tool.description} (Not offered here: ${left.join(', ')}.)`
        : tool.description,
      inputSchema: {
        ...schema,
        properties: Object.fromEntries(kept.map((name) => [name, properties[name]])),
      },
    };
  };
  let kept = names.filter((name) => required.has(name));
  for (const name of names) {
    if (kept.includes(name)) continue;
    const trial = names.filter((n) => kept.includes(n) || n === name);
    if (antigravityToolSize(build(trial)) <= ANTIGRAVITY_TOOL_MAX) kept = trial;
  }
  return build(kept);
}

/**
 * agent-lives fork: `tool` cut, step by step, until it fits
 * `ANTIGRAVITY_TOOL_MAX`: its description to its first sentence, then each
 * field's description to its first sentence, then the fields' descriptions
 * dropped, and last, for a tool with more fields than fit (`create_room`),
 * the optional fields that do not fit (`withFieldsThatFit`). Required fields
 * always stay.
 */
export function fitForAntigravity(tool: ToolDefinition): ToolDefinition {
  if (antigravityToolSize(tool) <= ANTIGRAVITY_TOOL_MAX) return tool;
  const steps: ((t: ToolDefinition) => ToolDefinition)[] = [
    (t) => ({ ...t, description: firstSentence(t.description) }),
    (t) => ({ ...t, inputSchema: withPropertyDescriptions(t.inputSchema, firstSentence) }),
    (t) => ({ ...t, inputSchema: withPropertyDescriptions(t.inputSchema, () => undefined) }),
    withFieldsThatFit,
  ];
  let fitted = tool;
  for (const step of steps) {
    fitted = step(fitted);
    if (antigravityToolSize(fitted) <= ANTIGRAVITY_TOOL_MAX) break;
  }
  return fitted;
}

/**
 * How `provider`'s CLI is told about MCP tools: as the servers describe them,
 * except for Antigravity, which gets each tool's first paragraph and, in the
 * agent-lives fork, a slimmed input schema (`slimSchema`).
 *
 * agy (1.5) offers the model MCP tools smallest first until their definitions
 * reach about 55,000 characters, and makes the rest "lazy": listed only as
 * schema files, to be called through a `call_mcp_tool` tool that `agy acp`
 * does not offer. Switch's tools are about 97,000 characters as served, so
 * the ten largest, `post_message` and `read_context` among them, could not be
 * called at all. Brief, the Switch tools come to about 26,000, leaving room
 * for a granted service's. The room workflow the full descriptions spell out
 * reaches Antigravity in the Switch skill.
 *
 * agent-lives fork: agy 1.5.x's budget turned out smaller than that. With
 * brief descriptions it still left the seven largest Switch tools out
 * (`create_room`, `update_room`, `list_all_rooms`, `create_agent`,
 * `update_agent_detail`, `send_attachment`, `download_attachment`), and
 * calling one failed with "tool update_room is not enabled for server
 * switch". Most of a Switch schema is pydantic's restatements, so slimming
 * them roughly halves the schemas. That brought four of the seven back; the
 * rest showed the limit is per tool, so a tool still over
 * `ANTIGRAVITY_TOOL_MAX` is then cut by `fitForAntigravity`.
 */
export function describeToolsFor(provider: ProviderKind): DescribeTools {
  if (provider !== 'antigravity') return (tools) => tools;
  return (tools) =>
    tools.map((tool) =>
      fitForAntigravity({
        ...tool,
        description: briefDescription(tool.description),
        inputSchema: slimSchema(tool.inputSchema) as Record<string, unknown>,
      })
    );
}
