# Product

<!--
What the app is and who it's for. Your coding agent fills this in when you describe your app,
and keeps it current as the product changes. Keep it short: details belong in spec/features/.
-->

## In one sentence

Animation Tester is a browser benchmark that multiplies bouncing balls until the animation engine shows its limits.

## Who it's for

Engineers measuring how an animation runtime holds up as the number of moving objects climbs into the thousands.

## Features

| Feature | Spec | Summary |
|---|---|---|
| Home | [spec/features/home.md](spec/features/home.md) | Welcome and a pointer to the arena |
| Arena | [spec/features/arena.md](spec/features/arena.md) | Web benchmark: bouncing balls that split on wall hits, with live frame-time metrics |
| Settings | [spec/features/settings.md](spec/features/settings.md) | Appearance (System, Light, Dark) and app version |

## Platforms

| Platform | Built with | Minimum |
|---|---|---|
| iOS | SwiftUI | iOS 17 |
| Android | Kotlin, Jetpack Compose | Android 7.0 (API 24) |
| Web | React, TanStack Start | Safari 16.4, Chrome 111, Firefox 128 |

**Consistency:** `adapted` in `contracts/app.json`. Same flows, data, copy and brand; `n/a` is allowed.

## Glossary

Domain terms, defined once. Code uses these exact names on every platform.

| Term | Meaning |
|---|---|
| Ball | One independently animated body: its own position, velocity, and generation. |
| Generation | How many wall splits produced a ball. Generation 0 is spawned at the start. Each split adds one. Colors repeat every eight generations. |
| Benchmark | A timed run that records frame time, peak ball count, and a summary that can be compared with an earlier run. |

## Out of scope

- The arena benchmark on iOS. Android and the web both run it. iOS keeps Home and Settings.
