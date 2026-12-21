import { describe, expect, test } from 'vitest'
import { BenchmarkRecorder, compareFps } from '#/features/arena/perf/BenchmarkRecorder'
import { BallSimulation } from '#/features/arena/sim/BallSimulation'
import { DEFAULT_SETTINGS, SIM_HEIGHT, SIM_WIDTH, type ArenaSettings } from '#/features/arena/sim/config'

function settings(overrides: Partial<ArenaSettings> = {}): ArenaSettings {
  return { ...DEFAULT_SETTINGS, seed: 42, wallDuplication: false, ballCollision: false, ...overrides }
}

function inside(sim: BallSimulation) {
  const r = sim.config.radius
  for (let i = 0; i < sim.bodies.count; i++) {
    expect(sim.bodies.x[i]).toBeGreaterThanOrEqual(r)
    expect(sim.bodies.x[i]).toBeLessThanOrEqual(SIM_WIDTH - r)
    expect(sim.bodies.y[i]).toBeGreaterThanOrEqual(r)
    expect(sim.bodies.y[i]).toBeLessThanOrEqual(SIM_HEIGHT - r)
    expect(Number.isFinite(sim.bodies.vx[i]! + sim.bodies.vy[i]!)).toBe(true)
  }
}

function population(count: number, collision: boolean, frames: number) {
  const sim = new BallSimulation()
  sim.prepare(
    settings({
      initialCount: count,
      maxCount: count,
      speed: 240,
      radius: count >= 5000 ? 4 : 8,
      ballCollision: collision,
      wallDuplication: false,
      seed: 11,
    }),
  )
  sim.advance(frames)
  expect(sim.stats.active).toBe(count)
  expect(sim.stats.created).toBe(count)
  inside(sim)
}

describe('Ball simulation', () => {
  test('AC-arena-5: a wall hit reflects the ball and keeps it inside', () => {
    const sim = new BallSimulation()
    sim.setConfig(settings({ radius: 12, wallDuplication: false, maxCount: 10 }))
    sim.engine.resume()
    sim.place(0, 360, -80, 0, 0, false)
    sim.advance(1)
    expect(sim.stats.active).toBe(1)
    expect(sim.stats.wallCollisions).toBe(1)
    expect(sim.bodies.x[0]).toBeGreaterThanOrEqual(12)
    expect(sim.bodies.vx[0]).toBeGreaterThan(0)
    inside(sim)
  })

  test('AC-arena-6: a wall hit spawns the multiplier and the original keeps moving', () => {
    const sim = new BallSimulation()
    sim.setConfig(settings({ radius: 12, wallDuplication: true, multiplier: 2, maxCount: 20 }))
    sim.engine.resume()
    sim.place(0, 360, -120, 40, 0, false)
    const speedBefore = Math.hypot(sim.bodies.vx[0]!, sim.bodies.vy[0]!)
    sim.advance(1)
    expect(sim.stats.wallCollisions).toBe(1)
    expect(sim.stats.active).toBe(3)
    expect(sim.bodies.generation[0]).toBe(0)
    expect(sim.bodies.generation[1]).toBe(1)
    expect(sim.bodies.generation[2]).toBe(1)
    expect(sim.bodies.vx[0]).toBeGreaterThan(0)
    expect(Math.hypot(sim.bodies.vx[0]!, sim.bodies.vy[0]!)).toBeCloseTo(speedBefore, 5)
    inside(sim)
  })

  test('AC-arena-7: contact does not duplicate again until the ball leaves, including a corner', () => {
    const sim = new BallSimulation()
    sim.setConfig(settings({ radius: 12, wallDuplication: true, multiplier: 3, maxCount: 30 }))
    sim.engine.resume()
    sim.place(0, 0, -40, -30, 0, false)
    sim.advance(1)
    expect(sim.stats.wallCollisions).toBe(1)
    expect(sim.stats.active).toBe(4)
    const collisions = sim.stats.wallCollisions
    for (let i = 0; i < sim.bodies.count; i++) {
      sim.bodies.x[i] = 0
      sim.bodies.y[i] = 360
      sim.bodies.vx[i] = -80
      sim.bodies.latch[i] = 1
    }
    sim.advance(3)
    expect(sim.stats.wallCollisions).toBe(collisions)
    for (let i = 0; i < sim.bodies.count; i++) {
      sim.bodies.x[i] = 640
      sim.bodies.y[i] = 360
      sim.bodies.vx[i] = 0
      sim.bodies.vy[i] = 0
    }
    sim.advance(1)
    sim.bodies.x[0] = 0
    sim.bodies.vx[0] = -80
    sim.advance(1)
    expect(sim.stats.wallCollisions).toBe(collisions + 1)
  })

  test('AC-arena-8: the active count never exceeds the maximum', () => {
    const sim = new BallSimulation()
    sim.setConfig(settings({ radius: 10, wallDuplication: true, multiplier: 5, maxCount: 10 }))
    sim.engine.resume()
    for (let i = 0; i < 8; i++) sim.place(0, 80 + i * 40, -100, 0, 0, false)
    sim.advance(2)
    expect(sim.stats.active).toBeLessThanOrEqual(10)
    expect(sim.bodies.count).toBeLessThanOrEqual(10)
    sim.advance(30)
    expect(sim.stats.active).toBeLessThanOrEqual(10)
  })

  test('AC-arena-9: 100 simultaneous balls stay active and inside the arena', () => {
    population(100, true, 20)
  })

  test('AC-arena-10: 500 simultaneous balls stay active and inside the arena', () => {
    population(500, true, 12)
  })

  test('AC-arena-11: 1000 simultaneous balls stay active and inside the arena', () => {
    population(1000, true, 8)
  })

  test('AC-arena-12: 5000 simultaneous balls stay active and inside the arena', () => {
    population(5000, false, 8)
  })

  test('AC-arena-13: 10000 simultaneous balls stay active and inside the arena', () => {
    population(10000, false, 6)
    const sim = new BallSimulation()
    sim.prepare(settings({ initialCount: 10000, maxCount: 10000, radius: 4, ballCollision: true, speed: 200, seed: 3 }))
    sim.advance(2)
    expect(sim.stats.active).toBe(10000)
    inside(sim)
  })

  test('AC-arena-14: rapid creation stops at the maximum and every ball is tracked', () => {
    const sim = new BallSimulation()
    sim.prepare(settings({ initialCount: 1, maxCount: 10000, radius: 4, seed: 9 }))
    let guard = 0
    while (sim.stats.active < 10000 && guard < 40) {
      sim.spawnBurst(500)
      guard += 1
    }
    expect(guard).toBeLessThan(40)
    expect(sim.stats.active).toBe(10000)
    expect(sim.stats.created).toBe(10000)
    expect(sim.spawnBurst(100)).toBe(0)
    expect(sim.stats.active).toBe(10000)
  })

  test('AC-arena-15: pause freezes motion and resume continues it, including rapid toggles', () => {
    const sim = new BallSimulation()
    sim.prepare(settings({ initialCount: 12, maxCount: 12, speed: 300, radius: 10, seed: 4 }))
    sim.advance(5)
    for (let i = 0; i < 40; i++) {
      const frozen = Array.from(sim.bodies.x.slice(0, sim.bodies.count))
      sim.pause()
      sim.advance(3)
      expect(Array.from(sim.bodies.x.slice(0, sim.bodies.count))).toEqual(frozen)
      sim.resume()
      sim.advance(1)
    }
    const moved = Array.from(sim.bodies.x.slice(0, sim.bodies.count))
    sim.advance(8)
    expect(Array.from(sim.bodies.x.slice(0, sim.bodies.count))).not.toEqual(moved)
    inside(sim)
  })

  test('AC-arena-16: reset during a run clears balls, and destruction keeps the table dense', () => {
    const sim = new BallSimulation()
    sim.prepare(settings({ initialCount: 40, maxCount: 80, wallDuplication: true, multiplier: 2, seed: 6 }))
    sim.advance(20)
    expect(sim.stats.active).toBeGreaterThan(0)
    sim.reset()
    expect(sim.stats.active).toBe(0)
    expect(sim.stats.created).toBe(0)
    expect(sim.stats.wallCollisions).toBe(0)
    expect(sim.bodies.count).toBe(0)
    sim.advance(10)
    expect(sim.stats.active).toBe(0)
    sim.setConfig(settings({ maxCount: 10, radius: 8 }))
    sim.place(100, 100, 0, 0, 0, false)
    sim.place(200, 120, 0, 0, 0, false)
    sim.place(300, 140, 40, 0, 2, false)
    sim.destroy(0)
    expect(sim.bodies.count).toBe(2)
    expect(sim.bodies.x[0]).toBe(300)
    expect(sim.bodies.generation[0]).toBe(2)
    sim.engine.resume()
    sim.advance(6)
    expect(sim.bodies.x[0]).toBeGreaterThan(300)
    sim.prepare(settings({ initialCount: 5, maxCount: 5, seed: 2 }))
    expect(sim.stats.active).toBe(5)
    for (let i = 0; i < 25; i++) {
      sim.prepare(settings({ initialCount: 20, maxCount: 20, seed: i + 1 }))
      sim.reset()
    }
    expect(sim.bodies.count).toBe(0)
    expect(sim.stats.created).toBe(0)
  })

  test('AC-arena-17: a long run stays finite, inside the arena, and under the maximum', () => {
    const sim = new BallSimulation()
    sim.prepare(
      settings({
        initialCount: 30,
        maxCount: 160,
        multiplier: 2,
        wallDuplication: true,
        ballCollision: true,
        speed: 260,
        radius: 8,
        seed: 5,
      }),
    )
    sim.advance(600)
    expect(sim.stats.active).toBeGreaterThan(30)
    expect(sim.stats.active).toBeLessThanOrEqual(160)
    expect(sim.stats.created).toBeGreaterThanOrEqual(sim.stats.active)
    expect(sim.stats.wallCollisions).toBeGreaterThan(0)
    inside(sim)
  })

  test('AC-arena-18: the same seed reproduces positions', () => {
    const run = () => {
      const sim = new BallSimulation()
      sim.prepare(
        settings({
          initialCount: 25,
          maxCount: 80,
          multiplier: 2,
          wallDuplication: true,
          ballCollision: true,
          speed: 240,
          radius: 10,
          seed: 99,
        }),
      )
      sim.advance(180)
      return {
        active: sim.stats.active,
        walls: sim.stats.wallCollisions,
        x: Array.from(sim.bodies.x.slice(0, sim.bodies.count)),
        y: Array.from(sim.bodies.y.slice(0, sim.bodies.count)),
      }
    }
    expect(run()).toEqual(run())
  })

  test('AC-arena-19: each ball keeps its own velocity, and only colliding balls exchange momentum', () => {
    const sim = new BallSimulation()
    sim.setConfig(settings({ radius: 10, ballCollision: false, wallDuplication: false, maxCount: 10 }))
    sim.engine.resume()
    sim.place(400, 360, 0, 0, 0, false)
    sim.place(200, 360, 90, 0, 0, false)
    const x0 = sim.bodies.x[0]!
    sim.advance(10)
    expect(sim.bodies.x[0]).toBeCloseTo(x0, 5)
    expect(sim.bodies.x[1]).toBeGreaterThan(200)

    const hit = new BallSimulation()
    hit.setConfig(settings({ radius: 12, ballCollision: true, wallDuplication: false, maxCount: 4 }))
    hit.engine.resume()
    hit.place(500, 360, 120, 0, 0, false)
    hit.place(520, 360, -120, 0, 0, false)
    hit.advance(1)
    expect(hit.bodies.vx[0]).toBeLessThan(0)
    expect(hit.bodies.vx[1]).toBeGreaterThan(0)
    inside(hit)
  })

  test('AC-arena-20: a benchmark records peak balls, the frame-time distribution, and a comparison', () => {
    const recorder = new BenchmarkRecorder('light', 50, 7)
    expect(recorder.sample(16, 100, 100, 4, true)).toBeNull()
    recorder.sample(10, 100, 100, 4, false)
    recorder.sample(20, 140, 150, 8, false)
    const summary = recorder.sample(30, 120, 150, 9, false)
    expect(summary).not.toBeNull()
    expect(summary!.peakBalls).toBe(140)
    expect(summary!.frames).toBe(3)
    expect(summary!.seed).toBe(7)
    expect(summary!.histogram.reduce((sum, count) => sum + count, 0)).toBe(3)
    expect(summary!.p95FrameMs).toBeGreaterThanOrEqual(20)
    expect(summary!.avgFrameMs).toBeCloseTo((10 + 20 + 30) / 3, 5)
    const earlier = { ...summary!, avgFps: summary!.avgFps - 5, id: 1 }
    expect(compareFps(summary!, earlier)).toBeCloseTo(5, 5)
    expect(recorder.sample(15, 110, 150, 9, false)).toBeNull()
  })
})
