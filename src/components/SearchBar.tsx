"use client";

import { useState, useRef, useEffect } from "react";

type SearchMode = "semantic" | "keyword" | "hybrid";

interface SearchBarProps {
  onSearch: (query: string, mode: SearchMode) => void;
  modelStatus: "idle" | "loading" | "ready" | "error";
  modelProgress: string;
  isSearching: boolean;
  resultCount: number;
}

export function SearchBar({
  onSearch,
  modelStatus,
  modelProgress,
  isSearching,
  resultCount,
}: SearchBarProps) {
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<SearchMode>("hybrid");
  const inputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleChange = (value: string) => {
    setQuery(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      onSearch(value, mode);
    }, 300);
  };

  const handleModeChange = (newMode: SearchMode) => {
    setMode(newMode);
    if (query.trim()) {
      onSearch(query, newMode);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-6 pt-8 pb-4">
      <div className="relative">
        <svg
          className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-zinc-500"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
          />
        </svg>
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => handleChange(e.target.value)}
          placeholder="Search your tweets... try 'projects I built' or 'hackathon'"
          className="w-full rounded-xl border border-zinc-700 bg-zinc-900 py-3 pr-4 pl-12 text-white placeholder-zinc-500 transition focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
        {isSearching && (
          <div className="absolute top-1/2 right-4 -translate-y-1/2">
            <div className="h-5 w-5 animate-spin rounded-full border-2 border-zinc-600 border-t-blue-500" />
          </div>
        )}
      </div>

      <div className="mt-3 flex items-center justify-between">
        <div className="flex gap-1">
          {(["hybrid", "semantic", "keyword"] as const).map((m) => (
            <button
              key={m}
              onClick={() => handleModeChange(m)}
              className={`rounded-lg px-3 py-1 text-xs font-medium transition ${
                mode === m
                  ? "bg-blue-600 text-white"
                  : "bg-zinc-800 text-zinc-400 hover:text-zinc-300"
              }`}
            >
              {m.charAt(0).toUpperCase() + m.slice(1)}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 text-xs text-zinc-500">
          {query.trim() && !isSearching && (
            <span>{resultCount} results</span>
          )}
          {modelStatus === "loading" && (
            <span className="flex items-center gap-1.5">
              <div className="h-2 w-2 animate-pulse rounded-full bg-yellow-500" />
              {modelProgress || "Loading AI model..."}
            </span>
          )}
          {modelStatus === "ready" && (
            <span className="flex items-center gap-1.5">
              <div className="h-2 w-2 rounded-full bg-green-500" />
              AI ready
            </span>
          )}
          {modelStatus === "error" && (
            <span className="flex items-center gap-1.5">
              <div className="h-2 w-2 rounded-full bg-red-500" />
              AI unavailable (keyword only)
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
