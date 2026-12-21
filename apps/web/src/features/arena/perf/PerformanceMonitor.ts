import type { SimStats } from '#/features/arena/sim/config'

const WINDOW = 180
const GRAPH = 120

export interface LiveMetrics {
  active: number
  created: number
  wallCollisions: number
  peak: number
  fps: number
  avgFrameMs: number
  p95FrameMs: number
  minFps: number
  maxFps: number
  runtime: number
  memoryMb: number | null
  historyFps: number[]
  historyBalls: number[]
}

export const EMPTY_METRICS: LiveMetrics = {
  active: 0,
  created: 0,
  wallCollisions: 0,
  peak: 0,
  fps: 0,
  avgFrameMs: 0,
  p95FrameMs: 0,
  minFps: 0,
  maxFps: 0,
  runtime: 0,
  memoryMb: null,
  historyFps: [],
  historyBalls: [],
}

interface HeapPerformance extends Performance {
  memory?: { usedJSHeapSize: number }
}

/** Frame-time window, session extremes, and the graph series. Allocates on the UI sample, not per ball. */
export class PerformanceMonitor {
  private readonly samples = new Float64Array(WINDOW)
  private sampleCount = 0
  private sampleWrite = 0
  private readonly graphFps = new Float64Array(GRAPH)
  private readonly graphBalls = new Float64Array(GRAPH)
  private graphWrite = 0
  private graphCount = 0
  private sinceSample = 0
  private minFps = Number.POSITIVE_INFINITY
  private maxFps = 0
  private runtime = 0
  private active = 0
  private created = 0
  private wallCollisions = 0
  private peak = 0
  private current: LiveMetrics = EMPTY_METRICS
  private readonly listeners = new Set<() => void>()

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  snapshot = () => this.current

  note(stats: SimStats) {
    this.active = stats.active
    this.created = stats.created
    this.wallCollisions = stats.wallCollisions
    if (stats.active > this.peak) this.peak = stats.active
  }

  /** Records one rendered frame. `paused` still measures FPS, and freezes runtime. */
  frame(dtMs: number, stats: SimStats, paused: boolean) {
    this.note(stats)
    if (Number.isFinite(dtMs) && dtMs > 0 && dtMs < 5000) {
      this.samples[this.sampleWrite] = dtMs
      this.sampleWrite = (this.sampleWrite + 1) % WINDOW
      if (this.sampleCount < WINDOW) this.sampleCount += 1
      const fps = 1000 / dtMs
      if (fps < this.minFps) this.minFps = fps
      if (fps > this.maxFps) this.maxFps = fps
      if (!paused) this.runtime += dtMs / 1000
    }
    this.sinceSample += dtMs
    if (this.sinceSample >= 250) {
      this.sinceSample = 0
      this.pushGraph()
      this.publish()
    }
  }

  publish() {
    this.current = this.compute()
    for (const listener of this.listeners) listener()
  }

  reset() {
    this.sampleCount = 0
    this.sampleWrite = 0
    this.graphWrite = 0
    this.graphCount = 0
    this.sinceSample = 0
    this.minFps = Number.POSITIVE_INFINITY
    this.maxFps = 0
    this.runtime = 0
    this.active = 0
    this.created = 0
    this.wallCollisions = 0
    this.peak = 0
    this.publish()
  }

  private pushGraph() {
    const fps = this.sampleCount === 0 ? 0 : 1000 / this.samples[(this.sampleWrite + WINDOW - 1) % WINDOW]!
    this.graphFps[this.graphWrite] = fps
    this.graphBalls[this.graphWrite] = this.active
    this.graphWrite = (this.graphWrite + 1) % GRAPH
    if (this.graphCount < GRAPH) this.graphCount += 1
  }

  private compute(): LiveMetrics {
    const count = this.sampleCount
    let sum = 0
    const copy = new Array<number>(count)
    for (let i = 0; i < count; i++) {
      const value = this.samples[(this.sampleWrite - count + i + WINDOW) % WINDOW]!
      copy[i] = value
      sum += value
    }
    copy.sort((a, b) => a - b)
    const avg = count === 0 ? 0 : sum / count
    const p95 = count === 0 ? 0 : copy[Math.min(count - 1, Math.max(0, Math.ceil(0.95 * count) - 1))]!
    const last = count === 0 ? 0 : copy.length ? this.samples[(this.sampleWrite + WINDOW - 1) % WINDOW]! : 0
    const historyFps: number[] = []
    const historyBalls: number[] = []
    for (let i = 0; i < this.graphCount; i++) {
      const index = (this.graphWrite - this.graphCount + i + GRAPH) % GRAPH
      historyFps.push(this.graphFps[index]!)
      historyBalls.push(this.graphBalls[index]!)
    }
    const heap = (performance as HeapPerformance).memory?.usedJSHeapSize
    return {
      active: this.active,
      created: this.created,
      wallCollisions: this.wallCollisions,
      peak: this.peak,
      fps: last > 0 ? 1000 / last : 0,
      avgFrameMs: avg,
      p95FrameMs: p95,
      minFps: this.minFps === Number.POSITIVE_INFINITY ? 0 : this.minFps,
      maxFps: this.maxFps,
      runtime: this.runtime,
      memoryMb: heap == null ? null : heap / (1024 * 1024),
      historyFps,
      historyBalls,
    }
  }
}
