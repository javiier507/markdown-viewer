import process from 'node:process'
import { defineConfig } from 'vitest/config'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import { VitePWA } from 'vite-plugin-pwa'

const host = process.env.TAURI_DEV_HOST

// https://vite.dev/config/
// Tauri-aware Vite config: https://v2.tauri.app/start/frontend/vite/
export default defineConfig(async () => ({
  plugins: [
    react(),
    babel({ presets: [reactCompilerPreset()] }),
    VitePWA({
      injectRegister: false,
      registerType: 'prompt',
      devOptions: { enabled: false },
      includeAssets: ['favicon.svg', 'favicon.ico', 'favicon-32.png', 'icons.svg', 'pwa/*.png'],
      manifest: {
        name: 'Markdown Viewer',
        short_name: 'Markdown Viewer',
        description: 'Read local Markdown files with syntax highlighting and Mermaid diagrams.',
        lang: 'en',
        id: './',
        start_url: './',
        scope: './',
        display: 'standalone',
        theme_color: '#ffffff',
        background_color: '#ffffff',
        icons: [
          { src: 'pwa/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'pwa/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'pwa/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{html,js,css,svg,png,woff,woff2}'],
        maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
        skipWaiting: false,
        clientsClaim: false,
        cleanupOutdatedCaches: true,
      },
    }),
  ],

  // Don't clear the terminal so Rust compiler errors stay visible alongside Vite.
  clearScreen: false,

  server: {
    port: 5173,
    strictPort: true,
    host: host || false,
    hmr: host
      ? { protocol: 'ws', host, port: 1421 }
      : undefined,
    watch: {
      // Vite shouldn't watch Tauri's Rust sources.
      ignored: ['**/src-tauri/**'],
    },
  },

  // Expose TAURI_ENV_* vars to the frontend in addition to VITE_*.
  envPrefix: ['VITE_', 'TAURI_ENV_*'],

  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.js',
    restoreMocks: true,
  },

  build: {
    // Match the WebView versions Tauri ships on each platform.
    target: process.env.TAURI_ENV_PLATFORM === 'windows' ? 'chrome105' : 'safari13',
    // Don't minify in debug builds so stack traces stay useful.
    // Vite 8 defaults to Oxc (Rolldown); the upstream Tauri example pins 'esbuild',
    // which would require esbuild as a separate dependency under Vite 8.
    minify: !process.env.TAURI_ENV_DEBUG,
    sourcemap: !!process.env.TAURI_ENV_DEBUG,
  },
}))
