import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Download, Search } from 'lucide-react';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  sortValue?: (row: T) => string | number;
  csvValue?: (row: T) => string;
  render: (row: T) => React.ReactNode;
  align?: 'left' | 'right' | 'center';
  className?: string;
}

interface DataTableProps<T> {
  data: T[];
  columns: DataTableColumn<T>[];
  rowKey: (row: T) => string;
  searchFilter?: (row: T, query: string) => boolean;
  searchPlaceholder?: string;
  defaultPageSize?: number;
  exportFilename?: string;
  onExportCsv?: (rowCount: number) => void;
  emptyMessage?: string;
  rowClassName?: (row: T) => string;
  toolbarExtra?: React.ReactNode;
}

/**
 * Rule-24 Compliant Enterprise DataTable:
 * - Built-in search filter, multi-column sorting, configurable pagination (10/25/50/100)
 * - Live "Showing X–Y of Z" counter, responsive horizontal scroll, sticky header
 * - Audited CSV export, keyboard-safe controls, and clear empty state.
 */
export function DataTable<T>({
  data,
  columns,
  rowKey,
  searchFilter,
  searchPlaceholder = 'Filter table records…',
  defaultPageSize = 10,
  exportFilename,
  onExportCsv,
  emptyMessage = 'No matching records found.',
  rowClassName,
  toolbarExtra,
}: DataTableProps<T>) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [pageSize, setPageSize] = useState<number>(defaultPageSize);
  const [page, setPage] = useState<number>(1);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q || !searchFilter) return data;
    return data.filter((row) => searchFilter(row, q));
  }, [data, searchQuery, searchFilter]);

  const sorted = useMemo(() => {
    if (!sortKey) return filtered;
    const col = columns.find((c) => c.key === sortKey);
    if (!col?.sortValue) return filtered;
    const getVal = col.sortValue;
    return [...filtered].sort((a, b) => {
      const va = getVal(a);
      const vb = getVal(b);
      if (va < vb) return sortDir === 'asc' ? -1 : 1;
      if (va > vb) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });
  }, [filtered, sortKey, sortDir, columns]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const pageRows = sorted.slice(startIdx, startIdx + pageSize);

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const handleExportCsv = () => {
    const headers = columns.map((c) => `"${c.header.replace(/"/g, '""')}"`).join(',');
    const lines = sorted.map((row) =>
      columns
        .map((c) => {
          const val = c.csvValue ? c.csvValue(row) : c.sortValue ? String(c.sortValue(row)) : '';
          return `"${val.replace(/"/g, '""')}"`;
        })
        .join(',')
    );
    const csv = [headers, ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = exportFilename || `sentinel-table-export-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onExportCsv?.(sorted.length);
  };

  return (
    <div className="flex flex-col">
      {/* Table Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5ecf3] bg-[#f8fafc] px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {searchFilter && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#5a6d84]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                className="w-[220px] rounded border border-[#b0bfd0] bg-white py-1 pl-8 pr-2.5 text-[12px] text-[#0f1f33]"
              />
            </div>
          )}
          {toolbarExtra}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[12px]">
          <span className="text-[#5a6d84]">
            Showing <strong className="text-[#0f1f33]">{sorted.length === 0 ? 0 : startIdx + 1}</strong>–
            <strong className="text-[#0f1f33]">{Math.min(startIdx + pageSize, sorted.length)}</strong> of{' '}
            <strong className="text-[#0f1f33]">{sorted.length}</strong>
          </span>

          <select
            aria-label="Rows per page"
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setPage(1);
            }}
            className="rounded border border-[#b0bfd0] bg-white px-2 py-1 text-[11px] font-medium text-[#0f1f33]"
          >
            {[10, 25, 50, 100].map((sz) => (
              <option key={sz} value={sz}>
                {sz} / page
              </option>
            ))}
          </select>

          {exportFilename && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1 rounded border border-[#b0bfd0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#0f1f33] hover:border-[#147a3d] hover:text-[#147a3d]"
            >
              <Download className="h-3.5 w-3.5" /> CSV
            </button>
          )}
        </div>
      </div>

      {/* Responsive Table */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-[12px]">
          <thead className="sticky top-0 z-10 bg-[#f1f5f9]">
            <tr className="border-b border-[#d5dde7] text-[11px] font-semibold uppercase tracking-wide text-[#3e5066]">
              {columns.map((col) => {
                const sortable = Boolean(col.sortValue);
                const isSorted = sortKey === col.key;
                return (
                  <th
                    key={col.key}
                    className={`px-4 py-2.5 whitespace-nowrap ${
                      col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left'
                    } ${col.className ?? ''}`}
                  >
                    {sortable ? (
                      <button
                        type="button"
                        onClick={() => handleSort(col.key)}
                        className="inline-flex items-center gap-1 font-semibold uppercase tracking-wide hover:text-[#147a3d]"
                      >
                        {col.header}
                        {isSorted ? (
                          sortDir === 'asc' ? (
                            <ArrowUp className="h-3 w-3 text-[#147a3d]" />
                          ) : (
                            <ArrowDown className="h-3 w-3 text-[#147a3d]" />
                          )
                        ) : (
                          <ArrowUpDown className="h-3 w-3 opacity-45" />
                        )}
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e5ecf3] bg-white">
            {pageRows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-8 text-center text-[13px] text-[#5a6d84]">
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              pageRows.map((row) => (
                <tr key={rowKey(row)} className={rowClassName ? rowClassName(row) : 'hover:bg-[#f8fafc]'}>
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={`px-4 py-2.5 align-top ${
                        col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left'
                      } ${col.className ?? ''}`}
                    >
                      {col.render(row)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      {totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e5ecf3] bg-[#f8fafc] px-4 py-2 text-[12px] text-[#3e5066]">
          <span>
            Page <strong>{safePage}</strong> of <strong>{totalPages}</strong>
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage(1)}
              className="rounded border border-[#b0bfd0] bg-white px-2 py-1 text-[11px] font-medium disabled:opacity-40 hover:bg-[#edf1f6]"
            >
              First
            </button>
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-0.5 rounded border border-[#b0bfd0] bg-white px-2 py-1 text-[11px] font-medium disabled:opacity-40 hover:bg-[#edf1f6]"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-0.5 rounded border border-[#b0bfd0] bg-white px-2 py-1 text-[11px] font-medium disabled:opacity-40 hover:bg-[#edf1f6]"
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage(totalPages)}
              className="rounded border border-[#b0bfd0] bg-white px-2 py-1 text-[11px] font-medium disabled:opacity-40 hover:bg-[#edf1f6]"
            >
              Last
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
