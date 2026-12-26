import React, { forwardRef, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export interface PasswordInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  /** Classes for the wrapper that positions the show/hide button. */
  containerClassName?: string;
  /** Visible name of the field, used in the toggle's accessible label. */
  revealLabel?: string;
}

/**
 * A password box with a keyboard-reachable show/hide toggle, so people can
 * check what they typed. The value is never changed or logged; only the
 * input's type switches between password and text.
 */
const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(
  ({ className = '', containerClassName = '', revealLabel = 'password', disabled, ...rest }, ref) => {
    const [visible, setVisible] = useState(false);
    return (
      <div className={`relative ${containerClassName}`}>
        <input
          ref={ref}
          {...rest}
          disabled={disabled}
          type={visible ? 'text' : 'password'}
          className={`${className} pr-11`}
        />
        <button
          type="button"
          data-password-toggle=""
          onClick={() => setVisible((value) => !value)}
          disabled={disabled}
          aria-pressed={visible}
          aria-label={visible ? `Hide ${revealLabel}` : `Show ${revealLabel}`}
          className="absolute inset-y-0 right-0 my-1 mr-1 flex min-w-9 items-center justify-center rounded-lg px-2 text-[color:var(--wiez-text-muted)] transition-colors hover:text-[color:var(--wiez-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--wiez-border-focus)] disabled:opacity-50"
        >
          {visible ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
        </button>
      </div>
    );
  },
);

PasswordInput.displayName = 'PasswordInput';

export default PasswordInput;
