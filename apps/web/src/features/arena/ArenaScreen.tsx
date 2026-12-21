import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { AppCard } from '#/core/designsystem/AppCard'
import { Page } from '#/core/designsystem/Page'
import { BenchmarkRecorder, compareFps, isBenchmarkSummary, type BenchmarkSummary } from '#/features/arena/perf/BenchmarkRecorder'
import { PerformanceMonitor } from '#/features/arena/perf/PerformanceMonitor'
import { drawHistogram, drawSeries } from '#/features/arena/render/charts'
import { ArenaRenderer } from '#/features/arena/render/ArenaRenderer'
import { BallSimulation } from '#/features/arena/sim/BallSimulation'
import {
  PRESETS,
  applyPreset,
  clampSettings,
  type ArenaSettings,
  type BenchmarkPreset,
} from '#/features/arena/sim/config'
import { strings } from '#/generated/strings'
import { AppSpacing } from '#/generated/tokens'

const HISTORY_KEY = 'arena.history'

const fieldClass =
  'min-h-touch-target w-full rounded-md border border-outline bg-background px-md text-body text-on-background'
const primaryButton =
  'inline-flex min-h-touch-target items-center justify-center rounded-md bg-primary px-lg text-label text-on-primary disabled:opacity-50'
const quietButton =
  'inline-flex min-h-touch-target items-center justify-center rounded-md border border-outline bg-surface px-md text-label text-on-surface'

type Phase = 'idle' | 'running' | 'paused'
type Scenario = BenchmarkPreset['name'] | 'custom'

function cssVar(name: string, fallback: string) {
  if (typeof document === 'undefined') return fallback
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return value || fallback
}

function fixed(value: number, digits: number) {
  if (!Number.isFinite(value)) return '0'
  return value.toFixed(digits)
}

function benchmarkName(name: string) {
  switch (name) {
    case 'light':
      return strings.arenaBenchmarkLight
    case 'medium':
      return strings.arenaBenchmarkMedium
    case 'heavy':
      return strings.arenaBenchmarkHeavy
    case 'extreme':
      return strings.arenaBenchmarkExtreme
    case 'stress':
      return strings.arenaBenchmarkStress
    default:
      return strings.arenaBenchmarkCustom
  }
}

function loadHistory(): BenchmarkSummary[] {
  if (typeof localStorage === 'undefined') return []
  try {
    const raw = localStorage.getItem(HISTORY_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isBenchmarkSummary).slice(0, 12)
  } catch {
    return []
  }
}

export function ArenaScreen() {
  const [sim] = useState(() => new BallSimulation())
  const [monitor] = useState(() => new PerformanceMonitor())
  const metrics = useSyncExternalStore(monitor.subscribe, monitor.snapshot, monitor.snapshot)
  const [settings, setSettings] = useState<ArenaSettings>(() => clampSettings(sim.config))
  const [phase, setPhase] = useState<Phase>('idle')
  const [scenario, setScenario] = useState<Scenario>('custom')
  const [benchmarkOn, setBenchmarkOn] = useState(false)
  const [resolvedSeed, setResolvedSeed] = useState(0)
  const [history, setHistory] = useState<BenchmarkSummary[]>([])
  const [historyReady, setHistoryReady] = useState(false)
  const settingsRef = useRef(settings)
  const rendererRef = useRef<ArenaRenderer | null>(null)
  const recorderRef = useRef<BenchmarkRecorder | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const graphRef = useRef<HTMLCanvasElement>(null)
  const histogramRef = useRef<HTMLCanvasElement>(null)
  settingsRef.current = settings

  useEffect(() => {
    sim.setConfig(settings)
  }, [sim, settings])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const renderer = new ArenaRenderer(canvas)
    rendererRef.current = renderer
    renderer.draw(sim, settingsRef.current)
    const off = sim.engine.onFrame((dtMs) => {
      renderer.draw(sim, settingsRef.current)
      monitor.frame(dtMs, sim.stats, sim.engine.paused)
      const summary = recorderRef.current?.sample(
        dtMs,
        sim.stats.active,
        sim.stats.created,
        sim.stats.wallCollisions,
        sim.engine.paused,
      )
      if (!summary) return
      recorderRef.current = null
      sim.pause()
      setBenchmarkOn(false)
      setPhase('paused')
      setHistory((rows) => [summary, ...rows].slice(0, 12))
    })
    return () => {
      off()
      renderer.dispose()
      rendererRef.current = null
      recorderRef.current = null
      sim.reset()
    }
  }, [sim, monitor])

  useEffect(() => {
    setHistory(loadHistory())
    setHistoryReady(true)
  }, [])

  useEffect(() => {
    if (!historyReady || typeof localStorage === 'undefined') return
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history))
  }, [history, historyReady])

  useEffect(() => {
    const graph = graphRef.current
    if (!graph) return
    drawSeries(
      graph,
      metrics.historyFps,
      metrics.historyBalls,
      cssVar('--color-ball-cyan', 'white'),
      cssVar('--color-ball-amber', 'white'),
      cssVar('--color-arena-field', 'black'),
    )
  }, [metrics])

  useEffect(() => {
    const histogram = histogramRef.current
    if (!histogram) return
    drawHistogram(
      histogram,
      history[0]?.histogram ?? [],
      cssVar('--color-ball-violet', 'white'),
      cssVar('--color-arena-field', 'black'),
    )
  }, [history])

  function launch(next: ArenaSettings, record: boolean) {
    recorderRef.current = null
    setBenchmarkOn(record)
    monitor.reset()
    const seed = sim.prepare(next)
    setResolvedSeed(seed)
    if (record) recorderRef.current = new BenchmarkRecorder(scenario, next.duration * 1000, seed)
    monitor.note(sim.stats)
    monitor.publish()
    sim.start()
    setPhase('running')
  }

  const status =
    phase === 'running' ? strings.arenaStatusRunning : phase === 'paused' ? strings.arenaStatusPaused : strings.arenaStatusIdle

  return (
    <Page width="full">
      <div className="grid gap-lg lg:grid-cols-3">
        <div className="flex flex-col gap-lg lg:col-span-2">
          <div className="flex flex-wrap items-end justify-between gap-md">
            <div>
              <h1 className="text-display">{strings.arenaTitle}</h1>
              <p className="mt-sm max-w-2xl text-body text-on-surface-variant">{strings.arenaLead}</p>
            </div>
            <p className="text-label text-primary" data-testid="arena.status">
              {benchmarkOn ? strings.arenaBenchmarkRunning : status}
            </p>
          </div>

          <canvas
            ref={canvasRef}
            data-testid="arena.canvas"
            aria-label={strings.arenaCanvasLabel}
            className="aspect-video w-full rounded-lg border border-outline bg-arena-field"
          />

          <AppCard>
            <h2 className="text-title">{strings.arenaMetrics}</h2>
            <div className="mt-md grid grid-cols-2 gap-md md:grid-cols-3">
              <Metric label={strings.arenaMetricActive} value={String(metrics.active)} testId="arena.active" />
              <Metric label={strings.arenaMetricCreated} value={String(metrics.created)} testId="arena.created" />
              <Metric label={strings.arenaMetricWalls} value={String(metrics.wallCollisions)} testId="arena.walls" />
              <Metric label={strings.arenaMetricFps} value={fixed(metrics.fps, 0)} testId="arena.fps" />
              <Metric label={strings.arenaMetricFrame} value={fixed(metrics.avgFrameMs, 2)} testId="arena.frame" />
              <Metric label={strings.arenaMetricP95} value={fixed(metrics.p95FrameMs, 2)} testId="arena.p95" />
              <Metric label={strings.arenaMetricMinFps} value={fixed(metrics.minFps, 0)} testId="arena.minFps" />
              <Metric label={strings.arenaMetricMaxFps} value={fixed(metrics.maxFps, 0)} testId="arena.maxFps" />
              <Metric label={strings.arenaMetricRuntime} value={fixed(metrics.runtime, 1)} testId="arena.runtime" />
              <Metric
                label={strings.arenaMetricMemory}
                value={metrics.memoryMb == null ? strings.arenaMemoryUnavailable : fixed(metrics.memoryMb, 1)}
                testId="arena.memory"
              />
            </div>
            <p className="mt-lg text-label text-on-surface-variant">{strings.arenaGraph}</p>
            <canvas ref={graphRef} data-testid="arena.graph" className="mt-sm w-full rounded-md" style={{ height: AppSpacing.xxl * 4 }} />
            <p className="mt-lg text-label text-on-surface-variant">{strings.arenaDistribution}</p>
            <canvas
              ref={histogramRef}
              data-testid="arena.distribution"
              className="mt-sm w-full rounded-md"
              style={{ height: AppSpacing.xxl * 3 }}
            />
          </AppCard>
        </div>

        <div className="flex flex-col gap-lg">
          <AppCard>
            <h2 className="text-title">{strings.arenaControls}</h2>
            <div className="mt-md flex flex-wrap gap-sm">
              <button type="button" data-testid="arena.start" className={primaryButton} onClick={() => launch(settings, false)}>
                {strings.arenaStart}
              </button>
              <button
                type="button"
                data-testid="arena.pause"
                className={quietButton}
                disabled={phase === 'idle'}
                onClick={() => {
                  if (phase === 'running') {
                    sim.pause()
                    setPhase('paused')
                  } else if (phase === 'paused') {
                    sim.resume()
                    sim.start()
                    setPhase('running')
                  }
                }}
              >
                {phase === 'paused' ? strings.arenaResume : strings.arenaPause}
              </button>
              <button
                type="button"
                data-testid="arena.reset"
                className={quietButton}
                onClick={() => {
                  recorderRef.current = null
                  setBenchmarkOn(false)
                  sim.reset()
                  monitor.reset()
                  setPhase('idle')
                  setResolvedSeed(0)
                  rendererRef.current?.draw(sim, settingsRef.current)
                }}
              >
                {strings.arenaReset}
              </button>
            </div>
            <div className="mt-lg grid gap-md">
              <NumberField
                testId="arena.initialCount"
                label={strings.arenaInitialCount}
                value={settings.initialCount}
                min={1}
                max={settings.maxCount}
                step={1}
                onChange={(value) => updateNumber(setSettings, setScenario, 'initialCount', value)}
              />
              <NumberField
                testId="arena.speed"
                label={strings.arenaSpeed}
                value={settings.speed}
                min={40}
                max={1600}
                step={10}
                onChange={(value) => updateNumber(setSettings, setScenario, 'speed', value)}
              />
              <NumberField
                testId="arena.radius"
                label={strings.arenaRadius}
                value={settings.radius}
                min={3}
                max={36}
                step={0.5}
                onChange={(value) => updateNumber(setSettings, setScenario, 'radius', value)}
              />
              <NumberField
                testId="arena.maxCount"
                label={strings.arenaMaxCount}
                value={settings.maxCount}
                min={1}
                max={20000}
                step={1}
                onChange={(value) => updateNumber(setSettings, setScenario, 'maxCount', value)}
              />
              <NumberField
                testId="arena.multiplier"
                label={strings.arenaMultiplier}
                value={settings.multiplier}
                min={1}
                max={8}
                step={1}
                onChange={(value) => updateNumber(setSettings, setScenario, 'multiplier', value)}
              />
              <NumberField
                testId="arena.seed"
                label={strings.arenaSeed}
                value={settings.seed}
                min={0}
                max={2147483646}
                step={1}
                onChange={(value) => updateNumber(setSettings, setScenario, 'seed', value)}
              />
              <p className="text-caption text-on-surface-variant">
                {strings.arenaSeedHint} {resolvedSeed}
              </p>
            </div>
            <div className="mt-md flex flex-col">
              <Toggle
                testId="arena.trails"
                label={strings.arenaTrails}
                checked={settings.trails}
                onChange={(checked) => setSettings((current) => ({ ...current, trails: checked }))}
              />
              <Toggle
                testId="arena.glow"
                label={strings.arenaGlow}
                checked={settings.glow}
                onChange={(checked) => setSettings((current) => ({ ...current, glow: checked }))}
              />
              <Toggle
                testId="arena.ballCollision"
                label={strings.arenaBallCollision}
                checked={settings.ballCollision}
                onChange={(checked) => setSettings((current) => ({ ...current, ballCollision: checked }))}
              />
              <Toggle
                testId="arena.wallDuplication"
                label={strings.arenaWallDuplication}
                checked={settings.wallDuplication}
                onChange={(checked) => setSettings((current) => ({ ...current, wallDuplication: checked }))}
              />
            </div>
          </AppCard>

          <AppCard>
            <h2 className="text-title">{strings.arenaBenchmarks}</h2>
            <div className="mt-md flex flex-wrap gap-sm">
              <PresetButton name="light" scenario={scenario} onSelect={() => selectPreset(setSettings, setScenario, 'light')} />
              <PresetButton name="medium" scenario={scenario} onSelect={() => selectPreset(setSettings, setScenario, 'medium')} />
              <PresetButton name="heavy" scenario={scenario} onSelect={() => selectPreset(setSettings, setScenario, 'heavy')} />
              <PresetButton name="extreme" scenario={scenario} onSelect={() => selectPreset(setSettings, setScenario, 'extreme')} />
              <PresetButton name="stress" scenario={scenario} onSelect={() => selectPreset(setSettings, setScenario, 'stress')} />
            </div>
            <div className="mt-md">
              <NumberField
                testId="arena.benchmarkDuration"
                label={strings.arenaBenchmarkDuration}
                value={settings.duration}
                min={1}
                max={120}
                step={1}
                onChange={(value) => updateNumber(setSettings, setScenario, 'duration', value, false)}
              />
            </div>
            <button type="button" data-testid="arena.benchmark.run" className={`${primaryButton} mt-md w-full`} onClick={() => launch(settings, true)}>
              {strings.arenaBenchmarkRun}
            </button>
          </AppCard>
        </div>

        <div className="lg:col-span-3">
          <AppCard>
            <h2 className="text-title">{strings.arenaSummary}</h2>
            <div className="mt-md grid grid-cols-4 gap-sm text-caption text-on-surface-variant">
              <span>{strings.arenaBenchmarks}</span>
              <span>{strings.arenaMetricFps}</span>
              <span>{strings.arenaMetricPeak}</span>
              <span>{strings.arenaMetricP95}</span>
            </div>
            {history.length === 0 ? <p className="mt-md text-body text-on-surface-variant">{strings.arenaSummaryEmpty}</p> : null}
            <ul className="mt-sm" data-testid="arena.history">
              {history.map((run, index) => {
                const previous = history[index + 1]
                return (
                  <li key={run.id} className="grid grid-cols-4 gap-sm border-b border-outline py-sm text-body">
                    <span>{benchmarkName(run.name)}</span>
                    <span>
                      {fixed(run.avgFps, 1)}
                      {previous ? <span className="ms-sm text-caption text-on-surface-variant">{fixed(compareFps(run, previous), 1)}</span> : null}
                    </span>
                    <span>{run.peakBalls}</span>
                    <span>{fixed(run.p95FrameMs, 2)}</span>
                  </li>
                )
              })}
            </ul>
          </AppCard>
        </div>
      </div>
    </Page>
  )
}

function updateNumber(
  setSettings: (update: (current: ArenaSettings) => ArenaSettings) => void,
  setScenario: (scenario: Scenario) => void,
  key: keyof ArenaSettings,
  raw: string,
  markCustom = true,
) {
  const parsed = Number(raw)
  if (markCustom) setScenario('custom')
  setSettings((current) => clampSettings({ ...current, [key]: Number.isFinite(parsed) ? parsed : current[key] }))
}

function selectPreset(
  setSettings: (update: (current: ArenaSettings) => ArenaSettings) => void,
  setScenario: (scenario: Scenario) => void,
  name: BenchmarkPreset['name'],
) {
  setScenario(name)
  setSettings((current) => applyPreset(current, PRESETS[name]))
}

function Metric({ label, value, testId }: { label: string; value: string; testId: string }) {
  return (
    <div>
      <p className="text-caption text-on-surface-variant">{label}</p>
      <p className="text-title" data-testid={testId}>
        {value}
      </p>
    </div>
  )
}

function NumberField({
  testId,
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  testId: string
  label: string
  value: number
  min: number
  max: number
  step: number
  onChange: (value: string) => void
}) {
  return (
    <label className="flex flex-col gap-xs">
      <span className="text-label text-on-surface-variant">{label}</span>
      <input
        data-testid={testId}
        className={fieldClass}
        type="number"
        inputMode="decimal"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  )
}

function Toggle({
  testId,
  label,
  checked,
  onChange,
}: {
  testId: string
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="flex min-h-touch-target items-center justify-between gap-md">
      <span className="text-body">{label}</span>
      <input
        data-testid={testId}
        type="checkbox"
        role="switch"
        className="size-4 accent-primary"
        checked={checked}
        aria-label={label}
        onChange={(event) => onChange(event.target.checked)}
      />
    </label>
  )
}

function PresetButton({
  name,
  scenario,
  onSelect,
}: {
  name: BenchmarkPreset['name']
  scenario: Scenario
  onSelect: () => void
}) {
  const testId =
    name === 'light'
      ? 'arena.benchmark.light'
      : name === 'medium'
        ? 'arena.benchmark.medium'
        : name === 'heavy'
          ? 'arena.benchmark.heavy'
          : name === 'extreme'
            ? 'arena.benchmark.extreme'
            : 'arena.benchmark.stress'
  return (
    <button type="button" data-testid={testId} className={`${quietButton} ${scenario === name ? 'border-primary' : ''}`} onClick={onSelect}>
      {benchmarkName(name)}
    </button>
  )
}
