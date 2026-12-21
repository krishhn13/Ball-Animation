package app.features.arena

private const val WINDOW = 180
private const val GRAPH = 120
private const val BUCKETS = 50
private const val CAPACITY = 32768

data class LiveMetrics(
    val active: Int = 0,
    val created: Int = 0,
    val wallCollisions: Int = 0,
    val fps: Double = 0.0,
    val avgFrameMs: Double = 0.0,
    val p95FrameMs: Double = 0.0,
    val minFps: Double = 0.0,
    val maxFps: Double = 0.0,
    val runtime: Double = 0.0,
    val memoryMb: Double = (Runtime.getRuntime().totalMemory() - Runtime.getRuntime().freeMemory()) / (1024.0 * 1024.0),
    val historyFps: DoubleArray = DoubleArray(0),
    val historyBalls: DoubleArray = DoubleArray(0),
)

class PerformanceMonitor {
    private val samples = DoubleArray(WINDOW)
    private var sampleCount = 0
    private var sampleWrite = 0
    private val graphFps = DoubleArray(GRAPH)
    private val graphBalls = DoubleArray(GRAPH)
    private var graphWrite = 0
    private var graphCount = 0
    private var sinceSample = 0.0
    private var minFps = Double.POSITIVE_INFINITY
    private var maxFps = 0.0
    private var runtime = 0.0
    private var active = 0
    private var created = 0
    private var wallCollisions = 0
    var current = LiveMetrics()
        private set

    fun note(stats: SimStats) {
        active = stats.active
        created = stats.created
        wallCollisions = stats.wallCollisions
    }

    /** Returns true when the dashboard should publish, about four times a second. */
    fun frame(dtMs: Double, stats: SimStats, paused: Boolean): Boolean {
        note(stats)
        if (dtMs.isFinite() && dtMs > 0 && dtMs < 5000) {
            samples[sampleWrite] = dtMs
            sampleWrite = (sampleWrite + 1) % WINDOW
            if (sampleCount < WINDOW) sampleCount += 1
            val fps = 1000.0 / dtMs
            if (fps < minFps) minFps = fps
            if (fps > maxFps) maxFps = fps
            if (!paused) runtime += dtMs / 1000.0
        }
        sinceSample += dtMs
        if (sinceSample < 250.0) return false
        sinceSample = 0.0
        pushGraph()
        current = compute()
        return true
    }

    fun publish(stats: SimStats) {
        note(stats)
        current = compute()
    }

    fun reset() {
        sampleCount = 0
        sampleWrite = 0
        graphWrite = 0
        graphCount = 0
        sinceSample = 0.0
        minFps = Double.POSITIVE_INFINITY
        maxFps = 0.0
        runtime = 0.0
        active = 0
        created = 0
        wallCollisions = 0
        current = compute()
    }

    private fun pushGraph() {
        val fps = if (sampleCount == 0) 0.0 else 1000.0 / samples[(sampleWrite + WINDOW - 1) % WINDOW]
        graphFps[graphWrite] = fps
        graphBalls[graphWrite] = active.toDouble()
        graphWrite = (graphWrite + 1) % GRAPH
        if (graphCount < GRAPH) graphCount += 1
    }

    private fun compute(): LiveMetrics {
        val count = sampleCount
        val copy = DoubleArray(count)
        var sum = 0.0
        for (i in 0 until count) {
            val value = samples[(sampleWrite - count + i + WINDOW) % WINDOW]
            copy[i] = value
            sum += value
        }
        copy.sort()
        val avg = if (count == 0) 0.0 else sum / count
        val p95 = if (count == 0) 0.0 else copy[(kotlin.math.ceil(0.95 * count) - 1).toInt().coerceIn(0, count - 1)]
        val last = if (count == 0) 0.0 else samples[(sampleWrite + WINDOW - 1) % WINDOW]
        val historyFps = DoubleArray(graphCount)
        val historyBalls = DoubleArray(graphCount)
        for (i in 0 until graphCount) {
            val index = (graphWrite - graphCount + i + GRAPH) % GRAPH
            historyFps[i] = graphFps[index]
            historyBalls[i] = graphBalls[index]
        }
        return LiveMetrics(
            active = active,
            created = created,
            wallCollisions = wallCollisions,
            fps = if (last > 0) 1000.0 / last else 0.0,
            avgFrameMs = avg,
            p95FrameMs = p95,
            minFps = if (minFps == Double.POSITIVE_INFINITY) 0.0 else minFps,
            maxFps = maxFps,
            runtime = runtime,
            memoryMb = (Runtime.getRuntime().totalMemory() - Runtime.getRuntime().freeMemory()) / (1024.0 * 1024.0),
            historyFps = historyFps,
            historyBalls = historyBalls,
        )
    }
}

data class BenchmarkSummary(
    val id: Long,
    val name: String,
    val seed: Int,
    val avgFps: Double,
    val p95FrameMs: Double,
    val peakBalls: Int,
    val histogram: IntArray,
)

fun compareFps(current: BenchmarkSummary, previous: BenchmarkSummary) = current.avgFps - previous.avgFps

class BenchmarkRecorder(
    val name: String,
    private val durationMs: Double,
    val seed: Int,
) {
    private val frames = DoubleArray(CAPACITY)
    private var count = 0
    private var elapsed = 0.0
    private var peak = 0
    private var done = false

    fun sample(dtMs: Double, active: Int, created: Int, wallCollisions: Int, paused: Boolean): BenchmarkSummary? {
        if (done || paused || !dtMs.isFinite() || dtMs <= 0) return null
        if (active > peak) peak = active
        if (count < CAPACITY) {
            frames[count] = dtMs
            count += 1
        }
        elapsed += dtMs
        if (elapsed < durationMs) return null
        done = true
        return summarize()
    }

    private fun summarize(): BenchmarkSummary {
        val copy = DoubleArray(count)
        var sum = 0.0
        val histogram = IntArray(BUCKETS)
        for (i in 0 until count) {
            val value = frames[i]
            copy[i] = value
            sum += value
            histogram[kotlin.math.min(BUCKETS - 1, kotlin.math.floor(value).toInt())] += 1
        }
        copy.sort()
        val avg = if (count == 0) 0.0 else sum / count
        val p95 = if (count == 0) 0.0 else copy[(kotlin.math.ceil(0.95 * count) - 1).toInt().coerceIn(0, count - 1)]
        return BenchmarkSummary(
            id = System.currentTimeMillis(),
            name = name,
            seed = seed,
            avgFps = if (avg > 0) 1000.0 / avg else 0.0,
            p95FrameMs = p95,
            peakBalls = peak,
            histogram = histogram,
        )
    }
}
