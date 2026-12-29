import React from 'react';
import { Send } from 'lucide-react';
import { MuseLoader } from '@/components/loaders/MuseLoader';
import { AruIcon } from '@/components/icons/AruIcon';

interface CommentInputProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  placeholder?: string;
  disabled?: boolean;
  busy?: boolean;
  className?: string;
  maxLength?: number;
  variant?: 'default' | 'overlay';
  size?: 'default' | 'compact';
  submitAriaLabel?: string;
}

export const CommentInput: React.FC<CommentInputProps> = ({
  value,
  onChange,
  onSubmit,
  placeholder = "Add a comment...",
  disabled = false,
  busy = false,
  className = "",
  maxLength = 500,
  variant = 'default',
  size = 'default',
  submitAriaLabel = 'Send comment',
}) => {
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !busy && !disabled) {
      e.preventDefault();
      e.stopPropagation();
      onSubmit();
    }
  };

  const handleSubmit = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!busy && !disabled) {
      onSubmit();
    }
  };

  const inputStyles = variant === 'overlay'
    // Dark enough that white text and hint stay readable over a light card as well as a photo.
    ? "bg-black/60 backdrop-blur-md border-white/20 text-white placeholder-white/80 focus:ring-purple-500/50"
    : "bg-white/80 dark:bg-white/10 backdrop-blur-md border-white/60 dark:border-white/20 text-gray-900 dark:text-white placeholder-gray-600 dark:placeholder-white/70 focus:ring-purple-300/60 dark:focus:ring-purple-500/30";

  const isCompact = size === 'compact';

  return (
    <div className={`relative ${className}`}>
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-1/2 -translate-y-1/2 inline-flex items-center ${isCompact ? 'left-1.5' : 'left-2.5'}`}
      >
        <AruIcon name="comments-chat" size={isCompact ? 13 : 16} theme={variant === 'overlay' ? 'dark' : undefined} />
      </span>
      <input
        type="text"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        onClick={(e) => e.stopPropagation()}
        className={`w-full rounded-lg border focus:outline-none focus:ring-2 shadow-lg transition-all ${inputStyles} ${
          isCompact ? 'pl-6 pr-7 py-1 text-[10px] sm:py-1.5 sm:text-xs' : 'pl-9 pr-10 py-2 text-sm'
        }`}
        maxLength={maxLength}
        disabled={disabled || busy}
      />
      <button
        type="button"
        aria-label={submitAriaLabel}
        disabled={busy || disabled || value.trim().length === 0}
        onClick={handleSubmit}
        className={`absolute right-1 top-1/2 -translate-y-1/2 rounded-md bg-gradient-to-r from-purple-500 to-fuchsia-500 text-white shadow-md hover:brightness-110 disabled:opacity-60 ${
          isCompact ? 'p-1' : 'right-2 p-1.5'
        }`}
      >
        {busy ? <MuseLoader size={isCompact ? 12 : 16} /> : <Send size={isCompact ? 11 : 14} />}
      </button>
    </div>
  );
};

export default CommentInput;
