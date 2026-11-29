/**
 * What a session is told after a reset or compaction someone asked for from a
 * room: that it worked, and to rejoin the room it was working in. A reset
 * leaves the provider with no memory of the room, its instructions or the
 * role the agent held there, and a compaction may have summarised them away.
 */
export function roomControlFollowup(input: {
  action: 'reset' | 'compact';
  roomId: string;
  threadId: string | null;
  actorId: string;
  requesterName: string | null;
  /** agent-lives fork: a `!reset-fresh`, which rejoins without reading the room's history. */
  fresh?: boolean;
}): string {
  const done = input.action === 'reset' ? 'has been reset' : 'has been compacted';
  const thread = input.threadId ? ` in thread ${JSON.stringify(input.threadId)}` : '';
  const mention = input.requesterName
    ? ` (mention ${JSON.stringify(input.requesterName)} only if list_participants lists them)`
    : '';
  return [
    `The requested ${input.action} completed successfully.`,
    input.fresh
      ? `Connect to Switch room ${JSON.stringify(input.roomId)} (reuse its connection if already connected). This reset was asked for fresh: do not call read_context or read the room's earlier messages; start from what you are sent from now on.`
      : `Connect to Switch room ${JSON.stringify(input.roomId)} (reuse its connection if already connected) and read_context before responding.`,
    `If you held a role in that room before the ${input.action}, re-assume it and follow its instructions; if it is unavailable, report that clearly instead of claiming it was restored. If you held no role, say nothing about roles.`,
    `Then post_message a short note in the room${thread}${mention} saying your session ${done} and whether you are ready to continue. Do not use send_targeted_message for it.`,
  ].join(' ');
}

/** The follow-up message's command id, fixed by the command it follows. */
export function followupCommandId(commandId: string): string {
  return `${commandId}:followup`;
}

/** What the room is told when the session refused a reset or compaction asked for there. */
export function roomControlRefusal(action: 'reset' | 'compact', reason: string | null): string {
  if (reason?.includes('SESSION_BUSY'))
    return `I can't ${action} my session while I'm working on a turn. Ask again once I've finished, or stop the turn first.`;
  return `I couldn't ${action} my session: ${reason?.replace(/^Error: /, '') || 'the session refused it.'}`;
}

// agent-lives fork: a reset or compaction asked for mid-turn is held until the session is idle.
/** How often a held reset or compaction checks whether the session is idle. */
export const DEFERRED_CONTROL_POLL_MS = 2_000;
/** How long a held reset or compaction waits before it is refused after all. */
export const DEFERRED_CONTROL_LIMIT_MS = 15 * 60_000;
/** How many times a held control may find the session busy again just as it runs. */
export const DEFERRED_CONTROL_ATTEMPTS = 5;

/** The command id of a held control's nth try, fixed by the command it holds. */
export function deferredCommandId(commandId: string, attempt: number): string {
  return `${commandId}:after-turn-${attempt}`;
}

/** What the room is told when a reset or compaction waits for the current turn. */
export function roomControlHeld(action: 'reset' | 'compact'): string {
  return `I'm in the middle of a turn, so I'll ${action} my session as soon as it ends.`;
}

/** What the room is told when the session could not run a message's turn again. */
export function retryRefusal(reason: string | null): string {
  if (reason?.includes('SESSION_BUSY'))
    return "I can only try again once that turn has ended without an answer, and it hasn't.";
  if (reason?.includes('NOT_FOUND'))
    return "I couldn't try that again: my current session never worked on that message.";
  return `I couldn't try that again: ${reason?.replace(/^Error: /, '') || 'the session refused it.'}`;
}
