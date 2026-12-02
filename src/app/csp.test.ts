import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const appDir = resolve(process.cwd(), 'crates/app')

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(resolve(appDir, path), 'utf8')) as T
}

type Csp = Record<string, string>
const config = readJson<{ app: { security: { csp: Csp; devCsp: Csp } } }>('tauri.conf.json')
const { csp, devCsp } = config.app.security

describe('content security policy', () => {
  it('pins default-src and connect-src to the app and the IPC bridge', () => {
    expect(csp['default-src']).toBe("'self'")
    expect(csp['connect-src']).toBe('ipc: http://ipc.localhost')
  })

  it.each([
    ['csp', csp],
    ['devCsp', devCsp],
  ])('%s allows no https: source in any directive', (_name, policy) => {
    for (const [directive, value] of Object.entries(policy)) {
      expect(value, directive).not.toMatch(/https:/)
    }
  })
})

describe('window capabilities', () => {
  const expected: Record<string, string[]> = {
    'default.json': [
      'core:default',
      'core:app:allow-register-listener',
      'core:app:allow-remove-listener',
      'dialog:default',
      'notification:default',
    ],
    'desktop.json': ['updater:default'],
    'mobile.json': [
      'barcode-scanner:allow-scan',
      'barcode-scanner:allow-cancel',
      'barcode-scanner:allow-check-permissions',
      'barcode-scanner:allow-request-permissions',
      'barcode-scanner:allow-open-app-settings',
    ],
  }

  it('has exactly the known capability files', () => {
    const files = readdirSync(resolve(appDir, 'capabilities')).sort()
    expect(files).toEqual(Object.keys(expected).sort())
  })

  it.each(Object.entries(expected))('%s lists the expected permissions', (file, permissions) => {
    const capability = readJson<{ permissions: unknown[] }>(`capabilities/${file}`)
    expect(capability.permissions).toEqual(permissions)
  })

  it('grants no http or fs plugin scope', () => {
    for (const file of Object.keys(expected)) {
      const text = readFileSync(resolve(appDir, 'capabilities', file), 'utf8')
      expect(text).not.toMatch(/"(http|fs):/)
    }
  })
})
