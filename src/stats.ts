/**
 * Nearest-rank percentile of an array of numbers already sorted in
 * ascending order. Returns 0 for an empty array.
 */
export function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0
  const idx = Math.ceil((p / 100) * sorted.length) - 1
  return sorted[Math.max(0, idx)]
}

export interface LatencyStats {
  avgLatency: number
  minLatency: number
  maxLatency: number
  p50: number
  p95: number
  p99: number
}

/**
 * Compute latency statistics from an array of latencies. The input order
 * is not assumed and is not mutated (a sorted copy is used internally).
 */
export function computeLatencyStats(latencies: number[]): LatencyStats {
  const sorted = [...latencies].sort((a, b) => a - b)
  const sum = sorted.reduce((a, b) => a + b, 0)

  return {
    avgLatency: sum / sorted.length,
    minLatency: sorted[0] || 0,
    maxLatency: sorted[sorted.length - 1] || 0,
    p50: percentile(sorted, 50),
    p95: percentile(sorted, 95),
    p99: percentile(sorted, 99),
  }
}
