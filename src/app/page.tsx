"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { Header } from "@/components/Header";
import { SearchBar } from "@/components/SearchBar";
import { FilterBar } from "@/components/FilterBar";
import { TweetCard } from "@/components/TweetCard";
import { MediaModal } from "@/components/MediaModal";
import { useSearch } from "@/hooks/useSearch";
import type { TweetRecord, ArchiveMeta, SearchFilters, SearchResult } from "@/lib/types";

export default function Home() {
  const [tweets, setTweets] = useState<TweetRecord[]>([]);
  const [meta, setMeta] = useState<ArchiveMeta | null>(null);
  const [filters, setFilters] = useState<SearchFilters>({});
  const [modalMedia, setModalMedia] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);

  // Load data
  useEffect(() => {
    Promise.all([
      fetch("/data/tweets.json").then((r) => r.json()),
      fetch("/data/meta.json").then((r) => r.json()),
    ])
      .then(([tweetsData, metaData]) => {
        setTweets(tweetsData);
        setMeta(metaData);
        setLoading(false);
      })
      .catch((err) => {
        console.error("Failed to load data:", err);
        setLoading(false);
      });
  }, []);

  const { results, isSearching, modelStatus, modelProgress, search, error } =
    useSearch(tweets);

  const yearRange = useMemo<[number, number]>(() => {
    if (!meta) return [2008, 2026];
    return [
      new Date(meta.dateRange.from).getFullYear(),
      new Date(meta.dateRange.to).getFullYear(),
    ];
  }, [meta]);

  const handleSearch = useCallback(
    (q: string, mode: "semantic" | "keyword" | "hybrid") => {
      setQuery(q);
      search(q, mode, filters);
    },
    [search, filters]
  );

  // Sort results based on filter
  const sortedResults = useMemo(() => {
    const sorted = [...results];
    if (filters.sortBy === "date-desc") {
      sorted.sort((a, b) => b.tweet.timestamp - a.tweet.timestamp);
    } else if (filters.sortBy === "date-asc") {
      sorted.sort((a, b) => a.tweet.timestamp - b.tweet.timestamp);
    } else if (filters.sortBy === "likes") {
      sorted.sort(
        (a, b) => b.tweet.favoriteCount - a.tweet.favoriteCount
      );
    }
    return sorted;
  }, [results, filters.sortBy]);

  // Browse mode: show recent tweets when no query
  const displayTweets = useMemo<SearchResult[]>(() => {
    if (query.trim()) return sortedResults;

    // No query — show all tweets (filtered)
    let browseTweets = tweets;
    if (filters.dateFrom)
      browseTweets = browseTweets.filter((t) => t.date >= filters.dateFrom!);
    if (filters.dateTo)
      browseTweets = browseTweets.filter((t) => t.date <= filters.dateTo!);
    if (filters.hasMedia)
      browseTweets = browseTweets.filter((t) => t.mediaFiles.length > 0);

    if (filters.sortBy === "date-asc") {
      browseTweets = [...browseTweets].sort(
        (a, b) => a.timestamp - b.timestamp
      );
    } else if (filters.sortBy === "likes") {
      browseTweets = [...browseTweets].sort(
        (a, b) => b.favoriteCount - a.favoriteCount
      );
    }
    // default: date-desc (already sorted from ingestion)

    return browseTweets.slice(0, 100).map((t) => ({
      tweet: t,
      score: 0,
      matchType: "keyword" as const,
    }));
  }, [query, sortedResults, tweets, filters]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center">
          <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-2 border-zinc-700 border-t-blue-500" />
          <p className="text-zinc-400">Loading archive...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Header meta={meta} />
      <SearchBar
        onSearch={handleSearch}
        modelStatus={modelStatus}
        modelProgress={modelProgress}
        isSearching={isSearching}
        resultCount={sortedResults.length}
      />
      <FilterBar
        filters={filters}
        onChange={setFilters}
        yearRange={yearRange}
      />

      {error && (
        <div className="mx-auto max-w-4xl px-6 pb-4">
          <p className="text-sm text-red-400">{error}</p>
        </div>
      )}

      <main className="flex-1">
        {displayTweets.length === 0 && query.trim() && !isSearching ? (
          <div className="py-20 text-center text-zinc-500">
            No tweets found for &ldquo;{query}&rdquo;
          </div>
        ) : (
          <div>
            {!query.trim() && (
              <div className="mx-auto max-w-4xl px-6 pb-2 text-xs text-zinc-500">
                Showing recent tweets. Type to search.
              </div>
            )}
            {displayTweets.map((result) => (
              <TweetCard
                key={result.tweet.id}
                tweet={result.tweet}
                score={query.trim() ? result.score : undefined}
                matchType={query.trim() ? result.matchType : undefined}
                onMediaClick={setModalMedia}
              />
            ))}
          </div>
        )}
      </main>

      <footer className="border-t border-zinc-800 py-4 text-center text-xs text-zinc-600">
        Built with TweetLore &middot; All data stays in your browser
      </footer>

      <MediaModal filename={modalMedia} onClose={() => setModalMedia(null)} />
    </div>
  );
}
