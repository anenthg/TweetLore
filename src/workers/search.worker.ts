import {
  pipeline,
  type FeatureExtractionPipeline,
} from "@huggingface/transformers";

const EMBEDDING_MODEL = "Xenova/all-MiniLM-L6-v2";
const EMBEDDING_DIMS = 384;

let extractor: FeatureExtractionPipeline | null = null;
let embeddings: Float32Array | null = null;
let tweetCount = 0;

// --- Inlined cosine-similarity helpers (avoids cross-module import issues in workers) ---

function float16ToFloat32(h: number): number {
  const s = (h & 0x8000) >> 15;
  const e = (h & 0x7c00) >> 10;
  const f = h & 0x03ff;

  if (e === 0) {
    if (f === 0) return s ? -0 : 0;
    return (s ? -1 : 1) * Math.pow(2, -14) * (f / 1024);
  } else if (e === 0x1f) {
    return f ? NaN : s ? -Infinity : Infinity;
  }

  return (s ? -1 : 1) * Math.pow(2, e - 15) * (1 + f / 1024);
}

function decodeFloat16(buffer: ArrayBuffer, count: number): Float32Array {
  const uint16 = new Uint16Array(buffer);
  const result = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    result[i] = float16ToFloat32(uint16[i]);
  }
  return result;
}

function findTopK(
  queryVec: Float32Array,
  allEmbeddings: Float32Array,
  dims: number,
  k: number,
  filterMask?: boolean[]
): { index: number; score: number }[] {
  const n = allEmbeddings.length / dims;
  const scores: { index: number; score: number }[] = [];

  for (let i = 0; i < n; i++) {
    if (filterMask && !filterMask[i]) continue;

    let dot = 0;
    const offset = i * dims;
    for (let j = 0; j < dims; j++) {
      dot += queryVec[j] * allEmbeddings[offset + j];
    }
    scores.push({ index: i, score: dot });
  }

  scores.sort((a, b) => b.score - a.score);
  return scores.slice(0, k);
}

// --- Worker message handling ---

type WorkerMessage =
  | { type: "init" }
  | {
      type: "search";
      query: string;
      topK: number;
      filterMask?: boolean[];
    };

type WorkerResponse =
  | { type: "init-progress"; status: string; progress?: number }
  | { type: "init-done" }
  | { type: "init-error"; error: string }
  | {
      type: "search-results";
      results: { index: number; score: number }[];
      queryTime: number;
    }
  | { type: "search-error"; error: string };

self.onmessage = async (e: MessageEvent<WorkerMessage>) => {
  const msg = e.data;

  if (msg.type === "init") {
    try {
      // Load embeddings
      postMsg({ type: "init-progress", status: "Loading tweet embeddings..." });
      const resp = await fetch("/data/embeddings.bin");
      const buffer = await resp.arrayBuffer();
      tweetCount = buffer.byteLength / (EMBEDDING_DIMS * 2); // Float16 = 2 bytes
      embeddings = decodeFloat16(buffer, tweetCount * EMBEDDING_DIMS);
      postMsg({
        type: "init-progress",
        status: "Loading AI model...",
        progress: 30,
      });

      // Load model
      extractor = await pipeline("feature-extraction", EMBEDDING_MODEL, {
        dtype: "fp32",
        progress_callback: (p: { progress?: number; status?: string }) => {
          if (p.progress !== undefined) {
            postMsg({
              type: "init-progress",
              status: `Loading model... ${Math.round(p.progress)}%`,
              progress: 30 + p.progress * 0.7,
            });
          }
        },
      });

      postMsg({ type: "init-done" });
    } catch (err) {
      postMsg({
        type: "init-error",
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  if (msg.type === "search") {
    if (!extractor || !embeddings) {
      postMsg({ type: "search-error", error: "Worker not initialized" });
      return;
    }

    try {
      const start = performance.now();

      // Embed the query
      const output = await extractor(msg.query, {
        pooling: "mean",
        normalize: true,
      });
      const queryVec = new Float32Array(output.tolist()[0] as number[]);

      // Find top-K
      const results = findTopK(
        queryVec,
        embeddings,
        EMBEDDING_DIMS,
        msg.topK || 50,
        msg.filterMask
      );

      const queryTime = performance.now() - start;
      postMsg({ type: "search-results", results, queryTime });
    } catch (err) {
      postMsg({
        type: "search-error",
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
};

function postMsg(msg: WorkerResponse) {
  self.postMessage(msg);
}
