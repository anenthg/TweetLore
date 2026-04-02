import * as fs from "fs";
import * as path from "path";
import type { TweetRecord, ProfileInfo, ArchiveMeta } from "../src/lib/types";

// --- Configuration ---
const ARCHIVE_PATH =
  process.env.ARCHIVE_PATH ||
  path.join(
    __dirname,
    "..",
    "twitter-archive",
    "data"
  );
const OUTPUT_DIR = path.join(__dirname, "..", "public", "data");
const MEDIA_SRC = path.join(ARCHIVE_PATH, "tweets_media");
const MEDIA_DEST = path.join(__dirname, "..", "public", "media");
const EMBEDDING_MODEL = "Xenova/all-MiniLM-L6-v2";
const EMBEDDING_DIMS = 384;
const BATCH_SIZE = 64;

// --- Helpers ---
function parseTwitterJS(filePath: string): unknown[] {
  const content = fs.readFileSync(filePath, "utf-8");
  // Strip "window.YTD.xxx.part0 = " prefix
  const jsonStr = content.replace(/^window\.YTD\.\w+\.part\d+\s*=\s*/, "");
  return JSON.parse(jsonStr);
}

function parseDate(twitterDate: string): Date {
  // "Mon Mar 30 14:35:11 +0000 2026"
  return new Date(twitterDate);
}

function stripHtmlTags(html: string): string {
  return html.replace(/<[^>]*>/g, "");
}

function cleanTweetText(
  fullText: string,
  entities: {
    urls?: { url: string; expanded_url: string; display_url: string }[];
    media?: { url: string }[];
  }
): string {
  let text = fullText;

  // Replace t.co URLs with expanded URLs
  if (entities.urls) {
    for (const u of entities.urls) {
      text = text.replace(u.url, u.expanded_url || u.display_url || "");
    }
  }

  // Remove media URLs (they appear at the end of tweet text)
  if (entities.media) {
    for (const m of entities.media) {
      text = text.replace(m.url, "");
    }
  }

  return text.trim();
}

// Build enriched text for better embedding quality
function buildEmbeddingText(
  cleanText: string,
  hashtags: string[],
  urls: { expanded_url: string }[],
  isRetweet: boolean
): string {
  let text = cleanText;

  // Strip "RT @user: " prefix for retweets to get actual content
  if (isRetweet) {
    text = text.replace(/^RT @\w+:\s*/, "");
  }

  // Append hashtags as natural words (e.g., #hackathon → hackathon)
  if (hashtags.length > 0) {
    const tags = hashtags.map((h) => h.replace(/([A-Z])/g, " $1").trim());
    text += " " + tags.join(" ");
  }

  // Append URL domain names for context (e.g., github.com, producthunt.com)
  for (const u of urls) {
    try {
      const domain = new URL(u.expanded_url).hostname.replace("www.", "");
      // Only add meaningful domains, skip t.co and link shorteners
      if (
        domain &&
        !domain.includes("t.co") &&
        !domain.includes("bit.ly") &&
        !domain.includes("ow.ly")
      ) {
        text += " " + domain;
      }
    } catch {
      // ignore invalid URLs
    }
  }

  return text.trim();
}

// --- Main ---
async function main() {
  console.log("TweetLore Ingestion Pipeline");
  console.log("==============================");
  console.log(`Archive path: ${ARCHIVE_PATH}`);

  // Verify archive exists
  if (!fs.existsSync(path.join(ARCHIVE_PATH, "tweets.js"))) {
    console.error(
      `Error: tweets.js not found at ${ARCHIVE_PATH}. Set ARCHIVE_PATH env var.`
    );
    process.exit(1);
  }

  // Ensure output dirs
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  fs.mkdirSync(MEDIA_DEST, { recursive: true });

  // --- 1. Parse tweets ---
  console.log("\n1. Parsing tweets.js...");
  const rawTweets = parseTwitterJS(path.join(ARCHIVE_PATH, "tweets.js")) as {
    tweet: Record<string, unknown>;
  }[];
  console.log(`   Found ${rawTweets.length} tweets`);

  // --- 2. Parse note-tweets (long-form text) ---
  console.log("2. Parsing note-tweet.js...");
  const noteTweetMap = new Map<string, string>();
  const noteTweetPath = path.join(ARCHIVE_PATH, "note-tweet.js");
  if (fs.existsSync(noteTweetPath)) {
    const rawNoteTweets = parseTwitterJS(noteTweetPath) as {
      noteTweet: { noteTweetId: string; core: { text: string } };
    }[];
    for (const nt of rawNoteTweets) {
      noteTweetMap.set(nt.noteTweet.noteTweetId, nt.noteTweet.core.text);
    }
    console.log(`   Found ${noteTweetMap.size} note-tweets`);
  }

  // --- 3. Parse profile + account ---
  console.log("3. Parsing profile and account...");
  const rawProfile = parseTwitterJS(
    path.join(ARCHIVE_PATH, "profile.js")
  ) as { profile: Record<string, unknown> }[];
  const rawAccount = parseTwitterJS(
    path.join(ARCHIVE_PATH, "account.js")
  ) as { account: Record<string, unknown> }[];

  const profileData = rawProfile[0].profile as {
    description: { bio: string; website: string; location: string };
    avatarMediaUrl: string;
    headerMediaUrl: string;
  };
  const accountData = rawAccount[0].account as {
    username: string;
    accountDisplayName: string;
    createdAt: string;
  };

  const profile: ProfileInfo = {
    username: accountData.username,
    displayName: accountData.accountDisplayName,
    bio: profileData.description.bio,
    website: profileData.description.website,
    location: profileData.description.location,
    avatarUrl: profileData.avatarMediaUrl,
    headerUrl: profileData.headerMediaUrl,
    createdAt: accountData.createdAt,
  };
  console.log(`   Profile: @${profile.username} (${profile.displayName})`);

  // --- 4. Get list of available media files ---
  console.log("4. Scanning media files...");
  const availableMedia = new Set<string>();
  if (fs.existsSync(MEDIA_SRC)) {
    for (const f of fs.readdirSync(MEDIA_SRC)) {
      availableMedia.add(f);
    }
  }
  console.log(`   Found ${availableMedia.size} media files`);

  // --- 5. Process tweets ---
  console.log("5. Processing tweets...");
  const tweets: TweetRecord[] = [];
  const embeddingTexts: string[] = [];

  for (const raw of rawTweets) {
    const t = raw.tweet as {
      id_str: string;
      full_text: string;
      created_at: string;
      favorite_count: string;
      retweet_count: string;
      lang: string;
      source: string;
      entities: {
        hashtags?: { text: string }[];
        user_mentions?: { name: string; screen_name: string }[];
        urls?: { url: string; expanded_url: string; display_url: string }[];
        media?: {
          url: string;
          media_url_https: string;
          type: string;
          sizes: Record<
            string,
            { w: string | number; h: string | number; resize: string }
          >;
        }[];
      };
    };

    const date = parseDate(t.created_at);
    const isRetweet = t.full_text.startsWith("RT @");

    // Use note-tweet text if available (for long tweets)
    let fullText = t.full_text;
    if (noteTweetMap.has(t.id_str)) {
      fullText = noteTweetMap.get(t.id_str)!;
    }

    const cleanText = cleanTweetText(fullText, t.entities);
    const embeddingText = buildEmbeddingText(
      cleanText,
      (t.entities.hashtags || []).map((h) => h.text),
      t.entities.urls || [],
      isRetweet
    );

    // Map media files
    const mediaFiles: TweetRecord["mediaFiles"] = [];
    if (t.entities.media) {
      for (const m of t.entities.media) {
        // Find matching local file by tweet ID prefix
        const matchingFiles = [...availableMedia].filter((f) =>
          f.startsWith(t.id_str + "-")
        );
        for (const filename of matchingFiles) {
          const large = m.sizes?.large || m.sizes?.medium;
          mediaFiles.push({
            filename,
            type: m.type as "photo" | "video" | "animated_gif",
            width: large ? Number(large.w) : 0,
            height: large ? Number(large.h) : 0,
          });
        }
      }
    }

    tweets.push({
      id: t.id_str,
      text: fullText,
      cleanText,
      date: date.toISOString(),
      timestamp: date.getTime(),
      favoriteCount: parseInt(t.favorite_count) || 0,
      retweetCount: parseInt(t.retweet_count) || 0,
      hashtags: (t.entities.hashtags || []).map((h) => h.text),
      mentions: (t.entities.user_mentions || []).map((m) => ({
        name: m.name,
        screenName: m.screen_name,
      })),
      urls: (t.entities.urls || []).map((u) => ({
        display: u.display_url,
        expanded: u.expanded_url,
      })),
      mediaFiles,
      lang: t.lang,
      source: stripHtmlTags(t.source),
      isRetweet,
    });
    embeddingTexts.push(embeddingText);
  }

  // Sort by date descending (keep embeddingTexts aligned)
  const indices = tweets.map((_, i) => i);
  indices.sort((a, b) => tweets[b].timestamp - tweets[a].timestamp);
  const sortedTweets = indices.map((i) => tweets[i]);
  const sortedEmbeddingTexts = indices.map((i) => embeddingTexts[i]);
  tweets.length = 0;
  tweets.push(...sortedTweets);
  embeddingTexts.length = 0;
  embeddingTexts.push(...sortedEmbeddingTexts);

  const rtCount = tweets.filter((t) => t.isRetweet).length;
  console.log(
    `   Processed ${tweets.length} tweets (${rtCount} retweets)`
  );

  // --- 6. Generate embeddings ---
  console.log("6. Generating embeddings (this may take a few minutes)...");
  console.log(`   Model: ${EMBEDDING_MODEL}`);

  const { pipeline } = await import("@huggingface/transformers");
  const extractor = await pipeline("feature-extraction", EMBEDDING_MODEL, {
    dtype: "fp32",
  });

  const allEmbeddings = new Float32Array(tweets.length * EMBEDDING_DIMS);

  for (let i = 0; i < tweets.length; i += BATCH_SIZE) {
    const texts = embeddingTexts.slice(i, i + BATCH_SIZE);

    const batchStart = Date.now();
    const output = await extractor(texts, {
      pooling: "mean",
      normalize: true,
    });

    // output.data is a flat Float32Array
    const data = output.tolist() as number[][];
    for (let j = 0; j < data.length; j++) {
      const offset = (i + j) * EMBEDDING_DIMS;
      for (let k = 0; k < EMBEDDING_DIMS; k++) {
        allEmbeddings[offset + k] = data[j][k];
      }
    }

    const elapsed = Date.now() - batchStart;
    const progress = Math.min(i + BATCH_SIZE, tweets.length);
    console.log(
      `   [${progress}/${tweets.length}] Batch embedded in ${elapsed}ms`
    );
  }

  // Convert to Float16 for smaller file size
  console.log("7. Converting embeddings to Float16...");
  const float16Buffer = new Uint16Array(allEmbeddings.length);
  for (let i = 0; i < allEmbeddings.length; i++) {
    float16Buffer[i] = float32ToFloat16(allEmbeddings[i]);
  }

  // --- 8. Write outputs ---
  console.log("8. Writing output files...");

  // tweets.json (includes cleanText for keyword search quality)
  fs.writeFileSync(
    path.join(OUTPUT_DIR, "tweets.json"),
    JSON.stringify(tweets)
  );
  console.log(
    `   tweets.json: ${(fs.statSync(path.join(OUTPUT_DIR, "tweets.json")).size / 1024 / 1024).toFixed(2)} MB`
  );

  // embeddings.bin (Float16)
  fs.writeFileSync(
    path.join(OUTPUT_DIR, "embeddings.bin"),
    Buffer.from(float16Buffer.buffer)
  );
  console.log(
    `   embeddings.bin: ${(fs.statSync(path.join(OUTPUT_DIR, "embeddings.bin")).size / 1024 / 1024).toFixed(2)} MB`
  );

  // meta.json
  const dates = tweets.map((t) => t.timestamp).sort((a, b) => a - b);
  const meta: ArchiveMeta = {
    tweetCount: tweets.length,
    dateRange: {
      from: new Date(dates[0]).toISOString(),
      to: new Date(dates[dates.length - 1]).toISOString(),
    },
    embeddingModel: EMBEDDING_MODEL,
    embeddingDimensions: EMBEDDING_DIMS,
    profile,
    generatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(path.join(OUTPUT_DIR, "meta.json"), JSON.stringify(meta));
  console.log("   meta.json written");

  // --- 9. Copy media files ---
  console.log("9. Copying media files...");
  let copiedCount = 0;
  if (fs.existsSync(MEDIA_SRC)) {
    for (const file of fs.readdirSync(MEDIA_SRC)) {
      const src = path.join(MEDIA_SRC, file);
      const dest = path.join(MEDIA_DEST, file);
      if (!fs.existsSync(dest)) {
        fs.copyFileSync(src, dest);
        copiedCount++;
      }
    }
  }
  console.log(
    `   Copied ${copiedCount} new media files (${availableMedia.size} total)`
  );

  console.log("\nDone! Run `npm run dev` to start the app.");
}

// Float32 to Float16 conversion
function float32ToFloat16(val: number): number {
  const floatView = new Float32Array(1);
  const int32View = new Int32Array(floatView.buffer);

  floatView[0] = val;
  const x = int32View[0];

  let bits = (x >> 16) & 0x8000; // sign
  let m = (x >> 12) & 0x07ff; // mantissa
  const e = (x >> 23) & 0xff; // exponent

  if (e < 103) {
    return bits;
  }

  if (e > 142) {
    bits |= 0x7c00;
    bits |= (e === 255 ? 0 : 1) && x & 0x007fffff;
    return bits;
  }

  if (e < 113) {
    m |= 0x0800;
    bits |= (m >> (114 - e)) + ((m >> (113 - e)) & 1);
    return bits;
  }

  bits |= ((e - 112) << 10) | (m >> 1);
  bits += m & 1;
  return bits;
}

main().catch((err) => {
  console.error("Ingestion failed:", err);
  process.exit(1);
});
