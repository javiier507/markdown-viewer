# Markdown Viewer

A focused reader for local Markdown files. Open multiple documents, move between them from the sidebar, and read rendered content with syntax highlighting and automatic light/dark theme support. Available on the web and as a desktop app.

## Features

- Open `.md`, `.markdown`, and `.mdx` files, including several at once from the sidebar.
- Browse one or more folders and open files inside them.
- Syntax highlighting, with automatic light and dark theme.
- Refresh the active file from disk in the desktop app (**Ctrl/Cmd+R** or **Refresh file**).
- Zoom the desktop window from 50% to 300%. The level is remembered between sessions.
- Open external links in the browser. Heading links jump inside the current document.
- Render Mermaid diagrams, including offline, with an expanded viewer.
- Install the web app as a PWA. After the first visit it can open local files offline.

## Development

See [CLAUDE.md](./CLAUDE.md) for repository rules and agent skills.

### Prerequisites

- **Node** 22.12+ and **pnpm** 11.24.0
- **Rust toolchain** (stable) — only for Tauri commands; the Vite app works without it.
- **Platform-specific dependencies** — [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) (MSVC Build Tools on Windows, WebKitGTK on Linux, Xcode CLT on macOS).

Install project dependencies:

```sh
pnpm install
```

On Fedora, install the system dependencies required for Tauri from a terminal:

```sh
bash scripts/setup-tauri-fedora.sh
```

The script uses `sudo`, which prompts for your password interactively; it does not store the password. Install the stable Rust toolchain separately with [rustup](https://rustup.rs/) if `cargo` is not available, then open a new terminal. Run `pnpm tauri info` to check the prerequisites before building.

### Develop and build

Web (Vite only):

```sh
pnpm dev          # start dev server at http://localhost:5173
pnpm build        # production build into dist/
pnpm preview      # serve the production build locally
```

Desktop (Tauri):

```sh
pnpm tauri:dev    # launches Vite + compiles Rust + opens the desktop window
pnpm tauri:build  # produces the installer for the current platform
```

`tauri:dev` runs `pnpm dev` automatically via `beforeDevCommand`, so a single command brings up everything. The first run compiles ~400 Rust crates and can take 5–15 minutes; subsequent runs are fast.

Build artifacts land in `src-tauri/target/release/bundle/`. On Fedora, build and install the RPM with:

```sh
pnpm tauri:build:rpm
bash scripts/install-tauri-rpm.sh
```

The installation script prompts for your password through `sudo`.

### Other useful commands

```sh
pnpm lint          # run ESLint
pnpm test          # run frontend tests once
pnpm test:watch    # rerun frontend tests while developing
pnpm test:coverage # generate a coverage report
pnpm tauri         # raw Tauri CLI passthrough (e.g. pnpm tauri info)
```

Pull requests run [CI](.github/workflows/ci.yml). A push to `master` publishes a GitHub Release with the desktop installers via [Release](.github/workflows/release.yml) and [Desktop builds](.github/workflows/desktop-build.yml).
