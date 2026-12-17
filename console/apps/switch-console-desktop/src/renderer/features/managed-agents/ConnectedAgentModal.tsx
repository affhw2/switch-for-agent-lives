import { agentConversations } from '@switch-console/chat-ui/model/agent-conversations';
import { roomActivityAt } from '@switch-console/chat-ui/model/room-order';
import { Button } from '@switch-console/chat-ui/primitives/button';
import {
  DialogHeader,
  DialogTitle,
  DialogContentArea,
} from '@switch-console/chat-ui/primitives/dialog';
import { ChevronRight, MessageSquarePlus } from 'lucide-react';
import { observer } from 'mobx-react-lite';
import { useEffect } from 'react';
import { directChats } from '@renderer/features/chats/start-direct-chat';
import { agentChatsFlag } from '@renderer/features/chats/stores/agent-chats-flag';
import { chatsStore } from '@renderer/features/chats/stores/chats';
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
  const memberships = switchRoomsStore.roomsFor(workspaceId, agent.id);
  const error = switchRoomsStore.errorFor(workspaceId, agent.id);
  if (!inScope)
    return (
      <DialogHeader>
        <DialogTitle>Workspace changed</DialogTitle>
      </DialogHeader>
    );
  const enabled = agentChatsFlag(serverId) === true;
  const current =
    enabled && chatsStore.serverId === serverId && chatsStore.userId === agent.ownerId;
  const { direct, rooms } = agentConversations(
    current ? chatsStore.chatsOfAgent(agent.id) : [],
    memberships ?? [],
    current ? chatsStore.removed : new Set<string>(),
    (id) =>
      roomActivityAt(
        current ? chatsStore.chat(id) : undefined,
        switchRoomsStore.roomSummaryById(id)
      )
  );
  const open = (roomId: string) => {
    onClose();
    navigate('chat', { serverId, agentId: agent.id, roomId });
  };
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
        {enabled && (
          <>
            <Button className="w-full" onClick={() => open(directChats.start(serverId, agent.id))}>
              <MessageSquarePlus className="size-4" />
              {directChats.waiting(serverId, agent.id) ? 'Continue draft' : 'New chat'}
            </Button>
            {direct.length > 0 && (
              <div className="max-h-52 space-y-2 overflow-y-auto">
                {direct.map((chat) => (
                  <Button
                    key={chat.roomId}
                    variant="outline"
                    className="w-full justify-between"
                    onClick={() => open(chat.roomId)}
                  >
                    <span className="truncate">{chat.name}</span>
                    {chat.unreadCount > 0 ? (
                      <span className="text-xs">{chat.unreadCount} unread</span>
                    ) : (
                      <ChevronRight className="size-4 shrink-0" />
                    )}
                  </Button>
                ))}
              </div>
            )}
            {chatsStore.serverId === serverId && chatsStore.listError && (
              <p role="alert" className="text-sm text-destructive">
                Could not load chats.
              </p>
            )}
          </>
        )}
        <h3 className="pt-2 text-xs font-medium text-foreground-muted">Rooms</h3>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : !memberships ? (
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
