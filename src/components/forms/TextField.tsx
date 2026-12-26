import React, { forwardRef, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

type TextFieldVariant = 'default' | 'glass' | 'inverted';

interface Props extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'className'> {
  label?: string;
  labelClassName?: string;
  helperText?: string;
  error?: string | null;
  addon?: React.ReactNode;
  className?: string;
  inputClassName?: string;
  variant?: TextFieldVariant;
}

const variantClasses: Record<TextFieldVariant, string> = {
  default:
    'wiez-field-input px-3.5 py-2.5 text-sm',
  glass:
    'wiez-field-input px-4 py-3 text-sm backdrop-blur-xl',
  inverted:
    'wiez-field-input px-3.5 py-2.5 text-sm',
};

const TextField = forwardRef<HTMLInputElement, Props>(
  (
    {
      label,
      labelClassName,
      helperText,
      error,
      addon,
      className = '',
      inputClassName = '',
      variant = 'default',
      ...rest
    },
    ref,
  ) => {
    const variantStyle = variantClasses[variant] ?? variantClasses.default;
    // Every password box offers show/hide so people can check what they typed.
    const isPassword = rest.type === 'password';
    const [revealed, setRevealed] = useState(false);
    const errorStyles = error
      ? 'wiez-field-input-error'
      : '';

    return (
      <div className={`w-full ${className}`}>
        {label && (
          <label className={labelClassName || "mb-1 block text-sm font-medium text-gray-700 dark:text-gray-200"}>
            {label}
            {rest.required ? <span className="ml-1 text-purple-500">*</span> : null}
          </label>
        )}
        <div className={`flex items-center ${isPassword ? 'relative' : ''}`}>
          <input
            ref={ref}
            className={`flex-1 block w-full outline-none transition ${variantStyle} ${errorStyles} ${inputClassName} ${isPassword ? 'pr-11' : ''}`}
            {...rest}
            type={isPassword && revealed ? 'text' : rest.type}
            aria-invalid={rest['aria-invalid'] ?? (error ? true : undefined)}
          />
          {isPassword ? (
            <button
              type="button"
              data-password-toggle=""
              onClick={() => setRevealed((value) => !value)}
              disabled={rest.disabled}
              aria-pressed={revealed}
              aria-label={revealed ? `Hide ${label ? label.toLowerCase() : 'password'}` : `Show ${label ? label.toLowerCase() : 'password'}`}
              className="absolute inset-y-0 right-0 my-1 mr-1 flex min-w-9 items-center justify-center rounded-lg px-2 text-[color:var(--wiez-text-muted)] transition-colors hover:text-[color:var(--wiez-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--wiez-border-focus)] disabled:opacity-50"
            >
              {revealed ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
            </button>
          ) : null}
          {addon && <div className="ml-2">{addon}</div>}
        </div>
        <div className="min-h-[1.25rem] mt-1 text-xs transition-opacity duration-150 flex items-start" aria-live="polite">
          {error ? (
            <div role="alert" className="text-rose-500 dark:text-rose-400 font-medium leading-4">{error}</div>
          ) : helperText ? (
            <div className="text-gray-500 dark:text-gray-400 leading-4">{helperText}</div>
          ) : (
            <span className="invisible select-none pointer-events-none leading-4" aria-hidden="true">&nbsp;</span>
          )}
        </div>
      </div>
    );
  },
);

export default TextField;
