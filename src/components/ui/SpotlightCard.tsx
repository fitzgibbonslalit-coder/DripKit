import { useCallback, useRef, useState, type ComponentProps } from 'react';
import { m, useMotionTemplate, useMotionValue, useReducedMotion, useSpring } from 'motion/react';

export type SpotlightCardProps = ComponentProps<'div'> & {
  color?: string;
  size?: number;
  intensity?: number;
  innerClassName?: string;
};

/**
 * Adapted from 21st.dev Spotlight Card (#47560, MIT) using `m.*` for `LazyMotion` bundle efficiency.
 * Renders a spring-smoothed radial pointer spotlight across dark tactical HUD surfaces.
 */
export function SpotlightCard({
  color = 'rgba(0, 229, 255, 0.16)',
  size = 340,
  intensity = 1,
  className = '',
  innerClassName = 'relative z-10 h-full w-full',
  children,
  style,
  onPointerMove,
  onPointerEnter,
  onPointerLeave,
  ...props
}: SpotlightCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion() ?? false;
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const springX = useSpring(pointerX, { stiffness: 260, damping: 32, mass: 0.5 });
  const springY = useSpring(pointerY, { stiffness: 260, damping: 32, mass: 0.5 });
  const [active, setActive] = useState(false);

  const gradient = useMotionTemplate`radial-gradient(${size}px circle at ${springX}px ${springY}px, ${color}, transparent 68%)`;

  const place = useCallback(
    (clientX: number, clientY: number) => {
      const node = ref.current;
      if (!node) return;
      const rect = node.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      pointerX.set(clientX - rect.left);
      pointerY.set(clientY - rect.top);
    },
    [pointerX, pointerY]
  );

  return (
    <div
      ref={ref}
      className={`relative isolate overflow-hidden ${className}`}
      style={style}
      onPointerMove={(e) => {
        onPointerMove?.(e);
        if (e.pointerType === 'touch') return;
        place(e.clientX, e.clientY);
      }}
      onPointerEnter={(e) => {
        onPointerEnter?.(e);
        if (reduce || e.pointerType === 'touch') return;
        place(e.clientX, e.clientY);
        setActive(true);
      }}
      onPointerLeave={(e) => {
        onPointerLeave?.(e);
        setActive(false);
      }}
      {...props}
    >
      <m.span
        aria-hidden="true"
        className="pointer-events-none absolute -inset-px z-0 rounded-[inherit]"
        animate={{ opacity: active ? intensity : 0 }}
        transition={{ duration: reduce ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
        style={{ background: gradient }}
      />
      <div className={innerClassName}>{children}</div>
    </div>
  );
}
