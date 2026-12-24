import React, { forwardRef, useId } from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  required?: boolean;
  error?: string;
  helperText?: string;
  startIcon?: React.ReactNode;
  endIcon?: React.ReactNode;
  charCount?: number;
  maxCharCount?: number;
  inputSize?: 'sm' | 'md' | 'lg';
  fullWidth?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    {
      label,
      required,
      error,
      helperText,
      startIcon,
      endIcon,
      charCount,
      maxCharCount,
      inputSize = 'md',
      fullWidth = true,
      className = '',
      disabled,
      ...props
    },
    ref
  ) => {
    const fallbackFieldId = useId();
    const fieldId = props.id ?? fallbackFieldId;
    const sizeClasses = {
      sm: 'px-3 py-2 text-sm',
      md: 'px-4 py-3 text-sm',
      lg: 'px-4 py-3.5 text-base',
    };

    const baseClasses = `
      ${fullWidth ? 'w-full' : ''}
      ${sizeClasses[inputSize]} font-medium
      ${startIcon ? 'pl-10' : ''}
      ${endIcon ? 'pr-10' : ''}
      bg-[color:var(--wiez-surface-recessed)]
      rounded-2xl
      text-[color:var(--wiez-text-primary)]
      placeholder:text-[color:var(--wiez-text-placeholder)]
      shadow-[0_1px_3px_rgba(15,23,42,0.06)] dark:shadow-[0_2px_8px_rgba(124,58,237,0.2)]
      border-0
      focus:outline-none
      transition-[box-shadow,background-color] duration-200
      ${
        error
          ? '!border-0 !border-transparent !shadow-[0_0_22px_2px_rgba(244,63,94,0.32),0_4px_14px_-2px_rgba(225,29,72,0.18)]'
          : 'hover:shadow-[0_2px_8px_rgba(15,23,42,0.09)] dark:hover:shadow-[0_3px_12px_rgba(124,58,237,0.3)]'
      }
      ${
        disabled
          ? 'opacity-60 cursor-not-allowed bg-[color:var(--wiez-surface-subtle)] text-[color:var(--wiez-text-disabled)] shadow-none'
          : ''
      }
    `;

    const showCounter = typeof charCount === 'number' && typeof maxCharCount === 'number';
    const isOverLimit = showCounter && charCount! > maxCharCount!;

    return (
      <div className={`group ${fullWidth ? 'w-full' : ''} ${className}`}>
        {/* Label */}
        {label && (
          <label htmlFor={fieldId} className="mb-2 block origin-left text-xs font-bold uppercase tracking-wider text-[color:var(--wiez-text-secondary)] transition-[transform,color] group-focus-within:scale-95 group-focus-within:text-[color:var(--brand-primary)] motion-reduce:transition-none">
            {label}
            {required && <span className="text-[color:var(--wiez-brand-accent)] ml-1">*</span>}
          </label>
        )}

        {/* Input wrapper */}
        <div className="relative">
          {/* Start Icon */}
          {startIcon && (
            <div className="absolute left-3 top-1/2 -translate-y-1/2 text-[color:var(--wiez-text-muted)]">
              {startIcon}
            </div>
          )}

          {/* Input */}
          <input
            ref={ref}
            id={fieldId}
            disabled={disabled}
            className={baseClasses}
            {...props}
            aria-invalid={props['aria-invalid'] ?? (error ? true : undefined)}
          />

          {/* End Icon */}
          {endIcon && (
            <div className="absolute right-3 top-1/2 -translate-y-1/2 text-[color:var(--wiez-text-muted)]">
              {endIcon}
            </div>
          )}
        </div>

        {/* Bottom row: helper/error text + character counter with reserved stability space */}
        <div className="flex items-start justify-between min-h-[1.25rem] mt-1.5 gap-2 text-xs" aria-live="polite">
          <div className="flex-1">
            {error ? (
              <p role="alert" className="text-xs text-[color:var(--wiez-action-danger)] leading-4 font-medium">{error}</p>
            ) : helperText ? (
              <p className="text-xs text-[color:var(--wiez-text-muted)] leading-4">{helperText}</p>
            ) : (
              <span className="invisible select-none pointer-events-none leading-4" aria-hidden="true">&nbsp;</span>
            )}
          </div>
          {showCounter && (
            <span
              className={`text-xs font-medium ${
                isOverLimit
                  ? 'text-[color:var(--wiez-action-danger)]'
                  : 'text-[color:var(--wiez-text-muted)]'
              }`}
            >
              {charCount}/{maxCharCount}
            </span>
          )}
        </div>
      </div>
    );
  }
);

Input.displayName = 'Input';

export default Input;
