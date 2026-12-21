import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';

export interface SearchableSelectOption {
  value: string;
  label: string;
  sublabel?: string;
  keywords?: string;
}

interface SearchableSelectProps {
  id?: string;
  ariaLabel?: string;
  value: string;
  onChange: (value: string) => void;
  options: SearchableSelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyOption?: { value: string; label: string };
  disabled?: boolean;
  className?: string;
  size?: 'sm' | 'md';
}

export const SearchableSelect: React.FC<SearchableSelectProps> = ({
  id,
  ariaLabel,
  value,
  onChange,
  options,
  placeholder = 'Select an option…',
  searchPlaceholder = 'Type to search…',
  emptyOption,
  disabled = false,
  className = '',
  size = 'sm',
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const allOptions = useMemo<SearchableSelectOption[]>(() => {
    if (!emptyOption) return options;
    return [{ value: emptyOption.value, label: emptyOption.label }, ...options];
  }, [emptyOption, options]);

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allOptions;
    const tokens = q.split(/\s+/).filter(Boolean);
    return allOptions.filter((opt) => {
      const hay = `${opt.label} ${opt.sublabel ?? ''} ${opt.keywords ?? ''} ${opt.value}`.toLowerCase();
      return tokens.every((tok) => hay.includes(tok));
    });
  }, [allOptions, query]);

  const selectedOption = useMemo(
    () => allOptions.find((o) => o.value === value),
    [allOptions, value]
  );

  // Close when clicking outside
  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  // Focus search input when opening & reset highlight
  useEffect(() => {
    if (open) {
      setQuery('');
      const idx = Math.max(0, allOptions.findIndex((o) => o.value === value));
      setHighlightedIndex(idx);
      requestAnimationFrame(() => {
        searchInputRef.current?.focus();
      });
    }
  }, [open, allOptions, value]);

  // Keep highlighted index within filtered bounds
  useEffect(() => {
    if (highlightedIndex >= filteredOptions.length) {
      setHighlightedIndex(0);
    }
  }, [filteredOptions.length, highlightedIndex]);

  // Scroll highlighted option into view
  useEffect(() => {
    if (!open || !listRef.current) return;
    const item = listRef.current.children[highlightedIndex] as HTMLElement | undefined;
    item?.scrollIntoView({ block: 'nearest' });
  }, [highlightedIndex, open]);

  const handleSelect = (nextValue: string) => {
    onChange(nextValue);
    setOpen(false);
    setQuery('');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev + 1) % Math.max(1, filteredOptions.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        filteredOptions.length === 0 ? 0 : (prev - 1 + filteredOptions.length) % filteredOptions.length
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filteredOptions[highlightedIndex];
      if (target) handleSelect(target.value);
    } else if (e.key === 'Tab') {
      setOpen(false);
    }
  };

  const triggerPadding = size === 'md' ? 'px-3 py-2 text-[13px]' : 'px-2.5 py-1.5 text-[12px]';

  return (
    <div ref={containerRef} className={`relative ${className}`} onKeyDown={handleKeyDown}>
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => !disabled && setOpen((v) => !v)}
        className={`flex w-full items-center justify-between gap-2 rounded border bg-white text-left transition-colors ${triggerPadding} ${
          open
            ? 'border-[#0b6e82] ring-2 ring-[#0b6e82]/20'
            : 'border-[#b4c2d1] hover:border-[#0b6e82]'
        } ${disabled ? 'cursor-not-allowed bg-[#f1f5f9] opacity-60' : 'cursor-pointer'}`}
      >
        <span className={`truncate ${selectedOption ? 'text-[#102033]' : 'text-[#64748b]'}`}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-[#5d7087] transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-50 mt-1 min-w-[220px] overflow-hidden rounded-lg border border-[#b4c2d1] bg-white shadow-lg">
          {/* Live Search Header */}
          <div className="flex items-center gap-1.5 border-b border-[#e5ecf3] bg-[#f8fafc] px-2.5 py-1.5">
            <Search className="h-3.5 w-3.5 shrink-0 text-[#5d7087]" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setHighlightedIndex(0);
              }}
              placeholder={searchPlaceholder}
              className="w-full bg-transparent text-[12px] text-[#102033] placeholder-[#7a8ca3] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  searchInputRef.current?.focus();
                }}
                aria-label="Clear search"
                className="rounded p-0.5 text-[#5d7087] hover:bg-[#e2e8f0] hover:text-[#102033]"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          {/* Options List */}
          <ul
            ref={listRef}
            role="listbox"
            className="max-h-60 overflow-y-auto py-1 text-[12px]"
          >
            {filteredOptions.length === 0 ? (
              <li className="px-3 py-3 text-center text-[11px] text-[#5d7087]">
                No matches for &ldquo;{query}&rdquo;
              </li>
            ) : (
              filteredOptions.map((opt, idx) => {
                const isSelected = opt.value === value;
                const isHighlighted = idx === highlightedIndex;
                return (
                  <li
                    key={`${opt.value}-${idx}`}
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelect(opt.value);
                    }}
                    className={`flex cursor-pointer items-center justify-between gap-2 px-3 py-1.5 transition-colors ${
                      isHighlighted
                        ? 'bg-[#e6f4f7] text-[#085869]'
                        : isSelected
                        ? 'bg-[#f0fdf4] text-[#147a3d]'
                        : 'text-[#102033] hover:bg-[#f8fafc]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <span className={`block truncate ${isSelected ? 'font-semibold' : ''}`}>
                        {opt.label}
                      </span>
                      {opt.sublabel && (
                        <span className="block truncate text-[10px] text-[#5d7087]">
                          {opt.sublabel}
                        </span>
                      )}
                    </div>
                    {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-[#147a3d]" />}
                  </li>
                );
              })
            )}
          </ul>

          {/* Count footer for long lists */}
          {allOptions.length > 6 && (
            <div className="border-t border-[#e5ecf3] bg-[#f8fafc] px-2.5 py-1 text-[10px] text-[#5d7087]">
              Showing {filteredOptions.length} of {allOptions.length} options · ↑↓ to navigate, Enter to select
            </div>
          )}
        </div>
      )}
    </div>
  );
};
