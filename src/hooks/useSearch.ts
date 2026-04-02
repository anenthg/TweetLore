"use client";

import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import Fuse from "fuse.js";
import type { TweetRecord, SearchResult, SearchFilters } from "@/lib/types";

type ModelStatus = "idle" | "loading" | "ready" | "error";

interface SearchState {
  results: SearchResult[];
  isSearching: boolean;
  modelStatus: ModelStatus;
  modelProgress: string;
  error: string | null;
}

// Retweet score penalty — demote retweets in results since they're not your own content
const RT_PENALTY = 0.15;

export function useSearch(tweets: TweetRecord[]) {
  const [state, setState] = useState<SearchState>({
    results: [],
    isSearching: false,
    modelStatus: "idle",
    modelProgress: "",
    error: null,
  });

  const workerRef = useRef<Worker | null>(null);
  const fuseRef = useRef<Fuse<TweetRecord> | null>(null);

  // Build tweet ID → index map for fast lookup
  const tweetIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    tweets.forEach((t, i) => map.set(t.id, i));
    return map;
  }, [tweets]);

  // Initialize Fuse.js for keyword search using cleanText
  useEffect(() => {
    if (tweets.length === 0) return;
    fuseRef.current = new Fuse(tweets, {
      keys: [
        { name: "cleanText", weight: 0.7 },
        { name: "hashtags", weight: 0.2 },
        { name: "mentions.screenName", weight: 0.1 },
      ],
      threshold: 0.4,
      includeScore: true,
      minMatchCharLength: 2,
    });
  }, [tweets]);

  // Initialize Web Worker for semantic search
  useEffect(() => {
    if (tweets.length === 0) return;

    const worker = new Worker(
      new URL("../workers/search.worker.ts", import.meta.url),
      { type: "module" }
    );
    workerRef.current = worker;

    worker.onmessage = (
      e: MessageEvent<{
        type: string;
        status?: string;
        progress?: number;
        results?: { index: number; score: number }[];
        queryTime?: number;
        error?: string;
      }>
    ) => {
      const msg = e.data;

      if (msg.type === "init-progress") {
        setState((s) => ({
          ...s,
          modelStatus: "loading",
          modelProgress: msg.status || "",
        }));
      }

      if (msg.type === "init-done") {
        setState((s) => ({ ...s, modelStatus: "ready", modelProgress: "" }));
      }

      if (msg.type === "init-error") {
        setState((s) => ({
          ...s,
          modelStatus: "error",
          error: msg.error || "Failed to load model",
        }));
      }

      if (msg.type === "search-results") {
        const results: SearchResult[] = (msg.results || [])
          .map((r: { index: number; score: number }) => {
            const tweet = tweets[r.index];
            // Deprioritize retweets — they're not your own content
            const adjustedScore = tweet.isRetweet
              ? r.score - RT_PENALTY
              : r.score;
            return {
              tweet,
              score: adjustedScore,
              matchType: "semantic" as const,
            };
          })
          .sort((a: SearchResult, b: SearchResult) => b.score - a.score);
        setState((s) => ({ ...s, results, isSearching: false }));
      }

      if (msg.type === "search-error") {
        setState((s) => ({
          ...s,
          isSearching: false,
          error: msg.error || "Search failed",
        }));
      }
    };

    // Start loading model
    setState((s) => ({ ...s, modelStatus: "loading" }));
    worker.postMessage({ type: "init" });

    return () => worker.terminate();
  }, [tweets]);

  const search = useCallback(
    (
      query: string,
      mode: "semantic" | "keyword" | "hybrid",
      filters: SearchFilters
    ) => {
      if (!query.trim()) {
        setState((s) => ({ ...s, results: [], isSearching: false }));
        return;
      }

      // Build filter mask for semantic search
      const filterMask = tweets.map((t) => {
        if (filters.dateFrom && t.date < filters.dateFrom) return false;
        if (filters.dateTo && t.date > filters.dateTo) return false;
        if (filters.hasMedia && t.mediaFiles.length === 0) return false;
        if (filters.minLikes && t.favoriteCount < filters.minLikes)
          return false;
        return true;
      });

      if (mode === "keyword" || state.modelStatus !== "ready") {
        // Keyword search via Fuse.js
        if (!fuseRef.current) return;
        const fuseResults = fuseRef.current.search(query, { limit: 50 });
        const results: SearchResult[] = fuseResults
          .filter((r) => {
            const idx = tweetIndexMap.get(r.item.id);
            return idx !== undefined && filterMask[idx];
          })
          .map((r) => ({
            tweet: r.item,
            score: r.item.isRetweet
              ? (1 - (r.score || 0)) * (1 - RT_PENALTY)
              : 1 - (r.score || 0),
            matchType: "keyword" as const,
          }));

        setState((s) => ({ ...s, results, isSearching: false }));
        return;
      }

      if (mode === "semantic") {
        setState((s) => ({ ...s, isSearching: true }));
        workerRef.current?.postMessage({
          type: "search",
          query,
          topK: 50,
          filterMask,
        });
        return;
      }

      // Hybrid: keyword first, then semantic overlay
      const fuseResults = fuseRef.current?.search(query, { limit: 50 }) || [];
      const keywordMap = new Map<
        string,
        { score: number; tweet: TweetRecord }
      >();
      for (const r of fuseResults) {
        const idx = tweetIndexMap.get(r.item.id);
        if (idx !== undefined && filterMask[idx]) {
          keywordMap.set(r.item.id, {
            score: r.item.isRetweet
              ? (1 - (r.score || 0)) * (1 - RT_PENALTY)
              : 1 - (r.score || 0),
            tweet: r.item,
          });
        }
      }

      // Show keyword results immediately while semantic loads
      const keywordResults: SearchResult[] = [...keywordMap.values()].map(
        (r) => ({
          tweet: r.tweet,
          score: r.score,
          matchType: "keyword" as const,
        })
      );
      setState((s) => ({ ...s, results: keywordResults, isSearching: true }));

      // Fire semantic search
      workerRef.current?.postMessage({
        type: "search",
        query,
        topK: 50,
        filterMask,
      });
    },
    [tweets, state.modelStatus, tweetIndexMap]
  );

  return { ...state, search };
}
