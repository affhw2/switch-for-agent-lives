import { BuddyFace } from '@switch-console/chat-ui/components/buddy-face';
import { useQuery } from '@tanstack/react-query';
import { type CSSProperties, useEffect, useId, useLayoutEffect, useRef } from 'react';
import { installEyeLids } from './eye-lids';
import { faceMotion } from './face-motion';
import { scheduleGestures } from './rare-gestures';
import './avatar-motion.css';

const MOUSE_INTEREST_MS = 4500;
const ns = 'http://www.w3.org/2000/svg';
const shapes = new Set([
  'svg',
  'g',
  'defs',
  'use',
  'path',
  'rect',
  'circle',
  'ellipse',
  'polygon',
  'line',
  'polyline',
  'clipPath',
]);
const geometry = new Set([
  'viewBox',
  'shape-rendering',
  'd',
  'transform',
  'x',
  'y',
  'x1',
  'x2',
  'y1',
  'y2',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'width',
  'height',
  'points',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'fill-rule',
  'clip-rule',
  'opacity',
  'fill-opacity',
  'stroke-opacity',
]);

// Rebuild only drawing primitives. IDs and references stay local to this portrait,
// including when the same seed appears on two different agents.
function drawing(
  source: Element,
  prefix: string,
  budget: { remaining: number },
  depth = 0
): SVGElement | null {
  if (depth > 24 || --budget.remaining < 0)
    throw new Error('Avatar drawing exceeds its geometry budget');
  if (!shapes.has(source.localName)) return null;
  const instance = source.localName === 'use';
  const node = document.createElementNS(ns, instance ? 'g' : source.localName);
  for (const { name, value } of Array.from(source.attributes)) {
    if (geometry.has(name)) node.setAttribute(name, value);
    else if ((name === 'fill' || name === 'stroke') && /^(none|#[0-9a-f]{3,8})$/i.test(value))
      node.setAttribute(name, value);
    else if (name === 'id' && source.localName === 'clipPath') node.id = prefix + value;
    else if (name === 'clip-path' && /^url\(#[\w-]+\)$/.test(value))
      node.setAttribute(name, value.replace('#', '#' + prefix));
    else if (name === 'class' && ['dbga-hop', 'dbga-eye', 'dbga-look'].includes(value))
      node.setAttribute(name, value);
  }
  // A <use> instance paints a shadow tree. Expand the same local geometry
  // so Chromium applies gaze and eyelid transforms to the eyes it paints.
  if (instance) {
    const href = source.getAttribute('href');
    const target = href?.startsWith('#') && source.ownerDocument.getElementById(href.slice(1));
    if (target) {
      const shape = drawing(target, prefix, budget, depth + 1);
      if (shape) node.append(shape);
    }
  }
  for (const child of source.children) {
    if (source.localName === 'defs' && child.localName !== 'clipPath') continue;
    const shape = drawing(child, prefix, budget, depth + 1);
    if (shape) node.append(shape);
  }
  return node;
}

export function gazeDrawingUrl(src: string) {
  try {
    const url = new URL(src);
    if (
      url.origin !== 'https://api.dicebear.com' ||
      url.pathname !== '/10.x/gaze/png' ||
      [...url.searchParams.keys()].some((k) => !['seed', 'size', 'scale'].includes(k))
    )
      return null;
    url.pathname = '/10.x/gaze/svg';
    return url.href;
  } catch {
    return null;
  }
}

function GazeDrawing({ url }: { url: string }) {
  const slot = useRef<HTMLSpanElement>(null);
  const prefix = useId().replace(/[^a-z0-9_-]/gi, '') + '-';
  const result = useQuery({
    queryKey: ['agent-gaze-drawing', url],
    queryFn: async ({ signal }) => {
      const response = await fetch(url, {
        signal,
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        redirect: 'error',
      });
      if (!response.ok) throw new Error('Avatar drawing unavailable');
      return response.text();
    },
    staleTime: Infinity,
    retry: false,
  });
  useLayoutEffect(() => {
    if (!slot.current || !result.data) return;
    const source = new DOMParser().parseFromString(result.data, 'image/svg+xml').documentElement;
    if (
      source.localName !== 'svg' ||
      !source.querySelector('.dbga-eye') ||
      !source.querySelector('.dbga-hop')
    )
      return;
    let svg;
    try {
      svg = drawing(source, prefix, { remaining: 256 });
    } catch {
      return; // Keep the raster portrait if the vector is malformed.
    }
    if (svg) {
      svg.setAttribute('width', '100%');
      svg.setAttribute('height', '100%');
      const current = slot.current;
      current.replaceChildren(svg);
      const clearLids = installEyeLids(svg, prefix);
      return () => {
        clearLids();
        current.replaceChildren();
      };
    }
  }, [result.data, prefix]);
  return <span ref={slot} className="block size-full" />;
}

function visibleCenter(element: Element) {
  if (
    element.closest('[hidden], [inert], [aria-hidden="true"], [data-membership="leave"]') ||
    !element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
  )
    return null;
  const rect = element.getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  const hit = document.elementFromPoint(x, y);
  return hit && element.contains(hit) ? { x, y } : null;
}

function directionTo(node: HTMLElement, x: number, y: number) {
  const rect = node.getBoundingClientRect();
  const dx = x - (rect.left + rect.width / 2);
  const dy = y - (rect.top + rect.height / 2);
  const length = Math.max(1, Math.hypot(dx, dy));
  return { x: dx / length, y: dy / length };
}

export function avatarMotionSeed(identity: string) {
  let hash = 0;
  for (const c of identity) hash = (Math.imul(hash, 31) + c.charCodeAt(0)) >>> 0;
  return hash;
}

export function LivingFace({
  identity,
  seed,
  url,
  size,
}: {
  identity: string;
  seed: number;
  url: string | null;
  size: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const lidId = useId();
  useLayoutEffect(() => {
    const svg = ref.current?.querySelector('svg');
    if (url === null && svg) return installEyeLids(svg, lidId);
  }, [url, lidId]);
  const cycleMs = 5600 + (seed % 1703);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const range = url ? 7 : 18; // Same fraction of the Gaze and Buddy view boxes.
    const motion = faceMotion(node, range, url ? 100 : 256);
    // Idle, room and mouse targets share the same moving face.
    // Releasing a glance uses the current idle target, even if it changed mid-hold.
    const idlePoses = [
      { x: -0.88, y: 0.24, lean: -0.83 },
      { x: -0.28, y: 0.62, lean: -0.55 },
      { x: 0, y: 0, lean: 0 },
      { x: 0.94, y: -0.18, lean: 0.78 },
      { x: -0.36, y: 0.26, lean: 1 },
      { x: 0, y: 0, lean: 0 },
    ];
    const facing = seed % 2 ? -1 : 1;
    let step = seed % idlePoses.length;
    let idle = { x: 0, y: 0, lean: 0 };
    let attention: { x: number; y: number } | null = null;
    function pose() {
      if (!node) return;
      const { x, y } = attention ?? idle;
      motion.aim(x, y, attention?.x ?? idle.lean);
    }
    let idleTimer: ReturnType<typeof setTimeout>;
    function nextIdle() {
      const next = idlePoses[step];
      idle = { x: next.x * facing, y: next.y, lean: next.lean * facing };
      step = (step + 1) % idlePoses.length;
      if (!attention) pose();
      idleTimer = setTimeout(nextIdle, (next.lean > 0.7 ? 750 : 1250) + Math.random() * 450);
    }
    idleTimer = setTimeout(nextIdle, 180 + (seed % 640));
    const roster = node.closest('[data-room-roster]');
    let glanceTimer: ReturnType<typeof setTimeout>;
    let releaseTimer: ReturnType<typeof setTimeout>;
    let preferParticipant = true;
    function pickTarget() {
      if (!roster || !node) return null;
      const targets = (selector: string) =>
        Array.from(roster.querySelectorAll(selector))
          .filter((el) => !el.contains(node))
          .map(visibleCenter)
          .filter((point) => point !== null);
      const participants = targets('[data-room-participant]');
      const landmarks = targets('[data-roster-landmark]');
      const choices =
        participants.length && (preferParticipant || !landmarks.length) ? participants : landmarks;
      return choices[Math.floor(Math.random() * choices.length)];
    }
    function glance() {
      if (!node || !roster) return;
      if (!node.hasAttribute('data-tracking') && !node.hasAttribute('data-refocusing')) {
        const target = pickTarget();
        if (target) {
          attention = directionTo(node, target.x, target.y);
          pose();
          node.dataset.roomGlance = '';
          releaseTimer = setTimeout(() => {
            delete node.dataset.roomGlance;
            attention = null;
            pose();
          }, 1250);
          preferParticipant = !preferParticipant;
        }
      }
      glanceTimer = setTimeout(glance, 3400 + Math.random() * 2700);
    }
    if (roster) glanceTimer = setTimeout(glance, 850 + (seed % 1801));
    let next = performance.now() + 2300 + (seed % 4200);
    let until = 0;
    let timer: ReturnType<typeof setTimeout>;
    function look(event: PointerEvent) {
      const now = performance.now();
      if (
        !node ||
        node.hasAttribute('data-refocusing') ||
        event.pointerType !== 'mouse' ||
        (now < next && now >= until)
      )
        return;
      if (now >= next) {
        until = now + MOUSE_INTEREST_MS;
        next = until + 6800 + Math.random() * 6400;
        delete node.dataset.roomGlance;
        clearTimeout(releaseTimer);
        node.dataset.tracking = '';
        timer = setTimeout(() => {
          delete node.dataset.tracking;
          attention = null;
          pose();
        }, MOUSE_INTEREST_MS);
      }
      attention = directionTo(node, event.clientX, event.clientY);
      pose();
    }
    let gestureTimer: ReturnType<typeof setTimeout>;
    const cancelGestures = scheduleGestures(
      identity,
      (gesture) => {
        if (gesture === 'giggle') {
          node.dataset.giggling = '';
          gestureTimer = setTimeout(() => delete node.dataset.giggling, cycleMs * 0.15);
          return;
        }
        const previous = attention ?? idle;
        clearTimeout(releaseTimer);
        clearTimeout(timer);
        delete node.dataset.tracking;
        delete node.dataset.roomGlance;
        node.dataset.refocusing = '';
        attention = { x: previous.x >= 0 ? -0.85 : 0.85, y: -0.42 };
        pose();
        gestureTimer = setTimeout(() => {
          const target = pickTarget();
          attention = target ? directionTo(node, target.x, target.y) : previous;
          pose();
          gestureTimer = setTimeout(() => {
            delete node.dataset.refocusing;
            attention = null;
            pose();
          }, 1150);
        }, 720);
      },
      () => Math.max(0, until - performance.now())
    );
    window.addEventListener('pointermove', look, { passive: true });
    return () => {
      cancelGestures();
      clearTimeout(gestureTimer);
      delete node.dataset.refocusing;
      delete node.dataset.giggling;
      motion.stop();
      window.removeEventListener('pointermove', look);
      clearTimeout(timer);
      clearTimeout(idleTimer);
      clearTimeout(glanceTimer);
      clearTimeout(releaseTimer);
      delete node.dataset.roomGlance;
      delete node.dataset.tracking;
    };
  }, [identity, seed, cycleMs, url]);
  return (
    <span
      ref={ref}
      aria-hidden="true"
      className="living-face pointer-events-none absolute inset-0 overflow-hidden rounded-full"
      style={
        {
          '--cycle': cycleMs + 'ms',
          '--giggle-offset': -0.57 * cycleMs + 'ms',
          '--phase': -(seed % 4651) / 1000 + 's',
        } as CSSProperties
      }
    >
      {url ? (
        <GazeDrawing url={url} />
      ) : (
        <BuddyFace size={size} expression={{ blink: false, smile: false }} />
      )}
    </span>
  );
}
