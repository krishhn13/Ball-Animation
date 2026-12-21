---
id: arena
title: Ball Multiplication Arena
status:
  ios: n/a
  android: done
  web: done
---

# Ball Multiplication Arena

## Summary

A browser benchmark that animates many independent balls. Balls bounce inside a fixed arena. A new wall hit spawns more balls, up to a configured maximum. The screen measures frame time while the animation engine runs.

## User stories

- As an engineer, I want thousands of balls to move on one animation clock so I can see how the engine scales.
- As an engineer, I want a seed and saved benchmark summaries so I can repeat a run and compare it with the one before.

## Screens and states

**Arena** (`/arena`, web)

- Idle: the arena is empty, counters are zero, and Start is available.
- Running: balls move, the dashboard samples frame time, and Pause is available.
- Paused: motion and runtime stop, the last frame stays on the canvas, and Resume continues the same balls.
- Benchmark running: the same as Running, with the status line showing that a timed run is in progress. When the duration elapses, the run pauses and a summary is added to the history.
- The canvas is the success state. There is no remote load, so there is no loading or error state. Reset returns to idle.

## Behavior and rules

- The simulation space is 1280 by 720 units. The canvas scales that space. Seeds do not depend on the window size.
- The animation engine owns one row per ball (position, velocity, generation, wall latch, flash) and integrates every live row on a fixed 1/60 second step. At most five steps run per displayed frame. Rendering reads the rows after the step. CSS does not move the balls.
- Start spawns the initial count with the current speed and radius. Seed 0 chooses a seed and shows it. Any other seed repeats.
- A ball that hits a wall reflects. The original ball keeps moving. If wall duplication is on, and this contact is new, the run spawns `multiplier` balls (1 to 8) with a small random turn and speed change, generation plus one. The ball does not spawn again until it has left the wall. A corner is one contact. Balls are pushed back inside so they cannot rest inside a wall.
- Spawning stops at the maximum (1 to 20000). The original ball still bounces.
- Ball-to-ball collision is optional. Equal-mass hits exchange the closing velocity. The broad phase is a grid. Pair checks stop after 100000 tests in a step so a stacked crowd cannot stall the frame; that cap is deterministic.
- Pause freezes the step. The frame clock may keep drawing. Resume continues. Reset destroys every ball, clears counters, and stops the clock.
- Changing speed rescales current velocities. Lowering the maximum drops extra balls. Trails and glow change drawing only.
- Benchmark presets set a stable population and turn duplication and ball collision off:
  - Light: 100 balls
  - Medium: 500
  - Heavy: 1000
  - Extreme: 5000
  - Stress: 10000
- Run benchmark uses the current settings, including a custom edit, for the duration in seconds (1 to 120). Paused time does not count. The summary stores average FPS, minimum and maximum FPS, average and p95 frame time, a 1 ms histogram, peak balls, balls created, wall collisions, and the seed. The history keeps 12 runs in `arena.history` and shows the FPS difference from the older run.
- Live metrics use the last 180 frames for the average and p95, and the whole run for minimum and maximum FPS. Memory is the JS heap when the browser exposes it, otherwise unavailable. The graph samples FPS and the active count about four times a second.

## Acceptance criteria

- AC-arena-1 (ui): Start runs the chosen initial count. Pause and reset update the session status.
- AC-arena-2 (ui): Speed, radius, maximum, multiplier, seed, trails, glow, ball collisions, and wall duplication are editable.
- AC-arena-3 (ui): Light, Medium, Heavy, Extreme, and Stress presets are available. Light loads 100 balls. Duration and Run benchmark are available for a custom run.
- AC-arena-4 (ui): The dashboard shows active balls, balls created, wall collisions, FPS, average frame time, p95 frame time, minimum and maximum FPS, runtime, memory, the FPS graph, and benchmark history.
- AC-arena-5: A wall hit reflects the ball and keeps it inside the arena.
- AC-arena-6: A wall hit spawns new balls equal to the multiplier, and the original ball keeps moving.
- AC-arena-7: Holding a wall, including a corner, does not spawn again until the ball leaves it.
- AC-arena-8: The active count never exceeds the maximum.
- AC-arena-9: 100 simultaneous balls stay active and inside the arena.
- AC-arena-10: 500 simultaneous balls stay active and inside the arena.
- AC-arena-11: 1000 simultaneous balls stay active and inside the arena.
- AC-arena-12: 5000 simultaneous balls stay active and inside the arena.
- AC-arena-13: 10000 simultaneous balls stay active and inside the arena.
- AC-arena-14: Rapid creation stops at the maximum, and every ball is tracked.
- AC-arena-15: Pause freezes motion and resume continues it, including when toggled rapidly.
- AC-arena-16: Reset during a run clears balls and counters, destruction leaves no holes, and a later start works.
- AC-arena-17: A long run stays finite, inside the arena, and under the maximum.
- AC-arena-18: The same seed reproduces positions.
- AC-arena-19: Each ball keeps its own velocity, and ball-to-ball collision changes the balls that meet.
- AC-arena-20: A finished benchmark records peak balls, the frame-time distribution, and a comparison with the previous summary.

## Copy

Web-only keys under `arena.*` in `contracts/strings/en.json`. Home's welcome title and body mention the arena on every platform.

## Platform notes

- iOS: n/a. The arena is not on iOS yet. Home and Settings stay as they are. `arena.*` strings and the test IDs below are unused there.
- Android: `Route.Arena`, opened from Home with `home.openArena`. A top app bar has the system back control. The field is a Compose canvas fed by the same fixed-step body table as the web. Motion is the frame clock in `BallSimulation`, not a Compose animation of each ball. Memory is the JVM heap. History is stored under `arena.history`.
- Web: route `/arena`, linked once from the site header. The canvas is the arena. Controls use native inputs. Ball motion goes through `AnimationEngine` in `apps/web/src/features/arena/engine`, not CSS.

## Test IDs

- `home.openArena` (not on iOS or web): opens the arena from the Android welcome card
- `arena.canvas` (not on iOS): the arena surface
- `arena.status` (not on iOS): idle, running, paused, or benchmark running
- `arena.start` (not on iOS): starts the simulation
- `arena.pause` (not on iOS): pauses or resumes
- `arena.reset` (not on iOS): clears the simulation
- `arena.initialCount` (not on iOS): initial ball count
- `arena.speed` (not on iOS): ball speed
- `arena.radius` (not on iOS): ball radius
- `arena.maxCount` (not on iOS): maximum ball count
- `arena.multiplier` (not on iOS): duplication multiplier
- `arena.seed` (not on iOS): random seed
- `arena.trails` (not on iOS): trail toggle
- `arena.glow` (not on iOS): glow toggle
- `arena.ballCollision` (not on iOS): ball collision toggle
- `arena.wallDuplication` (not on iOS): wall duplication toggle
- `arena.benchmark.light` (not on iOS): Light preset, 100 balls
- `arena.benchmark.medium` (not on iOS): Medium preset, 500 balls
- `arena.benchmark.heavy` (not on iOS): Heavy preset, 1,000 balls
- `arena.benchmark.extreme` (not on iOS): Extreme preset, 5,000 balls
- `arena.benchmark.stress` (not on iOS): Stress preset, 10,000 balls
- `arena.benchmarkDuration` (not on iOS): benchmark duration
- `arena.benchmark.run` (not on iOS): runs the current settings as a benchmark
- `arena.active` (not on iOS): active ball count
- `arena.created` (not on iOS): balls created
- `arena.walls` (not on iOS): wall collisions
- `arena.fps` (not on iOS): current FPS
- `arena.frame` (not on iOS): average frame time
- `arena.p95` (not on iOS): p95 frame time
- `arena.minFps` (not on iOS): minimum FPS
- `arena.maxFps` (not on iOS): maximum FPS
- `arena.runtime` (not on iOS): simulation runtime
- `arena.memory` (not on iOS): estimated memory
- `arena.graph` (not on iOS): FPS and active-ball graph
- `arena.distribution` (not on iOS): frame-time histogram
- `arena.history` (not on iOS): benchmark summaries

## Assumptions and open questions

- Benchmark presets measure a stable population. Wall duplication is the interactive mode, and a custom benchmark can turn it back on.
- Pair checks are capped at 100000 per step. Past that, remaining overlaps wait for a later step.
- Memory on the web stays unavailable when `performance.memory` is missing. Android reports the JVM heap.
- The per-frame body table is not stored product state, so it does not go through the shared Rust store. Android and web each keep a simulation that follows these rules. iOS does not have the screen.
