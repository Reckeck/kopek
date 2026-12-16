import { isTauri, onBackButton } from '@/shared/api/ipc'

import { SCAN_CANCELLED, SCAN_UNAVAILABLE } from './scan-errors'

export type CameraPermission = 'granted' | 'denied' | 'permanent'

/**
 * What the scan screen needs from the device camera. Android has the official barcode-scanner plugin, the
 * browser has a mock, a desktop has none: there the QR card says why it is off.
 */
export interface CameraPort {
  readonly available: boolean
  requestPermission(): Promise<CameraPermission>
  /** Resolves with the text of the first QR seen; rejects when `signal` aborts. */
  scan(signal: AbortSignal): Promise<string>
  /** The system page of this app, where a camera refused for good is allowed again. */
  openSettings(): Promise<void>
}

const MOCK_SCAN_MS = 1200
const MOCK_SCANNED = 'kopek-pair:1:s:00112233445566778899aabbccddeeff:abcdefghijklmnopqrstuvwxyz'

/**
 * What the e2e tests set on `globalThis.__mockCamera` to play the user's camera: `permission` (default granted) and
 * `scanned`, the text the lens reads (default a sync code; a transfer sender needs a `kopek-pair:1:t:` one).
 */
interface MockCameraScript {
  permission?: CameraPermission
  scanned?: string
}
const script = (): MockCameraScript => (globalThis as { __mockCamera?: MockCameraScript }).__mockCamera ?? {}

const mockCamera: CameraPort = {
  available: true,
  requestPermission: async () => script().permission ?? 'granted',
  openSettings: async () => undefined,
  scan: (signal) =>
    new Promise((resolve, reject) => {
      window.setTimeout(
        () =>
          signal.aborted
            ? reject(new DOMException('aborted', 'AbortError'))
            : resolve(script().scanned ?? MOCK_SCANNED),
        MOCK_SCAN_MS,
      )
    }),
}

const missingCamera: CameraPort = {
  available: false,
  requestPermission: async () => 'denied',
  scan: () => Promise.reject(new Error('no camera')),
  openSettings: async () => undefined,
}

/** The scanner answers with `denied` for a refusal and for «don't ask again» alike; `prompt*` means never asked. */
export function mapPermission(before: string, after: string): CameraPermission {
  if (after === 'granted') return 'granted'
  return before === 'denied' ? 'permanent' : 'denied'
}

function isCancelled(raw: unknown): boolean {
  return String(raw instanceof Error ? raw.message : raw).includes('cancelled')
}

/**
 * The Android camera through `tauri-plugin-barcode-scanner`: its picture is a native view behind the
 * page (`windowed`), so the scan screen's hint and Cancel stay visible over it; Back leaves it too.
 * The plugin is loaded on demand so the other platforms never import it. The permission is asked only here,
 * when the user taps «QR», never at start.
 */
const androidCamera: CameraPort = {
  available: true,
  async requestPermission() {
    const scanner = await import('@tauri-apps/plugin-barcode-scanner')
    const before = await scanner.checkPermissions()
    if (before === 'granted') return 'granted'
    return mapPermission(before, await scanner.requestPermissions())
  },
  async openSettings() {
    const scanner = await import('@tauri-apps/plugin-barcode-scanner')
    await scanner.openAppSettings()
  },
  async scan(signal) {
    const scanner = await import('@tauri-apps/plugin-barcode-scanner')
    const stop = () => void scanner.cancel().catch(() => undefined)
    signal.addEventListener('abort', stop, { once: true })
    const unlistenBack = await onBackButton(stop)
    try {
      const scanned = await scanner.scan({ windowed: true, formats: [scanner.Format.QRCode] })
      return scanned.content
    } catch (raw) {
      if (signal.aborted) throw new DOMException('aborted', 'AbortError')
      throw { code: isCancelled(raw) ? SCAN_CANCELLED : SCAN_UNAVAILABLE, message: String(raw) }
    } finally {
      signal.removeEventListener('abort', stop)
      unlistenBack()
    }
  },
}

const isAndroidWebview = () => isTauri && /Android/i.test(navigator.userAgent)

export function useCameraPort(): CameraPort {
  if (isAndroidWebview()) return androidCamera
  return isTauri ? missingCamera : mockCamera
}
