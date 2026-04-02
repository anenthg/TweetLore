"use client";

import type { SearchFilters } from "@/lib/types";

interface FilterBarProps {
  filters: SearchFilters;
  onChange: (filters: SearchFilters) => void;
  yearRange: [number, number];
}

export function FilterBar({ filters, onChange, yearRange }: FilterBarProps) {
  const [minYear, maxYear] = yearRange;

  return (
    <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-3 px-6 pb-4">
      <label className="flex items-center gap-2 text-xs text-zinc-400">
        <span>From</span>
        <select
          value={
            filters.dateFrom
              ? new Date(filters.dateFrom).getFullYear()
              : minYear
          }
          onChange={(e) =>
            onChange({
              ...filters,
              dateFrom:
                Number(e.target.value) === minYear
                  ? undefined
                  : `${e.target.value}-01-01T00:00:00.000Z`,
            })
          }
          className="rounded border border-zinc-700 bg-zinc-800 px-2 py-1 text-xs text-zinc-300"
        >
          {Array.from({ length: maxYear - minYear + 1 }, (_, i) => (
            <option key={minYear + i} value={minYear + i}>
              {minYear + i}
            </option>
          ))}
        </select>
      </label>

      <label className="flex items-center gap-2 text-xs text-zinc-400">
        <span>To</span>
        <select
          value={
            filters.dateTo ? new Date(filters.dateTo).getFullYear() : maxYear
          }
          onChange={(e) =>
            onChange({
              ...filters,
              dateTo:
                Number(e.target.value) === maxYear
                  ? undefined
                  : `${e.target.value}-12-31T23:59:59.999Z`,
            })
          }
          className="rounded border border-zinc-700 bg-zinc-800 px-2 py-1 text-xs text-zinc-300"
        >
          {Array.from({ length: maxYear - minYear + 1 }, (_, i) => (
            <option key={minYear + i} value={minYear + i}>
              {minYear + i}
            </option>
          ))}
        </select>
      </label>

      <button
        onClick={() => onChange({ ...filters, hasMedia: !filters.hasMedia })}
        className={`rounded-lg px-3 py-1 text-xs font-medium transition ${
          filters.hasMedia
            ? "bg-blue-600 text-white"
            : "bg-zinc-800 text-zinc-400 hover:text-zinc-300"
        }`}
      >
        Has media
      </button>

      <label className="flex items-center gap-2 text-xs text-zinc-400">
        <span>Sort</span>
        <select
          value={filters.sortBy || "relevance"}
          onChange={(e) =>
            onChange({
              ...filters,
              sortBy: e.target.value as SearchFilters["sortBy"],
            })
          }
          className="rounded border border-zinc-700 bg-zinc-800 px-2 py-1 text-xs text-zinc-300"
        >
          <option value="relevance">Relevance</option>
          <option value="date-desc">Newest first</option>
          <option value="date-asc">Oldest first</option>
          <option value="likes">Most liked</option>
        </select>
      </label>
    </div>
  );
}
