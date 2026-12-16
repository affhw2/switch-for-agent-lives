import { useLayoutEffect, useRef, useState } from 'react';

export type AvatarArea = 'rail' | 'sidebar' | 'room' | 'profile';
const priority = { rail: 1, sidebar: 2, room: 3, profile: 4 };
interface Candidate {
  identity: string;
  area: AvatarArea;
  visible: boolean;
  setActive: (value: boolean) => void;
}
const copies = new Map<HTMLElement, Candidate>();
let observer: IntersectionObserver | undefined;
let changes: MutationObserver | undefined;
let reduced: MediaQueryList | undefined;
let frame = 0;
let carried: string | undefined;
export function setCarriedAvatar(identity: string | undefined) {
  carried = identity;
  elect();
}

function elect() {
  frame = 0;
  const winners = new Map<string, { score: number; x: number; node: HTMLElement }>();
  if (!document.hidden && !reduced?.matches) {
    for (const [node, copy] of copies) {
      if (
        copy.identity === carried ||
        !copy.visible ||
        !node.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) ||
        node.closest('[hidden],[inert],[aria-hidden="true"]')
      )
        continue;
      const rect = node.getBoundingClientRect();
      const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
      if (!hit || !(node.contains(hit) || hit.contains(node))) continue;
      const prev = winners.get(copy.identity);
      const score = priority[copy.area];
      if (!prev || score > prev.score || (score === prev.score && rect.x > prev.x)) {
        winners.set(copy.identity, { score, x: rect.x, node });
      }
    }
  }
  for (const [node, copy] of copies) copy.setActive(winners.get(copy.identity)?.node === node);
}

function schedule() {
  if (!frame) frame = requestAnimationFrame(elect);
}

export function useAvatarFocus(identity: string | undefined, area: AvatarArea) {
  const ref = useRef<HTMLSpanElement>(null);
  const [activeKey, setActiveKey] = useState<string>();
  useLayoutEffect(() => {
    const node = ref.current;
    if (
      !identity ||
      !node ||
      typeof IntersectionObserver === 'undefined' ||
      typeof matchMedia === 'undefined'
    )
      return;
    if (!observer) {
      observer = new IntersectionObserver((entries) => {
        for (const e of entries) {
          const copy = copies.get(e.target as HTMLElement);
          if (copy) copy.visible = e.isIntersecting;
        }
        schedule();
      });
      changes = new MutationObserver((records) => {
        if (
          records.some(
            (r) => !(r.target instanceof HTMLElement && r.target.hasAttribute('data-carry-overlay'))
          )
        )
          schedule();
      });
      changes.observe(document.body, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['hidden', 'inert', 'aria-hidden', 'class', 'open', 'style'],
      });
      reduced = matchMedia('(prefers-reduced-motion: reduce)');
      reduced.addEventListener('change', schedule);
      document.addEventListener('visibilitychange', elect);
      document.addEventListener('scroll', schedule, true);
      window.addEventListener('resize', schedule);
    }
    copies.set(node, {
      identity,
      area,
      visible: false,
      setActive: (on) => setActiveKey(on ? identity : undefined),
    });
    observer.observe(node);
    return () => {
      copies.delete(node);
      observer?.unobserve(node);
      if (copies.size) schedule();
      else {
        observer?.disconnect();
        observer = undefined;
        changes?.disconnect();
        reduced?.removeEventListener('change', schedule);
        document.removeEventListener('visibilitychange', elect);
        document.removeEventListener('scroll', schedule, true);
        window.removeEventListener('resize', schedule);
        cancelAnimationFrame(frame);
        frame = 0;
      }
    };
  }, [identity, area]);
  return { ref, active: !!identity && activeKey === identity };
}
