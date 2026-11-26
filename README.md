# Stretch Buddies

Stardew-style stretch breaks for Omarchy. Every 20 minutes a pixel-art buddy pops up at the bottom of your screen and walks you through a one-minute desk stretch.

![Rigo leading a stretch round](screenshots/demo.gif)

- **Twelve buddies (+ Surprise mode):** Rigo the Rigatoni, Mochi the Cat, Porcini the Mushroom, Pip the Penguin, Boba the Bubble Tea, Tofu the Bunny, Nori the Onigiri, Ponzu the Red Panda, Piko the Potted Cactus, Kero the Rain-Leaf Frog, Bao the Steamed Bun and Rölanti the Tech-Garage Ferret — each with their own voice, or pick *Surprise me* for a rotating cast
- **Nine gentle desk stretches:** three per break (including wrist & finger stretches and 20-20-20 eye rest), drawn from a shuffle bag so rounds don't repeat
- **Eight languages:** English, Türkçe, Deutsch, Español, Français, Italiano, Русский, हिन्दी
- **Stays out of your way:** never steals keyboard focus, defers scheduled visits while a fullscreen app or game is active, skips unanswered visits after 15 seconds (hover to hold), and lets you pause a stretch by clicking the timer bar or cancel with `×` / right-click
- **Knows when you're away:** five idle minutes or a suspend restarts the sitting clock, and idle/paused widgets run no background timers

| Mochi mid-stretch | Porcini says hello |
|---|---|
| ![Mochi](screenshots/mochi.png) | ![Porcini](screenshots/porcini.png) |

## Install

```bash
omarchy plugin add https://github.com/talhacaglar/stretch-buddies.git --enable
```

## Update

```bash
omarchy plugin update io.github.talhacaglar.stretch-buddies
omarchy restart shell
```

Don't skip the restart. The running shell hot-reloads the plugin as soon as the files change, but parts of it keep running the old code, so you can see errors from the previous version until the shell restarts.

## Remove

```bash
omarchy plugin remove io.github.talhacaglar.stretch-buddies
```

This disables the widget and deletes the plugin folder. The only other file the plugin writes is `$XDG_RUNTIME_DIR/stretch-buddies.json`, a small state file that is gone at logout. The plugin never edits your configuration on its own: settings are saved to its widget entry in `~/.config/omarchy/shell.json` only when you change them in its panel.

## Use

<img src="screenshots/panel.png" alt="Settings panel" width="320" align="right">

- **Click:** settings panel (break interval, snooze, stretches per break, fullscreen deferral, bar countdown, buddy / surprise mode, language)
- **Right-click:** pause or resume
- **Middle-click:** stretch now
- **Scroll:** break interval, 5 minutes per step
- **Panel keys:** `s` stretch now, `p` pause, `r` restart the timer, `m` toggle surprise buddy, `+` / `-` interval
- **During a stretch:** click the progress bar to pause/resume the current stretch; click `×` or right-click the dialogue to close
- **Keybindings and scripts:** `omarchy-shell io.github.talhacaglar.stretch-buddies now`. Other methods: `visit` (a scheduled visit, for testing), `start`, `next`, `pauseStep`, `snooze`, `skip`, `pause`, `resume`, `toggle`, `reset`, `dismiss`, `status`

Settings live on the widget entry in `~/.config/omarchy/shell.json`:

| Key | Values | Default |
|---|---|---|
| `intervalMinutes` | 5–120 | 20 |
| `snoozeMinutes` | 1–30 | 5 |
| `exercisesPerBreak` | 1–5 | 3 |
| `deferOnFullscreen` | `true` / `false` | `true` |
| `showCountdown` | `true` / `false` | `false` |
| `character` | `random`, `rigo`, `mochi`, `porcini`, `pip`, `boba`, `tofu`, `nori`, `ponzu`, `piko`, `kero`, `bao`, `rolanti` | `rigo` |
| `language` | `auto` (follows Omarchy), `en`, `tr`, `de`, `es`, `fr`, `it`, `ru`, `hi` | `auto` |

<br clear="right">

## Requirements

- Omarchy 4.0.5 or newer, stable or dev channel (Omarchy Shell)
- No external dependencies
- License: MIT

## How it works

A service, one per shell, owns the countdown and the dialogue box. The box is an overlay layer-shell window with no keyboard focus and an input mask, so only the box itself takes clicks. Replacement bars give bar widgets no access to plugin services, so the widget reads the state file and sends commands over IPC.

The buddies are drawn in code on a 32×40 grid. A pose is a handful of numbers (lean, face offset, arm targets) computed from the clock, so every stretch animation works for every buddy.

## Add a buddy or a language

- **Buddy:** add an entry to `characters` in `Art.js` (colours, body, mouth, extras and a 10×12 bar icon), add its id to `ids` and `manifest.json`, and give it lines under `<id>.*` in every `i18n/*.json`. Preview the whole cast and bar icons with `node tools/render-cast.js screenshots/cast.png` and verify with `python3 tools/check-i18n.py`.
- **Language:** copy `i18n/en.json` to `i18n/<code>.json` using the Omarchy language code, translate it, and run `python3 tools/check-i18n.py`. Then add the language to `languages` in `Catalog.qml` and `manifest.json`, plus a rule in `category()` if its plurals aren't just "one" and "other".

![The cast](screenshots/cast.png)

## Notes

- These are gentle, general-purpose desk stretches, not medical advice. Stop if anything hurts.
- In Turkish it goes by *Tatlı Sağlıkçılar*, "sweet little health helpers".

MIT
