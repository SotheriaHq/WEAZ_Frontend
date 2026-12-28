import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';

export interface UniversalSelectOption {
  value: string;
  label: string;
  icon?: React.ReactNode;
  description?: string;
  disabled?: boolean;
}

interface UniversalSelectProps {
  label?: string;
  /** Names the list for screen readers when no visible label belongs to it. */
  ariaLabel?: string;
  value: string;
  onChange: (value: string) => void;
  options: UniversalSelectOption[];
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  error?: string;
  required?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
  emptyMessage?: string;
  optionCompact?: boolean;
  optionAllowWrap?: boolean;
  selectedAllowWrap?: boolean;
  showSelectionMark?: boolean;
  menuLayer?: 'dropdown' | 'modal';
  size?: 'sm' | 'md' | 'lg';
  compact?: boolean;
  fitContent?: boolean;
  reserveErrorSpace?: boolean;
}

const normalizeSearchText = (value: string): string =>
  String(value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const MENU_VIEWPORT_PADDING = 8;
const MENU_GAP = 6;
const MENU_MIN_HEIGHT = 120;
const MENU_MAX_HEIGHT = 320;

const enabledOptionNodes = (menu: HTMLElement | null): HTMLElement[] =>
  Array.from(menu?.querySelectorAll<HTMLElement>('[role="option"]:not([aria-disabled="true"])') ?? []);

const UniversalSelect: React.FC<UniversalSelectProps> = ({
  required,
  label,
  ariaLabel,
  value,
  onChange,
  options,
  placeholder = 'Select an option',
  disabled = false,
  className = '',
  error,
  searchable,
  searchPlaceholder = 'Search options...',
  emptyMessage = 'No matching options',
  optionCompact = false,
  optionAllowWrap = true,
  selectedAllowWrap = true,
  showSelectionMark = false,
  menuLayer = 'dropdown',
  size = 'md',
  compact = false,
  fitContent = false,
  reserveErrorSpace = true,
}) => {
  const isSmall = compact || size === 'sm';
  const isSearchable = searchable !== undefined ? searchable : options.length > 10;
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties | null>(null);
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  const [insideModal, setInsideModal] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const keyboardOpenRef = useRef(false);

  const selectedOption = options.find((opt) => opt.value === value);

  const filteredOptions = useMemo(() => {
    if (!isSearchable) return options;
    const query = normalizeSearchText(searchTerm);
    if (!query) return options;

    const queryTokens = query.split(' ');

    return options.filter((option) => {
      const haystack = normalizeSearchText(
        `${option.label} ${option.description ?? ''} ${option.value}`,
      );
      return queryTokens.every((token) => haystack.includes(token));
    });
  }, [options, isSearchable, searchTerm]);

  const updateMenuPosition = useCallback(() => {
    if (typeof window === 'undefined') return;

    const trigger = containerRef.current;
    if (!trigger) return;

    const nativeDialog = trigger.closest<HTMLDialogElement>("dialog[open]");
    const modal = Boolean(nativeDialog || trigger.closest('[role="dialog"][aria-modal="true"]'));
    setPortalTarget(nativeDialog ?? document.body);
    setInsideModal(modal);

    const rect = (triggerRef.current ?? trigger).getBoundingClientRect();
    const triggerWidth = rect.width || trigger.offsetWidth || 220;
    const triggerHeight = rect.height || trigger.offsetHeight || 44;
    const triggerBottom = rect.bottom || rect.top + triggerHeight;

    const availableWidth = Math.max(0, window.innerWidth - MENU_VIEWPORT_PADDING * 2);
    const menuWidth = Math.min(Math.max(triggerWidth, 220), availableWidth);
    const left = Math.min(
      Math.max(MENU_VIEWPORT_PADDING, rect.left),
      Math.max(
        MENU_VIEWPORT_PADDING,
        window.innerWidth - menuWidth - MENU_VIEWPORT_PADDING,
      ),
    );

    const optionRowHeight = optionAllowWrap
      ? optionCompact
        ? 56
        : 64
      : optionCompact
        ? 42
        : 50;
    const searchHeight = isSearchable ? 58 : 0;
    const contentHeight =
      searchHeight +
      (filteredOptions.length > 0 ? filteredOptions.length * optionRowHeight : 48) +
      20;
    const desiredHeight = Math.min(MENU_MAX_HEIGHT, contentHeight);
    const spaceBelow =
      window.innerHeight - triggerBottom - MENU_GAP - MENU_VIEWPORT_PADDING;
    const spaceAbove = rect.top - MENU_GAP - MENU_VIEWPORT_PADDING;
    const safeSpaceBelow = Math.max(0, spaceBelow);
    const safeSpaceAbove = Math.max(0, spaceAbove);
    const placeAbove =
      safeSpaceBelow < Math.min(220, desiredHeight) &&
      safeSpaceAbove > safeSpaceBelow;
    const selectedSpace = placeAbove ? safeSpaceAbove : safeSpaceBelow;
    const viewportMaxHeight = Math.max(
      MENU_MIN_HEIGHT,
      window.innerHeight - MENU_VIEWPORT_PADDING * 2,
    );
    const maxHeight = Math.min(
      MENU_MAX_HEIGHT,
      viewportMaxHeight,
      Math.max(MENU_MIN_HEIGHT, selectedSpace),
    );
    const renderedHeight = Math.min(maxHeight, Math.max(MENU_MIN_HEIGHT, desiredHeight));
    const top = placeAbove
      ? Math.max(MENU_VIEWPORT_PADDING, rect.top - MENU_GAP - renderedHeight)
      : Math.min(
          triggerBottom + MENU_GAP,
          window.innerHeight - MENU_VIEWPORT_PADDING - MENU_MIN_HEIGHT,
        );

    setMenuStyle({
      position: 'fixed',
      top,
      left,
      width: menuWidth,
      minWidth: triggerWidth,
      maxHeight,
      zIndex:
        (menuLayer === 'modal' || modal)
          ? 'calc(var(--z-modal) + 1)'
          : 'var(--z-dropdown)',
    });
  }, [filteredOptions.length, menuLayer, optionAllowWrap, optionCompact, isSearchable]);

  useEffect(() => {
    const handlePointerOutside = (event: Event) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (containerRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setIsOpen(false);
    };

    document.addEventListener('pointerdown', handlePointerOutside, true);
    return () => document.removeEventListener('pointerdown', handlePointerOutside, true);
  }, []);

  useEffect(() => {
    if (!isOpen && searchTerm) {
      setSearchTerm('');
    }
  }, [isOpen, searchTerm]);

  useLayoutEffect(() => {
    if (!isOpen) {
      setMenuStyle(null);
      return;
    }

    updateMenuPosition();
  }, [filteredOptions.length, isOpen, updateMenuPosition]);

  useEffect(() => {
    if (!isOpen) return undefined;

    const handleWindowChange = () => updateMenuPosition();
    const handleRouteBoundary = () => setIsOpen(false);
    window.addEventListener('resize', handleWindowChange);
    window.addEventListener('orientationchange', handleWindowChange);
    window.addEventListener('scroll', handleWindowChange, true);
    window.addEventListener('hashchange', handleRouteBoundary);
    window.addEventListener('popstate', handleRouteBoundary);

    return () => {
      window.removeEventListener('resize', handleWindowChange);
      window.removeEventListener('orientationchange', handleWindowChange);
      window.removeEventListener('scroll', handleWindowChange, true);
      window.removeEventListener('hashchange', handleRouteBoundary);
      window.removeEventListener('popstate', handleRouteBoundary);
    };
  }, [isOpen, updateMenuPosition]);

  useEffect(() => {
    if (!isOpen) return undefined;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault();
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const handleSelect = (optionValue: string, optionDisabled?: boolean) => {
    if (disabled || optionDisabled) return;
    onChange(optionValue);
    setIsOpen(false);
    triggerRef.current?.focus();
  };

  useEffect(() => {
    if (!isOpen || !menuStyle || !keyboardOpenRef.current) return;
    keyboardOpenRef.current = false;
    const search = menuRef.current?.querySelector<HTMLInputElement>('input');
    if (search) {
      search.focus();
      return;
    }
    const nodes = enabledOptionNodes(menuRef.current);
    (nodes.find((node) => node.getAttribute('aria-selected') === 'true') ?? nodes[0])?.focus();
  }, [isOpen, menuStyle]);

  const handleTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (isOpen) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setIsOpen(false);
      } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const nodes = enabledOptionNodes(menuRef.current);
        (event.key === 'ArrowDown' ? nodes[0] : nodes[nodes.length - 1])?.focus();
      }
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') keyboardOpenRef.current = true;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      keyboardOpenRef.current = true;
      setIsOpen(true);
    }
  };

  const handleListKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const nodes = enabledOptionNodes(menuRef.current);
    const current = nodes.indexOf(document.activeElement as HTMLElement);
    const focusAt = (index: number) => nodes[(index + nodes.length) % nodes.length]?.focus();
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      focusAt(current + 1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      focusAt(current < 0 ? nodes.length - 1 : current - 1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      focusAt(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      focusAt(nodes.length - 1);
    } else if ((event.key === 'Enter' || event.key === ' ') && current >= 0) {
      event.preventDefault();
      const optionValue = nodes[current].dataset.value;
      if (optionValue !== undefined) handleSelect(optionValue);
      triggerRef.current?.focus();
    }
  };

  const dropdown =
    isOpen && menuStyle && portalTarget
      ? createPortal(
          <div
            ref={menuRef}
            style={menuStyle}
            onKeyDown={(event) => {
              if (event.key !== 'Escape' && event.key !== 'Tab') return;
              if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
              }
              setIsOpen(false);
              triggerRef.current?.focus();
            }}
            className={`${menuLayer === 'modal' || insideModal ? 'z-layer-modal' : 'z-layer-dropdown'} overflow-hidden rounded-2xl border border-[color:var(--border-default)] glass-menu p-1.5 shadow-2xl animate-slideDown focus:outline-none`}
          >
            {isSearchable && (
              <div className="sticky top-0 z-10 rounded-xl bg-[color:var(--surface-primary)] px-2 py-2 backdrop-blur-xl">
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key !== 'ArrowDown') return;
                    event.preventDefault();
                    enabledOptionNodes(menuRef.current)[0]?.focus();
                  }}
                  placeholder={searchPlaceholder}
                  autoComplete="off"
                  spellCheck={false}
                  className="w-full rounded-xl bg-[color:var(--surface-secondary)] px-3 py-2 text-sm text-[color:var(--text-primary)] outline-none transition-shadow placeholder:text-[color:var(--text-secondary)]"
                />
              </div>
            )}
            <div
              role="listbox"
              aria-label={label ?? ariaLabel ?? placeholder}
              className="max-h-56 space-y-1 overflow-y-auto overscroll-contain p-1 pr-1.5 scrollbar-wiez"
              onKeyDown={handleListKeyDown}
              onWheel={(event) => event.stopPropagation()}
              onTouchMove={(event) => event.stopPropagation()}
            >
              {filteredOptions.map((option) => {
                const isSelected = option.value === value;
                const optionDisabled = option.disabled;
                return (
                  <div
                    key={option.value}
                    role="option"
                    aria-selected={isSelected}
                    aria-disabled={optionDisabled || undefined}
                    tabIndex={-1}
                    data-value={option.value}
                    onPointerDown={(event) => {
                      event.stopPropagation();
                    }}
                    onClick={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      if (optionDisabled) return;
                      handleSelect(option.value, optionDisabled);
                    }}
                    className={`
                      relative select-none rounded-xl touch-manipulation outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--wiez-border-focus)] ${optionCompact ? 'min-h-[44px] py-2 pl-2.5 pr-8' : 'min-h-[48px] py-2.5 pl-3 pr-9'} transition-colors
                      ${
                        optionDisabled
                          ? 'opacity-40 cursor-not-allowed text-[color:var(--text-secondary)] bg-transparent'
                          : 'cursor-pointer'
                      }
                      ${
                        !optionDisabled && isSelected
                          ? 'menu-item-selected'
                          : !optionDisabled
                            ? 'menu-item-interactive'
                            : ''
                      }
                    `}
                  >
                    <div className={`flex ${optionAllowWrap && option.description ? 'items-start' : 'items-center'}`}>
                      {option.icon && (
                        <span className={`mr-2.5 flex-shrink-0 inline-flex items-center ${isSelected ? 'text-[color:var(--menu-selected-text)]' : 'text-[color:var(--text-secondary)]'}`}>
                          {option.icon}
                        </span>
                      )}
                      <div className="flex min-w-0 flex-col">
                        <span
                          className={`block ${
                            optionAllowWrap
                              ? 'text-sm leading-5 whitespace-normal break-words'
                              : 'truncate'
                          } ${isSelected ? 'font-semibold' : 'font-normal'}`}
                        >
                          {option.label}
                        </span>
                        {option.description && (
                          <span
                            className={`block ${
                              optionAllowWrap
                                ? 'text-[11px] leading-4 whitespace-normal break-words'
                                : 'truncate text-xs'
                            } ${isSelected ? 'text-[color:var(--menu-selected-text)]' : 'text-[color:var(--text-secondary)]'}`}
                          >
                            {option.description}
                          </span>
                        )}
                      </div>
                    </div>

                    {isSelected && (
                      <span
                        className="absolute inset-y-0 right-0 flex items-center pr-4 text-[color:var(--menu-selected-text)]"
                        aria-hidden="true"
                      >
                        ✓
                      </span>
                    )}
                  </div>
                );
              })}
              {filteredOptions.length === 0 && (
                <div className="px-3 py-3 text-sm text-[color:var(--text-secondary)]">
                  {emptyMessage}
                </div>
              )}
            </div>
          </div>,
          portalTarget,
        )
      : null;

  return (
    <div className={`relative ${fitContent ? 'inline-block' : 'w-full space-y-1.5'} ${className}`} ref={containerRef}>
      {label && (
        <label className="block text-xs font-semibold uppercase tracking-wider text-[color:var(--text-secondary)]">
          {label}
          {required && <span className="text-purple-500 ml-1">*</span>}
        </label>
      )}

      <div className={fitContent ? 'inline-block' : 'relative w-full'}>
        <button
          type="button"
          ref={triggerRef}
          onClick={() => !disabled && setIsOpen(!isOpen)}
          onKeyDown={handleTriggerKeyDown}
          disabled={disabled}
          aria-label={label ?? (ariaLabel ? [ariaLabel, selectedOption?.label].filter(Boolean).join(': ') : placeholder)}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          className={`
            relative cursor-pointer text-left transition-all duration-200
            flex items-center ${fitContent ? 'w-auto gap-2' : showSelectionMark ? 'min-h-11 w-full justify-between gap-1 px-2' : 'w-full justify-between gap-3'}
            ${isSmall ? 'rounded-xl px-3 py-2 text-xs font-semibold' : showSelectionMark ? 'rounded-xl py-2 text-sm' : 'rounded-xl px-4 py-2.5 text-sm'}
            ${disabled ? 'cursor-not-allowed opacity-60 bg-[color:var(--surface-muted)]' : 'wiez-field-input'}
            ${isOpen ? 'wiez-field-input-active' : ''}
            ${
              error
                ? 'wiez-field-input-error'
                : ''
            }
          `}
        >
          <span
            className={`flex min-w-0 ${fitContent ? '' : 'flex-1'} ${selectedAllowWrap ? showSelectionMark ? 'items-start' : 'items-start pr-4' : 'items-center'} ${!selectedOption ? 'text-[color:var(--text-secondary)]' : 'text-[color:var(--text-primary)]'}`}
          >
            {selectedOption ? (
              <span className={`flex min-w-0 ${fitContent ? '' : 'flex-1'} gap-1.5 items-center ${showSelectionMark ? 'font-semibold' : ''}`}>
                {showSelectionMark && <span aria-hidden="true" className="shrink-0 text-[color:var(--menu-selected-text)]">✓</span>}
                {selectedOption.icon && (
                  <span className="flex-shrink-0 text-[color:var(--text-secondary)]">
                    {selectedOption.icon}
                  </span>
                )}
                <span
                  className={
                    selectedAllowWrap
                      ? 'block w-full whitespace-normal break-words text-xs leading-4'
                      : 'truncate'
                  }
                >
                  {selectedOption.label}
                </span>
              </span>
            ) : (
              <span
                className={
                  selectedAllowWrap
                    ? 'block w-full whitespace-normal break-words text-xs leading-4'
                    : 'truncate'
                }
              >
                {placeholder}
              </span>
            )}
          </span>
          <span aria-hidden="true" className={`pointer-events-none flex items-center justify-center shrink-0 w-6 h-6 rounded-lg bg-purple-500/10 dark:bg-white/10 text-purple-600 dark:text-purple-300 ${showSelectionMark ? '' : 'ml-2'}`}>
            <svg
              className={`w-3.5 h-3.5 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
            </svg>
          </span>
        </button>

        {dropdown}
      </div>
      {(reserveErrorSpace || error) && <div className="min-h-[1.25rem] mt-1 text-xs transition-opacity duration-150 flex items-start" aria-live="polite">
        {error ? (
          <p role="alert" className="text-xs font-medium text-rose-500 dark:text-rose-400 leading-4">{error}</p>
        ) : (
          <span className="invisible select-none pointer-events-none leading-4" aria-hidden="true">&nbsp;</span>
        )}
      </div>}
    </div>
  );
};

export default UniversalSelect;
