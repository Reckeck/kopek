import { describe, expect, it } from 'vitest'

import {
  MENU_GROUPS,
  MENU_ROW_IDS,
  type MenuRowContext,
  menuGroups,
  menuRowIds,
  newestAt,
  nextLevel,
  vaultTitle,
} from './menu-rows'

const full: MenuRowContext = {
  phone: true,
  sandbox: false,
  encrypted: true,
  inHistory: true,
  canRaise: true,
  advanced: true,
}

describe('menuRowIds', () => {
  it('lists the sections, then the vault, then the app on a phone', () => {
    expect(menuRowIds(full)).toEqual([
      'automations',
      'planned',
      'notifications',
      'tools',
      'sync',
      'backup',
      'raise',
      'switch',
      'forget',
      'lock',
      'settings',
      'help',
    ])
  })

  it('leaves the rows of the advanced screens out until the level is advanced, leaving no gap', () => {
    const ids = menuRowIds({ ...full, advanced: false })
    expect(ids).not.toContain('automations')
    expect(ids).not.toContain('planned')
    expect(ids.slice(0, 2)).toEqual(['notifications', 'tools'])
    expect(menuGroups({ ...full, advanced: false })[0].rows).toEqual(['notifications', 'tools'])
  })

  it('leaves Settings and Lock to the desktop sidebar', () => {
    const ids = menuRowIds({ ...full, phone: false })
    expect(ids).not.toContain('settings')
    expect(ids).not.toContain('lock')
    expect(ids[0]).toBe('automations')
    expect(ids.at(-1)).toBe('help')
  })

  it('offers switch and lock only with a password, forget only with a history row, raise below the top', () => {
    const ids = menuRowIds({ ...full, encrypted: false, inHistory: false, canRaise: false })
    expect(ids).toEqual(['automations', 'planned', 'notifications', 'tools', 'sync', 'backup', 'settings', 'help'])
  })

  it('shows no vault actions in the sandbox', () => {
    expect(menuRowIds({ ...full, sandbox: true })).toEqual([
      'automations',
      'planned',
      'notifications',
      'tools',
      'sync',
      'lock',
      'settings',
      'help',
    ])
  })

  it('has one sync row and no transfer row', () => {
    const ids: string[] = menuRowIds(full)
    expect(ids.filter((id) => id === 'sync')).toHaveLength(1)
    expect(ids).not.toContain('transfer')
  })
})

describe('menuGroups', () => {
  it('covers every row once, in the order of the groups', () => {
    expect(new Set(MENU_ROW_IDS).size).toBe(MENU_ROW_IDS.length)
    expect(menuGroups(full).flatMap((group) => group.rows)).toEqual(MENU_GROUPS.flatMap((group) => group.rows))
    expect(menuGroups(full).map((group) => group.id)).toEqual(['sections', 'vault', 'app'])
  })

  it('keeps the rows of every context in group order and drops a group left empty', () => {
    const bare = { ...full, phone: false, sandbox: true, encrypted: false, inHistory: false, canRaise: false }
    expect(menuGroups(bare)).toEqual([
      { id: 'sections', rows: ['automations', 'planned', 'notifications', 'tools'] },
      { id: 'vault', rows: ['sync'] },
      { id: 'app', rows: ['help'] },
    ])
    expect(menuRowIds(bare)).toEqual(menuGroups(bare).flatMap((group) => group.rows))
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
