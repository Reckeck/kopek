import { fileURLToPath, URL } from 'node:url'

import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

// Tauri expects a fixed dev port.
const host = process.env.TAURI_DEV_HOST
/**
 * The browser gates (e2e, check-layout, check-links) start Vite with `KOPEK_BROWSER_GATE=1`: no file watching and no
 * hot updates, as in CI. A file edited while a local run goes on must not reload modules under the open page: the
 * mock's state would start over in the middle of a test.
 */
const gate = process.env.KOPEK_BROWSER_GATE === '1'

export default defineConfig(({ mode }) => ({
  plugins: [vue(), tailwindcss()],
  define: {
    // The one gate of the developer tools on the frontend (the vault browser: its route and its Settings link). A
    // literal in every module, so in a production build what sits behind it is dead code and its chunks are never
    // emitted (`tests/checks/dev-only.check.ts` guards the imports; CI searches `dist`). Widening the gate (a
    // `dev-gate` module, a build flag) is a change of this line; the backend twin is `crates/app/src/commands/dev_vault.rs`.
    __DEV_TOOLS__: JSON.stringify(mode !== 'production'),
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  // Prevent Vite from obscuring Rust errors.
  clearScreen: false,
  server: {
    // Tauri requires a fixed port.
    port: 1420,
    strictPort: true,
    host: host || false,
    // The first request of a module transforms it. A test run asks for hundreds at once (a route's chunk, a
    // `import('/src/…')` in the page) on a 2 vCPU runner, behind Chromium and vitest: a slow answer there was a «Failed
    // to fetch dynamically imported module» or a test that ran out of time. The gate transforms the app up front, in
    // the background while the browser starts.
    warmup: gate ? { clientFiles: ['./src/main.ts', './src/**/*.{ts,vue}', '!./src/**/*.test.ts'] } : undefined,
    hmr: gate
      ? false
      : host
        ? {
            protocol: 'ws',
            host,
            port: 1421,
          }
        : undefined,
    watch: gate
      ? null
      : {
          // Build output is not source: .rust-target is wasteful and noisy, and the
          // Flatpak build trees (`mise run build:all -- flatpak`) hold a sandbox
          // root whose symlink loops crash the watcher with ELOOP.
          ignored: [
            '**/.rust-target/**',
            '**/target/**',
            '**/crates/**',
            '**/.cache/**',
            '**/.flatpak-build/**',
            '**/.flatpak-builder/**',
            '**/.flatpak-repo/**',
            '**/release/**',
          ],
        },
  },
  envPrefix: ['VITE_', 'TAURI_ENV_'],
  build: {
    // Rust backend expects app files in $FRONTEND_DIST
    outDir: 'dist',
    target: 'es2022',
    minify: process.env.TAURI_ENV_DEBUG ? false : 'esbuild',
    sourcemap: !!process.env.TAURI_ENV_DEBUG,
  },
}))
