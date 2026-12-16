type Gesture = 'giggle' | 'refocus';
type Waits = Record<Gesture, number>;
const resting = new Map<string, { waits: Waits; expiry: ReturnType<typeof setTimeout> }>();
const interval = () => 45_000 + Math.random() * 45_000;
let lastGesture = -Infinity;

// Each bot accumulates visible time, including across focus handoffs. Spread
// coincident starts across the window without coupling anyone's idle motion.
export function scheduleGestures(
  identity: string,
  play: (gesture: Gesture) => void,
  refocusDelay = () => 0
) {
  const rest = resting.get(identity);
  if (rest) {
    clearTimeout(rest.expiry);
    resting.delete(identity);
  }
  const now = performance.now();
  const due = {
    giggle: now + (rest?.waits.giggle ?? interval()),
    refocus: now + (rest?.waits.refocus ?? interval()),
  };
  function schedule(): ReturnType<typeof setTimeout> {
    const next = due.giggle < due.refocus ? 'giggle' : 'refocus';
    return setTimeout(
      () => {
        const time = performance.now();
        const delay = next === 'refocus' ? refocusDelay() : 0;
        if (delay > 0) {
          due[next] = time + delay;
        } else if (time - lastGesture < 8_000) {
          due[next] = lastGesture + 8_000 + Math.random() * 4_000;
        } else {
          lastGesture = time;
          play(next);
          due[next] = time + interval();
        }
        timer = schedule();
      },
      Math.max(0, due[next] - performance.now())
    );
  }
  let timer = schedule();
  return () => {
    clearTimeout(timer);
    const time = performance.now();
    resting.set(identity, {
      waits: { giggle: Math.max(0, due.giggle - time), refocus: Math.max(0, due.refocus - time) },
      expiry: setTimeout(() => resting.delete(identity), 90_000),
    });
  };
}
