// Native dragover can arrive in bursts. Accumulate displacement until a frame,
// then let the drive decay between samples. The pendulum keeps its velocity
// through a turn and swings freely once the grip stops moving.
export function carrySwing(ghost: HTMLElement, startX: number) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let lastX = startX,
    distance = 0,
    speed = 0,
    angle = 0,
    velocity = 0;
  let lastFrame = performance.now(),
    lastSample = lastFrame,
    sampleSpan = 0,
    frame = 0;
  function tick(now: number) {
    frame = 0;
    const dt = Math.min(0.08, Math.max(0.001, (now - lastFrame) / 1000));
    lastFrame = now;
    if (distance) {
      speed = Math.max(-1600, Math.min(1600, distance / Math.max(dt, sampleSpan / 1000)));
    } else speed *= Math.exp(-dt * 13);
    distance = sampleSpan = 0;
    const goal = 18 * Math.tanh(speed / 530);
    // Exact damped spring step around this frame's driven equilibrium.
    const displacement = angle - goal;
    const decay = Math.exp(-6.5 * dt);
    const cos = Math.cos(12 * dt),
      sin = Math.sin(12 * dt);
    angle = goal + decay * (displacement * cos + ((velocity + 6.5 * displacement) / 12) * sin);
    velocity =
      decay * (velocity * cos - ((6.5 * velocity + (144 + 6.5 ** 2) * displacement) / 12) * sin);
    if (!reduced.matches && Math.abs(angle) + Math.abs(velocity) + Math.abs(speed) > 0.08) {
      ghost.style.setProperty('--carry-angle', angle.toFixed(3) + 'deg');
      frame = requestAnimationFrame(tick);
    } else {
      ghost.style.removeProperty('--carry-angle');
      angle = velocity = speed = 0;
    }
  }
  return {
    move(x: number) {
      const now = performance.now();
      if (x === lastX) return;
      distance += x - lastX;
      sampleSpan += Math.min(120, now - lastSample);
      lastSample = now;
      lastX = x;
      if (!frame && !reduced.matches) {
        lastFrame = now;
        frame = requestAnimationFrame(tick);
      }
    },
    stop() {
      cancelAnimationFrame(frame);
    },
  };
}
