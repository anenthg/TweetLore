// Float16 to Float32 conversion
export function float16ToFloat32(h: number): number {
  const s = (h & 0x8000) >> 15;
  const e = (h & 0x7c00) >> 10;
  const f = h & 0x03ff;

  if (e === 0) {
    if (f === 0) return s ? -0 : 0;
    // Denormalized
    const val = (s ? -1 : 1) * Math.pow(2, -14) * (f / 1024);
    return val;
  } else if (e === 0x1f) {
    return f ? NaN : s ? -Infinity : Infinity;
  }

  return (s ? -1 : 1) * Math.pow(2, e - 15) * (1 + f / 1024);
}

// Decode Float16 buffer to Float32Array
export function decodeFloat16(
  buffer: ArrayBuffer,
  count: number
): Float32Array {
  const uint16 = new Uint16Array(buffer);
  const result = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    result[i] = float16ToFloat32(uint16[i]);
  }
  return result;
}

// Compute cosine similarity between query vector and all embeddings
// Assumes all vectors are already L2-normalized (dot product = cosine similarity)
export function findTopK(
  queryVec: Float32Array,
  embeddings: Float32Array,
  dims: number,
  k: number,
  filterMask?: boolean[]
): { index: number; score: number }[] {
  const n = embeddings.length / dims;
  const scores: { index: number; score: number }[] = [];

  for (let i = 0; i < n; i++) {
    if (filterMask && !filterMask[i]) continue;

    let dot = 0;
    const offset = i * dims;
    for (let j = 0; j < dims; j++) {
      dot += queryVec[j] * embeddings[offset + j];
    }
    scores.push({ index: i, score: dot });
  }

  // Partial sort for top-K
  scores.sort((a, b) => b.score - a.score);
  return scores.slice(0, k);
}
