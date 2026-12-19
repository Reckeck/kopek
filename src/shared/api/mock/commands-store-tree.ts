/** Commands: the wallet tree - create, move, change, archive, delete. */

import { mockTransactionFrom } from './ledger'
import { mockImportSettings, mockTerminal } from './catalog'
import { resolve } from './core'
import type { MockCommands } from './core'
import { mockPush, mockStores, priceOf } from './demo'
import { iso, now, utilities } from './planning/state'
import { mockArchivePropertyItems, mockForgetPropertyItems } from './property-cascade'
import { mockOpeningInput } from './opening-balance'
import { mockRecordPurchase } from './property-purchase'
import { mockStoreLinks } from './store-links'
import {
  mockApplyStoreChange,
  mockAttachToBank,
  mockPlanStoreChange,
  mockRememberUndo,
  mockUndoStoreChange,
} from './store-change'
import { mockDefaultPurpose, mockSubAccountBinding } from './store-defaults'
import { mockAncestors, mockMoveTargets, mockPlacementError, mockStore, mockSubtreeIds, mockTree } from './tree'

/** Commands: the wallet tree: create, move, change, archive. */
export const storeTreeCommands: MockCommands = {
  get_store_tree: (_call) => {
    return resolve(mockTree())
  },
  store_move_targets: ({ args }) => {
    return resolve(mockMoveTargets(String(args?.id ?? '')))
  },
  move_store: ({ body }) => {
    const input = body as MoveStoreInput
    const store = mockStore(input.id)
    if (!store) throw { code: 'MISSING', message: 'store' }
    const failure = mockPlacementError(input.id, input.parent_id, store.name)
    if (failure) throw failure
    store.parent_id = input.parent_id
    return resolve(store)
  },
  create_store: ({ body }) => {
    const input = body as CreateStoreInput
    const failure = mockPlacementError(null, input.parent_id ?? null, input.name)
    if (failure) throw failure
    // Like the core (`plan_store`): a property holds things, its value is set by a purchase or a valuation.
    if (input.kind === 'property' && input.opening && Number(input.opening.amount) !== 0)
      throw { code: 'WALLET_NOT_APPLICABLE', message: 'this setting does not apply to this wallet' }
    const store = {
      id: crypto.randomUUID(),
      name: input.name,
      kind: input.kind,
      color: input.color,
      note: input.note,
      archived: false,
      parent_id: input.parent_id ?? null,
      contact_id: input.contact_id ?? null,
      liability: input.liability ?? null,
      sub_type: input.sub_type ?? null,
      binding: input.sub_type ? mockSubAccountBinding(input.sub_type, input.binding) : (input.binding ?? 'any'),
      // Like the backend: the sub-account type's purpose, else the parent's, else the kind's.
      purpose: input.purpose ?? mockDefaultPurpose(input),
      custody: input.kind === 'crypto' && !input.parent_id ? (input.custody ?? 'hot') : null,
      property: input.property ?? null,
      secured_by: input.secured_by ?? null,
      // Like the backend (Q72): the currency the account is kept in, upper-cased; a new bank with a card takes the card's.
      currency: (input.currency?.trim() || input.card?.currency || '').toUpperCase() || undefined,
      // Like the backend: only a futures account keeps a margin coin.
      ...(input.sub_type === 'futures' && input.margin ? { margin: input.margin } : {}),
      exchange: input.provider
        ? {
            provider: input.provider,
            import_interval_sec: 900,
            terminal: mockTerminal(),
            import: mockImportSettings(),
          }
        : null,
    }
    mockStores.push(store)
    if (store.kind === 'property' && !store.parent_id) mockRecordPurchase(store, input.purchase_from)
    // Like `create_bank_with_card`: a new bank gets its first card, and the
    // opening balance goes on it.
    let openingStoreId = store.id
    if (input.card && input.kind === 'bank' && !input.parent_id) {
      const code = input.card.currency.toUpperCase()
      const card = {
        ...store,
        id: crypto.randomUUID(),
        name: input.card.name.trim() || `${input.name} ${code}`,
        parent_id: store.id,
        sub_type: 'card' as SubType,
        binding: {
          asset: {
            symbol: code,
            name: code,
            coingecko_id: null,
            chain: 'fiat' as Chain,
            contract: null,
            quote: code,
          },
        },
      }
      mockStores.push(card)
      openingStoreId = card.id
    }
    // Like the backend: the opening balance is one operation in a service category; on a loan it is the debt.
    if (input.opening && Number(input.opening.amount) > 0) {
      mockPush(mockTransactionFrom(mockOpeningInput(store.kind, openingStoreId, input.opening), priceOf))
    }
    return resolve(store)
  },
  // Like `create_rented_home`: the home and its rent, both or neither — the rent is checked before anything is made.
  create_rented_home: async ({ body }) => {
    const input = body as CreateRentedHomeInput
    const terms = 'housing' in input.rent.kind ? input.rent.kind.housing : null
    if (!terms || !(Number(terms.amount) > 0) || Number(terms.deposit ?? 0) < 0)
      return Promise.reject({ code: 'INVALID_INPUT', message: 'rent must be positive' })
    if (!(terms.due_day >= 1 && terms.due_day <= 31))
      return Promise.reject({ code: 'INVALID_INPUT', message: 'the due day is 1–31' })
    const store = (await storeTreeCommands.create_store({ cmd: 'create_store', args: {}, body: input.store })) as Store
    const rent: UtilityItem = {
      id: crypto.randomUUID(),
      ...input.rent,
      property_id: store.id,
      added_on: iso(now()).slice(0, 10),
    }
    utilities.push(rent)
    return resolve({ store, rent } satisfies RentedHome)
  },
  plan_store_change: ({ body }) => mockPlanStoreChange(body as StoreChangeInput),
  apply_store_change: ({ body }) => mockApplyStoreChange(body as StoreChangeInput),
  attach_store_to_bank: ({ body }) => mockAttachToBank(body as AttachToBankInput),
  undo_store_change: ({ body }) => mockUndoStoreChange(body as UndoStoreChangeInput),
  update_store: ({ body }) => {
    const input = body as UpdateStoreInput
    const store = mockStore(input.id)
    if (!store) throw { code: 'MISSING', message: 'store' }
    const failure = mockPlacementError(input.id, store.parent_id, input.name)
    if (failure?.code === 'STORE_NAME_TAKEN') throw failure
    // Like the backend (`edited_binding`): only a sub-account takes a binding.
    if (input.binding && !store.parent_id)
      throw { code: 'WALLET_NOT_APPLICABLE', message: 'this setting does not apply to this wallet' }
    Object.assign(store, {
      name: input.name,
      color: input.color,
      note: input.note,
      liability: input.liability,
      contact_id: input.contact_id,
      secured_by: input.secured_by,
    })
    if (input.purpose) store.purpose = input.purpose
    if (input.binding) store.binding = input.binding
    if (input.custody) store.custody = input.custody
    if (input.property) store.property = input.property
    if (input.provider) {
      store.exchange = store.exchange
        ? { ...store.exchange, provider: input.provider }
        : {
            provider: input.provider,
            import_interval_sec: 900,
            terminal: mockTerminal(),
            import: mockImportSettings(),
          }
    }
    return resolve(store)
  },
  archive_store: ({ args }) => {
    // Like the backend: the whole subtree follows, and a child waits for its parent.
    const id = String(args?.id ?? '')
    const archived = Boolean(args?.archived)
    if (!archived && mockAncestors(id).some((parent) => parent.archived))
      throw { code: 'STORE_RESTORE_PARENT_FIRST', message: 'restore the parent first' }
    const affected = [id, ...mockSubtreeIds(id)]
    for (const target of affected) {
      const store = mockStore(target)
      if (store) store.archived = archived
    }
    mockArchivePropertyItems(affected, archived)
    return resolve({})
  },
  get_store_links: ({ args }) => {
    // e2e: `__mockStoreLinksFail` makes the list fail, to see the dialog's error state.
    if ((globalThis as { __mockStoreLinksFail?: boolean }).__mockStoreLinksFail)
      throw { code: 'INTERNAL', message: 'the list could not be read' }
    const id = String(args?.id)
    if (!mockStore(id)) throw { code: 'MISSING', message: 'store' }
    return resolve(mockStoreLinks(id))
  },
  delete_store: ({ args }) => {
    // Like the core: an account that anything still names is archived, not deleted.
    const id = String(args?.id)
    if (mockStoreLinks(id).some((link) => !link.goes_with))
      throw { code: 'STORE_IN_USE', message: 'store is still used by other records; archive it instead' }
    const token = mockRememberUndo()
    const idx = mockStores.findIndex((candidate) => candidate.id === id)
    if (idx >= 0) mockStores.splice(idx, 1)
    mockForgetPropertyItems(id)
    return resolve(token)
  },
}
