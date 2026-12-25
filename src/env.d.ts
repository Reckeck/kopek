/// <reference types="vite/client" />

declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent<Record<string, unknown>, Record<string, unknown>, unknown>
  export default component
}

interface Window {
  __TAURI_INTERNALS__?: unknown
}

/** Developer tools are built in: `define` in vite.config.ts, `false` in a production build. */
declare const __DEV_TOOLS__: boolean
