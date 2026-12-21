// @vitest-environment happy-dom
import { act } from 'react'
import { describe, expect, test } from 'vitest'
import { strings } from '#/generated/strings'
import { click, renderApp } from '#/testing/renderApp'

async function setNumber(element: Element | null, value: string) {
  const input = element as HTMLInputElement
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    setter?.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

describe('Arena screen', () => {
  test('AC-arena-1: start runs the initial count, and pause and reset update the status', async () => {
    const app = await renderApp('/arena')
    const status = () => app.element.querySelector('[data-testid="arena.status"]')
    const active = () => app.element.querySelector('[data-testid="arena.active"]')
    expect(status()?.textContent).toBe(strings.arenaStatusIdle)
    await setNumber(app.element.querySelector('[data-testid="arena.initialCount"]'), '4')
    await click(app.element.querySelector('[data-testid="arena.start"]'))
    expect(status()?.textContent).toBe(strings.arenaStatusRunning)
    expect(active()?.textContent).toBe('4')
    await click(app.element.querySelector('[data-testid="arena.pause"]'))
    expect(status()?.textContent).toBe(strings.arenaStatusPaused)
    expect(app.element.querySelector('[data-testid="arena.pause"]')?.textContent).toBe(strings.arenaResume)
    await click(app.element.querySelector('[data-testid="arena.reset"]'))
    expect(status()?.textContent).toBe(strings.arenaStatusIdle)
    expect(active()?.textContent).toBe('0')
    app.unmount()
  })

  test('AC-arena-2: the control panel edits the simulation settings', async () => {
    const app = await renderApp('/arena')
    await setNumber(app.element.querySelector('[data-testid="arena.speed"]'), '400')
    await setNumber(app.element.querySelector('[data-testid="arena.radius"]'), '8')
    await setNumber(app.element.querySelector('[data-testid="arena.maxCount"]'), '250')
    await setNumber(app.element.querySelector('[data-testid="arena.multiplier"]'), '3')
    await setNumber(app.element.querySelector('[data-testid="arena.seed"]'), '15')
    expect((app.element.querySelector('[data-testid="arena.speed"]') as HTMLInputElement).value).toBe('400')
    expect((app.element.querySelector('[data-testid="arena.radius"]') as HTMLInputElement).value).toBe('8')
    expect((app.element.querySelector('[data-testid="arena.maxCount"]') as HTMLInputElement).value).toBe('250')
    expect((app.element.querySelector('[data-testid="arena.multiplier"]') as HTMLInputElement).value).toBe('3')
    expect((app.element.querySelector('[data-testid="arena.seed"]') as HTMLInputElement).value).toBe('15')
    for (const id of ['arena.trails', 'arena.glow', 'arena.ballCollision', 'arena.wallDuplication']) {
      const input = app.element.querySelector(`[data-testid="${id}"]`) as HTMLInputElement
      const before = input.checked
      await click(input)
      expect(input.checked).toBe(!before)
    }
    app.unmount()
  })

  test('AC-arena-3: benchmark presets and a custom duration can be chosen', async () => {
    const app = await renderApp('/arena')
    for (const id of ['light', 'medium', 'heavy', 'extreme', 'stress']) {
      expect(app.element.querySelector(`[data-testid="arena.benchmark.${id}"]`)).toBeTruthy()
    }
    await click(app.element.querySelector('[data-testid="arena.benchmark.light"]'))
    expect((app.element.querySelector('[data-testid="arena.initialCount"]') as HTMLInputElement).value).toBe('100')
    expect((app.element.querySelector('[data-testid="arena.maxCount"]') as HTMLInputElement).value).toBe('100')
    await setNumber(app.element.querySelector('[data-testid="arena.benchmarkDuration"]'), '4')
    expect((app.element.querySelector('[data-testid="arena.benchmarkDuration"]') as HTMLInputElement).value).toBe('4')
    expect(app.element.querySelector('[data-testid="arena.benchmark.run"]')?.textContent).toBe(strings.arenaBenchmarkRun)
    app.unmount()
  })

  test('AC-arena-4: the dashboard shows live metrics and the FPS graph', async () => {
    const app = await renderApp('/arena')
    for (const id of [
      'arena.active',
      'arena.created',
      'arena.walls',
      'arena.fps',
      'arena.frame',
      'arena.p95',
      'arena.minFps',
      'arena.maxFps',
      'arena.runtime',
      'arena.memory',
      'arena.graph',
      'arena.distribution',
      'arena.history',
    ]) {
      expect(app.element.querySelector(`[data-testid="${id}"]`)).toBeTruthy()
    }
    expect(app.element.querySelector('[data-testid="arena.canvas"]')).toBeTruthy()
    app.unmount()
  })
})
