<div align="center">
  <img src="./public/logo.png" alt="Stay-Wired Logo" width="88" height="88" />
  <h1>Stay-Wired</h1>
  <p>A distraction-free Pomodoro, Flowtime, and Countdown focus timer for Windows, Linux, and the Web—with built-in website &amp; app blocking on desktop.</p>
  <p>
    <a href="https://jh1crown476.github.io/stay-wired/"><strong>Try the Web App</strong></a> ·
    <a href="https://github.com/JH1Crown476/stay-wired/releases"><strong>Download Desktop Releases</strong></a>
  </p>
  <p>
    <img src="https://img.shields.io/badge/license-MIT-amber.svg" alt="MIT License" />
    <img src="https://img.shields.io/badge/platform-Windows%20%7C%20Linux%20%7C%20Web-blue.svg" alt="Platform" />
    <img src="https://img.shields.io/badge/tauri-v2-24C8DB.svg" alt="Tauri v2" />
  </p>
</div>

---

## Preview

| Goal Setup &amp; Commitment Lock | Active Focus Timer |
| :---: | :---: |
| <img src="./docs/screenshots/setup.png" alt="Goal Setup Screen" width="420" /> | <img src="./docs/screenshots/timer-active.png" alt="Active Focus Timer" width="420" /> |
| *Pick Pomodoro, Flowtime, or Countdown, link a task, and lock your distraction shield.* | *Depleting progress ring, phase-reactive ambient waves, and session progress.* |

<div align="center">
  <img src="./docs/screenshots/themes.png" alt="VS Code-style Color Themes" width="640" />
  <br />
  <sub><strong>VS Code-Inspired Themes</strong> — Instant switching across 8 themes with custom durations &amp; alert controls.</sub>
</div>

---

## Features

- **Three Focus Modes:** Switch between **Pomodoro** (locked multi-session goals), **Flowtime** (count-up with earned break budgets), and **Countdown** (custom single-block timers).
- **Locked Distraction Blocker (Desktop):** Blocks distracting websites (via a local Rust proxy with no admin prompt required, or optional `hosts` file mode) and closes distracting apps/games while a commitment is active—lifting only when you finish or explicitly release the session.
- **VS Code-Inspired Themes:** Instant live switching across 8 themes (*Obsidian Amber*, *Tokyo Night*, *Dracula*, *Catppuccin Mocha*, *Nord*, *Gruvbox Dark*, *Monokai Pro*, and *Clean Light*) with subtle strategy-reactive color shifts and ambient animations.
- **Tasks & Analytics:** Queue tasks with Pomodoro estimates, track completed vs. abandoned sessions, inspect hourly/weekday charts and a 12-week activity heatmap, and export to CSV or JSON.
- **Desktop Ergonomics:** Rust-rendered system tray progress ring, minimize/close-to-tray, compact floating mini-bar, Always-on-Top, Zen mode (`Z`), and native notifications.

## Tech Stack

- **Desktop Shell:** Tauri v2 (Rust)
- **Frontend:** React + TypeScript + Vite
- **Styling:** Tailwind CSS v4
- **State & Storage:** Zustand + Dexie (IndexedDB)

## Prerequisites

- [Node.js](https://nodejs.org/) v20+
- [pnpm](https://pnpm.io/)
- [Rust & Cargo](https://rustup.rs/)
- **Windows:** Microsoft C++ Build Tools (Desktop development with C++)
- **Linux (Ubuntu 22.04+):**
  ```bash
  sudo apt-get update && sudo apt-get install -y \
    libwebkit2gtk-4.1-dev \
    libappindicator3-dev \
    librsvg2-dev \
    patchelf
  ```

## Development

```bash
pnpm install
pnpm tauri dev
```

## Building Releases (Windows & Linux)

Build the production installer/bundle for your current OS:

```bash
pnpm tauri build
```

- **Windows:** Generates NSIS (`.exe`) and WiX (`.msi`) installers under `src-tauri/target/release/bundle/`.
- **Linux:** Generates `.deb` and `.AppImage` bundles under `src-tauri/target/release/bundle/`.

Pushing a version tag (`git tag v0.1.0 && git push origin v0.1.0`) or triggering **Actions → Release → Run workflow** builds both Windows and Linux packages via [`.github/workflows/release.yml`](./.github/workflows/release.yml).

## License

MIT — see [LICENSE](./LICENSE).
