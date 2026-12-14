# Markdown Viewer

A focused reader for local Markdown files. Open multiple documents, move between them from the sidebar, and read rendered content with syntax highlighting and automatic light/dark theme support. Available on the web and as a desktop app.

## Requirements

- **Node** 22.12+ and **pnpm** 11.24.0
- **Rust toolchain** (stable) — only for Tauri commands; the Vite app works without it.
- **Platform-specific dependencies** — [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) (MSVC Build Tools on Windows, WebKitGTK on Linux, Xcode CLT on macOS).

## Install

```sh
pnpm install
```

On Fedora, install the system dependencies required for Tauri from a terminal:

```sh
bash scripts/setup-tauri-fedora.sh
```

The script uses `sudo`, which prompts for your password interactively; it does not store the password.
Install the stable Rust toolchain separately with [rustup](https://rustup.rs/) if `cargo` is not
available, then open a new terminal. Run `pnpm tauri info` to check the prerequisites before building.

## Web (Vite only)

```sh
pnpm dev          # start dev server at http://localhost:5173
pnpm build        # production build into dist/
pnpm preview      # serve the production build locally
pnpm lint         # run ESLint
pnpm test         # run frontend tests once
pnpm test:watch   # rerun frontend tests while developing
pnpm test:coverage # generate a coverage report
```

## Install as a web app (PWA)

The production web app can be installed using the **Install app** button
(shown in browsers that support it, such as Chrome and Edge, and hidden once the
app is installed or inside the desktop app) or the browser's own install option. On iPhone and iPad, use Safari's share menu and **Add to Home Screen**.
Installation options depend on the browser and platform. The installed app opens
in a standalone window using the name **Markdown Viewer**.

After the first online visit finishes caching the application, it can launch
offline and open local Markdown files, including syntax highlighting and Mermaid
diagrams. External images and other remote document resources still need a
connection. Open documents remain in memory and must be reopened after closing
or reloading the app; installation does not add document persistence.

Updates download in the background and activate after all app windows and tabs
are closed. They do not reload an open reading session automatically.

To test locally, run `pnpm build` followed by `pnpm preview`. In browser
DevTools, inspect **Application → Manifest**, **Service Workers**, and **Cache
Storage**. Wait for the worker to activate and finish caching, reload once so
the page is controlled, then simulate offline mode and reopen the app. Service
worker registration is disabled during `pnpm dev` and inside Tauri.

Deploy the entire `dist/` directory over HTTPS (localhost also works for testing).
Serve the manifest and icons as static files, and configure `sw.js` with
`Cache-Control: no-cache` so browsers can discover updates. When hosting under a
subdirectory, build with Vite's `--base=/your-path/` option.

## Desktop (Tauri)

```sh
pnpm tauri:dev    # launches Vite + compiles Rust + opens the desktop window
pnpm tauri:build  # produces the platform installer (.msi/.exe/.dmg/.AppImage)
pnpm tauri        # raw Tauri CLI passthrough (e.g. pnpm tauri info)
```

`tauri:dev` runs `pnpm dev` automatically via `beforeDevCommand`, so a single command brings up everything. The first run compiles ~400 Rust crates and can take 5–15 minutes; subsequent runs are fast.

Build artifacts land in `src-tauri/target/release/bundle/`. On Fedora, build and install the RPM with:

```sh
pnpm tauri:build:rpm
bash scripts/install-tauri-rpm.sh
```

The installation script prompts for your password through `sudo`.

To build a Debian package or an AppImage on Linux, run:

```sh
pnpm tauri:build:deb
pnpm tauri:build:appimage
```

`tauri:build:appimage` sets `NO_STRIP=true` because the `strip` bundled with
`linuxdeploy` cannot read the `.relr.dyn` sections in modern Fedora system
libraries. Skipping stripping allows packaging to complete, but may increase the
AppImage size. The environment variable syntax in this script is intended for
Linux shells. The general `tauri:build` command still builds all configured
bundle formats; on Fedora, use the dedicated scripts above to avoid the AppImage
stripping error.

### CI desktop builds

Pull requests and pushes to `master` run [CI](.github/workflows/ci.yml)
(`pnpm lint`, `pnpm test`, `pnpm build`, plus Rust `cargo fmt --check`,
`cargo clippy --all-targets -- -D warnings`, and `cargo test --locked`).
[PR title](.github/workflows/pr-title.yml) checks the pull request title with
commitlint.

[Release](.github/workflows/release.yml) runs on pushes to `master`.
release-please opens a pull request that keeps `package.json`,
`src-tauri/Cargo.toml`, `src-tauri/Cargo.lock`, and `src-tauri/tauri.conf.json`
on the same `0.x.x` version. Merging that pull request publishes a GitHub
Release (not a draft) and tags it `markdown-viewer-vX.Y.Z`. Feature and fix
commits stay below `1.0.0` (`bump-minor-pre-major` and
`bump-patch-for-minor-pre-major`). The release workflow then calls
[Desktop builds](.github/workflows/desktop-build.yml), which attaches every
artifact to that published release:

| Artifact | Platform | Notes |
| --- | --- | --- |
| NSIS `.exe` and MSI | Windows x64 | Unsigned |
| DMG and zipped `.app` | macOS | Built on `macos-latest` |
| RPM | Linux x64 | Built on Ubuntu 24.04 |
| DEB | Linux x64 | Built on Ubuntu 24.04; also the Flatpak input |
| `.tar.gz` | Linux x64 | Versioned archive of the release binary |
| AppImage | Linux x64 | Built on Ubuntu 22.04 for older glibc (`NO_STRIP=true`) |
| Flatpak `.flatpak` | Linux x64 | Bundled from the DEB via `packaging/flatpak/` |
| `SHA256SUMS` | all | Checksums of every file attached to the release |

Run Desktop builds from the Actions tab (**workflow_dispatch**). Set the tag
input to upload the same files to an existing release; leave it empty to keep
the artifacts on the workflow run only. Windows builds are not code-signed;
SmartScreen may warn on download.

To rebuild the Flatpak locally after `pnpm tauri:build:deb`:

```sh
cp src-tauri/target/release/bundle/deb/*.deb packaging/flatpak/markdown-viewer.deb
flatpak-builder --user --force-clean --repo=flatpak-repo flatpak-build \
  packaging/flatpak/com.penalba.markdownviewer.yml
flatpak build-bundle flatpak-repo markdown-viewer.flatpak com.penalba.markdownviewer
```

Flatpak needs host/document filesystem access for local Markdown files and network
access for remote images. The manifest is intended for CI artifacts; a Flathub
submission still needs a repository license, screenshots, and review.

## Browsing folders

Choose **Open Folder** on the welcome screen or in the sidebar's **Folders**
section. Expand subfolders and select a `.md`, `.markdown`, or `.mdx` file to
read it. You can open multiple folders and close each from its sidebar row.

Folder selections last for the current session. Browsers that use the
file-based directory picker can only show folders that contain files.

## Refreshing files

In the desktop app, press **Ctrl/Cmd+R** to reread the active document from disk
after it changes outside Markdown Viewer, or choose **Refresh file** from a
file's options menu in the sidebar. The document stays open and keeps its reading
position. This works for every file opened in the desktop app: with **Open File**
or **+** (which use the native file dialog), by dropping it on the window, or
from the system. For Markdown files opened from a folder, use **Ctrl/Cmd+R**.
Browser files cannot be refreshed with the keyboard shortcut, so in the web app
reopen the file or folder instead. In the web app, Ctrl/Cmd+R keeps the browser's normal
behavior and reloads the page. Open documents must be reopened after reloading.

## Zoom

The desktop app zooms the whole window, the same way a browser zooms a page.
Zoom in with **Ctrl+=**, **Ctrl++**, **Ctrl+Shift+=**, or numpad **+**. Zoom out
with **Ctrl+-** or numpad **-**. Return to 100% with **Ctrl+0**. On macOS, use
**Cmd** instead of **Ctrl**. Hold **Ctrl** or **Cmd** and scroll the mouse wheel
to zoom as well.

Levels run from 50% to 300%: 50, 67, 75, 80, 90, 100, 110, 125, 150, 175, 200,
250, and 300. The current percentage appears briefly at the bottom of the
window. The desktop app remembers the level and restores it the next time it
opens.

The web app keeps the browser's own zoom shortcuts.

## External links

HTTP and HTTPS links in Markdown open in a new browser tab in the web app and
PWA. In the desktop app, they open in the default browser. The current document
and reading position stay in Markdown Viewer. URLs starting with `//` use HTTPS.
Browser preferences may open a new window instead of a tab.

## Document anchors

Links such as `[Installation](#installation)` jump to a heading in the current
document and move keyboard focus to it, without changing the app URL or browser
history. `#` jumps to the beginning of the document.

Heading anchors use lowercase visible text, remove punctuation, and replace
spaces with hyphens. Unicode letters and accents are preserved: `## Instalación
rápida` becomes `#instalación-rápida`. Repeated headings receive suffixes such as
`#installation-1`. Empty heading names use `#section`.

Explicit HTML destinations such as `<a id="details"></a>` and
`<a name="details"></a>` are also supported. Generated heading IDs avoid these
names. Links to missing destinations leave the reading position unchanged.

## Mermaid diagrams

Fenced `mermaid` blocks render as diagrams in the web and desktop apps, including
offline. Diagrams follow the system light/dark theme. While loading, or if a
diagram cannot be rendered, its source remains visible and can be copied.

````md
```mermaid
flowchart LR
  A[Open Markdown] --> B[Read diagram]
```
````

Diagram click actions and HTML labels are disabled.

Click a diagram or its expand icon (**Expand diagram**) to open the expanded viewer.
Use **Zoom in**, **Zoom out**, **Fit to view**, and **Actual size** to inspect it.
Drag with a mouse or one finger to move; use the wheel or trackpad to zoom around
the pointer. With the canvas focused, arrow keys move the diagram (Shift moves
faster), `+`/`-` zoom, `0` fits, and `1` restores actual size. Close with Escape,
the close button, or a click outside the modal. Closing preserves the document's
reading position. Pinch zoom and export are not supported.

## Development guide

See [CLAUDE.md](./CLAUDE.md) for repository rules and agent skills.
