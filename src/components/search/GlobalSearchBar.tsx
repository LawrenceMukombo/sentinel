import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CornerDownLeft, Search, ShieldCheck, X } from 'lucide-react';
import { useSentinel } from '../../context/SentinelContext';
import {
  type GlobalSearchCategory,
  type GlobalSearchResult,
  runGlobalSearch,
} from '../../services/globalSearch';
import { StatusChip } from '../ui/StatusChip';

const CATEGORIES: Array<'ALL' | GlobalSearchCategory> = [
  'ALL',
  'Case',
  'Suspect / Subject',
  'Evidence',
  'GSB Request',
  'GSB Contract',
  'Task',
  'Approval',
  'Security Alert',
  'Audit Event',
];

export const GlobalSearchBar: React.FC = () => {
  const {
    currentUser,
    cases,
    subjects,
    evidence,
    tasks,
    gsbContracts,
    partnerRequests,
    approvals,
    auditEvents,
    suspiciousAlerts,
    setActiveView,
    setSelectedCaseId,
    setSelectedSubjectId,
    setSelectedEvidenceId,
    setPreselectedGsbCaseId,
    logAuditEvent,
  } = useSentinel();

  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | GlobalSearchCategory>('ALL');
  const [open, setOpen] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(0);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Ctrl+K / Cmd+K global shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(true);
        inputRef.current?.focus();
      } else if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Close on click outside
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const allResults = useMemo(
    () =>
      runGlobalSearch({
        query,
        currentUser,
        cases,
        subjects,
        evidence,
        tasks,
        gsbContracts,
        partnerRequests,
        approvals,
        auditEvents,
        suspiciousAlerts,
        limit: 25,
      }),
    [
      query,
      currentUser,
      cases,
      subjects,
      evidence,
      tasks,
      gsbContracts,
      partnerRequests,
      approvals,
      auditEvents,
      suspiciousAlerts,
    ]
  );

  const filteredResults = useMemo(
    () =>
      categoryFilter === 'ALL'
        ? allResults
        : allResults.filter((r) => r.category === categoryFilter),
    [allResults, categoryFilter]
  );

  useEffect(() => {
    setHighlightedIdx(0);
  }, [query, categoryFilter]);

  const handleSelect = (res: GlobalSearchResult) => {
    logAuditEvent({
      action: 'SEARCH_EXECUTED',
      recordType: 'System',
      recordRef: res.reference,
      purpose: `Global search selection (${res.category} — ${res.matchQuality})`,
      outcome: 'Allowed',
      details: `Query="${query.trim()}" matched ${res.category} ${res.reference} on field "${res.matchedField}".`,
    });

    if (res.targetCaseId) {
      setSelectedCaseId(res.targetCaseId);
      setPreselectedGsbCaseId(res.targetCaseId);
    }
    if (res.targetSubjectId) {
      setSelectedSubjectId(res.targetSubjectId);
    }
    if (res.targetEvidenceId) {
      setSelectedEvidenceId(res.targetEvidenceId);
    }
    setActiveView(res.targetView);
    setOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open || filteredResults.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIdx((i) => Math.min(filteredResults.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filteredResults[highlightedIdx];
      if (target) handleSelect(target);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full max-w-[460px]">
      <div className="relative flex items-center">
        <Search className="pointer-events-none absolute left-2.5 h-4 w-4 text-[#5d7087]" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          aria-label="Global database search across cases, suspects, evidence, GSB requests, and audit events"
          placeholder="Global search: suspect, MO, case, NRC, plate, hash, GSB… (Ctrl+K)"
          className="w-full rounded-md border border-[#b4c2d1] bg-[#f8fafc] py-1.5 pl-8 pr-8 text-[12px] text-[#102033] placeholder:text-[#5d7087] focus:border-[#0b6e82] focus:bg-white"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              inputRef.current?.focus();
            }}
            aria-label="Clear global search"
            className="absolute right-2 rounded p-0.5 text-[#5d7087] hover:bg-[#eef2f6] hover:text-[#102033]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {open && query.trim().length >= 2 && (
        <div
          role="listbox"
          className="absolute left-0 right-0 top-full z-50 mt-1.5 overflow-hidden rounded-lg border border-[#b4c2d1] bg-white shadow-xl"
        >
          {/* Category Filter Pills */}
          <div className="flex items-center gap-1 overflow-x-auto border-b border-[#e5ecf3] bg-[#f8fafc] px-2.5 py-2">
            {CATEGORIES.map((cat) => {
              const count =
                cat === 'ALL'
                  ? allResults.length
                  : allResults.filter((r) => r.category === cat).length;
              if (cat !== 'ALL' && count === 0) return null;
              const active = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`whitespace-nowrap rounded px-2 py-0.5 text-[11px] font-medium ${
                    active
                      ? 'bg-[#0b6e82] text-white'
                      : 'border border-[#d6dfe8] bg-white text-[#43556a] hover:bg-[#eef2f6]'
                  }`}
                >
                  {cat} ({count})
                </button>
              );
            })}
          </div>

          {filteredResults.length === 0 ? (
            <div className="p-5 text-center text-[12px] text-[#5d7087]">
              No entitled records match "<strong className="text-[#102033]">{query}</strong>".
              <p className="mt-1 text-[11px]">
                Try a name, alias, case/evidence ref, vehicle plate, MO keyword, location, or GSB request ID.
              </p>
            </div>
          ) : (
            <ul className="max-h-[420px] divide-y divide-[#e5ecf3] overflow-y-auto">
              {filteredResults.map((res, idx) => {
                const active = idx === highlightedIdx;
                return (
                  <li key={res.id}>
                    <button
                      type="button"
                      onMouseEnter={() => setHighlightedIdx(idx)}
                      onClick={() => handleSelect(res)}
                      className={`w-full px-3.5 py-2.5 text-left transition-colors ${
                        active ? 'bg-[#e6f4f7]' : 'hover:bg-[#f8fafc]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5">
                          <StatusChip label={res.category} tone="accent" />
                          <span className="font-mono text-[11px] font-semibold text-[#0b6e82]">
                            {res.reference}
                          </span>
                        </div>
                        <StatusChip
                          label={res.matchQuality}
                          tone={
                            res.matchQuality === 'Exact Match'
                              ? 'success'
                              : res.matchQuality === 'Strong Match'
                              ? 'info'
                              : 'warning'
                          }
                        />
                      </div>
                      <p className="mt-1 truncate text-[12px] font-semibold text-[#102033]">
                        {res.title}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-[#43556a]">
                        <span className="font-medium text-[#085869]">{res.matchedField}:</span>{' '}
                        {res.matchedSnippet}
                      </p>
                      <div className="mt-0.5 flex items-center justify-between text-[10px] text-[#5d7087]">
                        <span className="truncate">{res.subtitle}</span>
                        {active && (
                          <span className="inline-flex items-center gap-0.5 font-medium text-[#0b6e82]">
                            Open <CornerDownLeft className="h-3 w-3" />
                          </span>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="flex items-center justify-between border-t border-[#e5ecf3] bg-[#f8fafc] px-3 py-1.5 text-[10px] text-[#5d7087]">
            <span className="flex items-center gap-1">
              <ShieldCheck className="h-3 w-3 text-[#0b6e82]" />
              RBAC + ABAC scoped · Near-exact fuzzy matching enabled · Audited
            </span>
            <span>↑↓ Navigate · Enter Open · Esc Close</span>
          </div>
        </div>
      )}
    </div>
  );
};
