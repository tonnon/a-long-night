/** Deterministic hash-based random for world decoration (chunk decals). */
export function hash2d(x: number, y: number, seed = 1337): number {
  let h = seed ^ (x * 374761393) ^ (y * 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Weighted pick from a {key: weight} record. */
export function weightedPick<K extends string | number>(weights: Record<K, number>, roll: number): K {
  const entries = Object.entries(weights) as [string, number][];
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let r = roll * total;
  for (const [k, w] of entries) {
    r -= w;
    if (r <= 0) return (isNaN(Number(k)) ? k : Number(k)) as K;
  }
  return (isNaN(Number(entries[0][0])) ? entries[0][0] : Number(entries[0][0])) as K;
}
