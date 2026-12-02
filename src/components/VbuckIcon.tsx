import { memo } from 'react';

export const VbuckIcon = memo(function VbuckIcon({ className = 'w-3.5 h-3.5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={`${className} shrink-0`}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="10" fill="#00E5FF" fillOpacity="0.2" stroke="#00E5FF" strokeWidth="1.8" />
      <path
        d="M8.2 7.5L12 16.8L15.8 7.5"
        stroke="#72F5FF"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
});
