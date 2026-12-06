import { describe, expect, it } from 'vitest'

import {
  CRYPTO_MODULE_ROUTES,
  cryptoModuleOn,
  isCryptoModuleLocation,
  isCryptoModuleRoute,
  withoutHiddenModule,
} from './crypto-module'

describe('crypto module', () => {
  it('is on only at level 3 and not switched off', () => {
    expect(cryptoModuleOn('crypto', false)).toBe(true)
    expect(cryptoModuleOn('crypto', true)).toBe(false)
    expect(cryptoModuleOn('pin', false)).toBe(false)
    expect(cryptoModuleOn('ledger', false)).toBe(false)
    expect(cryptoModuleOn(null, false)).toBe(false)
  })

  it('knows its routes, not its explain screen', () => {
    for (const name of CRYPTO_MODULE_ROUTES) expect(isCryptoModuleRoute(name)).toBe(true)
    expect(isCryptoModuleRoute('crypto-module')).toBe(false)
    expect(isCryptoModuleRoute('money-wealth')).toBe(false)
    expect(isCryptoModuleRoute(undefined)).toBe(false)
  })

  it('gates the Operations crypto view by the view, not the route name (Q49)', () => {
    expect(isCryptoModuleLocation('money-operations', { view: 'crypto' })).toBe(true)
    expect(isCryptoModuleLocation('money-operations', { view: 'calendar' })).toBe(false)
    expect(isCryptoModuleLocation('money-operations')).toBe(false)
    expect(isCryptoModuleLocation('capital-crypto')).toBe(true)
  })

  it('drops the news that point at the hidden module, an entry left empty with them', () => {
    const entries = [
      { id: 'mixed', points: [{ route: 'money-wealth' }, { route: 'capital-crypto' }] },
      { id: 'crypto', points: [{ route: 'crypto-positions' }] },
      { id: 'view', points: [{ route: 'crypto-operations' }] },
      { id: 'plain', points: [] },
    ]
    expect(withoutHiddenModule(entries, true)).toEqual(entries)
    expect(withoutHiddenModule(entries, false)).toEqual([
      { id: 'mixed', points: [{ route: 'money-wealth' }] },
      { id: 'plain', points: [] },
    ])
  })
})
