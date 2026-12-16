import { beforeEach, describe, expect, it, vi } from 'vitest'

import * as ipc from '@/shared/api/ipc'

import { mapPermission, useCameraPort } from './camera-port'
import { SCAN_CANCELLED, SCAN_UNAVAILABLE } from './scan-errors'

const scanner = vi.hoisted(() => ({
  checkPermissions: vi.fn(),
  requestPermissions: vi.fn(),
  scan: vi.fn(),
  cancel: vi.fn(),
  openAppSettings: vi.fn(),
  Format: { QRCode: 'QR_CODE' },
}))
vi.mock('@tauri-apps/plugin-barcode-scanner', () => scanner)

function androidPort() {
  vi.spyOn(ipc, 'isTauri', 'get').mockReturnValue(true)
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Linux; Android 14) wv')
  return useCameraPort()
}

describe('mapPermission', () => {
  it('maps the plugin states to the scan machine', () => {
    expect(mapPermission('prompt', 'granted')).toBe('granted')
    expect(mapPermission('prompt', 'denied')).toBe('denied')
    expect(mapPermission('prompt-with-rationale', 'denied')).toBe('denied')
    expect(mapPermission('denied', 'denied')).toBe('permanent')
  })
})

describe('useCameraPort', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    for (const fn of [scanner.checkPermissions, scanner.requestPermissions, scanner.scan, scanner.cancel])
      fn.mockReset()
    scanner.cancel.mockResolvedValue(undefined)
  })

  it('a desktop Tauri build has no camera', async () => {
    vi.spyOn(ipc, 'isTauri', 'get').mockReturnValue(true)
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (X11; Linux x86_64)')
    const port = useCameraPort()
    expect(port.available).toBe(false)
    expect(await port.requestPermission()).toBe('denied')
    expect(scanner.requestPermissions).not.toHaveBeenCalled()
  })

  it('an already granted permission is not asked again', async () => {
    scanner.checkPermissions.mockResolvedValue('granted')
    expect(await androidPort().requestPermission()).toBe('granted')
    expect(scanner.requestPermissions).not.toHaveBeenCalled()
  })

  it('asks when the permission was never decided and maps a refusal to denied', async () => {
    scanner.checkPermissions.mockResolvedValue('prompt')
    scanner.requestPermissions.mockResolvedValue('denied')
    expect(await androidPort().requestPermission()).toBe('denied')
  })

  it('a refusal that was already on record is permanent', async () => {
    scanner.checkPermissions.mockResolvedValue('denied')
    scanner.requestPermissions.mockResolvedValue('denied')
    expect(await androidPort().requestPermission()).toBe('permanent')
  })

  it('opens the system settings page of the app through the plugin', async () => {
    scanner.openAppSettings.mockResolvedValue(undefined)
    await androidPort().openSettings()
    expect(scanner.openAppSettings).toHaveBeenCalledTimes(1)
  })

  it('scans for QR codes only and returns the text', async () => {
    scanner.scan.mockResolvedValue({ content: 'kopek-pair:1:s:x', format: 'QR_CODE', bounds: null })
    expect(await androidPort().scan(new AbortController().signal)).toBe('kopek-pair:1:s:x')
    expect(scanner.scan).toHaveBeenCalledWith({ windowed: true, formats: ['QR_CODE'] })
  })

  it('aborting cancels the native scan and rejects as an abort', async () => {
    let reject: (reason: unknown) => void = () => undefined
    scanner.scan.mockReturnValue(new Promise((_, fail) => (reject = fail)))
    const abort = new AbortController()
    const pending = androidPort().scan(abort.signal)
    await vi.waitFor(() => expect(scanner.scan).toHaveBeenCalled())
    abort.abort()
    expect(scanner.cancel).toHaveBeenCalled()
    reject('cancelled')
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
  })

  it('Back inside the camera is a cancel, not an error', async () => {
    scanner.scan.mockRejectedValue('cancelled')
    await expect(androidPort().scan(new AbortController().signal)).rejects.toMatchObject({ code: SCAN_CANCELLED })
  })

  it('a plugin failure (no Google Play services) is «scanner unavailable»', async () => {
    scanner.scan.mockRejectedValue(new Error('Google Play services are not available'))
    await expect(androidPort().scan(new AbortController().signal)).rejects.toMatchObject({ code: SCAN_UNAVAILABLE })
  })
})

describe('the browser mock camera', () => {
  const script = globalThis as { __mockCamera?: { permission?: 'denied'; scanned?: string } }

  beforeEach(() => {
    vi.restoreAllMocks()
    vi.spyOn(ipc, 'isTauri', 'get').mockReturnValue(false)
  })

  it('grants and reads a sync code unless a test scripts it', async () => {
    const port = useCameraPort()
    expect(await port.requestPermission()).toBe('granted')
    await expect(port.scan(new AbortController().signal)).resolves.toMatch(/^kopek-pair:1:s:/)
  })

  it('plays the script of an e2e test: a refusal and another text', async () => {
    script.__mockCamera = { permission: 'denied', scanned: 'kopek-pair:1:t:x' }
    try {
      const port = useCameraPort()
      expect(await port.requestPermission()).toBe('denied')
      await expect(port.scan(new AbortController().signal)).resolves.toBe('kopek-pair:1:t:x')
    } finally {
      delete script.__mockCamera
    }
  })
})
