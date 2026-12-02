import { call } from '@/shared/api/ipc'

/**
 * `FLAG_SECURE` on the Android window: no screenshot, no screen recording, a blank thumbnail in the recents.
 * For a screen that shows a secret (a pairing QR and its code). The backend does nothing off Android.
 */
export function setSecureScreen(on: boolean): Promise<void> {
  return call<void>('secure_screen', { on }).catch(() => undefined)
}
