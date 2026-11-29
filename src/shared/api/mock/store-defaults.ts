/** What a new store gets when the input leaves it out, like `money::stores` (`check_sub_account`, the default purpose). */

import { mockStore } from './tree'

const MARKETS = ['spot', 'futures', 'earn', 'funding', 'unified']
const MISMATCH = { code: 'BINDING_MISMATCH', message: 'the operation does not match the sub-account binding' }

/**
 * `check_sub_account`: a market sub-account is bound to its market; any other sub-account needs the binding it is
 * given (an asset or a pair) — the core refuses `BINDING_REQUIRED` without one, and so does this.
 */
export function mockSubAccountBinding(subType: SubType, given?: Binding | null): Binding {
  const unset = !given || given === 'any'
  if (MARKETS.includes(subType)) {
    if (unset) return { market: subType as MarketKind }
    if ('market' in given && given.market === subType) return given
    throw MISMATCH
  }
  if (unset) throw { code: 'BINDING_REQUIRED', message: 'a sub-account needs a type and a binding' }
  if ('market' in given || 'pair' in given !== (subType === 'pair')) throw MISMATCH
  return given
}

export function mockDefaultPurpose(input: CreateStoreInput): Purpose {
  if (input.sub_type === 'deposit' || input.sub_type === 'savings') return 'savings'
  if (input.sub_type && ['card', 'credit_card', 'account', 'pocket'].includes(input.sub_type)) return 'everyday'
  const parent = input.parent_id ? mockStore(input.parent_id) : undefined
  if (parent) return parent.purpose
  return input.kind === 'cash' || input.kind === 'bank' ? 'everyday' : 'investment'
}
