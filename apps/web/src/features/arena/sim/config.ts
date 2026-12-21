/** Fixed simulation space. Rendering scales it onto the canvas, so seeds stay reproducible. */
export const SIM_WIDTH = 1280
export const SIM_HEIGHT = 720

/** One simulation step. The animation loop may run several of these per frame. */
export const FIXED_STEP = 1 / 60

/** Hard ceiling so a run cannot allocate without bound. */
export const MAX_BALLS = 20000

export const GENERATION_COUNT = 8

export interface ArenaSettings {
  initialCount: number
  speed: number
  radius: number
  maxCount: number
  multiplier: number
  trails: boolean
  glow: boolean
  ballCollision: boolean
  wallDuplication: boolean
  seed: number
  duration: number
}

export interface SimStats {
  active: number
  created: number
  wallCollisions: number
  peak: number
}

export const DEFAULT_SETTINGS: ArenaSettings = {
  initialCount: 1,
  speed: 220,
  radius: 12,
  maxCount: 2000,
  multiplier: 1,
  trails: true,
  glow: true,
  ballCollision: false,
  wallDuplication: true,
  seed: 0,
  duration: 10,
}

export interface BenchmarkPreset {
  name: 'light' | 'medium' | 'heavy' | 'extreme' | 'stress'
  initialCount: number
  maxCount: number
  speed: number
  radius: number
}

/** Stable populations: duplication is off so the count stays at the named size. */
export const PRESETS: Record<BenchmarkPreset['name'], BenchmarkPreset> = {
  light: { name: 'light', initialCount: 100, maxCount: 100, speed: 200, radius: 14 },
  medium: { name: 'medium', initialCount: 500, maxCount: 500, speed: 220, radius: 10 },
  heavy: { name: 'heavy', initialCount: 1000, maxCount: 1000, speed: 240, radius: 8 },
  extreme: { name: 'extreme', initialCount: 5000, maxCount: 5000, speed: 260, radius: 5 },
  stress: { name: 'stress', initialCount: 10000, maxCount: 10000, speed: 280, radius: 4 },
}

function clampInt(value: number, min: number, max: number) {
  if (!Number.isFinite(value)) return min
  return Math.min(max, Math.max(min, Math.round(value)))
}

/** Keeps every control inside the range the simulation can run. */
export function clampSettings(input: ArenaSettings): ArenaSettings {
  const maxCount = clampInt(input.maxCount, 1, MAX_BALLS)
  const radius = Math.min(36, Math.max(3, Number.isFinite(input.radius) ? input.radius : 12))
  return {
    initialCount: clampInt(input.initialCount, 1, maxCount),
    speed: clampInt(input.speed, 40, 1600),
    radius: Math.round(radius * 10) / 10,
    maxCount,
    multiplier: clampInt(input.multiplier, 1, 8),
    trails: input.trails,
    glow: input.glow,
    ballCollision: input.ballCollision,
    wallDuplication: input.wallDuplication,
    seed: clampInt(input.seed, 0, 2147483646),
    duration: clampInt(input.duration, 1, 120),
  }
}

export function applyPreset(current: ArenaSettings, preset: BenchmarkPreset): ArenaSettings {
  return clampSettings({
    ...current,
    initialCount: preset.initialCount,
    maxCount: preset.maxCount,
    speed: preset.speed,
    radius: preset.radius,
    ballCollision: false,
    wallDuplication: false,
  })
}
