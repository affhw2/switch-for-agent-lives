import { act, type ComponentProps } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { ConnectedAgentModal } from '@renderer/features/managed-agents/ConnectedAgentModal';

const state = vi.hoisted(() => ({
  navigate: vi.fn(),
  start: vi.fn(() => 'draft'),
  enabled: true,
  owner: 'owner',
  wait: false,
  server: 'server',
}));
vi.mock('@renderer/lib/layout/navigation-provider', () => ({
  useNavigate: () => ({ navigate: state.navigate }),
}));
vi.mock('@renderer/lib/components/agent-avatar', () => ({ AgentAvatar: () => null }));
vi.mock('@switch-console/chat-ui/primitives/dialog', () => ({
  DialogTitle: 'h2',
  DialogHeader: 'header',
  DialogContentArea: 'section',
}));
vi.mock('@renderer/features/chats/start-direct-chat', () => ({
  directChats: { start: state.start, waiting: () => (state.wait ? 'draft' : undefined) },
}));
vi.mock('@renderer/features/chats/stores/agent-chats-flag', () => ({
  agentChatsFlag: () => state.enabled,
}));
vi.mock('@renderer/features/workspaces/workspaces-store', () => ({
  workspacesStore: { activeId: 'work' },
}));
vi.mock('@renderer/features/switch-servers/switch-servers-store', () => ({
  switchServersStore: { statusFor: () => ({ user: { id: state.owner } }) },
}));
vi.mock('@renderer/features/switch-servers/switch-rooms-store', () => ({
  switchRoomsStore: {
    watchMembership: vi.fn(),
    errorFor: vi.fn(),
    roomSummaryById: vi.fn(),
    roomsFor: () => [{ roomId: 'shared', roomName: 'Shared', archived: false }],
  },
}));
vi.mock('@renderer/features/chats/stores/chats', () => ({
  chatsStore: {
    get serverId() {
      return state.server;
    },
    userId: 'owner',
    removed: new Set(),
    chat: vi.fn(),
    chatsOfAgent: (id: string) =>
      id === 'agent'
        ? [
            {
              roomId: 'prior',
              name: 'Earlier chat',
              channelType: 'direct',
              bridgeType: null,
              agents: [{ id }],
            },
          ]
        : [],
  },
}));

it('opens the native chat route for drafts and previous conversations and keeps room navigation separate', async () => {
  const el = document.createElement('div');
  const root = createRoot(el);
  const render = () =>
    act(async () =>
      root.render(
        <ConnectedAgentModal
          agent={
            { id: 'agent', name: 'external', ownerId: 'owner' } as ComponentProps<
              typeof ConnectedAgentModal
            >['agent']
          }
          label="External"
          workspaceId="work"
          serverId="server"
          onSuccess={vi.fn()}
          onClose={vi.fn()}
        />
      )
    );
  const click = (name: string) =>
    act(async () => {
      const button = Array.from(el.querySelectorAll('button')).find((b) => b.textContent === name);
      expect(button).toBeDefined();
      button!.click();
    });
  try {
    await render();
    await click('New chat');
    expect(state.start).toHaveBeenCalledWith('server', 'agent');
    expect(state.navigate).toHaveBeenLastCalledWith('chat', {
      serverId: 'server',
      agentId: 'agent',
      roomId: 'draft',
    });
    await click('Earlier chat');
    expect(state.navigate).toHaveBeenLastCalledWith('chat', {
      serverId: 'server',
      agentId: 'agent',
      roomId: 'prior',
    });
    await click('Shared');
    expect(state.navigate).toHaveBeenLastCalledWith('room', { roomId: 'shared' });
    state.wait = true;
    state.server = 'other';
    await render();
    expect(el.textContent).toContain('Continue draft');
    expect(el.textContent).not.toContain('Earlier chat');
    state.enabled = false;
    await render();
    expect(el.textContent).not.toContain('Continue draft');
    state.owner = 'other';
    await render();
    expect(el.querySelector('button')).toBeNull();
  } finally {
    await act(async () => root.unmount());
  }
});
