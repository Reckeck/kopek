import { describe, expect, it } from 'vitest'

import { i18n } from '@/shared/config/i18n'

import { anyErrorMessage, vaultErrorMessage } from './vault-error'

describe('anyErrorMessage', () => {
  it('shows the translated text of CONTACT_IN_USE without the English backend tail', () => {
    const text = anyErrorMessage('CONTACT_IN_USE: the contact is used by operations', (key) => i18n.global.t(key))
    expect(text).toBe(i18n.global.t('errors.CONTACT_IN_USE'))
    expect(text).not.toContain('the contact is used')
  })

  it('Q99: names the deposit and the last top-up day, never the raw key', () => {
    const translate = (key: string, params?: Record<string, unknown>) =>
      params ? i18n.global.t(key, params) : i18n.global.t(key)
    const text = anyErrorMessage(
      { code: 'DEPOSIT_TOPUP_CLOSED', message: 'the deposit takes top-ups only until 2026-12-29: Подушка' },
      translate,
    )
    expect(text).toContain('Подушка')
    expect(text).toContain('2026')
    expect(text).not.toContain('errors.')
    expect(text).not.toContain('2026-12-29')
  })
})

describe('vaultErrorMessage', () => {
  it('tells a vault too heavy for this device apart from a wrong password', () => {
    const translate = (key: string) => i18n.global.t(key)
    const text = vaultErrorMessage('VAULT_TOO_HEAVY: its key needs 1024 MiB, this device can give 300 MiB', translate)
    expect(text).toBe(i18n.global.t('auth.vaultTooHeavy'))
    expect(text).not.toBe(i18n.global.t('auth.wrongPassword'))
  })
})

describe('external copy downgrade', () => {
  const translate = (key: string) => i18n.global.t(key)

  it('words a refused weaker external copy on the open path', () => {
    const text = vaultErrorMessage("SECURITY_DOWNGRADE_REFUSED: this would lower the vault's protection", translate)
    expect(text).toBe(i18n.global.t('vaultLink.downgradeRefused'))
    expect(text).not.toContain('vaultLink.')
    expect(text).not.toContain('lower the vault')
  })
})

describe('LegacyVault refusal', () => {
  const translate = (key: string) => i18n.global.t(key)
  const message =
    'This vault file is in format 3 (binary), which this version no longer reads. Open it once with v0.9.0.'

  it('shows the full backend message, which names the build to use', () => {
    expect(vaultErrorMessage(`UNSUPPORTED: ${message}`, translate)).toBe(message)
    expect(anyErrorMessage(`UNSUPPORTED: ${message}`, translate)).toBe(message)
  })

  it('keeps the fixed text for the generic unsupported error', () => {
    expect(vaultErrorMessage('UNSUPPORTED: unsupported vault file/version', translate)).toBe(
      i18n.global.t('auth.unsupported'),
    )
  })
})

describe('vaultErrorMessage for IO', () => {
  it('never shows the raw os error', () => {
    const text = vaultErrorMessage({ code: 'IO', message: 'io error: Function not implemented (os error 38)' }, (key) =>
      i18n.global.t(key),
    )
    expect(text).not.toContain('os error')
    expect(text).toBe(i18n.global.t('auth.ioError'))
  })
})
