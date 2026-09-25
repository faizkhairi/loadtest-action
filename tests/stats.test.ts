import { describe, it, expect } from 'vitest'
import { percentile, computeLatencyStats } from '../src/stats'

describe('percentile()', () => {
  it('computes the nearest-rank percentile on a known sorted array', () => {
    const sorted = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100]
    expect(percentile(sorted, 50)).toBe(50)
    expect(percentile(sorted, 95)).toBe(100)
    expect(percentile(sorted, 99)).toBe(100)
    expect(percentile(sorted, 100)).toBe(100)
  })

  it('matches a hand-computed nearest-rank example', () => {
    // 4 values, p95 -> ceil(0.95 * 4) - 1 = ceil(3.8) - 1 = 4 - 1 = 3 -> last element
    const sorted = [1, 2, 3, 4]
    expect(percentile(sorted, 95)).toBe(4)
    // p50 -> ceil(0.5 * 4) - 1 = ceil(2) - 1 = 1 -> second element
    expect(percentile(sorted, 50)).toBe(2)
  })

  it('returns 0 for an empty array', () => {
    expect(percentile([], 50)).toBe(0)
    expect(percentile([], 95)).toBe(0)
    expect(percentile([], 99)).toBe(0)
  })

  it('returns the only element for a single-value array', () => {
    expect(percentile([42], 50)).toBe(42)
    expect(percentile([42], 95)).toBe(42)
    expect(percentile([42], 99)).toBe(42)
  })
})

describe('computeLatencyStats()', () => {
  it('computes avg/min/max/percentiles on a known array', () => {
    const stats = computeLatencyStats([10, 20, 30, 40, 50])
    expect(stats.avgLatency).toBe(30)
    expect(stats.minLatency).toBe(10)
    expect(stats.maxLatency).toBe(50)
    expect(stats.p50).toBe(30)
  })

  it('does not mutate the input array order', () => {
    const input = [50, 10, 30]
    computeLatencyStats(input)
    expect(input).toEqual([50, 10, 30])
  })

  it('handles a single-value array', () => {
    const stats = computeLatencyStats([42])
    expect(stats.avgLatency).toBe(42)
    expect(stats.minLatency).toBe(42)
    expect(stats.maxLatency).toBe(42)
    expect(stats.p50).toBe(42)
    expect(stats.p95).toBe(42)
    expect(stats.p99).toBe(42)
  })

  it('returns 0 min/max/percentiles for an empty array', () => {
    const stats = computeLatencyStats([])
    expect(stats.minLatency).toBe(0)
    expect(stats.maxLatency).toBe(0)
    expect(stats.p50).toBe(0)
    expect(stats.p95).toBe(0)
    expect(stats.p99).toBe(0)
    // avgLatency is 0/0 = NaN for an empty array; this matches the
    // pre-extraction behavior and callers guard requests > 0 upstream.
    expect(stats.avgLatency).toBeNaN()
  })
})
