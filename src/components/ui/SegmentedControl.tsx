import { useState, type ReactNode } from 'react';
import { m } from 'motion/react';

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
  activeClassName?: string;
}

interface SegmentedControlProps<T extends string> {
  groupId: string;
  value: T;
  options: SegmentedOption<T>[];
  onChange: (value: T) => void;
  className?: string;
}

/**
 * Adapted from 21st.dev Segmented Tabs (#26923):
 * Combines a fluid hover highlight that follows the pointer across options
 * with a spring-animated active pill (`layoutId`) compatible with `LazyMotion`.
 */
export function SegmentedControl<T extends string>({
  groupId,
  value,
  options,
  onChange,
  className = '',
}: SegmentedControlProps<T>) {
  const [hoveredVal, setHoveredVal] = useState<T | null>(null);

  return (
    <div
      role="radiogroup"
      onMouseLeave={() => setHoveredVal(null)}
      className={`relative inline-flex items-center p-0.5 rounded-lg bg-[#0B0E14] border border-[#283040] ${className}`}
    >
      {options.map((opt) => {
        const isActive = opt.value === value;
        const isHovered = hoveredVal === opt.value && !isActive;

        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={isActive}
            onMouseEnter={() => setHoveredVal(opt.value)}
            onClick={() => onChange(opt.value)}
            className={`relative flex-1 px-2.5 py-1.5 rounded-md font-display text-[11px] font-bold uppercase tracking-wide transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
              isActive
                ? opt.activeClassName ?? 'text-[#00E5FF]'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {isHovered && (
              <m.span
                layoutId={`${groupId}-hover`}
                transition={{ type: 'spring', stiffness: 520, damping: 38 }}
                className="pointer-events-none absolute inset-0 rounded-md bg-white/[0.05]"
              />
            )}
            {isActive && (
              <m.span
                layoutId={`${groupId}-active`}
                transition={{ type: 'spring', stiffness: 480, damping: 34 }}
                className="pointer-events-none absolute inset-0 rounded-md bg-[#161B24] border border-[#00E5FF]/55 shadow-[inset_0_0_10px_rgba(0,229,255,0.14)]"
              />
            )}
            <span className="relative z-10 flex items-center justify-center gap-1">
              {opt.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
