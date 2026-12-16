import { useEffect, useRef, useSyncExternalStore, type DragEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { setCarriedAvatar } from '@renderer/lib/components/avatar-focus';
import { failureText } from '@renderer/lib/errors/describe-failure';
import { toast } from '@renderer/lib/hooks/use-toast';
import { carrySwing } from './carry-swing';
import './agent-drag.css';

export type CarriedAgent = { id: string; name: string; serverId: string; roomId?: string };
type Carry = {
  agent: CarriedAgent;
  source: HTMLElement;
  ghost: HTMLElement;
  cleanup: () => void;
  stopSwing: () => void;
};
let carry: Carry | null = null;
let submitting = false;
const subscribers = new Set<() => void>();
function subscribe(listener: () => void) {
  subscribers.add(listener);
  return () => {
    subscribers.delete(listener);
  };
}
export function useCarry() {
  return useSyncExternalStore(subscribe, () => carry);
}
function publish(value: Carry | null) {
  carry = value;
  for (const listener of subscribers) listener();
}
function finish(target?: { element: Element; bounds: DOMRect; x: number; y: number }) {
  if (!carry) return;
  const { source, ghost, cleanup, stopSwing, agent } = carry;
  stopSwing();
  cleanup();
  publish(null);
  const from = ghost.getBoundingClientRect();
  const to = source.isConnected ? source.getBoundingClientRect() : from;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // The destination list can change after the server confirms the write.
  const seat = target?.element
    .closest('.agent-roster-target')
    ?.querySelector<HTMLElement>('[data-agent-handle="' + CSS.escape(agent.id) + '"]');
  const seatRect = seat?.getBoundingClientRect();
  const visibleSeat =
    seatRect &&
    seatRect.width > 0 &&
    seatRect.height > 0 &&
    seat &&
    seat.contains(
      document.elementFromPoint(
        seatRect.left + seatRect.width / 2,
        seatRect.top + seatRect.height / 2
      )
    );
  const bounds = target?.bounds;
  const destination = visibleSeat ? seatRect : null;
  const centerX = destination
    ? destination.left + destination.width / 2
    : bounds && target
      ? Math.max(bounds.left, Math.min(bounds.right, target.x))
      : to.left + to.width / 2;
  const centerY = destination
    ? destination.top + destination.height / 2
    : bounds && target
      ? Math.max(bounds.top, Math.min(bounds.bottom, target.y))
      : to.top + to.height / 2;
  const dx = centerX - from.left - from.width / 2,
    dy = centerY - from.top - from.height / 2;
  const offset = (lift: number) => `translate(${dx}px,${dy + lift}px)`;
  if (destination) {
    // The carry itself supplies this arrival. Avoid replaying the normal join
    // spring when focus hands back to the newly seated portrait.
    seat?.setAttribute('data-carry-seat', '');
    const arriving = seat?.closest<HTMLElement>('[data-arriving]');
    if (arriving) arriving.dataset.carryArrival = '';
  }
  // Keep the removal label under the landing even if its source row is unmounted.
  const tray =
    !reduced && target?.element.classList.contains('agent-remove-drop')
      ? (target.element.cloneNode(true) as HTMLElement)
      : null;
  if (tray) {
    tray.setAttribute('aria-hidden', 'true');
    tray.style.pointerEvents = 'none';
    document.body.append(tray);
  }
  const art = ghost.firstElementChild;
  if (!reduced && art)
    art.animate([{ rotate: getComputedStyle(art).rotate }, { rotate: '0deg' }], {
      duration: 180,
      fill: 'forwards',
      easing: 'ease-out',
    });
  const landing =
    !reduced &&
    ghost.animate(
      target
        ? [
            { transform: 'translate(0,0)', scale: '1', offset: 0 },
            { transform: offset(-3) + ' scale(.98,1.03)', offset: 0.36 },
            { transform: offset(1) + ' scale(1.12,.85)', offset: 0.5 },
            { transform: offset(-3) + ' scale(.96,1.06)', offset: 0.7 },
            { transform: offset(0) + ' scale(1.02,.98)', offset: 0.84 },
            { transform: offset(0) + ' scale(1)', opacity: 1, offset: 0.9 },
            { transform: offset(0) + ' scale(1)', opacity: 0 },
          ]
        : [{ transform: 'translate(0,0)' }, { transform: offset(0), opacity: 0 }],
      { duration: target ? 460 : 170, easing: 'ease-in-out', fill: 'forwards' }
    );
  function release() {
    seat?.removeAttribute('data-carry-seat');
    tray?.remove();
    ghost.remove();
    if (!carry) setCarriedAvatar(undefined);
  }
  if (landing) void landing.finished.then(release, release);
  else release();
}
function begin(event: DragEvent<HTMLSpanElement>, agent: CarriedAgent) {
  if (submitting || carry) {
    event.preventDefault();
    return;
  }
  // A second pickup can happen before the previous portrait has settled.
  for (const old of document.querySelectorAll('[data-carry-overlay]')) {
    for (const animation of old.getAnimations()) animation.cancel();
    old.remove();
  }
  const source = event.currentTarget;
  const ghost = document.createElement('div');
  ghost.dataset.carryOverlay = '';
  ghost.setAttribute('aria-hidden', 'true');
  const picture = source.querySelector('img');
  const art = picture
    ? (picture.cloneNode(false) as HTMLImageElement)
    : document.createElement('span');
  if (!picture) art.textContent = source.innerText;
  art.removeAttribute('class');
  art.removeAttribute('style');
  ghost.append(art);
  const rect = source.getBoundingClientRect();
  const size = rect.width;
  const grip = Math.max(0.32, Math.min(0.68, (event.clientX - rect.left) / size));
  ghost.style.setProperty('--grip-x', grip * 100 + '%');
  ghost.style.setProperty('--pickup-x', rect.left - event.clientX + size * grip + 'px');
  ghost.style.setProperty('--pickup-y', rect.top - event.clientY + size * 0.24 + 'px');
  const swing = carrySwing(ghost, event.clientX);
  ghost.style.width = ghost.style.height = size + 'px';
  function position(x: number, y: number) {
    ghost.style.translate = `${x - size * grip}px ${y - size * 0.24}px`;
  }
  position(event.clientX, event.clientY);
  document.body.append(ghost);
  const blank = document.createElement('canvas');
  blank.width = blank.height = 1;
  event.dataTransfer.setDragImage(blank, 0, 0);
  event.dataTransfer.setData('application/x-switch-room-agent', 'agent');
  event.dataTransfer.effectAllowed = 'copyMove';
  event.stopPropagation();
  const move = (e: globalThis.DragEvent) => {
    if (!e.clientX && !e.clientY) return;
    swing.move(e.clientX);
    position(e.clientX, e.clientY);
  };
  const cancel = () => finish();
  document.addEventListener('dragover', move, true);
  window.addEventListener('dragend', cancel, true);
  window.addEventListener('blur', cancel);
  setCarriedAvatar(JSON.stringify([agent.serverId, agent.id]));
  publish({
    source,
    agent,
    ghost,
    stopSwing: swing.stop,
    cleanup: () => {
      document.removeEventListener('dragover', move, true);
      window.removeEventListener('dragend', cancel, true);
      window.removeEventListener('blur', cancel);
    },
  });
}
export function dropHandlers(
  action: (() => Promise<void>) | null,
  success: string,
  remove = false
) {
  return {
    onDragOver(event: DragEvent | globalThis.DragEvent) {
      if (!carry) return;
      event.stopPropagation();
      if (action) event.preventDefault();
      if (event.dataTransfer)
        event.dataTransfer.dropEffect = action ? (remove ? 'move' : 'copy') : 'none';
    },
    async onDrop(event: DragEvent | globalThis.DragEvent) {
      if (!carry) return;
      event.preventDefault();
      event.stopPropagation();
      if (!action || submitting) return;
      const element = event.currentTarget;
      if (!(element instanceof Element)) return;
      const bounds = element.getBoundingClientRect();
      const point =
        event.clientX || event.clientY
          ? event
          : { clientX: bounds.left + bounds.width / 2, clientY: bounds.top + bounds.height / 2 };
      const target = { element, bounds, x: point.clientX, y: point.clientY };
      submitting = true;
      carry.cleanup();
      try {
        await action();
        finish(target);
        toast({ title: success });
      } catch (error) {
        finish();
        toast({
          title: 'Room membership update failed',
          description: failureText(error, 'Please try again.'),
          variant: 'destructive',
        });
      } finally {
        submitting = false;
      }
    },
  };
}
export function AgentDragHandle({
  agent,
  remove,
  roomName,
  children,
}: {
  agent: CarriedAgent | null;
  remove?: (() => Promise<void>) | null;
  roomName?: string;
  children: ReactNode;
}) {
  const source = useRef<HTMLSpanElement>(null);
  const current = useCarry();
  useEffect(() => {
    const el = source.current;
    return () => {
      if (carry?.source === el && !submitting) finish();
    };
  }, []);
  return (
    <span
      ref={source}
      className="inline-flex shrink-0"
      draggable={!!agent}
      data-agent-handle={agent?.id}
      title={agent ? 'Drag this portrait to a room' : undefined}
      onPointerDown={(e) => {
        if (agent && e.button === 0) e.stopPropagation();
      }}
      onMouseDown={(e) => {
        if (agent && e.button === 0) e.stopPropagation();
      }}
      onDragStart={(e) => {
        if (agent) begin(e, agent);
        else e.preventDefault();
      }}
    >
      {children}
      {current &&
        current.source === source.current &&
        remove &&
        createPortal(
          <div
            className="agent-remove-drop"
            {...dropHandlers(
              remove,
              `Removed ${current.agent.name} from ${roomName ?? 'the room'}`,
              true
            )}
          >
            Remove from {roomName ?? 'this room'}
          </div>,
          document.body
        )}
    </span>
  );
}
