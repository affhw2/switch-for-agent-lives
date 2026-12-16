import { afterEach, expect, it, vi } from 'vitest';
import { scheduleGestures } from './rare-gestures';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('carries the visible wait across owners and spaces both gestures across a crowd', () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
  let seed = 19871;
  vi.spyOn(Math, 'random').mockImplementation(() => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  });
  const events: { id: string; kind: string; at: number }[] = [];
  function mount(id: string) {
    return scheduleGestures(id, (kind) => events.push({ id, kind, at: performance.now() }));
  }
  let stop = mount('primary');
  // No single mount lasts long enough to reach the first gesture on its own.
  for (let i = 0; i < 12; i++) {
    vi.advanceTimersByTime(10_000);
    stop();
    stop = mount('primary');
  }
  expect(events[0].at).toBeGreaterThanOrEqual(45_000);
  expect(events[0].at).toBeLessThanOrEqual(90_000);
  expect(new Set(events.map((e) => e.kind)).size).toBe(2);
  const cleanups = [stop, ...['two', 'three', 'four'].map(mount)];
  vi.advanceTimersByTime(600_000);
  const last = new Map<string, number>();
  for (const [i, event] of events.entries()) {
    if (i) expect(event.at - events[i - 1].at).toBeGreaterThanOrEqual(8000);
    const key = event.id + event.kind;
    expect(event.at - (last.get(key) ?? 0)).toBeGreaterThanOrEqual(45_000);
    last.set(key, event.at);
  }
  expect(last.size).toBe(8);
  cleanups.forEach((cancel) => cancel());
  const count = events.length;
  vi.advanceTimersByTime(120_000);
  expect(events).toHaveLength(count);
  expect(vi.getTimerCount()).toBe(0);
});

it('waits for an active mouse session to release before refocusing', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
  vi.spyOn(Math, 'random').mockReturnValueOnce(0.9).mockReturnValue(0);
  vi.resetModules();
  const { scheduleGestures } = await import('./rare-gestures');
  const play = vi.fn();
  const stop = scheduleGestures('watcher', play, () => Math.max(0, 48_000 - performance.now()));
  vi.advanceTimersByTime(47_999);
  expect(play).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(play).toHaveBeenCalledExactlyOnceWith('refocus');
  stop();
});
