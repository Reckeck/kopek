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

export default defineConfig({
  plugins: [vue(), tailwindcss()],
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
})
