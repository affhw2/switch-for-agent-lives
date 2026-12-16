import { describe, expect, it } from 'vitest';
import {
  ANTIGRAVITY_TOOL_MAX,
  BRIEF_DESCRIPTION_MAX,
  antigravityToolSize,
  briefDescription,
  describeToolsFor,
  fitForAntigravity,
  slimSchema,
} from './mcp-tool-descriptions';

const POST_MESSAGE = {
  name: 'post_message',
  description:
    'Send a message to the connected room (broadcast, no specific recipient).\n\n' +
    'Args:\n    body: The message text to send. Plain string.\n\n' +
    'Returns:\n    {"event_id": "<event id>"} for the posted message.',
  inputSchema: { type: 'object', properties: { body: { type: 'string' } } },
};

describe('briefDescription', () => {
  it('keeps the first paragraph, on one line', () => {
    expect(briefDescription(POST_MESSAGE.description)).toBe(
      'Send a message to the connected room (broadcast, no specific recipient).'
    );
    expect(
      briefDescription("  Get a room's\n  timeline, grouped\n  into threads.\n\nArgs: …")
    ).toBe("Get a room's timeline, grouped into threads.");
    expect(briefDescription('')).toBe('');
  });

  it('cuts a long first paragraph at a word, and says it was cut', () => {
    const brief = briefDescription('word '.repeat(200));
    expect(brief.length).toBeLessThanOrEqual(BRIEF_DESCRIPTION_MAX);
    expect(brief).toMatch(/word…$/);
  });
});

describe('slimSchema (agent-lives fork)', () => {
  it('drops titles, defaults, closed-object flags and null arms', () => {
    const schema = {
      additionalProperties: false,
      type: 'object',
      properties: {
        room_id: { title: 'Room Id', type: 'string' },
        bridge_id: {
          anyOf: [{ type: 'string' }, { type: 'null' }],
          default: null,
          title: 'Bridge Id',
        },
        aliases: {
          anyOf: [{ additionalProperties: { type: 'string' }, type: 'object' }, { type: 'null' }],
          default: null,
          title: 'Aliases',
        },
        limit: { default: 100, title: 'Limit', type: 'integer', description: 'Page size.' },
        either: { anyOf: [{ type: 'string' }, { type: 'integer' }] },
      },
      required: ['room_id'],
    };
    expect(slimSchema(schema)).toEqual({
      type: 'object',
      properties: {
        room_id: { type: 'string' },
        bridge_id: { type: 'string' },
        aliases: { additionalProperties: { type: 'string' }, type: 'object' },
        limit: { type: 'integer', description: 'Page size.' },
        either: { anyOf: [{ type: 'string' }, { type: 'integer' }] },
      },
      required: ['room_id'],
    });
  });

  it('keeps properties that are named like the keywords it drops', () => {
    const schema = {
      type: 'object',
      properties: { title: { type: 'string' }, default: { type: 'boolean' } },
    };
    expect(slimSchema(schema)).toEqual(schema);
  });
});

describe('fitForAntigravity (agent-lives fork)', () => {
  const field = (description: string) => ({ type: 'string', description });

  it('leaves a tool that fits alone', () => {
    expect(fitForAntigravity(POST_MESSAGE)).toBe(POST_MESSAGE);
  });

  it('cuts the description to a sentence first, keeping field descriptions', () => {
    const tool = {
      name: 'send_attachment',
      description: 'Send files into the room. ' + 'More detail. '.repeat(60),
      inputSchema: { type: 'object', properties: { path: field('Absolute path. Of a file.') } },
    };
    const fitted = fitForAntigravity(tool);
    expect(fitted.description).toBe('Send files into the room.');
    expect(fitted.inputSchema).toEqual(tool.inputSchema);
    expect(antigravityToolSize(fitted)).toBeLessThanOrEqual(ANTIGRAVITY_TOOL_MAX);
  });

  it('leaves out optional fields that do not fit, never a required one, and says so', () => {
    const properties = Object.fromEntries(
      Array.from({ length: 40 }, (_, i) => [
        `field_${String(i).padStart(2, '0')}`,
        { type: 'string' },
      ])
    );
    const fitted = fitForAntigravity({
      name: 'create_room',
      description: 'Create a room.',
      inputSchema: { type: 'object', properties, required: ['field_39'] },
    });
    const kept = Object.keys((fitted.inputSchema as { properties: object }).properties);
    expect(kept).toContain('field_39');
    expect(kept).toContain('field_00');
    expect(kept.length).toBeLessThan(40);
    expect(fitted.description).toMatch(/^Create a room\. \(Not offered here: .*field_38\.\)$/);
    expect(antigravityToolSize(fitted)).toBeLessThanOrEqual(ANTIGRAVITY_TOOL_MAX);
  });

  it('then cuts and then drops field descriptions before any field', () => {
    const properties = Object.fromEntries(
      Array.from({ length: 12 }, (_, i) => [`field_${i}`, field('A field. ' + 'x'.repeat(80))])
    );
    const fitted = fitForAntigravity({
      name: 'big',
      description: 'Big.',
      inputSchema: { type: 'object', properties },
    });
    expect(Object.keys((fitted.inputSchema as { properties: object }).properties)).toEqual(
      Object.keys(properties)
    );
    expect(antigravityToolSize(fitted)).toBeLessThanOrEqual(ANTIGRAVITY_TOOL_MAX);
  });
});

describe('describeToolsFor', () => {
  it('gives Antigravity brief descriptions, and a slimmed schema', () => {
    expect(describeToolsFor('antigravity')([POST_MESSAGE])).toEqual([
      {
        ...POST_MESSAGE,
        description: 'Send a message to the connected room (broadcast, no specific recipient).',
      },
    ]);
  });

  it('gives every other provider the tools as served', () => {
    for (const provider of ['claude', 'codex', 'opencode', 'cursor', 'mistral-vibe']) {
      const tools = [POST_MESSAGE];
      expect(describeToolsFor(provider)(tools)).toBe(tools);
    }
  });
});
