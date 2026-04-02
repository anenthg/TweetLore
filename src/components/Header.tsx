"use client";

import type { ArchiveMeta } from "@/lib/types";

export function Header({ meta }: { meta: ArchiveMeta | null }) {
  if (!meta) return null;

  const { profile, tweetCount, dateRange } = meta;
  const fromYear = new Date(dateRange.from).getFullYear();
  const toYear = new Date(dateRange.to).getFullYear();
  const years = toYear - fromYear;

  return (
    <header className="border-b border-zinc-800 bg-zinc-950 px-6 py-4">
      <div className="mx-auto flex max-w-4xl items-center gap-4">
        <img
          src={profile.avatarUrl}
          alt={profile.displayName}
          className="h-12 w-12 rounded-full border border-zinc-700"
        />
        <div className="flex-1">
          <h1 className="text-lg font-semibold text-white">
            TweetLore
          </h1>
          <p className="text-sm text-zinc-400">
            @{profile.username}&apos;s archive &middot;{" "}
            {tweetCount.toLocaleString()} tweets &middot; {fromYear}&ndash;
            {toYear} &middot; {years}+ years
          </p>
        </div>
      </div>
    </header>
  );
}
