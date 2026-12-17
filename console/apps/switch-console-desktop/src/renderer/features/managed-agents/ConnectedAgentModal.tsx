import { Button } from '@switch-console/chat-ui/primitives/button';
import {
  DialogHeader,
  DialogTitle,
  DialogContentArea,
} from '@switch-console/chat-ui/primitives/dialog';
import { ChevronRight } from 'lucide-react';
import { observer } from 'mobx-react-lite';
import { useEffect } from 'react';
import { switchRoomsStore } from '@renderer/features/switch-servers/switch-rooms-store';
import { switchServersStore } from '@renderer/features/switch-servers/switch-servers-store';
import { workspacesStore } from '@renderer/features/workspaces/workspaces-store';
import { AgentAvatar } from '@renderer/lib/components/agent-avatar';
import { useNavigate } from '@renderer/lib/layout/navigation-provider';
import type { BaseModalProps } from '@renderer/lib/modal/modal-provider';
import type { RemoteAgentSummary } from '@shared/core/switch-servers/switch-servers';

type Props = BaseModalProps<void> & {
  agent: RemoteAgentSummary;
  serverId: string;
  workspaceId: string;
  label: string;
};

export const ConnectedAgentModal = observer(function ConnectedAgentModal({
  serverId,
  workspaceId,
  agent,
  label,
  onClose,
}: Props) {
  const { navigate } = useNavigate();
  const inScope =
    workspacesStore.activeId === workspaceId &&
    switchServersStore.statusFor(serverId)?.user?.id === agent.ownerId;
  useEffect(() => {
    if (inScope) return switchRoomsStore.watchMembership(workspaceId, agent.id);
  }, [agent.id, workspaceId, inScope]);
  const rooms = switchRoomsStore.roomsFor(workspaceId, agent.id)?.filter((room) => !room.archived);
  const error = switchRoomsStore.errorFor(workspaceId, agent.id);
  if (!inScope)
    return (
      <DialogHeader>
        <DialogTitle>Workspace changed</DialogTitle>
      </DialogHeader>
    );
  return (
    <>
      <DialogHeader>
        <div className="flex items-center gap-3">
          <AgentAvatar
            serverId={serverId}
            agentId={agent.id}
            name={label}
            iconUrl={agent.iconUrl}
            size={60}
          />
          <div className="min-w-0">
            <DialogTitle>{label}</DialogTitle>
            <p className="truncate text-xs text-foreground-muted">
              @{agent.name} · {agent.connectorType}
            </p>
          </div>
        </div>
      </DialogHeader>
      <DialogContentArea className="space-y-2 pt-0">
        <p className="text-sm text-foreground-muted">
          This agent runs outside Switch Console. Open a room to reach it.
        </p>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : !rooms ? (
          <p className="text-sm">Loading rooms…</p>
        ) : rooms.length === 0 ? (
          <p className="text-sm">No active rooms.</p>
        ) : (
          rooms.map((room) => (
            <Button
              key={room.roomId}
              variant="outline"
              className="w-full justify-between"
              onClick={() => {
                onClose();
                navigate('room', { roomId: room.roomId });
              }}
            >
              <span className="truncate">{room.roomName}</span>
              <ChevronRight className="size-4 shrink-0" />
            </Button>
          ))
        )}
      </DialogContentArea>
    </>
  );
});
