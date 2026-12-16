import '@renderer/index.css';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { AgentAvatar } from '@renderer/lib/components/agent-avatar';
import { crewPortrait } from '@renderer/lib/components/crew-portraits';

const base =
  'https://raw.githubusercontent.com/affhw2/switch-for-agent-lives/e225c5394fe5d1ce4bebba569c4fe3b875e834de/assets/portraits/';
const keys = [
  'b2b78717fa2f8ec180ff',
  '0e2c2e9c0619292f2858',
  '095d45bb839cd3f6b2a6',
  '853d49ad318674111dbe',
  '5fd0abf2e7d16e7516ac',
  '00b382f6469377fd8a25',
  'de8f64c0f3eaa008fee0',
  'abe12195993838969cd4',
  '419a02dc41938a4a3d34',
  'd91a32c13a690d8d8e37',
];
it('pairs each static picture with its own shaded, moving face and leaves transcript copies still', async () => {
  const container = document.createElement('div');
  Object.assign(container.style, {
    display: 'flex',
    flexWrap: 'wrap',
    width: '360px',
    position: 'fixed',
    top: '0',
    left: '0',
  });
  document.body.appendChild(container);
  const root = createRoot(container);
  const client = new QueryClient();
  try {
    expect(crewPortrait(base + '00000000000000000000.png')).toBeUndefined();
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          {keys.map((key) => (
            <div key={key}>
              <AgentAvatar
                agentId={key}
                name="Sample"
                size={64}
                serverId={null}
                iconUrl={base + key + '.png'}
              />
              <AgentAvatar
                agentId={key}
                name="Sample"
                size={24}
                serverId={null}
                iconUrl={base + key + '.png'}
                still
              />
            </div>
          ))}
        </QueryClientProvider>
      )
    );
    await vi.waitFor(
      () => expect(container.querySelectorAll('.living-face svg')).toHaveLength(keys.length),
      { timeout: 4000 }
    );
    const ids = new Set<string>();
    for (const box of container.children) {
      const svg = box.querySelector('svg')!;
      const light = svg.querySelector('radialGradient')!;
      ids.add(light.id);
      expect(svg.querySelector('.dbga-hop [fill]')?.getAttribute('fill')).toBe(
        'url(#' + light.id + ')'
      );
      expect(svg.querySelectorAll('.dbga-eye')).toHaveLength(2);
      expect(svg.querySelectorAll('.eye-aperture')).toHaveLength(2);
      expect(box.lastElementChild?.querySelector('svg')).toBeNull();
      const image = box.querySelector('img')!;
      await image.decode();
      expect(image.naturalWidth).toBe(256);
    }
    expect(ids.size).toBe(keys.length);
    const eye = container.querySelector('.dbga-look')!;
    const prior = eye.getAttribute('transform');
    // The initial mouse interest delay is 2.3 to 6.5 seconds.
    const now = performance.now.bind(performance);
    vi.spyOn(performance, 'now').mockImplementation(() => now() + 6700);
    window.dispatchEvent(
      new PointerEvent('pointermove', { pointerType: 'mouse', clientX: 310, clientY: 40 })
    );
    await vi.waitFor(() => expect(eye.getAttribute('transform')).not.toBe(prior));
  } finally {
    vi.restoreAllMocks();
    await act(async () => root.unmount());
    client.clear();
    container.remove();
  }
});
