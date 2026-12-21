package app.features.arena

private const val FLASH = 0.18
private const val PAIR_BUDGET = 100_000

/** One row per ball. The frame clock integrates every live row, then the collision systems run. */
class BallSimulation {
    val x = DoubleArray(MAX_BALLS)
    val y = DoubleArray(MAX_BALLS)
    val vx = DoubleArray(MAX_BALLS)
    val vy = DoubleArray(MAX_BALLS)
    val generation = IntArray(MAX_BALLS)
    val latch = IntArray(MAX_BALLS)
    val flash = FloatArray(MAX_BALLS)
    var count = 0
        private set

    val stats = SimStats()
    var config = ArenaSettings()
        private set
    var resolvedSeed = 1
        private set
    var paused = true
        private set
    private var accumulator = 0.0

    private var rng: () -> Double = mulberry32(1)
    private val head = IntArray(kotlin.math.ceil(SIM_WIDTH / 4.0).toInt() * kotlin.math.ceil(SIM_HEIGHT / 4.0).toInt()) { -1 }
    private val next = IntArray(MAX_BALLS)
    private val touched = IntArray(MAX_BALLS)
    private var cols = 0
    private var rows = 0
    private var cell = 1.0
    private var touchedCount = 0

    fun setConfig(input: ArenaSettings) {
        val prevSpeed = config.speed
        config = clampSettings(input)
        if (count > 0 && prevSpeed > 0 && config.speed != prevSpeed) {
            val scale = config.speed.toDouble() / prevSpeed.toDouble()
            for (i in 0 until count) {
                vx[i] *= scale
                vy[i] *= scale
            }
        }
        if (count > config.maxCount) count = config.maxCount
        stats.active = count
    }

    fun reset() {
        count = 0
        paused = true
        accumulator = 0.0
        stats.active = 0
        stats.created = 0
        stats.wallCollisions = 0
        stats.peak = 0
    }

    fun prepare(input: ArenaSettings): Int {
        reset()
        setConfig(input)
        val requested = config.seed
        resolvedSeed = if (requested == 0) freshSeed() else requested
        rng = mulberry32(resolvedSeed)
        repeat(config.initialCount) { spawnInitial() }
        paused = false
        return resolvedSeed
    }

    fun pause() {
        paused = true
    }

    fun resume() {
        paused = false
    }

    fun advance(frames: Int) {
        repeat(frames) {
            if (paused) return
            tick(FIXED_STEP)
        }
    }

    fun frame(dtMs: Double) {
        if (paused) return
        accumulator += (dtMs / 1000.0).coerceAtMost(0.1)
        var steps = 0
        while (accumulator >= FIXED_STEP && steps < 5) {
            tick(FIXED_STEP)
            accumulator -= FIXED_STEP
            steps += 1
        }
        if (steps == 5) accumulator = 0.0
    }

    fun place(px: Double, py: Double, pvx: Double, pvy: Double, gen: Int, clamp: Boolean): Int {
        if (count >= config.maxCount) return -1
        var sx = px
        var sy = py
        var latched = 0
        if (clamp) {
            val contained = clampPoint(sx, sy)
            sx = contained[0]
            sy = contained[1]
            latched = contained[2].toInt()
        }
        if (count >= MAX_BALLS) return -1
        val index = count
        count = index + 1
        x[index] = sx
        y[index] = sy
        vx[index] = pvx
        vy[index] = pvy
        generation[index] = gen
        latch[index] = latched
        flash[index] = 0f
        stats.created += 1
        stats.active = count
        if (stats.active > stats.peak) stats.peak = stats.active
        return index
    }

    fun destroy(index: Int) {
        val last = count - 1
        if (index < 0 || index > last) return
        if (index < last) {
            x[index] = x[last]
            y[index] = y[last]
            vx[index] = vx[last]
            vy[index] = vy[last]
            generation[index] = generation[last]
            latch[index] = latch[last]
            flash[index] = flash[last]
        }
        count = last
        stats.active = count
    }

    fun spawnBurst(batch: Int): Int {
        val n = minOf(batch, (config.maxCount - count).coerceAtLeast(0))
        repeat(n) { spawnInitial() }
        return n
    }

    private fun tick(dt: Double) {
        val n = count
        for (i in 0 until n) {
            x[i] += vx[i] * dt
            y[i] += vy[i] * dt
            val left = flash[i]
            if (left > 0f) flash[i] = if (left > dt) (left - dt).toFloat() else 0f
        }
        solveWalls(n)
        solvePairs()
    }

    private fun spawnInitial() {
        val r = config.radius
        val angle = rng() * Math.PI * 2
        val scale = 0.8 + rng() * 0.4
        val px = r + rng() * (SIM_WIDTH - r * 2).coerceAtLeast(1.0)
        val py = r + rng() * (SIM_HEIGHT - r * 2).coerceAtLeast(1.0)
        val mag = config.speed * scale
        place(px, py, kotlin.math.cos(angle) * mag, kotlin.math.sin(angle) * mag, 0, true)
    }

    private fun spawnChild(parent: Int) {
        if (count >= config.maxCount) return
        val jitter = (rng() - 0.5) * 1.2
        val scale = 0.85 + rng() * 0.3
        val base = kotlin.math.hypot(vx[parent], vy[parent])
        val mag = (if (base < 1.0) config.speed.toDouble() else base) * scale
        val angle = kotlin.math.atan2(vy[parent], vx[parent]) + jitter
        val r = config.radius
        val index = place(
            x[parent] + kotlin.math.cos(angle) * r * 0.5,
            y[parent] + kotlin.math.sin(angle) * r * 0.5,
            kotlin.math.cos(angle) * mag,
            kotlin.math.sin(angle) * mag,
            generation[parent] + 1,
            true,
        )
        if (index >= 0) flash[index] = FLASH.toFloat()
    }

    private fun clampPoint(px: Double, py: Double): DoubleArray {
        val r = config.radius
        var sx = px
        var sy = py
        var latched = 0.0
        if (sx < r) {
            sx = r
            latched = 1.0
        } else if (sx > SIM_WIDTH - r) {
            sx = SIM_WIDTH - r
            latched = 1.0
        }
        if (sy < r) {
            sy = r
            latched = 1.0
        } else if (sy > SIM_HEIGHT - r) {
            sy = SIM_HEIGHT - r
            latched = 1.0
        }
        return doubleArrayOf(sx, sy, latched)
    }

    private fun solveWalls(n: Int) {
        val duplicate = config.wallDuplication
        val multiplier = config.multiplier
        val r = config.radius
        val right = SIM_WIDTH - r
        val bottom = SIM_HEIGHT - r
        for (i in 0 until n) {
            var hit = false
            if (x[i] < r) {
                x[i] = r
                if (vx[i] < 0) vx[i] = -vx[i]
                hit = true
            } else if (x[i] > right) {
                x[i] = right
                if (vx[i] > 0) vx[i] = -vx[i]
                hit = true
            }
            if (y[i] < r) {
                y[i] = r
                if (vy[i] < 0) vy[i] = -vy[i]
                hit = true
            } else if (y[i] > bottom) {
                y[i] = bottom
                if (vy[i] > 0) vy[i] = -vy[i]
                hit = true
            }
            if (hit) {
                if (latch[i] == 0) {
                    stats.wallCollisions += 1
                    if (duplicate) {
                        flash[i] = FLASH.toFloat()
                        repeat(multiplier) { spawnChild(i) }
                    }
                }
                latch[i] = 1
            } else if (latch[i] != 0) {
                latch[i] = 0
            }
        }
        stats.active = count
    }

    private fun solvePairs() {
        if (!config.ballCollision || count < 2) return
        rebuildGrid()
        val n = count
        val r = config.radius
        var checks = 0
        for (i in 0 until n) {
            val cx = cellIndex(x[i], cell, cols)
            val cy = cellIndex(y[i], cell, rows)
            for (oy in -1..1) {
                val ny = cy + oy
                if (ny < 0 || ny >= rows) continue
                for (ox in -1..1) {
                    val nx = cx + ox
                    if (nx < 0 || nx >= cols) continue
                    var j = head[ny * cols + nx]
                    while (j != -1) {
                        if (j > i) {
                            collide(i, j, r)
                            checks += 1
                            if (checks >= PAIR_BUDGET) {
                                clearGrid()
                                stats.active = count
                                return
                            }
                        }
                        j = next[j]
                    }
                }
            }
        }
        clearGrid()
        stats.active = count
    }

    private fun cellIndex(position: Double, cell: Double, limit: Int): Int {
        var index = kotlin.math.floor(position / cell).toInt()
        if (index < 0) index = 0
        if (index >= limit) index = limit - 1
        return index
    }

    private fun rebuildGrid() {
        val nextCell = config.radius.coerceAtLeast(2.0) * 2
        cols = kotlin.math.ceil(SIM_WIDTH / nextCell).toInt()
        rows = kotlin.math.ceil(SIM_HEIGHT / nextCell).toInt()
        cell = nextCell
        var used = 0
        for (i in 0 until count) {
            val cx = cellIndex(x[i], cell, cols)
            val cy = cellIndex(y[i], cell, rows)
            val slot = cy * cols + cx
            if (head[slot] == -1) touched[used++] = slot
            next[i] = head[slot]
            head[slot] = i
        }
        touchedCount = used
    }

    private fun clearGrid() {
        for (i in 0 until touchedCount) head[touched[i]] = -1
        touchedCount = 0
    }

    private fun collide(i: Int, j: Int, r: Double) {
        val dx = x[j] - x[i]
        val dy = y[j] - y[i]
        val dist2 = dx * dx + dy * dy
        val min = r * 2
        if (dist2 >= min * min) return
        var dist = kotlin.math.sqrt(dist2)
        val nx: Double
        val ny: Double
        if (dist < 1e-8) {
            nx = 1.0
            ny = 0.0
            dist = 0.0
        } else {
            nx = dx / dist
            ny = dy / dist
        }
        val half = (min - dist) * 0.5
        val containedI = clampPoint(x[i] - nx * half, y[i] - ny * half)
        val containedJ = clampPoint(x[j] + nx * half, y[j] + ny * half)
        x[i] = containedI[0]
        y[i] = containedI[1]
        x[j] = containedJ[0]
        y[j] = containedJ[1]
        val vn = (vx[i] - vx[j]) * nx + (vy[i] - vy[j]) * ny
        if (vn <= 0) return
        vx[i] -= vn * nx
        vy[i] -= vn * ny
        vx[j] += vn * nx
        vy[j] += vn * ny
    }
}
