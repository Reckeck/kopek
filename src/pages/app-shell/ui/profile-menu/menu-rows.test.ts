import { describe, expect, it } from 'vitest'

import { type MenuRowContext, menuRowIds, newestAt, nextLevel, vaultTitle } from './menu-rows'

const full: MenuRowContext = { phone: true, sandbox: false, encrypted: true, inHistory: true, canRaise: true }

describe('menuRowIds', () => {
  it('lists the places first and the vault actions last on a phone', () => {
    expect(menuRowIds(full)).toEqual([
      'settings',
      'automations',
      'planned',
      'notifications',
      'sync',
      'backup',
      'tools',
      'help',
      'raise',
      'switch',
      'forget',
      'lock',
    ])
  })

  it('leaves Settings and Lock to the desktop sidebar', () => {
    const ids = menuRowIds({ ...full, phone: false })
    expect(ids).not.toContain('settings')
    expect(ids).not.toContain('lock')
    expect(ids[0]).toBe('automations')
  })

  it('offers switch and lock only with a password, forget only with a history row, raise below the top', () => {
    const ids = menuRowIds({ ...full, encrypted: false, inHistory: false, canRaise: false })
    expect(ids).toEqual(['settings', 'automations', 'planned', 'notifications', 'sync', 'backup', 'tools', 'help'])
  })

  it('shows no vault actions in the sandbox', () => {
    expect(menuRowIds({ ...full, sandbox: true })).toEqual([
      'settings',
      'automations',
      'planned',
      'notifications',
      'sync',
      'tools',
      'help',
      'lock',
    ])
  })

  it('has one sync row and no transfer row', () => {
    const ids: string[] = menuRowIds(full)
    expect(ids.filter((id) => id === 'sync')).toHaveLength(1)
    expect(ids).not.toContain('transfer')
  })
})

describe('menu facts', () => {
  it('picks the newest moment and skips the unset ones', () => {
    expect(newestAt(['2026-11-20T10:00:00Z', null, '2026-11-26T09:00:00Z', undefined])).toBe('2026-11-26T09:00:00Z')
    expect(newestAt([null, undefined])).toBeNull()
  })

  it('names a vault by its file without folders and extension', () => {
    expect(vaultTitle('/home/me/vault.wallet')).toBe('vault')
    expect(vaultTitle('C:\\data\\Семья.wallet')).toBe('Семья')
    expect(vaultTitle('archive.2025.wallet')).toBe('archive.2025')
    expect(vaultTitle('.wallet')).toBe('.wallet')
    expect(vaultTitle('plain')).toBe('plain')
  })

  it('steps the protection level up to the top', () => {
    expect(nextLevel('ledger')).toBe('pin')
    expect(nextLevel('pin')).toBe('crypto')
    expect(nextLevel('crypto')).toBeNull()
  })
})
