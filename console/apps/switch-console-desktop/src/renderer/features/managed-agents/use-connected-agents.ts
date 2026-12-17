import { useQuery } from '@tanstack/react-query';
import { agentsStore } from '@renderer/features/locations/stores/agents-store';
import { switchServersStore } from '@renderer/features/switch-servers/switch-servers-store';
import { workspacesStore } from '@renderer/features/workspaces/workspaces-store';
import { rpc } from '@renderer/lib/ipc';
import { workspaceAgentsQueryKey } from '@renderer/lib/stores/use-workspace-agents';
import type { ManagedAgentView } from '@shared/core/managed-agents/managed-agents';
import type { RemoteAgentSummary } from '@shared/core/switch-servers/switch-servers';

export function connectedAgents(
  agents: readonly RemoteAgentSummary[],
  ownerId: string | null,
  listed: ReadonlySet<string | null>
) {
  if (!ownerId) return [];
  return agents.filter(
    (agent) =>
      agent.ownerId === ownerId &&
      agent.connectionModel === 'always_on' &&
      agent.status === 'online' &&
      !listed.has(agent.id)
  );
}

// Long-lived connectors register directly with the workspace. They have no
// managed definition, machine controls or local session to open.
export function useConnectedAgents(
  serverId: string | null,
  managed: ManagedAgentView[] | null | undefined
) {
  const ownerId = serverId ? (switchServersStore.statusFor(serverId)?.user?.id ?? null) : null;
  const workspaceId = ownerId ? workspacesStore.idOnServerInScope(serverId) : null;
  const query = useQuery({
    queryKey: workspaceAgentsQueryKey(workspaceId),
    queryFn: () => rpc.workspaces.listAgents(workspaceId as string),
    enabled: !!workspaceId,
    refetchInterval: 30_000,
  });
  if (!serverId || !workspaceId || !ownerId || query.isError || !query.data) return [];
  const listed = new Set([
    ...(managed ?? []).map((a) => a.agentId),
    ...agentsStore
      .agentsOnServer(serverId)
      .filter((a) => a.workspaceId === workspaceId)
      .map((a) => a.switchAgentId),
  ]);
  return connectedAgents(query.data, ownerId, listed).map((agent) => ({
    agent,
    workspaceId,
    serverId,
    label: agent.displayName || agent.name,
  }));
}
