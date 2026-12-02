import { isTauri } from '@/shared/api/ipc'

export type CameraPermission = 'granted' | 'denied' | 'permanent'

/**
 * What the scan screen needs from the device camera. The Android plugin (plan task T11) fills it in;
 * until then only the browser mock has a camera, so on every real build the QR card says why it is off.
 */
export interface CameraPort {
  readonly available: boolean
  requestPermission(): Promise<CameraPermission>
  /** Resolves with the text of the first QR seen; rejects when `signal` aborts. */
  scan(signal: AbortSignal): Promise<string>
}

const MOCK_SCAN_MS = 1200
const MOCK_SCANNED = 'kopek-pair:1:s:00112233445566778899aabbccddeeff:abcdefghijklmnopqrstuvwxyz'

const mockCamera: CameraPort = {
  available: true,
  requestPermission: async () => 'granted',
  scan: (signal) =>
    new Promise((resolve, reject) => {
      window.setTimeout(
        () => (signal.aborted ? reject(new DOMException('aborted', 'AbortError')) : resolve(MOCK_SCANNED)),
        MOCK_SCAN_MS,
      )
    }),
}

const missingCamera: CameraPort = {
  available: false,
  requestPermission: async () => 'denied',
  scan: () => Promise.reject(new Error('no camera')),
}

export function useCameraPort(): CameraPort {
  return isTauri ? missingCamera : mockCamera
}
