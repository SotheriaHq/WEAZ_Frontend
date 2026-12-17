import React from 'react';
import { clsx } from 'clsx';
import { MuseLoader } from '@/components/loaders/MuseLoader';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
  variant?: 'primary' | 'brand' | 'secondary' | 'secondary-fill' | 'outline' | 'ghost' | 'link' | 'danger' | 'neumorphic';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  fullWidth?: boolean;
  icon?: React.ReactNode;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  fullWidth = false,
  disabled,
  className,
  icon,
  leftIcon,
  rightIcon,
  ...props
}, ref) => {
  const collectText = (node: React.ReactNode): string => {
    if (typeof node === 'string' || typeof node === 'number') {
      return String(node);
    }
    if (Array.isArray(node)) {
      return node.map((item) => collectText(item)).join(' ');
    }
    if (React.isValidElement(node)) {
      const element = node as React.ReactElement<{ children?: React.ReactNode }>;
      return collectText(element.props?.children);
    }
    return '';
  };

  const inferredText = collectText(children).trim();
  const inferredLoading = /\b(saving|loading|submitting|uploading|signing)\b/i.test(inferredText);
  const showLoader = loading || Boolean(disabled && inferredLoading);

  const baseClasses = 'relative inline-flex items-center justify-center gap-2 font-medium rounded-lg transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--wiez-border-focus)] focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98] active:translate-y-[1px]';

  const GLASS = 'wiez-lg-surface wiez-lg-interactive';
  const variantClasses: Record<NonNullable<ButtonProps['variant']>, string> = {
    primary:   `${GLASS} wiez-lg-regular wiez-lg-borderless wiez-lg-tone-ink`,
    brand:     `${GLASS} wiez-lg-regular wiez-lg-borderless wiez-lg-tone-brand`,
    secondary: `${GLASS} wiez-lg-regular wiez-lg-borderless`,
    'secondary-fill': disabled || loading || props['aria-disabled'] === true || props['aria-disabled'] === 'true'
      ? `${GLASS} wiez-lg-regular wiez-lg-borderless`
      : 'aru-secondary-control border border-transparent',
    neumorphic: `${GLASS} wiez-lg-regular wiez-lg-borderless`,
    outline:   `${GLASS} wiez-lg-regular border-2`,
    ghost:     `${GLASS} wiez-lg-subtle wiez-lg-borderless wiez-lg-tone-ghost text-[color:var(--wiez-text-secondary)]`,
    link:      'bg-transparent hover:underline text-[color:var(--wiez-text-primary)] underline-offset-2',
    danger:    `${GLASS} wiez-lg-regular wiez-lg-borderless wiez-lg-tone-danger`,
  };

  const sizeClasses = {
    sm: 'text-sm px-3 py-1.5',
    md: 'text-base px-4 py-2',
    lg: 'text-lg px-6 py-3',
  };

  const widthClass = fullWidth ? 'w-full' : '';
  const effectiveLeadingIcon = leftIcon ?? icon;

  return (
    <button
      ref={ref}
      className={clsx(
        baseClasses,
        variantClasses[variant],
        sizeClasses[size],
        widthClass,
        className
      )}
      disabled={disabled || loading}
      aria-busy={showLoader ? true : undefined}
      {...props}
    >
      <span className={clsx('inline-flex items-center gap-2', showLoader && 'invisible')}>
        {effectiveLeadingIcon && <span className="shrink-0">{effectiveLeadingIcon}</span>}
        <span>{children}</span>
        {rightIcon && <span className="shrink-0">{rightIcon}</span>}
      </span>
      {showLoader ? (
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden>
          <MuseLoader size={16} />
        </span>
      ) : null}
    </button>
  );
});

Button.displayName = 'Button';

export default Button;
