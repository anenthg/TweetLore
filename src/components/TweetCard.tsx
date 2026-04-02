"use client";

import { useState } from "react";
import type { TweetRecord } from "@/lib/types";

interface TweetCardProps {
  tweet: TweetRecord;
  score?: number;
  matchType?: "semantic" | "keyword" | "hybrid";
  onMediaClick?: (filename: string) => void;
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function linkifyText(text: string, tweet: TweetRecord): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;

  // Simple regex to find @mentions, #hashtags, and URLs
  const regex =
    /(@\w+)|(#\w+)|(https?:\/\/[^\s]+)/g;
  let match;

  while ((match = regex.exec(text)) !== null) {
    // Text before match
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }

    const value = match[0];
    if (value.startsWith("@")) {
      const screenName = value.slice(1);
      parts.push(
        <a
          key={match.index}
          href={`https://x.com/${screenName}`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-blue-400 hover:underline"
        >
          {value}
        </a>
      );
    } else if (value.startsWith("#")) {
      parts.push(
        <span key={match.index} className="text-blue-400">
          {value}
        </span>
      );
    } else {
      // URL — find expanded version
      const urlObj = tweet.urls.find(
        (u) => value.includes(u.display) || u.expanded === value
      );
      parts.push(
        <a
          key={match.index}
          href={urlObj?.expanded || value}
          target="_blank"
          rel="noopener noreferrer"
          className="text-blue-400 hover:underline"
        >
          {urlObj?.display || value}
        </a>
      );
    }

    lastIndex = match.index + value.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts;
}

export function TweetCard({
  tweet,
  score,
  matchType,
  onMediaClick,
}: TweetCardProps) {
  const [imgError, setImgError] = useState<Set<string>>(new Set());

  const mediaCount = tweet.mediaFiles.length;
  const gridClass =
    mediaCount === 1
      ? "grid-cols-1"
      : mediaCount === 2
        ? "grid-cols-2"
        : "grid-cols-2";

  return (
    <article className="border-b border-zinc-800 px-6 py-4 transition hover:bg-zinc-900/50">
      <div className="mx-auto max-w-4xl">
        {/* Score badge */}
        {score !== undefined && (
          <div className="mb-2 flex items-center gap-2">
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                matchType === "semantic"
                  ? "bg-purple-900/50 text-purple-300"
                  : "bg-blue-900/50 text-blue-300"
              }`}
            >
              {matchType === "semantic" ? "AI" : "Keyword"}{" "}
              {(score * 100).toFixed(0)}%
            </span>
          </div>
        )}

        {/* Tweet text */}
        <p className="leading-relaxed whitespace-pre-wrap text-zinc-200">
          {linkifyText(tweet.text, tweet)}
        </p>

        {/* Media grid */}
        {mediaCount > 0 && (
          <div className={`mt-3 grid gap-1 overflow-hidden rounded-xl ${gridClass}`}>
            {tweet.mediaFiles.map((media) =>
              imgError.has(media.filename) ? null : media.filename.endsWith(
                  ".mp4"
                ) ? (
                <video
                  key={media.filename}
                  src={`/media/${media.filename}`}
                  controls
                  preload="metadata"
                  className="w-full rounded-xl bg-zinc-800"
                  style={{
                    aspectRatio:
                      media.width && media.height
                        ? `${media.width}/${media.height}`
                        : undefined,
                  }}
                />
              ) : (
                <img
                  key={media.filename}
                  src={`/media/${media.filename}`}
                  alt=""
                  loading="lazy"
                  className="w-full cursor-pointer rounded-xl bg-zinc-800 object-cover"
                  style={{
                    aspectRatio:
                      media.width && media.height
                        ? `${media.width}/${media.height}`
                        : undefined,
                    maxHeight: mediaCount === 1 ? "400px" : "200px",
                  }}
                  onClick={() => onMediaClick?.(media.filename)}
                  onError={() =>
                    setImgError((s) => new Set(s).add(media.filename))
                  }
                />
              )
            )}
          </div>
        )}

        {/* Footer: date, engagement, source */}
        <div className="mt-2 flex items-center gap-4 text-xs text-zinc-500">
          <time>{formatDate(tweet.date)}</time>

          {tweet.favoriteCount > 0 && (
            <span className="flex items-center gap-1">
              <svg
                className="h-3.5 w-3.5"
                fill="currentColor"
                viewBox="0 0 24 24"
              >
                <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
              </svg>
              {tweet.favoriteCount}
            </span>
          )}

          {tweet.retweetCount > 0 && (
            <span className="flex items-center gap-1">
              <svg
                className="h-3.5 w-3.5"
                fill="currentColor"
                viewBox="0 0 24 24"
              >
                <path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z" />
              </svg>
              {tweet.retweetCount}
            </span>
          )}

          <span>{tweet.source}</span>

          <a
            href={`https://x.com/i/status/${tweet.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="ml-auto text-zinc-600 hover:text-zinc-400"
          >
            View on X
          </a>
        </div>
      </div>
    </article>
  );
}
