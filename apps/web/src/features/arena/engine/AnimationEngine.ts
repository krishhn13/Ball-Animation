import { FIXED_STEP, MAX_BALLS } from '#/features/arena/sim/config'

const MAX_STEPS_PER_FRAME = 5
const MAX_FRAME_SECONDS = 0.1

export type FrameListener = (dtMs: number) => void

/**
 * Animation framework under test.
 * Each ball is one row in these tables: its own position, velocity, generation, and lifetime.
 * The engine integrates those rows, then runs collision systems. Rendering is not done here.
 * Motion does not use CSS animations.
 */
export class AnimationBodies {
  readonly capacity: number
  count = 0
  readonly x: Float64Array
  readonly y: Float64Array
  readonly vx: Float64Array
  readonly vy: Float64Array
  readonly generation: Uint16Array
  readonly latch: Uint8Array
  readonly flash: Float32Array

  constructor(capacity: number) {
    this.capacity = capacity
    this.x = new Float64Array(capacity)
    this.y = new Float64Array(capacity)
    this.vx = new Float64Array(capacity)
    this.vy = new Float64Array(capacity)
    this.generation = new Uint16Array(capacity)
    this.latch = new Uint8Array(capacity)
    this.flash = new Float32Array(capacity)
  }

  /** Creates one independent body. Returns its index, or -1 when the table is full. */
  spawn(x: number, y: number, vx: number, vy: number, generation: number, latch: number, flash: number) {
    if (this.count >= this.capacity) return -1
    const i = this.count
    this.count = i + 1
    this.x[i] = x
    this.y[i] = y
    this.vx[i] = vx
    this.vy[i] = vy
    this.generation[i] = generation
    this.latch[i] = latch
    this.flash[i] = flash
    return i
  }

  /** Drops one body and keeps the table dense so later steps skip no holes. */
  destroy(index: number) {
    const last = this.count - 1
    if (index < 0 || index > last) return
    if (index < last) {
      this.x[index] = this.x[last]!
      this.y[index] = this.y[last]!
      this.vx[index] = this.vx[last]!
      this.vy[index] = this.vy[last]!
      this.generation[index] = this.generation[last]!
      this.latch[index] = this.latch[last]!
      this.flash[index] = this.flash[last]!
    }
    this.count = last
  }

  clear() {
    this.count = 0
  }

  /** Moves every live body by its own velocity. New rows added later in the step are not moved. */
  integrate(dt: number) {
    const n = this.count
    const x = this.x
    const y = this.y
    const vx = this.vx
    const vy = this.vy
    const flash = this.flash
    for (let i = 0; i < n; i++) {
      x[i] = x[i]! + vx[i]! * dt
      y[i] = y[i]! + vy[i]! * dt
      const left = flash[i]!
      if (left > 0) flash[i] = left > dt ? left - dt : 0
    }
  }
}

export class AnimationEngine {
  readonly bodies: AnimationBodies
  paused = true
  private looping = false
  private raf = 0
  private last = 0
  private accumulator = 0
  private readonly systems: Array<() => void> = []
  private readonly listeners: FrameListener[] = []

  constructor(bodies: AnimationBodies = new AnimationBodies(MAX_BALLS)) {
    this.bodies = bodies
  }

  addSystem(system: () => void) {
    this.systems.push(system)
  }

  onFrame(listener: FrameListener) {
    this.listeners.push(listener)
    return () => {
      const index = this.listeners.indexOf(listener)
      if (index >= 0) this.listeners.splice(index, 1)
    }
  }

  /** One fixed step: integrate, then systems. Does nothing while paused. */
  tick(dt: number) {
    if (this.paused) return
    this.bodies.integrate(dt)
    const systems = this.systems
    for (let i = 0; i < systems.length; i++) systems[i]!()
  }

  start() {
    this.paused = false
    if (this.looping) return
    if (typeof requestAnimationFrame !== 'function') return
    this.looping = true
    this.accumulator = 0
    this.last = performance.now()
    this.raf = requestAnimationFrame(this.loop)
  }

  pause() {
    this.paused = true
  }

  resume() {
    this.paused = false
  }

  stop() {
    this.looping = false
    this.paused = true
    this.accumulator = 0
    if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(this.raf)
  }

  private loop = (now: number) => {
    if (!this.looping) return
    const dtMs = now - this.last
    this.last = now
    if (!this.paused) {
      this.accumulator += Math.min(dtMs / 1000, MAX_FRAME_SECONDS)
      let steps = 0
      while (this.accumulator >= FIXED_STEP && steps < MAX_STEPS_PER_FRAME) {
        this.tick(FIXED_STEP)
        this.accumulator -= FIXED_STEP
        steps += 1
      }
      if (steps === MAX_STEPS_PER_FRAME) this.accumulator = 0
    }
    if (!this.looping) return
    const listeners = this.listeners
    for (let i = 0; i < listeners.length; i++) listeners[i]!(dtMs)
    this.raf = requestAnimationFrame(this.loop)
  }
}
