/** A thin stand-in for `money/store_change.rs`: no conflict checks, the shape and the undo only. */

import { resolve } from './core'
import { mockStores, mockTransactions } from './demo'
import { mockProducts } from './products'
import { automations, readings, reminders, utilities } from './planning/state'
import { mockStore } from './tree'

/** One shifted correction of a merge, the shape of `CorrectionShift` (the real maths lives in `money/store_change.rs`). */
function mockCorrectionShift(store: Store): CorrectionShift {
  return {
    tx_id: `${store.id}-correction`,
    timestamp: '2025-03-01T00:00:00Z',
    from_store_id: store.id,
    from_store_name: store.name,
    asset: { symbol: 'USD', name: 'US Dollar', coingecko_id: null, chain: null, contract: null, quote: 'usd' },
    after_old: '80',
    after_new: '1080',
    other_balance: '1000',
  }
}

/** A transfer between the two accounts, either way: a merge deletes it. */
function isBetween(tx: Transaction, one: string, other: string): boolean {
  if (!('transfer' in tx)) return false
  const sides = [tx.transfer.from, tx.transfer.to].map((side) => ('store' in side ? side.store : ''))
  return sides.includes(one) && sides.includes(other) && one !== other
}

/** The stores, operations and products before the last applied change, as the backend keeps the document (one at a time). */
let undoSlot: {
  token: string
  stores: Store[]
  transactions: Transaction[]
  products: Product[]
  utilities: UtilityItem[]
  readings: MeterReading[]
  reminders: Reminder[]
  automations: Automation[]
} | null = null

/** Keep the document as it is now for one undo; returns the token `undo_store_change` takes. */
export function mockRememberUndo(): string {
  const token = `mock-undo-${Date.now()}`
  undoSlot = {
    token,
    stores: copy(mockStores),
    transactions: copy(mockTransactions),
    products: copy(mockProducts),
    utilities: copy(utilities),
    readings: copy(readings),
    reminders: copy(reminders),
    automations: copy(automations),
  }
  return token
}

function planOf(input: StoreChangeInput, store: Store): StoreChangePlan {
  const merge =
    typeof input.change === 'object' && 'merge_into' in input.change ? input.change.merge_into.target_id : null
  const touching = mockTransactions.filter((tx) => JSON.stringify(tx).includes(store.id)).length
  const deleted = merge ? mockTransactions.filter((tx) => isBetween(tx, store.id, merge)).length : 0
  return {
    store_id: store.id,
    kept: [
      {
        store_id: store.id,
        name: store.name,
        kind_after: store.kind,
        sub_type_before: store.sub_type,
        sub_type_after: store.sub_type,
      },
    ],
    archived: [],
    conflicts: [],
    corrections: merge ? [mockCorrectionShift(store)] : [],
    moved_transactions: merge ? touching - deleted : 0,
    deleted_transfers: deleted,
    undo_token: null,
    error: null,
  }
}

function applyChange(store: Store, change: StoreChange) {
  if (change === 'detach') Object.assign(store, { parent_id: null, sub_type: null, binding: 'any' })
  else if ('change_kind' in change) {
    store.kind = change.change_kind.kind
    for (const child of mockStores.filter((entry) => entry.parent_id === store.id)) child.kind = store.kind
  } else if ('move_to' in change) {
    const parent = mockStore(change.move_to.parent_id)
    if (parent) Object.assign(store, { parent_id: parent.id, kind: parent.kind })
  } else {
    const target = change.merge_into.target_id
    mockStores.splice(mockStores.indexOf(store), 1)
    const kept = mockTransactions.filter((tx) => !isBetween(tx, store.id, target))
    const moved = JSON.parse(JSON.stringify(kept).replaceAll(store.id, target)) as Transaction[]
    mockTransactions.splice(0, mockTransactions.length, ...moved)
  }
}

const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T

export function mockPlanStoreChange(input: StoreChangeInput): Promise<StoreChangePlan> {
  const store = mockStore(input.store_id)
  if (!store) throw { code: 'MISSING', message: 'store' }
  return resolve(planOf(input, store))
}

export function mockApplyStoreChange(input: StoreChangeInput): Promise<StoreChangePlan> {
  const store = mockStore(input.store_id)
  if (!store) throw { code: 'MISSING', message: 'store' }
  const plan = planOf(input, store)
  const token = mockRememberUndo()
  applyChange(store, input.change)
  return resolve({ ...plan, undo_token: token })
}

/** Like `attach_store_to_bank`: a childless top-level bank account goes under a bank as a savings account, deposit or ПДС. */
export function mockAttachToBank(input: AttachToBankInput): Promise<AttachedToBank> {
  const refuse = (code: string, message: string) => Promise.reject({ code, message })
  const store = mockStores.find((entry) => entry.id === input.store_id)
  const bank = mockStores.find((entry) => entry.id === input.bank_id)
  if (!store || !bank) return refuse('MISSING', 'store')
  if (store.id === bank.id) return refuse('STORE_CYCLE', 'the same account')
  if (store.kind !== 'bank' || store.parent_id) return refuse('WALLET_NOT_APPLICABLE', 'not a top-level bank account')
  if (mockStores.some((entry) => entry.parent_id === store.id))
    return refuse('INVALID_INPUT', 'move or merge its sub-accounts first')
  const depositLike = ['savings', 'deposit', 'pds'].includes(input.sub_type)
  if (bank.kind !== 'bank' || bank.parent_id || !depositLike)
    return refuse('SUB_TYPE_NOT_ALLOWED', 'the target is not a bank')
  const held = mockTransactions.flatMap((tx) => {
    const leg = tx as { store_id?: string; asset?: AssetRef }
    return leg.store_id === store.id && leg.asset ? [leg.asset.symbol] : []
  })
  const code = (held[0] ?? store.currency ?? '').toUpperCase()
  if (!code) return refuse('BINDING_REQUIRED', 'no currency')
  const token = mockRememberUndo()
  store.parent_id = bank.id
  store.sub_type = input.sub_type
  store.binding = {
    asset: { symbol: code, name: code, coingecko_id: null, chain: 'fiat', contract: null, quote: code },
  }
  store.contact_id = null
  if (input.terms) store.deposit = input.terms
  return resolve({ store, undo_token: token })
}

export function mockUndoStoreChange(input: UndoStoreChangeInput): Promise<null> {
  if (!undoSlot || undoSlot.token !== input.token) throw { code: 'MISSING', message: 'the change to undo' }
  mockStores.splice(0, mockStores.length, ...undoSlot.stores)
  mockTransactions.splice(0, mockTransactions.length, ...undoSlot.transactions)
  mockProducts.splice(0, mockProducts.length, ...undoSlot.products)
  utilities.splice(0, utilities.length, ...undoSlot.utilities)
  readings.splice(0, readings.length, ...undoSlot.readings)
  reminders.splice(0, reminders.length, ...undoSlot.reminders)
  automations.splice(0, automations.length, ...undoSlot.automations)
  undoSlot = null
  return resolve(null)
}
