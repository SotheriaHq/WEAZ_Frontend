import React from 'react';

const MAX_RENDERED = 99;

export const CountBadge: React.FC<{
  count: number;
  placement?: 'overlay' | 'inline';
  className?: string;
}> = ({ count, placement = 'overlay', className }) => {
  if (!count || count <= 0) return null;

  return (
    <span
      aria-hidden="true"
      className={[
        'pointer-events-none select-none font-extrabold leading-none tabular-nums',
        'text-[11px] text-[color:var(--brand-primary,#9333ea)]',
        '[text-shadow:0_1px_2px_rgba(0,0,0,0.45),0_0_2px_rgba(255,255,255,0.65)]',
        placement === 'overlay' ? 'absolute -right-1.5 -top-1' : 'inline-block',
        className ?? '',
      ].join(' ')}
    >
      {count > MAX_RENDERED ? `${MAX_RENDERED}+` : count}
    </span>
  );
};

export default CountBadge;
