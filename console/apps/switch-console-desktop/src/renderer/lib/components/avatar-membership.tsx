import { AnimatePresence, usePresence, useReducedMotion } from 'motion/react';
import { Children, isValidElement, type ReactNode, useEffect, useRef, useState } from 'react';

export function RoomRoster({ children }: { children: ReactNode }) {
  const first = useRef(true);
  useEffect(() => {
    first.current = false;
  }, []);
  return (
    <AnimatePresence initial={false}>
      {Children.map(children, (child) =>
        isValidElement(child) ? (
          <AvatarMembership key={child.key} joined={!first.current}>
            {child}
          </AvatarMembership>
        ) : (
          child
        )
      )}
    </AnimatePresence>
  );
}

// The initial roster is already seated. Keep the departing seat
// inert to input, with just its elected portrait shrinking before it unmounts.
function AvatarMembership({ children, joined }: { children: ReactNode; joined: boolean }) {
  const [present, remove] = usePresence();
  const [arriving, setArriving] = useState(joined);
  useEffect(() => {
    if (!arriving) return;
    const timer = setTimeout(() => setArriving(false), 720);
    return () => clearTimeout(timer);
  }, [arriving]);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (present || !remove) return;
    if (reduced) {
      remove();
      return;
    }
    const timer = setTimeout(remove, 500);
    return () => clearTimeout(timer);
  }, [present, reduced, remove]);
  return (
    <div
      data-arriving={arriving || undefined}
      data-membership={!present ? 'leave' : arriving ? 'join' : undefined}
      onClickCapture={
        present
          ? undefined
          : (event) => {
              event.preventDefault();
              event.stopPropagation();
            }
      }
    >
      {children}
    </div>
  );
}
