package app.features.arena

import kotlin.math.abs
import kotlin.math.hypot
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ArenaSimulationTest {
    private fun settings(
        initialCount: Int = 1,
        speed: Int = 220,
        radius: Double = 12.0,
        maxCount: Int = 2000,
        multiplier: Int = 1,
        ballCollision: Boolean = false,
        wallDuplication: Boolean = false,
        seed: Int = 42,
    ) = ArenaSettings(
        initialCount = initialCount,
        speed = speed,
        radius = radius,
        maxCount = maxCount,
        multiplier = multiplier,
        ballCollision = ballCollision,
        wallDuplication = wallDuplication,
        seed = seed,
    )

    private fun inside(sim: BallSimulation) {
        val r = sim.config.radius
        for (i in 0 until sim.count) {
            assertTrue(sim.x[i] >= r)
            assertTrue(sim.x[i] <= SIM_WIDTH - r)
            assertTrue(sim.y[i] >= r)
            assertTrue(sim.y[i] <= SIM_HEIGHT - r)
            assertTrue((sim.vx[i] + sim.vy[i]).isFinite())
        }
    }

    private fun population(count: Int, collision: Boolean, frames: Int) {
        val sim = BallSimulation()
        sim.prepare(
            settings(
                initialCount = count,
                maxCount = count,
                speed = 240,
                radius = if (count >= 5000) 4.0 else 8.0,
                ballCollision = collision,
                wallDuplication = false,
                seed = 11,
            ),
        )
        sim.advance(frames)
        assertEquals(count, sim.stats.active)
        assertEquals(count, sim.stats.created)
        inside(sim)
    }

    private fun close(expected: Double, actual: Double, delta: Double = 1e-5) {
        assertTrue("expected $expected but was $actual", abs(expected - actual) <= delta)
    }

    @Test
    fun `AC-arena-5 a wall hit reflects the ball and keeps it inside`() {
        val sim = BallSimulation()
        sim.setConfig(settings(radius = 12.0, wallDuplication = false, maxCount = 10))
        sim.resume()
        sim.place(0.0, 360.0, -80.0, 0.0, 0, false)
        sim.advance(1)
        assertEquals(1, sim.stats.active)
        assertEquals(1, sim.stats.wallCollisions)
        assertTrue(sim.x[0] >= 12.0)
        assertTrue(sim.vx[0] > 0)
        inside(sim)
    }

    @Test
    fun `AC-arena-6 a wall hit spawns the multiplier and the original keeps moving`() {
        val sim = BallSimulation()
        sim.setConfig(settings(radius = 12.0, wallDuplication = true, multiplier = 2, maxCount = 20))
        sim.resume()
        sim.place(0.0, 360.0, -120.0, 40.0, 0, false)
        val speedBefore = hypot(sim.vx[0], sim.vy[0])
        sim.advance(1)
        assertEquals(1, sim.stats.wallCollisions)
        assertEquals(3, sim.stats.active)
        assertEquals(0, sim.generation[0])
        assertEquals(1, sim.generation[1])
        assertEquals(1, sim.generation[2])
        assertTrue(sim.vx[0] > 0)
        close(speedBefore, hypot(sim.vx[0], sim.vy[0]))
        inside(sim)
    }

    @Test
    fun `AC-arena-7 contact does not duplicate again until the ball leaves including a corner`() {
        val sim = BallSimulation()
        sim.setConfig(settings(radius = 12.0, wallDuplication = true, multiplier = 3, maxCount = 30))
        sim.resume()
        sim.place(0.0, 0.0, -40.0, -30.0, 0, false)
        sim.advance(1)
        assertEquals(1, sim.stats.wallCollisions)
        assertEquals(4, sim.stats.active)
        val collisions = sim.stats.wallCollisions
        for (i in 0 until sim.count) {
            sim.x[i] = 0.0
            sim.y[i] = 360.0
            sim.vx[i] = -80.0
            sim.latch[i] = 1
        }
        sim.advance(3)
        assertEquals(collisions, sim.stats.wallCollisions)
        for (i in 0 until sim.count) {
            sim.x[i] = 640.0
            sim.y[i] = 360.0
            sim.vx[i] = 0.0
            sim.vy[i] = 0.0
        }
        sim.advance(1)
        sim.x[0] = 0.0
        sim.vx[0] = -80.0
        sim.advance(1)
        assertEquals(collisions + 1, sim.stats.wallCollisions)
    }

    @Test
    fun `AC-arena-8 the active count never exceeds the maximum`() {
        val sim = BallSimulation()
        sim.setConfig(settings(radius = 10.0, wallDuplication = true, multiplier = 5, maxCount = 10))
        sim.resume()
        for (i in 0 until 8) sim.place(0.0, 80.0 + i * 40, -100.0, 0.0, 0, false)
        sim.advance(2)
        assertTrue(sim.stats.active <= 10)
        assertTrue(sim.count <= 10)
        sim.advance(30)
        assertTrue(sim.stats.active <= 10)
    }

    @Test
    fun `AC-arena-9 100 simultaneous balls stay active and inside the arena`() {
        population(100, true, 20)
    }

    @Test
    fun `AC-arena-10 500 simultaneous balls stay active and inside the arena`() {
        population(500, true, 12)
    }

    @Test
    fun `AC-arena-11 1000 simultaneous balls stay active and inside the arena`() {
        population(1000, true, 8)
    }

    @Test
    fun `AC-arena-12 5000 simultaneous balls stay active and inside the arena`() {
        population(5000, false, 8)
    }

    @Test
    fun `AC-arena-13 10000 simultaneous balls stay active and inside the arena`() {
        population(10000, false, 6)
        val sim = BallSimulation()
        sim.prepare(settings(initialCount = 10000, maxCount = 10000, radius = 4.0, ballCollision = true, speed = 200, seed = 3))
        sim.advance(2)
        assertEquals(10000, sim.stats.active)
        inside(sim)
    }

    @Test
    fun `AC-arena-14 rapid creation stops at the maximum and every ball is tracked`() {
        val sim = BallSimulation()
        sim.prepare(settings(initialCount = 1, maxCount = 10000, radius = 4.0, seed = 9))
        var guard = 0
        while (sim.stats.active < 10000 && guard < 40) {
            sim.spawnBurst(500)
            guard += 1
        }
        assertTrue(guard < 40)
        assertEquals(10000, sim.stats.active)
        assertEquals(10000, sim.stats.created)
        assertEquals(0, sim.spawnBurst(100))
        assertEquals(10000, sim.stats.active)
    }

    @Test
    fun `AC-arena-15 pause freezes motion and resume continues it including rapid toggles`() {
        val sim = BallSimulation()
        sim.prepare(settings(initialCount = 12, maxCount = 12, speed = 300, radius = 10.0, seed = 4))
        sim.advance(5)
        repeat(40) {
            val frozen = sim.x.copyOf(sim.count)
            sim.pause()
            sim.advance(3)
            for (i in frozen.indices) assertEquals(frozen[i], sim.x[i], 0.0)
            sim.resume()
            sim.advance(1)
        }
        val moved = sim.x.copyOf(sim.count)
        sim.advance(8)
        var changed = false
        for (i in moved.indices) if (moved[i] != sim.x[i]) changed = true
        assertTrue(changed)
        inside(sim)
    }

    @Test
    fun `AC-arena-16 reset during a run clears balls and destruction keeps the table dense`() {
        val sim = BallSimulation()
        sim.prepare(settings(initialCount = 40, maxCount = 80, wallDuplication = true, multiplier = 2, seed = 6))
        sim.advance(20)
        assertTrue(sim.stats.active > 0)
        sim.reset()
        assertEquals(0, sim.stats.active)
        assertEquals(0, sim.stats.created)
        assertEquals(0, sim.stats.wallCollisions)
        assertEquals(0, sim.count)
        sim.advance(10)
        assertEquals(0, sim.stats.active)
        sim.setConfig(settings(maxCount = 10, radius = 8.0))
        sim.place(100.0, 100.0, 0.0, 0.0, 0, false)
        sim.place(200.0, 120.0, 0.0, 0.0, 0, false)
        sim.place(300.0, 140.0, 40.0, 0.0, 2, false)
        sim.destroy(0)
        assertEquals(2, sim.count)
        assertEquals(300.0, sim.x[0], 0.0)
        assertEquals(2, sim.generation[0])
        sim.resume()
        sim.advance(6)
        assertTrue(sim.x[0] > 300.0)
        sim.prepare(settings(initialCount = 5, maxCount = 5, seed = 2))
        assertEquals(5, sim.stats.active)
        for (i in 0 until 25) {
            sim.prepare(settings(initialCount = 20, maxCount = 20, seed = i + 1))
            sim.reset()
        }
        assertEquals(0, sim.count)
        assertEquals(0, sim.stats.created)
    }

    @Test
    fun `AC-arena-17 a long run stays finite inside the arena and under the maximum`() {
        val sim = BallSimulation()
        sim.prepare(
            settings(
                initialCount = 30,
                maxCount = 160,
                multiplier = 2,
                wallDuplication = true,
                ballCollision = true,
                speed = 260,
                radius = 8.0,
                seed = 5,
            ),
        )
        sim.advance(600)
        assertTrue(sim.stats.active > 30)
        assertTrue(sim.stats.active <= 160)
        assertTrue(sim.stats.created >= sim.stats.active)
        assertTrue(sim.stats.wallCollisions > 0)
        inside(sim)
    }

    @Test
    fun `AC-arena-18 the same seed reproduces positions`() {
        fun run(): Triple<Int, Int, Pair<DoubleArray, DoubleArray>> {
            val sim = BallSimulation()
            sim.prepare(
                settings(
                    initialCount = 25,
                    maxCount = 80,
                    multiplier = 2,
                    wallDuplication = true,
                    ballCollision = true,
                    speed = 240,
                    radius = 10.0,
                    seed = 99,
                ),
            )
            sim.advance(180)
            return Triple(sim.stats.active, sim.stats.wallCollisions, sim.x.copyOf(sim.count) to sim.y.copyOf(sim.count))
        }
        val first = run()
        val second = run()
        assertEquals(first.first, second.first)
        assertEquals(first.second, second.second)
        assertEquals(first.third.first.size, second.third.first.size)
        for (i in first.third.first.indices) {
            assertEquals(first.third.first[i], second.third.first[i], 0.0)
            assertEquals(first.third.second[i], second.third.second[i], 0.0)
        }
    }

    @Test
    fun `AC-arena-19 each ball keeps its own velocity and only colliding balls exchange momentum`() {
        val sim = BallSimulation()
        sim.setConfig(settings(radius = 10.0, ballCollision = false, wallDuplication = false, maxCount = 10))
        sim.resume()
        sim.place(400.0, 360.0, 0.0, 0.0, 0, false)
        sim.place(200.0, 360.0, 90.0, 0.0, 0, false)
        val x0 = sim.x[0]
        sim.advance(10)
        close(x0, sim.x[0])
        assertTrue(sim.x[1] > 200.0)

        val hit = BallSimulation()
        hit.setConfig(settings(radius = 12.0, ballCollision = true, wallDuplication = false, maxCount = 4))
        hit.resume()
        hit.place(500.0, 360.0, 120.0, 0.0, 0, false)
        hit.place(520.0, 360.0, -120.0, 0.0, 0, false)
        hit.advance(1)
        assertTrue(hit.vx[0] < 0)
        assertTrue(hit.vx[1] > 0)
        inside(hit)
    }

    @Test
    fun `AC-arena-20 a benchmark records peak balls the frame-time distribution and a comparison`() {
        val recorder = BenchmarkRecorder("light", 50.0, 7)
        assertNull(recorder.sample(16.0, 100, 100, 4, true))
        recorder.sample(10.0, 100, 100, 4, false)
        recorder.sample(20.0, 140, 150, 8, false)
        val summary = recorder.sample(30.0, 120, 150, 9, false)
        assertTrue(summary != null)
        val recorded = summary!!
        assertEquals(140, recorded.peakBalls)
        assertEquals(7, recorded.seed)
        assertEquals(3, recorded.histogram.sum())
        assertTrue(recorded.p95FrameMs >= 20.0)
        close(50.0, recorded.avgFps)
        val earlier = recorded.copy(avgFps = recorded.avgFps - 5, id = 1)
        close(5.0, compareFps(recorded, earlier))
        assertNull(recorder.sample(15.0, 110, 150, 9, false))
        assertNotEquals(0, recorded.name.length)
    }
}
