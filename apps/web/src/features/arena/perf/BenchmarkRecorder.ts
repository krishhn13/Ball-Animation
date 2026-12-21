const BUCKETS = 50
const CAPACITY = 32768

export interface BenchmarkSummary {
  id: number
  name: string
  seed: number
  durationMs: number
  frames: number
  avgFrameMs: number
  avgFps: number
  minFps: number
  maxFps: number
  p95FrameMs: number
  peakBalls: number
  created: number
  wallCollisions: number
  histogram: number[]
}

export function compareFps(current: BenchmarkSummary, previous: BenchmarkSummary) {
  return current.avgFps - previous.avgFps
}

export function isBenchmarkSummary(value: unknown): value is BenchmarkSummary {
  if (!value || typeof value !== 'object') return false
  const row = value as BenchmarkSummary
  return typeof row.name === 'string' && typeof row.avgFps === 'number' && Array.isArray(row.histogram)
}

/** Records one benchmark. Frame samples live in a fixed buffer. */
export class BenchmarkRecorder {
  private readonly frames = new Float64Array(CAPACITY)
  private count = 0
  private elapsed = 0
  private peak = 0
  private done = false
  readonly name: string
  readonly durationMs: number
  readonly seed: number

  constructor(name: string, durationMs: number, seed: number) {
    this.name = name
    this.durationMs = durationMs
    this.seed = seed
  }

  /** Returns the summary on the frame that reaches the duration. Paused time does not count. */
  sample(dtMs: number, active: number, created: number, wallCollisions: number, paused: boolean) {
    if (this.done || paused || !Number.isFinite(dtMs) || dtMs <= 0) return null
    if (active > this.peak) this.peak = active
    if (this.count < CAPACITY) {
      this.frames[this.count] = dtMs
      this.count += 1
    }
    this.elapsed += dtMs
    if (this.elapsed < this.durationMs) return null
    this.done = true
    return this.summarize(created, wallCollisions)
  }

  private summarize(created: number, wallCollisions: number): BenchmarkSummary {
    const count = this.count
    const copy = new Array<number>(count)
    let sum = 0
    let minFrame = Number.POSITIVE_INFINITY
    let maxFrame = 0
    const histogram = new Array<number>(BUCKETS).fill(0)
    for (let i = 0; i < count; i++) {
      const value = this.frames[i]!
      copy[i] = value
      sum += value
      if (value < minFrame) minFrame = value
      if (value > maxFrame) maxFrame = value
      histogram[Math.min(BUCKETS - 1, Math.floor(value))]! += 1
    }
    copy.sort((a, b) => a - b)
    const avg = count === 0 ? 0 : sum / count
    const p95 = count === 0 ? 0 : copy[Math.min(count - 1, Math.max(0, Math.ceil(0.95 * count) - 1))]!
    return {
      id: Date.now(),
      name: this.name,
      seed: this.seed,
      durationMs: this.elapsed,
      frames: count,
      avgFrameMs: avg,
      avgFps: avg > 0 ? 1000 / avg : 0,
      minFps: maxFrame > 0 ? 1000 / maxFrame : 0,
      maxFps: minFrame > 0 && minFrame !== Number.POSITIVE_INFINITY ? 1000 / minFrame : 0,
      p95FrameMs: p95,
      peakBalls: this.peak,
      created,
      wallCollisions,
      histogram,
    }
  }
}
