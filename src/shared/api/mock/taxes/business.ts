/** Business accounts in the mock (redesign v3.5, ADR 07, v35-q1): `crates/usecases/src/usecases/taxes/business.rs`. */

import { resolve } from '../core'
import type { MockCommands } from '../core'
import { mockStore } from '../tree'

export const businessCommands: MockCommands = {
  set_store_business: ({ args }) => {
    const store = mockStore(String(args?.id ?? ''))
    if (!store) throw { code: 'NOT_FOUND', message: 'store' }
    const business = Boolean(args?.business)
    if (business && store.kind === 'liability')
      throw { code: 'INVALID_INPUT', message: 'a loan cannot be a business account' }
    store.business = business
    return resolve({ ...store })
  },
}
