package app.features.arena

import android.content.Context
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertTextContains
import androidx.compose.ui.test.assertTextEquals
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextReplacement
import androidx.test.core.app.ApplicationProvider
import app.R
import app.core.AppContainer
import app.core.LocalAppContainer
import app.core.designsystem.AppTheme
import app.core.navigation.AppNavigation
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class ArenaScreenTest {
    @get:Rule
    val compose = createComposeRule()

    private fun string(id: Int) = ApplicationProvider.getApplicationContext<Context>().getString(id)

    private fun launch() {
        compose.setContent {
            CompositionLocalProvider(LocalAppContainer provides AppContainer.preview()) {
                AppTheme(darkTheme = true) { AppNavigation() }
            }
        }
    }

    private fun openArena() {
        launch()
        compose.onNodeWithTag("home.openArena").performClick()
    }

    private fun node(tag: String) = compose.onNodeWithTag(tag).performScrollTo()

    /** Apply a click while the frame clock is paused, without stepping the simulation. */
    private fun click(tag: String) {
        node(tag).performClick()
        compose.mainClock.advanceTimeByFrame()
    }

    @Test
    fun `AC-arena-1 start runs the initial count and pause and reset update the status`() {
        openArena()
        node("arena.status").assertTextEquals(string(R.string.arena_status_idle))
        node("arena.initialCount").performTextReplacement("4")
        node("arena.wallDuplication").performClick()
        compose.mainClock.autoAdvance = false
        click("arena.start")
        node("arena.status").assertTextEquals(string(R.string.arena_status_running))
        node("arena.active").assertTextEquals("4")
        click("arena.pause")
        node("arena.status").assertTextEquals(string(R.string.arena_status_paused))
        node("arena.pause").assertTextEquals(string(R.string.arena_resume))
        click("arena.reset")
        node("arena.status").assertTextEquals(string(R.string.arena_status_idle))
        node("arena.active").assertTextEquals("0")
    }

    @Test
    fun `AC-arena-2 the control panel edits the simulation settings`() {
        openArena()
        node("arena.speed").performTextReplacement("400")
        node("arena.radius").performTextReplacement("8")
        node("arena.maxCount").performTextReplacement("250")
        node("arena.multiplier").performTextReplacement("3")
        node("arena.seed").performTextReplacement("15")
        node("arena.speed").assertTextContains("400")
        node("arena.radius").assertTextContains("8.0")
        node("arena.maxCount").assertTextContains("250")
        node("arena.multiplier").assertTextContains("3")
        node("arena.seed").assertTextContains("15")
        for (id in listOf("arena.trails", "arena.glow", "arena.ballCollision", "arena.wallDuplication")) {
            node(id).assertIsDisplayed().performClick()
        }
    }

    @Test
    fun `AC-arena-3 benchmark presets and a custom duration can be chosen`() {
        openArena()
        for (id in listOf("arena.benchmark.light", "arena.benchmark.medium", "arena.benchmark.heavy", "arena.benchmark.extreme", "arena.benchmark.stress")) {
            node(id).assertIsDisplayed()
        }
        node("arena.benchmark.light").performClick()
        node("arena.initialCount").assertTextContains("100")
        node("arena.maxCount").assertTextContains("100")
        node("arena.benchmarkDuration").performTextReplacement("4")
        node("arena.benchmarkDuration").assertTextContains("4")
        node("arena.benchmark.run").assertTextEquals(string(R.string.arena_benchmark_run))
    }

    @Test
    fun `AC-arena-4 the dashboard shows live metrics and the FPS graph`() {
        openArena()
        for (id in listOf(
            "arena.active",
            "arena.created",
            "arena.walls",
            "arena.fps",
            "arena.frame",
            "arena.p95",
            "arena.minFps",
            "arena.maxFps",
            "arena.runtime",
            "arena.memory",
            "arena.graph",
            "arena.distribution",
            "arena.history",
            "arena.canvas",
        )) {
            node(id).assertIsDisplayed()
        }
    }
}
