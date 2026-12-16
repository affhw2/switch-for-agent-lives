import { afterEach, expect, it, vi } from 'vitest';
import { carrySwing } from './carry-swing';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('keeps angular momentum through a reversal and settles after the grip stops', () => {
  let now = 0;
  let angle = 0;
  let next: FrameRequestCallback | undefined;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => {
    next = fn;
    return 1;
  });
  vi.stubGlobal('cancelAnimationFrame', () => {
    next = undefined;
  });
  const style = {
    setProperty: (_: string, value: string) => {
      angle = parseFloat(value);
    },
    removeProperty: () => {
      angle = 0;
    },
  };
  const swing = carrySwing({ style } as unknown as HTMLElement, 0);
  function step() {
    now += 16;
    const tick = next;
    next = undefined;
    tick?.(now);
  }
  for (let i = 1; i <= 25; i++) {
    swing.move(i * 10);
    step();
  }
  expect(angle).toBeGreaterThan(8);
  swing.move(240);
  step();
  expect(angle).toBeGreaterThan(8);
  for (let i = 23; i >= 0; i--) {
    swing.move(i * 10);
    step();
  }
  expect(angle).toBeLessThan(-8);
  step();
  expect(angle).toBeLessThan(-5);
  for (let i = 0; i < 150; i++) step();
  expect(angle).toBe(0);
  expect(next).toBeUndefined();
  swing.stop();
});
