import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import SearchField from '@/components/SearchField';
import useDebounce from '@/hooks/useDebounce';
import { useSearchAudienceScope } from '@/hooks/useSearchAudienceScope';
import useSearchSuggestions from '@/hooks/useSearchSuggestions';
import { getRecentSearches, storeRecentSearch } from '@/lib/searchHistory';
import { buildSearchHref, resolveSearchResultRoute } from '@/lib/searchRouting';
import SearchSuggestionDropdown, {
  flattenSuggestionEntries,
  type SearchSuggestionEntry,
} from './SearchSuggestionDropdown';

const globalShortcutSubscribers: Array<() => void> = [];
let removeGlobalShortcutListener: (() => void) | null = null;

function subscribeGlobalSearchShortcut(callback: () => void) {
  globalShortcutSubscribers.push(callback);

  if (!removeGlobalShortcutListener) {
    const listener = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        const latest = globalShortcutSubscribers[globalShortcutSubscribers.length - 1];
        latest?.();
      }
    };

    document.addEventListener('keydown', listener);
    removeGlobalShortcutListener = () => {
      document.removeEventListener('keydown', listener);
      removeGlobalShortcutListener = null;
    };
  }

  return () => {
    const index = globalShortcutSubscribers.lastIndexOf(callback);
    if (index >= 0) {
      globalShortcutSubscribers.splice(index, 1);
    }

    if (globalShortcutSubscribers.length === 0) {
      removeGlobalShortcutListener?.();
    }
  };
}

interface SearchBarWithSuggestionsProps {
  placeholder?: string;
  className?: string;
  brandId?: string;
  initialValue?: string;
  showShortcutHint?: boolean;
  enableGlobalShortcut?: boolean;
  collapsible?: boolean;
  onValueChange?: (value: string) => void;
  onSubmitQuery?: (query: string) => void;
  onClearQuery?: () => void;
  onNavigate?: (href: string) => void;
}

const SearchBarForAudience: React.FC<SearchBarWithSuggestionsProps & { audience: string | null }> = ({
  audience,
  placeholder = 'Search products, brands, styles...',
  className,
  brandId,
  initialValue = '',
  enableGlobalShortcut = true,
  collapsible = true,
  onValueChange,
  onSubmitQuery,
  onClearQuery,
  onNavigate,
}) => {
  const navigate = useNavigate();
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [value, setValue] = useState(initialValue);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [localRecent, setLocalRecent] = useState<string[]>(() => getRecentSearches(audience));
  const dropdownId = useId().replace(/:/g, '-');
  const debouncedValue = useDebounce(value, 180);
  const { suggestions, isLoading, error: suggestError } = useSearchSuggestions(debouncedValue, {
    enabled: open && audience !== null,
    audience,
    brandId,
  });

  useEffect(() => {
    setValue(initialValue);
  }, [initialValue]);

  useEffect(() => {
    const handleMouseDown = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setOpen(false);
        setActiveIndex(-1);
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    return () => document.removeEventListener('mousedown', handleMouseDown);
  }, []);

  useEffect(() => {
    if (!enableGlobalShortcut) {
      return;
    }

    return subscribeGlobalSearchShortcut(() => {
      inputRef.current?.focus();
      setOpen(true);
    });
  }, [enableGlobalShortcut]);

  const entries = useMemo(
    () => flattenSuggestionEntries(suggestions, localRecent, value),
    [localRecent, suggestions, value],
  );

  useEffect(() => {
    if (activeIndex >= entries.length) {
      setActiveIndex(-1);
    }
  }, [activeIndex, entries.length]);

  const activeDescendantId =
    open && activeIndex >= 0 && activeIndex < entries.length
      ? `${dropdownId}-option-${activeIndex}`
      : undefined;

  const runSearch = (query: string) => {
    const next = query.trim();
    if (!next) {
      return;
    }
    storeRecentSearch(next, audience);
    setLocalRecent(getRecentSearches(audience));
    setOpen(false);
    setActiveIndex(-1);
    if (onSubmitQuery) {
      onSubmitQuery(next);
      return;
    }
    navigate(buildSearchHref(next));
  };

  const handleSelect = (entry: SearchSuggestionEntry) => {
    if (entry.kind === 'search' || entry.kind === 'recent' || entry.kind === 'trending') {
      setValue(entry.query || entry.label);
      runSearch(entry.query || entry.label);
      return;
    }

    if (entry.query) {
      storeRecentSearch(entry.query, audience);
      setLocalRecent(getRecentSearches(audience));
    }
    setOpen(false);
    setActiveIndex(-1);
    if (entry.kind === 'item' && entry.item) {
      const route = resolveSearchResultRoute(entry.item, value);
      if (onNavigate) {
        onNavigate(route.to);
        return;
      }
      navigate(route.to, route.state ? { state: route.state } : undefined);
      return;
    }
    if (onNavigate) {
      onNavigate(entry.href);
      return;
    }
    navigate(entry.href);
  };

  return (
    <div ref={wrapperRef} className={`relative w-full ${className || ''}`}>
      <SearchField
        inputRef={inputRef}
        value={value}
        onChange={(next) => {
          setValue(next);
          onValueChange?.(next);
          setOpen(true);
          setActiveIndex(-1);
        }}
        onSearch={(next) => {
          setValue(next);
        }}
        onFocus={() => { setLocalRecent(getRecentSearches(audience)); setOpen(true); }}
        onSubmit={() => runSearch(value)}
        onClear={() => {
          setValue('');
          inputRef.current?.focus();
          setOpen(!onClearQuery);
          setActiveIndex(-1);
          onClearQuery?.();
        }}
        isLoading={isLoading}
        placeholder={placeholder}
        showFilter={false}
        ariaLabel="Global search"
        ariaAutocomplete="list"
        ariaControls={dropdownId}
        ariaActiveDescendant={activeDescendantId}
        ariaExpanded={open}
        collapsible={collapsible}
        submitOnEnter={false}
        className="!max-w-none"
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            if (open) {
              event.preventDefault();
              setOpen(false);
              setActiveIndex(-1);
            }
            return;
          }

          if (event.key === 'Enter') {
            event.preventDefault();
            const activeEntry = open && activeIndex >= 0 ? entries[activeIndex] : undefined;
            if (activeEntry) {
              handleSelect(activeEntry);
            } else {
              runSearch(value);
            }
            return;
          }

          if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && !open) {
            event.preventDefault();
            // Reopen without selecting stale entries from a disabled request.
            setLocalRecent(getRecentSearches(audience));
            setOpen(true);
            setActiveIndex(-1);
            return;
          }

          if (!open || entries.length === 0) {
            return;
          }

          if (event.key === 'ArrowDown') {
            event.preventDefault();
            setActiveIndex((current) => (current + 1) % entries.length);
          } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            setActiveIndex((current) => (current <= 0 ? entries.length - 1 : current - 1));
          }
        }}
      />

      <SearchSuggestionDropdown
        dropdownId={dropdownId}
        suggestions={suggestions}
        localRecent={localRecent}
        query={value}
        activeIndex={activeIndex}
        open={open}
        isLoading={isLoading}
        onSelect={handleSelect}
        error={suggestError}
      />

      <div className="sr-only" aria-live="polite">
        {open ? `${entries.length} suggestions available` : ''}
      </div>
    </div>
  );
};

const SearchBarWithSuggestions: React.FC<SearchBarWithSuggestionsProps> = props => {
  const audience = useSearchAudienceScope();
  return <SearchBarForAudience key={audience ?? 'resolving'} audience={audience} {...props} />;
};

export default SearchBarWithSuggestions;
