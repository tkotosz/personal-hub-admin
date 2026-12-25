import { forwardRef, useImperativeHandle, useRef, useState, type ReactNode } from 'react';
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react';

export type Side = 'left' | 'right';

export type SwipeCardHandle = {
  /** Sends the card off to a side it can be swiped to, and reports it; false when nothing happened, or it only opened (`up`). */
  swipe(side: string | null): Promise<boolean>;
  /** Sends the card off, whatever it can be swiped to; reports nothing. */
  leave(side: Side): Promise<void>;
};

const DISTANCE = 90;
const FAST = 600;

/**
 * A card swiped left or right only: its text can be longer than the screen, and up and down scroll it
 * (Deck Kit's card moves every way, so its page could not scroll). `sides`: what each side answers, or
 * null for a card that is not swiped. `up`: what a swipe up opens, the card staying; such a card can't scroll
 * its page, so it must fit the screen.
 */
export const SwipeCard = forwardRef<SwipeCardHandle, { label: string; sides: Record<Side, string> | null; onSwipe: (side: Side) => void; up?: string; onUp?: () => void; children: ReactNode }>(function SwipeCard(
  { label, sides, onSwipe, up, onUp, children },
  ref,
) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rotate = useTransform(x, [-450, 0, 450], [-8, 0, 8]);
  const opacity = useMotionValue(1);
  const card = useRef<HTMLElement>(null);
  const gone = useRef(false);
  /** A drag that ends on a link or a button is no tap. */
  const dragged = useRef(false);
  const [intent, setIntent] = useState<Side | 'up' | null>(null);
  const still = useReducedMotion();

  const leave = async (side: Side) => {
    gone.current = true;
    const duration = still ? 0.015 : 0.22;
    const width = Math.max(500, (card.current?.clientWidth ?? 440) + 140);
    await Promise.all([animate(x, side === 'left' ? -width : width, { duration, ease: 'easeIn' }), animate(opacity, 0, { duration, ease: 'easeIn' })]);
  };
  const swipe = async (side: string | null) => {
    if (gone.current) return false;
    if (sides === null || (side !== 'left' && side !== 'right')) {
      setIntent(null);
      animate(x, 0, { duration: 0.18 });
      animate(y, 0, { duration: 0.18 });
      if (side === 'up' && up !== undefined) onUp?.();
      return false;
    }
    setIntent(side);
    await leave(side);
    if (card.current !== null) onSwipe(side);
    return true;
  };
  useImperativeHandle(ref, () => ({ swipe, leave }));

  const intentOf = (offset: { x: number; y: number }, distance: number) => {
    if (Math.abs(offset.x) >= distance) return sideOf(offset.x);
    return up !== undefined && offset.y <= -distance ? 'up' : null;
  };
  const sideOf = (n: number): Side => (n < 0 ? 'left' : 'right');
  return (
    <motion.article
      ref={card}
      aria-label={label}
      className="card decision deck-top"
      style={{ x, y, rotate: still ? 0 : rotate, opacity }}
      drag={sides === null ? false : up === undefined ? 'x' : true}
      // down is no answer: the card gives way a little and comes back
      dragConstraints={up === undefined ? undefined : { bottom: 0 }}
      dragElastic={0.1}
      dragDirectionLock
      dragMomentum={false}
      onDragStart={() => {
        dragged.current = true;
      }}
      onDrag={(_, { offset }) => setIntent(intentOf(offset, DISTANCE * 0.6))}
      onDragEnd={(_, { offset, velocity }) => {
        setTimeout(() => {
          dragged.current = false;
        });
        const chosen = intentOf(offset, DISTANCE);
        if (chosen !== null) void swipe(chosen);
        else if (Math.abs(offset.x) >= 20 && Math.abs(velocity.x) >= FAST) void swipe(sideOf(velocity.x));
        else if (up !== undefined && offset.y <= -20 && velocity.y <= -FAST) void swipe('up');
        else void swipe(null);
      }}
      onClickCapture={(e) => {
        if (!dragged.current) return;
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      {children}
      {sides !== null && intent !== null && (
        <span aria-hidden="true" className={`deck-intent ${intent}`}>
          {intent === 'up' ? up : sides[intent]}
        </span>
      )}
    </motion.article>
  );
});
