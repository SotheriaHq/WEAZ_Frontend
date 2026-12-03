import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Dropdown, DropdownItem, DropdownMenu, DropdownTrigger } from '@/components/ui/Dropdown';
import { AruIconGlyph } from '@/components/icons/AruIcon';
import { searchIconDef } from '@/components/icons/definitions/search';
import { sortFilterIconDef } from '@/components/icons/definitions/sort-filter';

interface SearchFieldProps {
  placeholder?: string;
  onSearch?: (value: string) => void;
  value?: string;
  onChange?: (value: string) => void;
  showFilter?: boolean;
  className?: string;
  isLoading?: boolean;
  onSubmit?: (value: string) => void;
  onClear?: () => void;
  ariaLabel?: string;
  onFocus?: () => void;
  onKeyDown?: (event: React.KeyboardEvent<HTMLInputElement>) => void;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  filterItems?: Array<{ label: string; value: string }>;
  onFilterSelect?: (value: string) => void;
  submitOnEnter?: boolean;
  ariaControls?: string;
  ariaActiveDescendant?: string;
  ariaExpanded?: boolean;
  ariaAutocomplete?: 'list' | 'none';
  /** When true, the field starts collapsed as an emoji icon and expands on click. Default: true */
  collapsible?: boolean;
}

const SearchField: React.FC<SearchFieldProps> = ({
  placeholder = 'Search...',
  onSearch,
  value,
  onChange,
  showFilter = false,
  className,
  isLoading = false,
  onSubmit,
  onClear,
  ariaLabel = 'Search',
  onFocus,
  onKeyDown,
  inputRef,
  filterItems,
  onFilterSelect,
  submitOnEnter = true,
  ariaControls,
  ariaActiveDescendant,
  ariaExpanded,
  ariaAutocomplete = 'none',
  collapsible = true,
}) => {
  const [isFocused, setIsFocused] = useState(false);
  const [internalValue, setInternalValue] = useState('');
  const fallbackInputRef = useRef<HTMLInputElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inputValue = value ?? internalValue;
  const resolvedInputRef = inputRef ?? fallbackInputRef;
  const hasFilterItems = Boolean(showFilter && filterItems && filterItems.length > 0);

  // Field is expanded when focused, has a value, or collapsible is disabled
  const isExpanded = !collapsible || isFocused || Boolean(inputValue);
  const comboboxExpanded = ariaExpanded ?? isFocused;

  const containerClassName = useMemo(
    () => `relative z-[80] flex-1 min-w-0 max-w-2xl ${className ?? ''}`,
    [className],
  );

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setIsFocused(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (isFocused && resolvedInputRef.current) {
      resolvedInputRef.current.focus();
    }
  }, [isFocused, resolvedInputRef]);

  const handleExpand = () => {
    setIsFocused(true);
    onFocus?.();
    // Focus the input after a tick so the DOM is ready
    requestAnimationFrame(() => {
      resolvedInputRef.current?.focus();
    });
  };

  // Collapsed state: just the emoji button
  if (!isExpanded) {
    return (
      <div ref={wrapperRef} className={containerClassName} role="search">
        <button
          type="button"
          onClick={handleExpand}
          className="flex items-center justify-center rounded-full p-2 text-xl transition-all duration-200 hover:scale-110 hover:bg-[color:var(--wiez-surface-subtle)] text-[color:var(--wiez-text-primary)]"
          aria-label={ariaLabel}
        >
          <AruIconGlyph def={searchIconDef} size={20} />
        </button>
      </div>
    );
  }

  // Expanded state: full input field
  return (
    <div ref={wrapperRef} className={containerClassName} role="search">
      <div className="relative flex items-center transition-all duration-200">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 inline-flex items-center text-[color:var(--wiez-text-tertiary)]"
        >
          <AruIconGlyph def={searchIconDef} size={18} active={isFocused} />
        </span>
        <input
          ref={resolvedInputRef}
          type="text"
          value={inputValue}
          aria-label={ariaLabel}
          role="combobox"
          aria-expanded={comboboxExpanded}
          aria-controls={comboboxExpanded ? ariaControls : undefined}
          aria-activedescendant={comboboxExpanded ? ariaActiveDescendant : undefined}
          aria-autocomplete={ariaAutocomplete}
          onFocus={() => {
            setIsFocused(true);
            onFocus?.();
          }}
          onBlur={() => setIsFocused(false)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              if (submitOnEnter) {
                onSubmit?.(inputValue);
              } else {
                event.preventDefault();
              }
            }
            onKeyDown?.(event);
          }}
          onChange={e => {
            const next = e.target.value;
            setInternalValue(next);
            onSearch?.(next);
            onChange?.(next);
          }}
          placeholder={placeholder}
          className={`wiez-search-input pl-11 ${hasFilterItems || isLoading || inputValue ? 'pr-24' : 'pr-10'}`}
        />
        {inputValue ? (
          <button
            type="button"
            onMouseDown={(event) => {
              event.preventDefault();
              setInternalValue('');
              onSearch?.('');
              onChange?.('');
              onClear?.();
            }}
            className="absolute right-14 rounded-full px-2 py-1 text-xs text-[color:var(--wiez-text-tertiary)] transition hover:bg-[color:var(--wiez-surface-subtle)] hover:text-[color:var(--wiez-text-primary)]"
            aria-label="Clear search"
          >
            ×
          </button>
        ) : null}
        {isLoading ? (
          <span className="absolute right-10 text-xs text-[color:var(--wiez-text-tertiary)]" aria-hidden="true">⏳</span>
        ) : null}
        {hasFilterItems ? (
          <div className="absolute right-2">
            <Dropdown placement="bottom-end">
              <DropdownTrigger className="btn-frost-ghost btn-tight-xs aspect-square p-0 min-w-[2rem]">
                <span aria-hidden="true" className="inline-flex items-center">
                  <AruIconGlyph def={sortFilterIconDef} size={17} />
                </span>
              </DropdownTrigger>
              <DropdownMenu>
                {filterItems?.map((item) => (
                  <DropdownItem key={item.value} onClick={() => onFilterSelect?.(item.value)}>
                    {item.label}
                  </DropdownItem>
                ))}
              </DropdownMenu>
            </Dropdown>
          </div>
        ) : null}
      </div>
    </div>
  );
};

export default SearchField;
