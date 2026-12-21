import { GENERATION_COUNT, SIM_HEIGHT, SIM_WIDTH, type ArenaSettings } from '#/features/arena/sim/config'
import type { BallSimulation } from '#/features/arena/sim/BallSimulation'

const COLOR_VARS = [
  '--color-ball-cyan',
  '--color-ball-violet',
  '--color-ball-amber',
  '--color-ball-rose',
  '--color-ball-lime',
  '--color-ball-sky',
  '--color-ball-orange',
  '--color-ball-pink',
]

const FIELD_VAR = '--color-arena-field'
const OUTLINE_VAR = '--color-outline'

function cssColor(variable: string, fallback: string) {
  if (typeof document === 'undefined') return fallback
  const value = getComputedStyle(document.documentElement).getPropertyValue(variable).trim()
  return value || fallback
}

/**
 * Draws the body tables. Sprites are cached. The frame loop does not allocate gradients or sprites
 * unless the canvas size or the glow setting changes.
 */
export class ArenaRenderer {
  private readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D | null
  private readonly sprites = new Map<string, HTMLCanvasElement>()
  private viewW = 0
  private viewH = 0
  private dpr = 1
  private sheen: CanvasGradient | null = null
  private observer: ResizeObserver | null = null
  private cachedGlow: boolean | null = null
  private cachedSprites: HTMLCanvasElement[] = []
  private cachedColors: string[] = []

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d', { alpha: false })
    if (typeof ResizeObserver !== 'undefined') {
      this.observer = new ResizeObserver((entries) => {
        const rect = entries[0]?.contentRect
        if (!rect) return
        this.viewW = rect.width
        this.viewH = rect.height
      })
      this.observer.observe(canvas)
    }
  }

  dispose() {
    this.observer?.disconnect()
  }

  draw(sim: BallSimulation, settings: ArenaSettings) {
    const ctx = this.ctx
    if (!ctx) return
    const dpr = Math.min(2, typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1)
    const width = this.viewW || this.canvas.clientWidth || 1
    const height = this.viewH || this.canvas.clientHeight || 1
    const pixelW = Math.max(1, Math.round(width * dpr))
    const pixelH = Math.max(1, Math.round(height * dpr))
    if (this.canvas.width !== pixelW || this.canvas.height !== pixelH || this.dpr !== dpr) {
      this.canvas.width = pixelW
      this.canvas.height = pixelH
      this.dpr = dpr
      this.sheen = null
    }
    const scale = Math.min(pixelW / SIM_WIDTH, pixelH / SIM_HEIGHT)
    const ox = (pixelW - SIM_WIDTH * scale) / 2
    const oy = (pixelH - SIM_HEIGHT * scale) / 2
    const field = cssColor(FIELD_VAR, 'black')
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = settings.trails ? 0.18 : 1
    ctx.fillStyle = field
    ctx.fillRect(0, 0, pixelW, pixelH)
    ctx.globalAlpha = 1
    if (!settings.trails) {
      if (!this.sheen) {
        const gradient = ctx.createLinearGradient(0, oy, 0, oy + SIM_HEIGHT * scale)
        gradient.addColorStop(0, 'rgba(255,255,255,0.06)')
        gradient.addColorStop(1, 'rgba(0,0,0,0.22)')
        this.sheen = gradient
      }
      ctx.fillStyle = this.sheen
      ctx.fillRect(ox, oy, SIM_WIDTH * scale, SIM_HEIGHT * scale)
    }
    this.drawGrid(ctx, ox, oy, scale)
    const bodies = sim.bodies
    const n = bodies.count
    const sprites = this.generationSprites(settings.glow)
    const colors = this.cachedColors
    const radius = sim.config.radius
    const diameter = radius * (settings.glow ? 4.6 : 2.5) * scale
    const half = diameter * 0.5
    const x = bodies.x
    const y = bodies.y
    const generation = bodies.generation
    const flash = bodies.flash
    for (let i = 0; i < n; i++) {
      const sprite = sprites[generation[i]! & (GENERATION_COUNT - 1)]!
      const dx = ox + x[i]! * scale - half
      const dy = oy + y[i]! * scale - half
      ctx.drawImage(sprite, dx, dy, diameter, diameter)
      const life = flash[i]!
      if (life > 0) {
        ctx.globalAlpha = life / 0.18
        ctx.strokeStyle = colors[generation[i]! & (GENERATION_COUNT - 1)] ?? 'white'
        ctx.lineWidth = Math.max(1, scale)
        ctx.beginPath()
        ctx.arc(ox + x[i]! * scale, oy + y[i]! * scale, radius * scale * (1.4 + (1 - life / 0.18) * 0.8), 0, Math.PI * 2)
        ctx.stroke()
        ctx.globalAlpha = 1
      }
    }
  }

  private drawGrid(ctx: CanvasRenderingContext2D, ox: number, oy: number, scale: number) {
    ctx.globalAlpha = 0.14
    ctx.strokeStyle = cssColor(OUTLINE_VAR, 'white')
    ctx.lineWidth = 1
    ctx.beginPath()
    for (let gx = 0; gx <= SIM_WIDTH; gx += 80) {
      const px = ox + gx * scale
      ctx.moveTo(px, oy)
      ctx.lineTo(px, oy + SIM_HEIGHT * scale)
    }
    for (let gy = 0; gy <= SIM_HEIGHT; gy += 80) {
      const py = oy + gy * scale
      ctx.moveTo(ox, py)
      ctx.lineTo(ox + SIM_WIDTH * scale, py)
    }
    ctx.stroke()
    ctx.globalAlpha = 1
  }

  private generationSprites(glow: boolean) {
    if (this.cachedGlow === glow && this.cachedSprites.length === GENERATION_COUNT) return this.cachedSprites
    const sprites: HTMLCanvasElement[] = []
    const colors: string[] = []
    for (let i = 0; i < GENERATION_COUNT; i++) {
      const color = cssColor(COLOR_VARS[i]!, 'white')
      colors.push(color)
      const key = `${color}:${glow ? 1 : 0}`
      let sprite = this.sprites.get(key)
      if (!sprite) {
        sprite = this.makeSprite(color, glow)
        this.sprites.set(key, sprite)
      }
      sprites.push(sprite)
    }
    this.cachedGlow = glow
    this.cachedSprites = sprites
    this.cachedColors = colors
    return sprites
  }

  private makeSprite(color: string, glow: boolean) {
    const size = 64
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    if (!ctx) return canvas
    const center = size / 2
    if (glow) {
      const gradient = ctx.createRadialGradient(center, center, 4, center, center, 30)
      gradient.addColorStop(0, color)
      gradient.addColorStop(0.42, color)
      gradient.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = gradient
      ctx.beginPath()
      ctx.arc(center, center, 30, 0, Math.PI * 2)
      ctx.fill()
    } else {
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.arc(center, center, 26, 0, Math.PI * 2)
      ctx.fill()
    }
    return canvas
  }
}
