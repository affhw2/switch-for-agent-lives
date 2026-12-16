import { SettingRow } from '@switch-console/chat-ui/components/setting-row';
import { Switch } from '@switch-console/chat-ui/primitives/switch';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { failureText } from '@renderer/lib/errors/describe-failure';
import { rpc } from '@renderer/lib/ipc';
import { log } from '@renderer/utils/logger';

/**
 * agent-lives fork: per-Switch-agent "Can create rooms" setting. With it on,
 * the agent may create rooms as its owner (create_room, room YAML,
 * templates), and so channels on a messaging app; it is off for a new agent.
 * Shown only for Switch-linked agents on a server that has the setting. The
 * value lives on the server; only the agent's owner may change it.
 */
export function CanCreateRoomsSettingsSection({
  locationId,
  agentId,
}: {
  locationId: string;
  /** Scope to a single agent; omit to show every Switch-linked agent. */
  agentId?: string;
}) {
  const { data: agents } = useQuery({
    queryKey: ['location-agents', locationId],
    queryFn: () => rpc.agents.getAgents(locationId),
  });

  const switchAgents = (agents ?? []).filter(
    (a) => a.workspaceId && a.switchAgentId && (!agentId || a.id === agentId)
  );
  if (switchAgents.length === 0) return null;

  return (
    <>
      {switchAgents.map((agent) => (
        <CanCreateRoomsRow
          key={agent.id}
          workspaceId={agent.workspaceId as string}
          agentId={agent.switchAgentId as string}
          agentName={switchAgents.length > 1 ? agent.name : null}
        />
      ))}
    </>
  );
}

export function CanCreateRoomsRow({
  workspaceId,
  agentId,
  agentName,
}: {
  workspaceId: string;
  agentId: string;
  /** Shown when the location has several Switch agents; null for one. */
  agentName: string | null;
}) {
  const queryClient = useQueryClient();
  const queryKey = ['agent-can-create-rooms', workspaceId, agentId];
  const { data: access } = useQuery({
    queryKey,
    queryFn: () => rpc.workspaces.getCanCreateRooms({ workspaceId, agentId }),
  });
  const mutation = useMutation({
    mutationFn: (enabled: boolean) =>
      rpc.workspaces.updateCanCreateRooms({ workspaceId, agentId, enabled }),
    onError: (error) => log.error('Failed to update "can create rooms"', { agentId, error }),
    onSettled: () => void queryClient.invalidateQueries({ queryKey }),
  });

  if (!access?.available) return null;

  return (
    <SettingRow
      title={agentName ? `${agentName}: can create rooms` : 'Can create rooms'}
      info={{
        label: 'More info about creating rooms',
        content:
          'The agent can create rooms for you, with its tools, room YAML or templates. A room on a messaging app is a new channel there. Off, it can still join, read, post in and update the rooms it is in.',
      }}
      description="Let this agent create rooms and channels."
      control={
        <Switch
          aria-label="Can create rooms"
          checked={access.canCreateRooms}
          disabled={mutation.isPending}
          onCheckedChange={(checked) => mutation.mutate(checked)}
        />
      }
    >
      {mutation.error && (
        <span className="text-xs text-destructive">
          {failureText(mutation.error, 'Could not change whether this agent can create rooms.')}
        </span>
      )}
    </SettingRow>
  );
}
