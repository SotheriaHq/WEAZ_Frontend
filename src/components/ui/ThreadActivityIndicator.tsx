import './ThreadActivityIndicator.css';
import type { CSSProperties } from 'react';
import { AruIcon } from '@/components/icons/AruIcon';
import type { IconThemeMode } from '@/components/icons/aruIconTypes';

export type ThreadActivityIndicatorState =
  | 'idle'
  | 'adding'
  | 'removing'
  | 'pending'
  | 'reduced'
  | 'revert';

type ThreadActivityIndicatorProps = {
  active?: boolean;
  className?: string;
  size?: number;
  state?: ThreadActivityIndicatorState;
  theme?: IconThemeMode;
};

const ThreadActivityIndicator = ({
  active = false,
  className = '',
  size = 20,
  state = 'idle',
  theme,
}: ThreadActivityIndicatorProps) => {
  const classes = [
    'thread-activity-indicator',
    active ? 'thread-activity-indicator--active' : '',
    `thread-activity-indicator--${state}`,
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <span
      aria-hidden="true"
      className={classes}
      data-testid="thread-activity-indicator"
      data-active={active ? 'true' : 'false'}
      data-thread-state={state}
      style={
        {
          '--thread-activity-size': `${size}px`,
        } as CSSProperties
      }
    >
      <span className="thread-activity-indicator__glyph">
        <AruIcon name="threads" size={size} active={active} theme={theme} />
      </span>
    </span>
  );
};

export default ThreadActivityIndicator;
