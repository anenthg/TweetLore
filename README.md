# TweetLore

Semantic search for your Twitter/X archive. Find tweets by meaning, not just keywords.

TweetLore ingests your official Twitter data export, generates AI embeddings for every tweet, and gives you a fast, private search interface — all running locally with zero API keys and zero external services.

## Features

### Semantic Search
Search by concept, not just exact words. Query "projects I built" and find tweets about launching, shipping, and building — even if they never use those exact words. Powered by the `all-MiniLM-L6-v2` sentence transformer running directly in your browser via WebAssembly.

### Three Search Modes
- **Hybrid** (default) — combines keyword and semantic results for the best coverage
- **Semantic** — AI-powered meaning-based search, great for exploratory queries like "career milestones" or "things I'm passionate about"
- **Keyword** — traditional fuzzy text matching via Fuse.js, ideal when you remember a specific name or term

### Filters and Sorting
- Filter by year range (e.g., 2015–2020)
- Filter to tweets with media only
- Sort by relevance, date, or most liked

### Media Support
View images and videos from your archive inline. Click to expand in a full-screen modal.

### Retweet Deprioritization
Your own tweets rank higher than retweets, so searches like "things I said about AI" surface your original thoughts first.

### Fully Private
All data stays on your machine. The AI model runs in your browser. No data is sent to any server.

### Static Deployment
Builds to a fully static site — deploy to Vercel, Netlify, GitHub Pages, or serve from any folder.

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Point to your Twitter archive and run ingestion
#    (downloads the AI model on first run, ~2-5 min)
export ARCHIVE_PATH=/path/to/your/twitter-archive/data
npm run ingest

# 3. Start the app
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to search your archive.

## How It Works

1. **Ingestion** (`npm run ingest`) — parses your Twitter archive's `tweets.js`, cleans tweet text (expands shortened URLs, strips media links), and generates a 384-dimensional embedding for each tweet using `all-MiniLM-L6-v2`. Outputs:
   - `public/data/tweets.json` — tweet metadata
   - `public/data/embeddings.bin` — Float16 embedding vectors (~3 MB for 4K tweets)
   - `public/data/meta.json` — profile info and archive stats

2. **Runtime** — the browser loads the same AI model in a Web Worker (cached in IndexedDB after first visit), embeds your search query, and computes cosine similarity against all pre-computed tweet vectors. For ~4K tweets this takes <10ms.

## Tech Stack

- **Next.js** (static export) — framework and UI
- **@huggingface/transformers** — sentence embeddings in Node.js (build) and browser (search)
- **Fuse.js** — fuzzy keyword search fallback
- **Tailwind CSS** — styling

## Build for Production

```bash
npm run build
```

The static site is output to `out/` — serve it with any static file server.

## License

MIT
