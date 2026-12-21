/** Draws the live FPS / ball series. Colors come from the caller. */
export function drawSeries(
  canvas: HTMLCanvasElement,
  fps: number[],
  balls: number[],
  fpsColor: string,
  ballColor: string,
  field: string,
) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const dpr = Math.min(2, typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1)
  const width = canvas.clientWidth || 300
  const height = canvas.clientHeight || 96
  const pixelW = Math.max(1, Math.round(width * dpr))
  const pixelH = Math.max(1, Math.round(height * dpr))
  if (canvas.width !== pixelW || canvas.height !== pixelH) {
    canvas.width = pixelW
    canvas.height = pixelH
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = field
  ctx.fillRect(0, 0, pixelW, pixelH)
  stroke(ctx, fps, fpsColor, pixelW, pixelH)
  stroke(ctx, balls, ballColor, pixelW, pixelH)
}

export function drawHistogram(canvas: HTMLCanvasElement, buckets: number[], color: string, field: string) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const dpr = Math.min(2, typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1)
  const width = canvas.clientWidth || 300
  const height = canvas.clientHeight || 72
  const pixelW = Math.max(1, Math.round(width * dpr))
  const pixelH = Math.max(1, Math.round(height * dpr))
  if (canvas.width !== pixelW || canvas.height !== pixelH) {
    canvas.width = pixelW
    canvas.height = pixelH
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = field
  ctx.fillRect(0, 0, pixelW, pixelH)
  if (buckets.length === 0) return
  let max = 1
  for (let i = 0; i < buckets.length; i++) if (buckets[i]! > max) max = buckets[i]!
  const gap = 1
  const bar = pixelW / buckets.length
  ctx.fillStyle = color
  for (let i = 0; i < buckets.length; i++) {
    const h = (buckets[i]! / max) * (pixelH - 4)
    ctx.fillRect(i * bar + gap, pixelH - h, Math.max(1, bar - gap * 2), h)
  }
}

function stroke(ctx: CanvasRenderingContext2D, values: number[], color: string, width: number, height: number) {
  if (values.length < 2) return
  let max = 1
  for (let i = 0; i < values.length; i++) if (values[i]! > max) max = values[i]!
  ctx.beginPath()
  ctx.strokeStyle = color
  ctx.lineWidth = 2
  for (let i = 0; i < values.length; i++) {
    const x = (i / (values.length - 1)) * width
    const y = height - (values[i]! / max) * (height - 4) - 2
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.stroke()
}
