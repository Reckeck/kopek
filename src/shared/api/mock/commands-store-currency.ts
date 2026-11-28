/** Q72: the currency an account is kept in (`Store.currency`), from its settings — the core's `set_store_currency`. */

import { resolve } from './core'
import type { MockCommands } from './core'
import { mockStore } from './tree'

export const storeCurrencyCommands: MockCommands = {
  set_store_currency: ({ args }) => {
    const store = mockStore(String(args?.id ?? ''))
    if (!store) throw { code: 'MISSING', message: 'store' }
    const code = String(args?.currency ?? '').trim()
    if (code && !/^[A-Za-z0-9]{2,10}$/.test(code))
      throw { code: 'INVALID_INPUT', message: `«${code}» is not a currency code` }
    store.currency = code ? code.toUpperCase() : undefined
    return resolve({ ...store })
  },
}
