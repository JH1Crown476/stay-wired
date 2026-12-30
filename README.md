# Stay-Wired

An open-source Windows desktop Pomodoro timer built with Tauri v2, Vite, React, TypeScript, and Tailwind CSS, designed so the same frontend can also be deployed as a web app.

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
- Microsoft C++ Build Tools (Windows)

## Development

Install dependencies:

```bash
pnpm install
```

Run the Windows desktop app in development mode:

```bash
pnpm tauri dev
```

Build the production Windows executable/installer:

```bash
pnpm tauri build
```

## License

MIT — see [LICENSE](./LICENSE).
