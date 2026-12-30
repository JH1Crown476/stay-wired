# Stay-Wired

An open-source cross-platform desktop focus & Pomodoro timer built with Tauri v2, Vite, React, TypeScript, and Tailwind CSS, designed so the same frontend can also be deployed as a web app.

## Features

- **Multiple Focus Strategies:** Switch between **Pomodoro** (configurable session presets and stepper), **Flowtime** (count-up timer with customizable earned break ratio), and **Countdown** modes.
- **Authoritative Rust Timer Engine:** Precision backend timer state machine with overtime tracking (`+MM:SS`), pre-break and break-end warnings, and sleep/wake overrun handling.
- **Tasks & Commitment Lock-In:** Create and manage tasks with estimated/completed Pomodoro pips, tags, and active task binding before starting a session.
- **App & Website Blocker + Focus Telemetry:** Block distracting desktop apps and websites during focus sessions and track foreground app/window efficiency without terminating processes.
- **Analytics & Data Export:** Inspect daily, weekly, and monthly focus totals, completion rates, hourly (`00:00–23:00`) and weekday bar charts, an 84-day activity heatmap, tag/task breakdowns, and focus telemetry—with CSV and JSON export.
- **Desktop Shell & Window Controls:** Dynamic RGBA system tray progress ring, minimize/close-to-tray, Always-on-Top (including break-only Always-on-Top), Compact floating mini-mode, Zen mode (`Z`), and native desktop notifications.

## Tech Stack

- **Desktop Shell:** Tauri v2 (Rust)
- **Frontend:** React + TypeScript + Vite
- **Styling:** Tailwind CSS v4 (`@tailwindcss/vite`)
- **Icons:** Lucide React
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

Install dependencies:

```bash
pnpm install
```

Run the desktop app in development mode:

```bash
pnpm tauri dev
```

## Building Releases (Windows & Linux)

### Local Production Build

Build the production installer/bundle for your current OS:

```bash
pnpm tauri build
```

- **Windows:** Generates NSIS (`.exe`) and WiX (`.msi`) installers under `src-tauri/target/release/bundle/`.
- **Linux:** Generates `.deb` and `.AppImage` bundles under `src-tauri/target/release/bundle/`.

### Automated GitHub Actions Release

The [`.github/workflows/release.yml`](./.github/workflows/release.yml) workflow builds **Windows** (`windows-latest`) and **Linux** (`ubuntu-22.04`) release artifacts using `pnpm`, Rust, and `tauri-apps/tauri-action@v0` and uploads them to a **draft** GitHub Release.

Trigger a release by either:
1. Pushing a version tag matching `v*` (for example, `git tag v0.1.0 && git push origin v0.1.0`), or
2. Running the **Release** workflow manually via **Actions → Release → Run workflow** (`workflow_dispatch`).

## Code Signing (SignPath.io)

### Free OSS Code Signing Policy

Free code signing for Windows installers is provided by [SignPath.io](https://about.signpath.io/), using a certificate issued by the **SignPath Foundation**.

- **Signing Scope:** Only official release artifacts built by GitHub Actions in [`.github/workflows/release.yml`](./.github/workflows/release.yml) from this repository are submitted for signing.
- **Roles:** Repository maintainers act as Authors and Reviewers/Approvers within the SignPath.io project configuration.
- **Privacy Policy:** Stay-Wired stores user tasks, sessions, and preferences locally on the user's device and does not transmit user data to external servers.

### SignPath.io GitHub Actions Setup

The `sign-windows` job in [`.github/workflows/release.yml`](./.github/workflows/release.yml) runs automatically after `publish-tauri` when `vars.SIGNPATH_ORGANIZATION_ID` is configured (and is skipped otherwise).

1. Create an open-source project in [SignPath.io](https://about.signpath.io/) linked to this GitHub repository, with an artifact configuration matching Windows `.exe` / `.msi` installers and a release signing policy.
2. In your GitHub repository **Settings → Secrets and variables → Actions**:
   - **Variables:**
     - `SIGNPATH_ORGANIZATION_ID` *(required to enable signing)* — your SignPath organization ID
     - `SIGNPATH_PROJECT_SLUG` *(optional, defaults to `stay-wired`)*
     - `SIGNPATH_SIGNING_POLICY_SLUG` *(optional, defaults to `release-signing`)*
     - `SIGNPATH_ARTIFACT_CONFIGURATION_SLUG` *(optional, defaults to `windows-installers`)*
   - **Secrets:**
     - `SIGNPATH_API_TOKEN` — API token for a SignPath CI user with permission to submit signing requests
3. Once configured, every release workflow run will submit the Windows `.exe` and `.msi` installers to SignPath.io and replace the draft release assets with the signed binaries.

## License

MIT — see [LICENSE](./LICENSE).
