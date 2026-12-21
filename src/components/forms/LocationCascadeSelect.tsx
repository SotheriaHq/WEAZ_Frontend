import React from 'react';
import UniversalSelect, {
  type UniversalSelectOption,
} from '@/components/forms/UniversalSelect';

interface LocationCascadeSelectProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: UniversalSelectOption[];
  parentValue: string;
  parentPlaceholder: string;
  loading?: boolean;
  disabled?: boolean;
  placeholder: string;
  searchPlaceholder: string;
  emptyMessage: string;
  fallbackHint: string;
  onRetry?: () => void;
  menuLayer?: 'dropdown' | 'modal';
  className?: string;
}

const LocationCascadeSelect: React.FC<LocationCascadeSelectProps> = ({
  label,
  value,
  onChange,
  options,
  parentValue,
  parentPlaceholder,
  loading = false,
  disabled = false,
  placeholder,
  searchPlaceholder,
  emptyMessage,
  fallbackHint,
  onRetry,
  menuLayer = 'modal',
  className = 'w-full',
}) => {
  const hasOptions = options.length > 0;
  const parentChosen = Boolean(parentValue);

  const showFreeText = parentChosen && !hasOptions && !loading;

  if (showFreeText) {
    return (
      <div className={className}>
        <div className="mb-1.5 flex items-center justify-between">
          <label className="block text-sm font-semibold text-theme-secondary">
            {label}
          </label>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="text-xs font-semibold text-[color:var(--brand-primary)] hover:underline active:opacity-75"
            >
              Retry
            </button>
          )}
        </div>
        <input
          type="text"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
          placeholder={placeholder}
          className="form-field h-12 w-full rounded-lg px-4"
          autoComplete="off"
        />
        <p className="mt-1 text-xs text-gray-500">{fallbackHint}</p>
      </div>
    );
  }

  return (
    <UniversalSelect
      label={label}
      value={value}
      onChange={onChange}
      options={options}
      placeholder={
        !parentChosen ? parentPlaceholder : loading ? 'Loading…' : placeholder
      }
      searchable
      searchPlaceholder={searchPlaceholder}
      emptyMessage={emptyMessage}
      disabled={disabled || !parentChosen || loading}
      className={className}
      menuLayer={menuLayer}
      optionAllowWrap
      selectedAllowWrap
    />
  );
};

export default LocationCascadeSelect;
