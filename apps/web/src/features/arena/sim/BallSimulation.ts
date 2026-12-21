import { AnimationBodies, AnimationEngine } from '#/features/arena/engine/AnimationEngine'
import {
  DEFAULT_SETTINGS,
  FIXED_STEP,
  MAX_BALLS,
  SIM_HEIGHT,
  SIM_WIDTH,
  clampSettings,
  type ArenaSettings,
  type SimStats,
} from '#/features/arena/sim/config'
import { freshSeed, mulberry32 } from '#/features/arena/sim/random'

const FLASH = 0.18
const PAIR_BUDGET = 100000

/**
 * Ball rules on top of the animation engine: bounce, wall duplication, and optional ball collisions.
 * Random calls happen in a fixed order so a seed replays a run.
 */
export class BallSimulation {
  readonly bodies: AnimationBodies
  readonly engine: AnimationEngine
  readonly stats: SimStats = { active: 0, created: 0, wallCollisions: 0, peak: 0 }
  config: ArenaSettings = { ...DEFAULT_SETTINGS }
  resolvedSeed = 1
  private rng: () => number = mulberry32(1)
  private readonly head: Int32Array
  private readonly next: Int32Array
  private readonly touched: Int32Array
  private cols = 0
  private rows = 0
  private cell = 1
  private touchedCount = 0

  constructor() {
    this.bodies = new AnimationBodies(MAX_BALLS)
    this.engine = new AnimationEngine(this.bodies)
    this.head = new Int32Array(Math.ceil(SIM_WIDTH / 4) * Math.ceil(SIM_HEIGHT / 4))
    this.next = new Int32Array(MAX_BALLS)
    this.touched = new Int32Array(MAX_BALLS)
    this.head.fill(-1)
    this.engine.addSystem(() => this.solveWalls())
    this.engine.addSystem(() => this.solvePairs())
  }

  setConfig(input: ArenaSettings) {
    const prevSpeed = this.config.speed
    this.config = clampSettings(input)
    const count = this.bodies.count
    if (count > 0 && prevSpeed > 0 && this.config.speed !== prevSpeed) {
      const scale = this.config.speed / prevSpeed
      const vx = this.bodies.vx
      const vy = this.bodies.vy
      for (let i = 0; i < count; i++) {
        vx[i] = vx[i]! * scale
        vy[i] = vy[i]! * scale
      }
    }
    if (this.bodies.count > this.config.maxCount) this.bodies.count = this.config.maxCount
    this.stats.active = this.bodies.count
  }

  /** Clears bodies and counters. The animation loop stops. */
  reset() {
    this.engine.stop()
    this.bodies.clear()
    this.stats.active = 0
    this.stats.created = 0
    this.stats.wallCollisions = 0
    this.stats.peak = 0
  }

  /**
   * Seeds the run and spawns the initial balls.
   * Does not start the frame clock; tests advance by steps, the screen calls `start`.
   */
  prepare(input: ArenaSettings) {
    this.reset()
    this.setConfig(input)
    const requested = this.config.seed
    this.resolvedSeed = requested === 0 ? freshSeed() : requested
    this.rng = mulberry32(this.resolvedSeed)
    const n = this.config.initialCount
    for (let i = 0; i < n; i++) this.spawnInitial()
    this.engine.resume()
    return this.resolvedSeed
  }

  start() {
    this.engine.start()
  }

  pause() {
    this.engine.pause()
  }

  resume() {
    this.engine.resume()
  }

  /** Runs fixed steps. Stops early while the engine is paused. */
  advance(frames: number) {
    for (let i = 0; i < frames; i++) {
      if (this.engine.paused) return
      this.engine.tick(FIXED_STEP)
    }
  }

  /** Places a body exactly. `clamp` pulls it inside and latches it so a birth on the wall does not split. */
  place(x: number, y: number, vx: number, vy: number, generation: number, clamp: boolean) {
    if (this.bodies.count >= this.config.maxCount) return -1
    let latch = 0
    if (clamp) {
      const contained = this.clampPoint(x, y)
      x = contained.x
      y = contained.y
      latch = contained.latched
    }
    const index = this.bodies.spawn(x, y, vx, vy, generation, latch, 0)
    if (index < 0) return -1
    this.stats.created += 1
    this.stats.active = this.bodies.count
    if (this.stats.active > this.stats.peak) this.stats.peak = this.stats.active
    return index
  }

  destroy(index: number) {
    this.bodies.destroy(index)
    this.stats.active = this.bodies.count
  }

  /** Spawns `batch` balls at random interior points. Stops at the maximum. */
  spawnBurst(batch: number) {
    const room = this.config.maxCount - this.bodies.count
    const n = Math.min(batch, room)
    for (let i = 0; i < n; i++) this.spawnInitial()
    return n
  }

  private spawnInitial() {
    const r = this.config.radius
    const spanX = Math.max(1, SIM_WIDTH - r * 2)
    const spanY = Math.max(1, SIM_HEIGHT - r * 2)
    const angle = this.rng() * Math.PI * 2
    const scale = 0.8 + this.rng() * 0.4
    const x = r + this.rng() * spanX
    const y = r + this.rng() * spanY
    const mag = this.config.speed * scale
    this.place(x, y, Math.cos(angle) * mag, Math.sin(angle) * mag, 0, true)
  }

  private spawnChild(parent: number) {
    if (this.bodies.count >= this.config.maxCount) return
    const jitter = (this.rng() - 0.5) * 1.2
    const scale = 0.85 + this.rng() * 0.3
    const vx = this.bodies.vx[parent]!
    const vy = this.bodies.vy[parent]!
    const base = Math.hypot(vx, vy)
    const mag = (base < 1 ? this.config.speed : base) * scale
    const angle = Math.atan2(vy, vx) + jitter
    const r = this.config.radius
    const x = this.bodies.x[parent]! + Math.cos(angle) * r * 0.5
    const y = this.bodies.y[parent]! + Math.sin(angle) * r * 0.5
    const index = this.place(x, y, Math.cos(angle) * mag, Math.sin(angle) * mag, this.bodies.generation[parent]! + 1, true)
    if (index >= 0) this.bodies.flash[index] = FLASH
  }

  private clampPoint(x: number, y: number) {
    const r = this.config.radius
    let latched = 0
    if (x < r) {
      x = r
      latched = 1
    } else if (x > SIM_WIDTH - r) {
      x = SIM_WIDTH - r
      latched = 1
    }
    if (y < r) {
      y = r
      latched = 1
    } else if (y > SIM_HEIGHT - r) {
      y = SIM_HEIGHT - r
      latched = 1
    }
    return { x, y, latched }
  }

  private solveWalls() {
    const n = this.bodies.count
    const duplicate = this.config.wallDuplication
    const multiplier = this.config.multiplier
    const x = this.bodies.x
    const y = this.bodies.y
    const vx = this.bodies.vx
    const vy = this.bodies.vy
    const latch = this.bodies.latch
    const r = this.config.radius
    const right = SIM_WIDTH - r
    const bottom = SIM_HEIGHT - r
    for (let i = 0; i < n; i++) {
      let hit = false
      const px = x[i]!
      if (px < r) {
        x[i] = r
        if (vx[i]! < 0) vx[i] = -vx[i]!
        hit = true
      } else if (px > right) {
        x[i] = right
        if (vx[i]! > 0) vx[i] = -vx[i]!
        hit = true
      }
      const py = y[i]!
      if (py < r) {
        y[i] = r
        if (vy[i]! < 0) vy[i] = -vy[i]!
        hit = true
      } else if (py > bottom) {
        y[i] = bottom
        if (vy[i]! > 0) vy[i] = -vy[i]!
        hit = true
      }
      if (hit) {
        if (latch[i] === 0) {
          this.stats.wallCollisions += 1
          if (duplicate) {
            this.bodies.flash[i] = FLASH
            for (let k = 0; k < multiplier; k++) this.spawnChild(i)
          }
        }
        latch[i] = 1
      } else if (latch[i] !== 0) {
        latch[i] = 0
      }
    }
    this.stats.active = this.bodies.count
  }

  private solvePairs() {
    if (!this.config.ballCollision || this.bodies.count < 2) return
    this.rebuildGrid()
    const n = this.bodies.count
    const cols = this.cols
    const rows = this.rows
    const cell = this.cell
    const head = this.head
    const next = this.next
    const x = this.bodies.x
    const y = this.bodies.y
    const r = this.config.radius
    let checks = 0
    for (let i = 0; i < n; i++) {
      const cx = this.cellIndex(x[i]!, cell, cols)
      const cy = this.cellIndex(y[i]!, cell, rows)
      for (let oy = -1; oy <= 1; oy++) {
        const ny = cy + oy
        if (ny < 0 || ny >= rows) continue
        for (let ox = -1; ox <= 1; ox++) {
          const nx = cx + ox
          if (nx < 0 || nx >= cols) continue
          let j = head[ny * cols + nx]!
          while (j !== -1) {
            if (j > i) {
              this.collide(i, j, r)
              checks += 1
              if (checks >= PAIR_BUDGET) {
                this.clearGrid()
                this.stats.active = this.bodies.count
                return
              }
            }
            j = next[j]!
          }
        }
      }
    }
    this.clearGrid()
    this.stats.active = this.bodies.count
  }

  private cellIndex(position: number, cell: number, limit: number) {
    let index = Math.floor(position / cell)
    if (index < 0) index = 0
    if (index >= limit) index = limit - 1
    return index
  }

  private rebuildGrid() {
    const cell = Math.max(this.config.radius * 2, 4)
    const cols = Math.ceil(SIM_WIDTH / cell)
    const rows = Math.ceil(SIM_HEIGHT / cell)
    if (cols !== this.cols || rows !== this.rows) {
      this.cols = cols
      this.rows = rows
      this.cell = cell
    } else {
      this.cell = cell
    }
    const head = this.head
    const next = this.next
    const touched = this.touched
    const x = this.bodies.x
    const y = this.bodies.y
    const n = this.bodies.count
    let touchedCount = 0
    for (let i = 0; i < n; i++) {
      const cx = this.cellIndex(x[i]!, cell, cols)
      const cy = this.cellIndex(y[i]!, cell, rows)
      const slot = cy * cols + cx
      if (head[slot] === -1) touched[touchedCount++] = slot
      next[i] = head[slot]!
      head[slot] = i
    }
    this.touchedCount = touchedCount
  }

  private clearGrid() {
    const head = this.head
    const touched = this.touched
    const n = this.touchedCount
    for (let i = 0; i < n; i++) head[touched[i]!] = -1
    this.touchedCount = 0
  }

  private collide(i: number, j: number, r: number) {
    const x = this.bodies.x
    const y = this.bodies.y
    const vx = this.bodies.vx
    const vy = this.bodies.vy
    const dx = x[j]! - x[i]!
    const dy = y[j]! - y[i]!
    const dist2 = dx * dx + dy * dy
    const min = r * 2
    if (dist2 >= min * min) return
    let dist = Math.sqrt(dist2)
    let nx: number
    let ny: number
    if (dist < 1e-8) {
      nx = 1
      ny = 0
      dist = 0
    } else {
      nx = dx / dist
      ny = dy / dist
    }
    const half = (min - dist) * 0.5
    let ix = x[i]! - nx * half
    let iy = y[i]! - ny * half
    let jx = x[j]! + nx * half
    let jy = y[j]! + ny * half
    const containedI = this.clampPoint(ix, iy)
    const containedJ = this.clampPoint(jx, jy)
    x[i] = containedI.x
    y[i] = containedI.y
    x[j] = containedJ.x
    y[j] = containedJ.y
    const vn = (vx[i]! - vx[j]!) * nx + (vy[i]! - vy[j]!) * ny
    if (vn <= 0) return
    vx[i] = vx[i]! - vn * nx
    vy[i] = vy[i]! - vn * ny
    vx[j] = vx[j]! + vn * nx
    vy[j] = vy[j]! + vn * ny
  }
}
