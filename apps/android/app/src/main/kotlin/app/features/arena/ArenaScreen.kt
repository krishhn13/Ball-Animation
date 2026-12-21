package app.features.arena

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Paint
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.tooling.preview.Preview
import app.R
import app.core.designsystem.AppCard
import app.core.designsystem.AppTheme
import app.core.designsystem.ControlContentPadding
import app.core.designsystem.scaledToHeight
import app.generated.AppIconSize
import app.generated.AppIcons
import app.generated.AppSize
import app.generated.AppSpacing
import app.generated.AppTypography
import java.util.Locale
import kotlin.math.min
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive

private const val HISTORY_KEY = "arena.history"

private class Session {
    val sim = BallSimulation()
    val monitor = PerformanceMonitor()
    var recorder: BenchmarkRecorder? = null
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ArenaScreen(onBack: () -> Unit) {
    val context = LocalContext.current
    val session = remember { Session() }
    var settings by remember { mutableStateOf(ArenaSettings()) }
    var phase by remember { mutableStateOf("idle") }
    var scenario by remember { mutableStateOf("custom") }
    var benchmarkOn by remember { mutableStateOf(false) }
    var resolvedSeed by remember { mutableIntStateOf(0) }
    var looping by remember { mutableStateOf(false) }
    var revision by remember { mutableIntStateOf(0) }
    var metrics by remember { mutableStateOf(session.monitor.current) }
    var history by remember { mutableStateOf(emptyList<BenchmarkSummary>()) }
    var historyReady by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) {
        history = loadHistory(context)
        historyReady = true
    }
    LaunchedEffect(history, historyReady) {
        if (historyReady) saveHistory(context, history)
    }

    val status = when {
        benchmarkOn -> stringResource(R.string.arena_benchmark_running)
        phase == "running" -> stringResource(R.string.arena_status_running)
        phase == "paused" -> stringResource(R.string.arena_status_paused)
        else -> stringResource(R.string.arena_status_idle)
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(stringResource(R.string.arena_title)) },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(AppIcons.back, contentDescription = stringResource(R.string.common_back), modifier = Modifier.size(AppIconSize.md))
                    }
                },
            )
        },
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .verticalScroll(rememberScrollState())
                .padding(AppSpacing.lg),
            verticalArrangement = Arrangement.spacedBy(AppSpacing.lg),
        ) {
            Text(stringResource(R.string.arena_lead), style = AppTypography.body, color = AppTheme.colors.onSurfaceVariant)
            Text(status, style = AppTypography.label, color = AppTheme.colors.primary, modifier = Modifier.testTag("arena.status"))
            ArenaField(
                session = session,
                settings = settings,
                looping = looping,
                revision = revision,
                onMetrics = { metrics = it },
                onFinished = {
                    benchmarkOn = false
                    phase = "paused"
                    history = (listOf(it) + history).take(12)
                },
            )
            MetricsCard(metrics, history.firstOrNull()?.histogram)
            ControlsCard(
                settings = settings,
                phase = phase,
                resolvedSeed = resolvedSeed,
                onSettings = { next, custom ->
                    settings = next
                    if (custom) scenario = "custom"
                    session.sim.setConfig(next)
                },
                onStart = {
                    session.recorder = null
                    benchmarkOn = false
                    session.monitor.reset()
                    resolvedSeed = session.sim.prepare(settings)
                    session.monitor.publish(session.sim.stats)
                    metrics = session.monitor.current
                    looping = true
                    phase = "running"
                    revision += 1
                },
                onPause = {
                    if (phase == "running") {
                        session.sim.pause()
                        phase = "paused"
                    } else if (phase == "paused") {
                        session.sim.resume()
                        looping = true
                        phase = "running"
                    }
                },
                onReset = {
                    session.recorder = null
                    benchmarkOn = false
                    session.sim.reset()
                    session.monitor.reset()
                    metrics = session.monitor.current
                    looping = false
                    phase = "idle"
                    resolvedSeed = 0
                    revision += 1
                },
            )
            BenchmarkCard(
                settings = settings,
                scenario = scenario,
                onDuration = { settings = it; session.sim.setConfig(it) },
                onPreset = { name ->
                    val preset = PRESETS.first { it.name == name }
                    scenario = name
                    settings = applyPreset(settings, preset)
                    session.sim.setConfig(settings)
                },
                onRun = {
                    session.monitor.reset()
                    resolvedSeed = session.sim.prepare(settings)
                    session.recorder = BenchmarkRecorder(scenario, settings.duration * 1000.0, resolvedSeed)
                    session.monitor.publish(session.sim.stats)
                    metrics = session.monitor.current
                    benchmarkOn = true
                    looping = true
                    phase = "running"
                    revision += 1
                },
            )
            HistoryCard(history)
        }
    }
}

@Composable
private fun ArenaField(
    session: Session,
    settings: ArenaSettings,
    looping: Boolean,
    revision: Int,
    onMetrics: (LiveMetrics) -> Unit,
    onFinished: (BenchmarkSummary) -> Unit,
) {
    var tick by remember { mutableIntStateOf(0) }
    val label = stringResource(R.string.arena_canvas_label)
    val field = AppTheme.colors.arenaField
    val outline = AppTheme.colors.outline
    val palette = listOf(
        AppTheme.colors.ballCyan,
        AppTheme.colors.ballViolet,
        AppTheme.colors.ballAmber,
        AppTheme.colors.ballRose,
        AppTheme.colors.ballLime,
        AppTheme.colors.ballSky,
        AppTheme.colors.ballOrange,
        AppTheme.colors.ballPink,
    )
    val buffer = remember { FieldBitmap() }
    LaunchedEffect(looping) {
        if (!looping) return@LaunchedEffect
        var last = System.nanoTime()
        while (isActive) {
            delay(16)
            val now = System.nanoTime()
            val dt = ((now - last) / 1_000_000.0).coerceIn(1.0, 100.0)
            last = now
            session.sim.frame(dt)
            val summary = session.recorder?.sample(
                dt,
                session.sim.stats.active,
                session.sim.stats.created,
                session.sim.stats.wallCollisions,
                session.sim.paused,
            )
            if (session.monitor.frame(dt, session.sim.stats, session.sim.paused)) onMetrics(session.monitor.current)
            if (summary != null) {
                session.recorder = null
                session.sim.pause()
                onFinished(summary)
            }
            tick += 1
        }
    }
    Canvas(
        modifier = Modifier
            .fillMaxWidth()
            .aspectRatio(16f / 9f)
            .testTag("arena.canvas")
            .semantics { contentDescription = label },
    ) {
        val frame = tick + revision
        if (frame < 0) return@Canvas
        val width = size.width.toInt().coerceAtLeast(1)
        val height = size.height.toInt().coerceAtLeast(1)
        val image = buffer.render(width, height, field, outline, palette, session.sim, settings)
        drawImage(image)
    }
}

private class FieldBitmap {
    private var bitmap: Bitmap? = null
    private var image = null as androidx.compose.ui.graphics.ImageBitmap?
    private val canvas = android.graphics.Canvas()
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)

    fun render(
        width: Int,
        height: Int,
        field: Color,
        outline: Color,
        palette: List<Color>,
        sim: BallSimulation,
        settings: ArenaSettings,
    ): androidx.compose.ui.graphics.ImageBitmap {
        var bmp = bitmap
        if (bmp == null || bmp.width != width || bmp.height != height) {
            bmp = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
            bitmap = bmp
            canvas.setBitmap(bmp)
            image = bmp.asImageBitmap()
        }
        val scale = min(width / SIM_WIDTH, height / SIM_HEIGHT).toFloat()
        val ox = ((width - SIM_WIDTH * scale) / 2).toFloat()
        val oy = ((height - SIM_HEIGHT * scale) / 2).toFloat()
        paint.style = Paint.Style.FILL
        paint.color = field.toArgb()
        paint.alpha = if (settings.trails) 46 else 255
        canvas.drawRect(0f, 0f, width.toFloat(), height.toFloat(), paint)
        paint.alpha = 40
        paint.color = outline.toArgb()
        paint.strokeWidth = 1f
        paint.style = Paint.Style.STROKE
        var gx = 0.0
        while (gx <= SIM_WIDTH) {
            val px = ox + (gx * scale).toFloat()
            canvas.drawLine(px, oy, px, oy + (SIM_HEIGHT * scale).toFloat(), paint)
            gx += 80
        }
        var gy = 0.0
        while (gy <= SIM_HEIGHT) {
            val py = oy + (gy * scale).toFloat()
            canvas.drawLine(ox, py, ox + (SIM_WIDTH * scale).toFloat(), py, paint)
            gy += 80
        }
        paint.style = Paint.Style.FILL
        val radius = (sim.config.radius * scale).toFloat()
        val n = sim.count
        for (i in 0 until n) {
            val color = palette[sim.generation[i] and 7].toArgb()
            val cx = ox + (sim.x[i] * scale).toFloat()
            val cy = oy + (sim.y[i] * scale).toFloat()
            if (settings.glow) {
                paint.color = color
                paint.alpha = 70
                canvas.drawCircle(cx, cy, radius * 2.2f, paint)
            }
            paint.color = color
            paint.alpha = 255
            canvas.drawCircle(cx, cy, radius, paint)
        }
        return image!!
    }
}

@Composable
private fun MetricsCard(metrics: LiveMetrics, histogram: IntArray?) {
    AppCard {
        Text(stringResource(R.string.arena_metrics), style = AppTypography.title)
        MetricGrid(metrics)
        Text(stringResource(R.string.arena_graph), style = AppTypography.label, color = AppTheme.colors.onSurfaceVariant)
        SeriesChart(metrics, Modifier.fillMaxWidth().height(AppSpacing.xxl * 4).testTag("arena.graph"))
        Text(stringResource(R.string.arena_distribution), style = AppTypography.label, color = AppTheme.colors.onSurfaceVariant)
        HistogramChart(histogram, Modifier.fillMaxWidth().height(AppSpacing.xxl * 3).testTag("arena.distribution"))
    }
}

@Composable
private fun MetricGrid(metrics: LiveMetrics) {
    Column(verticalArrangement = Arrangement.spacedBy(AppSpacing.md)) {
        MetricRow(R.string.arena_metric_active, metrics.active.toString(), "arena.active", R.string.arena_metric_created, metrics.created.toString(), "arena.created")
        MetricRow(R.string.arena_metric_walls, metrics.wallCollisions.toString(), "arena.walls", R.string.arena_metric_fps, fixed(metrics.fps, 0), "arena.fps")
        MetricRow(R.string.arena_metric_frame, fixed(metrics.avgFrameMs, 2), "arena.frame", R.string.arena_metric_p95, fixed(metrics.p95FrameMs, 2), "arena.p95")
        MetricRow(R.string.arena_metric_min_fps, fixed(metrics.minFps, 0), "arena.minFps", R.string.arena_metric_max_fps, fixed(metrics.maxFps, 0), "arena.maxFps")
        MetricRow(
            R.string.arena_metric_runtime,
            fixed(metrics.runtime, 1),
            "arena.runtime",
            R.string.arena_metric_memory,
            fixed(metrics.memoryMb, 1),
            "arena.memory",
        )
    }
}

@Composable
private fun MetricRow(
    leftLabel: Int,
    leftValue: String,
    leftTag: String,
    rightLabel: Int,
    rightValue: String,
    rightTag: String,
) {
    Row(horizontalArrangement = Arrangement.spacedBy(AppSpacing.md)) {
        Metric(leftLabel, leftValue, leftTag, Modifier.weight(1f))
        Metric(rightLabel, rightValue, rightTag, Modifier.weight(1f))
    }
}

@Composable
private fun Metric(label: Int, value: String, tag: String, modifier: Modifier) {
    Column(modifier) {
        Text(stringResource(label), style = AppTypography.caption, color = AppTheme.colors.onSurfaceVariant)
        Text(value, style = AppTypography.title, modifier = Modifier.testTag(tag))
    }
}

@Composable
private fun ControlsCard(
    settings: ArenaSettings,
    phase: String,
    resolvedSeed: Int,
    onSettings: (ArenaSettings, Boolean) -> Unit,
    onStart: () -> Unit,
    onPause: () -> Unit,
    onReset: () -> Unit,
) {
    AppCard {
        Text(stringResource(R.string.arena_controls), style = AppTypography.title)
        Row(horizontalArrangement = Arrangement.spacedBy(AppSpacing.sm)) {
            Button(onClick = onStart, modifier = Modifier.height(AppSize.touchTarget).testTag("arena.start"), contentPadding = ControlContentPadding) {
                Text(stringResource(R.string.arena_start))
            }
            OutlinedButton(
                onClick = onPause,
                enabled = phase != "idle",
                modifier = Modifier.height(AppSize.touchTarget).testTag("arena.pause"),
                contentPadding = ControlContentPadding,
            ) {
                Text(stringResource(if (phase == "paused") R.string.arena_resume else R.string.arena_pause))
            }
            OutlinedButton(onClick = onReset, modifier = Modifier.height(AppSize.touchTarget).testTag("arena.reset"), contentPadding = ControlContentPadding) {
                Text(stringResource(R.string.arena_reset))
            }
        }
        NumberField(R.string.arena_initial_count, "arena.initialCount", settings.initialCount.toString()) {
            onSettings(clampSettings(settings.copy(initialCount = it.toIntOrNull() ?: settings.initialCount)), true)
        }
        NumberField(R.string.arena_speed, "arena.speed", settings.speed.toString()) {
            onSettings(clampSettings(settings.copy(speed = it.toIntOrNull() ?: settings.speed)), true)
        }
        NumberField(R.string.arena_radius, "arena.radius", settings.radius.toString()) {
            onSettings(clampSettings(settings.copy(radius = it.toDoubleOrNull() ?: settings.radius)), true)
        }
        NumberField(R.string.arena_max_count, "arena.maxCount", settings.maxCount.toString()) {
            onSettings(clampSettings(settings.copy(maxCount = it.toIntOrNull() ?: settings.maxCount)), true)
        }
        NumberField(R.string.arena_multiplier, "arena.multiplier", settings.multiplier.toString()) {
            onSettings(clampSettings(settings.copy(multiplier = it.toIntOrNull() ?: settings.multiplier)), true)
        }
        NumberField(R.string.arena_seed, "arena.seed", settings.seed.toString()) {
            onSettings(clampSettings(settings.copy(seed = it.toIntOrNull() ?: settings.seed)), true)
        }
        Text(
            "${stringResource(R.string.arena_seed_hint)} $resolvedSeed",
            style = AppTypography.caption,
            color = AppTheme.colors.onSurfaceVariant,
        )
        Toggle(R.string.arena_trails, "arena.trails", settings.trails) { onSettings(settings.copy(trails = it), false) }
        Toggle(R.string.arena_glow, "arena.glow", settings.glow) { onSettings(settings.copy(glow = it), false) }
        Toggle(R.string.arena_ball_collision, "arena.ballCollision", settings.ballCollision) { onSettings(settings.copy(ballCollision = it), false) }
        Toggle(R.string.arena_wall_duplication, "arena.wallDuplication", settings.wallDuplication) { onSettings(settings.copy(wallDuplication = it), false) }
    }
}

@Composable
private fun BenchmarkCard(
    settings: ArenaSettings,
    scenario: String,
    onDuration: (ArenaSettings) -> Unit,
    onPreset: (String) -> Unit,
    onRun: () -> Unit,
) {
    AppCard {
        Text(stringResource(R.string.arena_benchmarks), style = AppTypography.title)
        Row(horizontalArrangement = Arrangement.spacedBy(AppSpacing.sm), modifier = Modifier.fillMaxWidth()) {
            PresetButton("light", R.string.arena_benchmark_light, "arena.benchmark.light", scenario, onPreset, Modifier.weight(1f))
            PresetButton("medium", R.string.arena_benchmark_medium, "arena.benchmark.medium", scenario, onPreset, Modifier.weight(1f))
        }
        Row(horizontalArrangement = Arrangement.spacedBy(AppSpacing.sm), modifier = Modifier.fillMaxWidth()) {
            PresetButton("heavy", R.string.arena_benchmark_heavy, "arena.benchmark.heavy", scenario, onPreset, Modifier.weight(1f))
            PresetButton("extreme", R.string.arena_benchmark_extreme, "arena.benchmark.extreme", scenario, onPreset, Modifier.weight(1f))
            PresetButton("stress", R.string.arena_benchmark_stress, "arena.benchmark.stress", scenario, onPreset, Modifier.weight(1f))
        }
        NumberField(R.string.arena_benchmark_duration, "arena.benchmarkDuration", settings.duration.toString()) {
            onDuration(clampSettings(settings.copy(duration = it.toIntOrNull() ?: settings.duration)))
        }
        Button(onClick = onRun, modifier = Modifier.fillMaxWidth().height(AppSize.touchTarget).testTag("arena.benchmark.run"), contentPadding = ControlContentPadding) {
            Text(stringResource(R.string.arena_benchmark_run))
        }
    }
}

@Composable
private fun PresetButton(name: String, label: Int, tag: String, scenario: String, onPreset: (String) -> Unit, modifier: Modifier) {
    val selected = scenario == name
    OutlinedButton(
        onClick = { onPreset(name) },
        modifier = modifier.height(AppSize.touchTarget).testTag(tag),
        contentPadding = ControlContentPadding,
    ) {
        Text(stringResource(label), color = if (selected) AppTheme.colors.primary else AppTheme.colors.onSurface)
    }
}

@Composable
private fun HistoryCard(history: List<BenchmarkSummary>) {
    AppCard {
        Text(stringResource(R.string.arena_summary), style = AppTypography.title)
        Row(horizontalArrangement = Arrangement.spacedBy(AppSpacing.sm)) {
            Text(stringResource(R.string.arena_benchmarks), modifier = Modifier.weight(1f), style = AppTypography.caption, color = AppTheme.colors.onSurfaceVariant)
            Text(stringResource(R.string.arena_metric_fps), modifier = Modifier.weight(1f), style = AppTypography.caption, color = AppTheme.colors.onSurfaceVariant)
            Text(stringResource(R.string.arena_metric_peak), modifier = Modifier.weight(1f), style = AppTypography.caption, color = AppTheme.colors.onSurfaceVariant)
            Text(stringResource(R.string.arena_metric_p95), modifier = Modifier.weight(1f), style = AppTypography.caption, color = AppTheme.colors.onSurfaceVariant)
        }
        if (history.isEmpty()) {
            Text(stringResource(R.string.arena_summary_empty), style = AppTypography.body, color = AppTheme.colors.onSurfaceVariant)
        }
        Column(Modifier.testTag("arena.history")) {
            history.forEachIndexed { index, run ->
                val previous = history.getOrNull(index + 1)
                Row(horizontalArrangement = Arrangement.spacedBy(AppSpacing.sm)) {
                    Text(benchmarkName(run.name), modifier = Modifier.weight(1f), style = AppTypography.body)
                    Text(
                        if (previous == null) fixed(run.avgFps, 1) else "${fixed(run.avgFps, 1)} ${fixed(compareFps(run, previous), 1)}",
                        modifier = Modifier.weight(1f),
                        style = AppTypography.body,
                    )
                    Text(run.peakBalls.toString(), modifier = Modifier.weight(1f), style = AppTypography.body)
                    Text(fixed(run.p95FrameMs, 2), modifier = Modifier.weight(1f), style = AppTypography.body)
                }
            }
        }
    }
}

@Composable
private fun benchmarkName(name: String) = stringResource(
    when (name) {
        "light" -> R.string.arena_benchmark_light
        "medium" -> R.string.arena_benchmark_medium
        "heavy" -> R.string.arena_benchmark_heavy
        "extreme" -> R.string.arena_benchmark_extreme
        "stress" -> R.string.arena_benchmark_stress
        else -> R.string.arena_benchmark_custom
    },
)

@Composable
private fun NumberField(label: Int, tag: String, value: String, onValue: (String) -> Unit) {
    OutlinedTextField(
        value = value,
        onValueChange = onValue,
        label = { Text(stringResource(label)) },
        modifier = Modifier.fillMaxWidth().testTag(tag),
        singleLine = true,
    )
}

@Composable
private fun Toggle(label: Int, tag: String, checked: Boolean, onChange: (Boolean) -> Unit) {
    val text = stringResource(label)
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .heightIn(min = AppSize.touchTarget)
            .toggleable(value = checked, role = Role.Switch, onValueChange = onChange)
            .testTag(tag),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Text(text, style = AppTypography.body)
        Switch(checked = checked, onCheckedChange = null, modifier = Modifier.scaledToHeight(AppSize.touchTarget))
    }
}

@Composable
private fun SeriesChart(metrics: LiveMetrics, modifier: Modifier) {
    val fpsColor = AppTheme.colors.ballCyan
    val ballColor = AppTheme.colors.ballAmber
    val field = AppTheme.colors.arenaField
    Canvas(modifier) {
        drawRect(field)
        stroke(metrics.historyFps, fpsColor)
        stroke(metrics.historyBalls, ballColor)
    }
}

@Composable
private fun HistogramChart(buckets: IntArray?, modifier: Modifier) {
    val color = AppTheme.colors.ballViolet
    val field = AppTheme.colors.arenaField
    Canvas(modifier) {
        drawRect(field)
        if (buckets == null || buckets.isEmpty()) return@Canvas
        var max = 1
        for (value in buckets) if (value > max) max = value
        val bar = size.width / buckets.size
        for (i in buckets.indices) {
            val h = buckets[i] / max.toFloat() * (size.height - 4f)
            drawRect(color, topLeft = androidx.compose.ui.geometry.Offset(i * bar + 1f, size.height - h), size = androidx.compose.ui.geometry.Size(bar - 2f, h))
        }
    }
}

private fun androidx.compose.ui.graphics.drawscope.DrawScope.stroke(values: DoubleArray, color: Color) {
    if (values.size < 2) return
    var max = 1.0
    for (value in values) if (value > max) max = value
    val path = androidx.compose.ui.graphics.Path()
    for (i in values.indices) {
        val x = i / (values.size - 1).toFloat() * size.width
        val y = size.height - (values[i] / max).toFloat() * (size.height - 4f) - 2f
        if (i == 0) path.moveTo(x, y) else path.lineTo(x, y)
    }
    drawPath(path, color, style = androidx.compose.ui.graphics.drawscope.Stroke(width = 2f))
}

private fun fixed(value: Double, digits: Int): String {
    if (!value.isFinite()) return "0"
    return String.format(Locale.US, "%.${digits}f", value)
}

private fun loadHistory(context: Context): List<BenchmarkSummary> {
    val raw = context.getSharedPreferences(HISTORY_KEY, Context.MODE_PRIVATE).getString(HISTORY_KEY, null) ?: return emptyList()
    return raw.lineSequence().mapNotNull(::decodeRun).take(12).toList()
}

private fun saveHistory(context: Context, rows: List<BenchmarkSummary>) {
    val text = rows.take(12).joinToString("\n") { run ->
        val bars = run.histogram.joinToString(",")
        "${run.name}|${run.seed}|${run.avgFps}|${run.p95FrameMs}|${run.peakBalls}|$bars"
    }
    context.getSharedPreferences(HISTORY_KEY, Context.MODE_PRIVATE).edit().putString(HISTORY_KEY, text).apply()
}

private fun decodeRun(line: String): BenchmarkSummary? {
    val parts = line.split("|")
    if (parts.size < 6) return null
    val histogram = parts[5].split(",").mapNotNull { it.toIntOrNull() }.toIntArray()
    return BenchmarkSummary(
        id = parts[1].hashCode().toLong(),
        name = parts[0],
        seed = parts[1].toIntOrNull() ?: return null,
        avgFps = parts[2].toDoubleOrNull() ?: return null,
        p95FrameMs = parts[3].toDoubleOrNull() ?: return null,
        peakBalls = parts[4].toIntOrNull() ?: return null,
        histogram = histogram,
    )
}

@Preview
@Composable
private fun ArenaScreenPreview() {
    AppTheme(darkTheme = true) {
        ArenaScreen(onBack = {})
    }
}
