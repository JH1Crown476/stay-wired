<div align="center">
  <img src="./public/logo.png" alt="Stay-Wired Logo" width="84" height="84" />
  <h1>Stay-Wired</h1>
  <p>A distraction-free Pomodoro, Flowtime, and Countdown focus timer for Windows and Linux—with built-in website &amp; app blocking.</p>
</div>

## Screenshots

<p align="center">
  <img src="./docs/screenshots/setup.png" alt="Goal Setup Screen" width="48%" />
  <img src="./docs/screenshots/timer-active.png" alt="Active Focus Timer" width="48%" />
</p>
<p align="center">
  <img src="./docs/screenshots/themes.png" alt="VS Code-style Color Themes" width="72%" />
</p>

## What It Does

- **Three Focus Modes:** Switch between **Pomodoro** (locked multi-session goals), **Flowtime** (count-up with earned break budgets), and **Countdown** (custom single-block timers).
- **Locked Distraction Blocker (Windows):** Blocks distracting websites (via a local Rust proxy with no admin prompt required, or optional `hosts` file mode) and closes distracting apps/games while a commitment is active—lifting only when you finish or explicitly release the session.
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

## Code Signing (SignPath.io)

### Free OSS Code Signing Policy

Free code signing for Windows installers is provided by [SignPath.io](https://about.signpath.io/), using a certificate issued by the **SignPath Foundation**.

- **Signing Scope:** Only official release artifacts built by GitHub Actions in [`.github/workflows/release.yml`](./.github/workflows/release.yml) from this repository are submitted for signing.
- **Roles:** Repository maintainers act as Authors and Reviewers/Approvers within the SignPath.io project configuration.
- **Privacy Policy:** Stay-Wired stores tasks, sessions, and preferences locally on the user's device and never sends user data to external servers.

### SignPath.io GitHub Actions Setup

The `sign-windows` job in [`.github/workflows/release.yml`](./.github/workflows/release.yml) runs automatically after `publish-tauri` when `vars.SIGNPATH_ORGANIZATION_ID` is configured.

1. Create an open-source project in [SignPath.io](https://about.signpath.io/) linked to this GitHub repository.
2. In your GitHub repository **Settings → Secrets and variables → Actions**, add:
   - **Variables:** `SIGNPATH_ORGANIZATION_ID` (required), plus optional `SIGNPATH_PROJECT_SLUG`, `SIGNPATH_SIGNING_POLICY_SLUG`, `SIGNPATH_ARTIFACT_CONFIGURATION_SLUG`
   - **Secret:** `SIGNPATH_API_TOKEN`

## License

MIT — see [LICENSE](./LICENSE).
