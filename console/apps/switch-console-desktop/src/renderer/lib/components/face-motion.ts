// Three successive damped stages. A new goal changes the first stage's rate
// of travel. The visible stage retains its position, velocity and acceleration.
class Drift {
  private lead = 0;
  private follow = 0;
  position = 0;
  goal = 0;

  constructor(private readonly rate: number) {}

  advance(seconds: number) {
    const t = seconds * this.rate;
    const decay = Math.exp(-t);
    const a = this.lead - this.goal;
    const b = this.follow - this.goal;
    const c = this.position - this.goal;
    this.position = this.goal + decay * (c + t * (b + (t * a) / 2));
    this.follow = this.goal + decay * (b + t * a);
    this.lead = this.goal + decay * a;
    if (Math.max(Math.abs(a), Math.abs(b), Math.abs(c)) < 0.00015) {
      this.position = this.follow = this.lead = this.goal;
      return false;
    }
    return true;
  }

  get velocity() {
    return this.rate * (this.follow - this.position);
  }
}

// Only the elected face owns a rig. Write SVG presentation attributes so the
// visibility observer never treats a moving eye as a layout or focus change.
export function faceMotion(host: HTMLElement, eyeRange: number, viewBoxSize: number) {
  const x = new Drift(15);
  const y = new Drift(15);
  const lean = new Drift(7.5);
  const height = new Drift(6.8);
  const axes = [x, y, lean, height];
  let eyes: SVGElement | null = null;
  let body: SVGElement | null = null;
  let frame = 0;
  let last = performance.now();

  function advance(now: number) {
    const seconds = Math.max(0, now - last) / 1000;
    last = Math.max(last, now);
    let moving = false;
    for (const axis of axes) if (axis.advance(seconds)) moving = true;
    return moving;
  }

  function paint() {
    eyes?.setAttribute('transform', `translate(${eyeRange * x.position} ${eyeRange * y.position})`);
    // The turn lifts through an arc. Its height fades with the actual speed
    // on either side of a reversal, even if the target changes halfway.
    const lift = 1.65 * (1 - Math.exp(-0.22 * lean.velocity ** 2));
    const sway = viewBoxSize * 0.022 * lean.position;
    const dip = viewBoxSize * 0.01 * (height.position - lift);
    body?.setAttribute('transform', `translate(${sway} ${dip}) rotate(${13 * lean.position})`);
  }

  function tick() {
    frame = 0;
    const moving = advance(performance.now());
    paint();
    if (moving) frame = requestAnimationFrame(tick);
  }

  function bind() {
    eyes = host.querySelector('.dbga-look');
    body = host.querySelector('.dbga-hop');
    if (eyes && body && !frame) tick();
  }
  const drawing = new MutationObserver(bind);
  drawing.observe(host, { subtree: true, childList: true });
  bind();

  return {
    aim(gazeX: number, gazeY: number, turn: number) {
      advance(performance.now()); // Finish elapsed travel toward the previous goal.
      x.goal = gazeX;
      y.goal = gazeY;
      lean.goal = turn;
      height.goal = 3.4 * gazeY - 1.8 * Math.abs(gazeX);
      if (eyes && body && !frame) frame = requestAnimationFrame(tick);
    },
    stop() {
      drawing.disconnect();
      cancelAnimationFrame(frame);
    },
  };
}
