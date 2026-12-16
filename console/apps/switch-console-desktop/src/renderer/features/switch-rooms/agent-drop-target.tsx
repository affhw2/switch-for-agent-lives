import { useQuery, useQueryClient } from '@tanstack/react-query';
import { observer } from 'mobx-react-lite';
import { useLayoutEffect, useRef } from 'react';
import { opensAsConsoleChat } from '@renderer/features/chats/console-chat-redirect';
import { chatsStore } from '@renderer/features/chats/stores/chats';
import { switchRoomsStore } from '@renderer/features/switch-servers/switch-rooms-store';
import { workspacesStore } from '@renderer/features/workspaces/workspaces-store';
import { useFeatureFlags } from '@renderer/lib/hooks/useFeatureFlags';
import { rpc } from '@renderer/lib/ipc';
import { roomAgentCandidatesQueryKey } from '@renderer/lib/stores/use-room-agent-candidates';
import { dropHandlers, useCarry, type CarriedAgent } from './agent-drag';
import { roomDetailKey, useRoomDetail } from './room-participants';

export function AgentDropTarget({ roomId }: { roomId: string }) {
  const carry = useCarry();
  return carry ? <Target roomId={roomId} agent={carry.agent} /> : null;
}

const Target = observer(function Target({
  roomId,
  agent,
}: {
  roomId: string;
  agent: CarriedAgent;
}) {
  const client = useQueryClient();
  const chat = chatsStore.chat(roomId);
  const consoleChat = opensAsConsoleChat(roomId);
  const workspaceId =
    switchRoomsStore.roomWorkspaceId(roomId) ?? (chat ? workspacesStore.activeId : null);
  const serverId = switchRoomsStore.roomServerId(roomId) ?? (chat ? chatsStore.serverId : null);
  const same = serverId === agent.serverId;
  const flags = useFeatureFlags(serverId);
  const detail = useRoomDetail(workspaceId, roomId, same && !consoleChat);
  const room = detail.data;
  const duplicate =
    agent.roomId === roomId ||
    (consoleChat ? chat?.agents.some((a) => a.id === agent.id) : room?.agentIds.includes(agent.id));
  const allowed =
    same &&
    (consoleChat
      ? chat?.canManage && flags.group_chats
      : room && workspaceId && switchRoomsStore.roomPermissions(workspaceId, room).canInviteAgents);
  const candidates = useQuery({
    queryKey: consoleChat
      ? [
          'chat-agent-candidates',
          serverId,
          workspaceId,
          roomId,
          chat?.agents.map((a) => a.id).join(','),
        ]
      : roomAgentCandidatesQueryKey(workspaceId, roomId),
    queryFn: () =>
      consoleChat
        ? rpc.chats.agentCandidates({ serverId: agent.serverId, roomId })
        : rpc.workspaces.roomAgentCandidates({ workspaceId: workspaceId!, roomId }),
    enabled: !!allowed && !duplicate,
  });
  const valid =
    allowed && !duplicate && (candidates.data === null || candidates.data?.includes(agent.id));
  const name = chat?.name ?? room?.name ?? switchRoomsStore.roomNameById(roomId) ?? 'room';
  async function add() {
    if (consoleChat) {
      const updated = await rpc.chats.addAgent({
        serverId: agent.serverId,
        roomId,
        agentId: agent.id,
      });
      chatsStore.add(agent.serverId, updated);
      await switchRoomsStore.refreshRoomState();
    } else {
      await rpc.workspaces.addRoomAgents({
        workspaceId: workspaceId!,
        roomId,
        agentIds: [agent.id],
        direction: 'agents_to_room',
      });
      await Promise.all([
        client.invalidateQueries({ queryKey: roomDetailKey(workspaceId!, roomId) }),
        switchRoomsStore.refreshRoomState(),
      ]);
    }
  }
  const text =
    duplicate && same
      ? 'Already in ' + name
      : valid
        ? 'Add to ' + name
        : same && (detail.isFetching || candidates.isFetching)
          ? 'Checking ' + name + '…'
          : 'Unavailable · ' + name;
  const mark = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = mark.current;
    const parent = el?.parentElement;
    if (!parent || !el) return;
    const handlers = dropHandlers(valid ? add : null, 'Added ' + agent.name + ' to ' + name);
    function over(event: DragEvent) {
      el!.toggleAttribute('data-over', !!valid);
      handlers.onDragOver(event);
    }
    function leave(event: DragEvent) {
      if (!(event.relatedTarget instanceof Node && parent!.contains(event.relatedTarget)))
        el!.removeAttribute('data-over');
    }
    parent.addEventListener('dragover', over);
    parent.addEventListener('dragleave', leave);
    parent.addEventListener('drop', handlers.onDrop);
    return () => {
      parent.removeEventListener('dragover', over);
      parent.removeEventListener('dragleave', leave);
      parent.removeEventListener('drop', handlers.onDrop);
    };
  });
  return (
    <div
      ref={mark}
      className="agent-room-drop"
      data-eligible={valid || undefined}
      aria-label={text}
    >
      <span>{text}</span>
    </div>
  );
});
