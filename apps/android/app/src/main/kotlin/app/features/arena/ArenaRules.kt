package app.features.arena

/** Fixed simulation space. Drawing scales it, so a seed does not depend on the screen size. */
const val SIM_WIDTH = 1280.0
const val SIM_HEIGHT = 720.0
const val FIXED_STEP = 1.0 / 60.0
const val MAX_BALLS = 20000

data class ArenaSettings(
    val initialCount: Int = 1,
    val speed: Int = 220,
    val radius: Double = 12.0,
    val maxCount: Int = 2000,
    val multiplier: Int = 1,
    val trails: Boolean = true,
    val glow: Boolean = true,
    val ballCollision: Boolean = false,
    val wallDuplication: Boolean = true,
    val seed: Int = 0,
    val duration: Int = 10,
)

data class SimStats(
    var active: Int = 0,
    var created: Int = 0,
    var wallCollisions: Int = 0,
    var peak: Int = 0,
)

data class BenchmarkPreset(
    val name: String,
    val initialCount: Int,
    val maxCount: Int,
    val speed: Int,
    val radius: Double,
)

val PRESETS = listOf(
    BenchmarkPreset("light", 100, 100, 200, 14.0),
    BenchmarkPreset("medium", 500, 500, 220, 10.0),
    BenchmarkPreset("heavy", 1000, 1000, 240, 8.0),
    BenchmarkPreset("extreme", 5000, 5000, 260, 5.0),
    BenchmarkPreset("stress", 10000, 10000, 280, 4.0),
)

fun clampSettings(input: ArenaSettings): ArenaSettings {
    val maxCount = clampInt(input.maxCount, 1, MAX_BALLS)
    val radius = input.radius.takeIf { it.isFinite() }?.coerceIn(3.0, 36.0) ?: 12.0
    return input.copy(
        initialCount = clampInt(input.initialCount, 1, maxCount),
        speed = clampInt(input.speed, 40, 1600),
        radius = kotlin.math.round(radius * 10.0) / 10.0,
        maxCount = maxCount,
        multiplier = clampInt(input.multiplier, 1, 8),
        seed = clampInt(input.seed, 0, 2147483646),
        duration = clampInt(input.duration, 1, 120),
    )
}

fun applyPreset(current: ArenaSettings, preset: BenchmarkPreset) = clampSettings(
    current.copy(
        initialCount = preset.initialCount,
        maxCount = preset.maxCount,
        speed = preset.speed,
        radius = preset.radius,
        ballCollision = false,
        wallDuplication = false,
    ),
)

private fun clampInt(value: Int, min: Int, max: Int) = value.coerceIn(min, max)

/** Same 32-bit sequence the web simulation uses. */
fun mulberry32(seed: Int): () -> Double {
    var a = seed
    return {
        a += 0x6D2B79F5.toInt()
        var t = (a xor (a ushr 15)) * (1 or a)
        t = (t + ((t xor (t ushr 7)) * (61 or t))) xor t
        ((t xor (t ushr 14)).toLong() and 0xFFFFFFFFL) / 4294967296.0
    }
}

fun freshSeed(): Int {
    val value = kotlin.random.Random.nextInt(1, Int.MAX_VALUE)
    return if (value == 0) 1 else value
}
