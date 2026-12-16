/**
 * Commands: bank notifications (`commands::bank_push` in Rust). With `?platform=android` the mock is a phone: opening
 * the system settings gives the access, and the next collection brings four made-up notifications. Here the bank has
 * rules, unlike the real one so far, to show a read item beside an unread text.
 */

import { txId, txLegs, txMeta } from '@/shared/lib/transactions'

import { resolve } from './core'
import type { MockCommands } from './core'
import { transactionsCommands } from './commands-ledger'
import { bankRulesCommands, type MockBankStore } from './commands-bank-rules'
import { mockTransactions } from './demo'

const BANK = { id: 'tbank', name: 'Т-Банк' }
const MINUTE = 60_000

/** Whether the mock device reads notifications; a test turns it on without reloading the page. */
export const mockBankPhone = {
  value: new URLSearchParams(globalThis.location?.search ?? '').get('platform') === 'android',
}

let granted = false
let delivered = false
const store: MockBankStore = {
  sources: [],
  settings: { banks: [], review_notice: true },
  items: [],
  cards: [],
  greet: (source) => {
    const at = new Date(Date.now() - 5 * MINUTE).toISOString()
    const texts = [
      'Оплата 1 250,50 ₽, Чайная лавка. Карта *3333',
      'Оплата 90 ₽, Киоск. Карта *3333',
      'Скидка 500 ₽ на доставку',
    ]
    texts.forEach((text, index) => {
      store.items.push({
        id: `${source.id}-${index + 1}`,
        bank: source.id,
        posted_at: at,
        state: 'pending',
        operation: null,
        text: { title: source.name, text, big_text: '' },
        tx_id: null,
      })
    })
  },
}

const missing = (what: string) => Promise.reject({ code: 'MISSING', message: what })

type Seed = Pick<BankOperation, 'kind' | 'amount' | 'currency' | 'merchant' | 'mask'>

const READ: Seed[] = [
  { kind: 'expense', amount: '640', currency: 'RUB', merchant: 'Кофейня на углу', mask: '1111' },
  { kind: 'expense', amount: '12.50', currency: 'USD', merchant: 'Example Store', mask: '1111' },
  { kind: 'transfer_in', amount: '3000', currency: 'RUB', merchant: 'Анна П.', mask: '1111' },
]
const UNREAD: BankText = { title: BANK.name, text: 'Покупка на 250 ₽, Книжный дом. Остаток 1 000 ₽', big_text: '' }

function deliver(): number {
  if (!granted || delivered || store.settings.banks.includes(BANK.id) === false) return 0
  delivered = true
  const at = (index: number) => new Date(Date.now() - (index + 1) * 17 * MINUTE).toISOString()
  const base = { bank: BANK.id, state: 'pending', tx_id: null } as const
  store.items = [
    ...store.items,
    ...READ.map(
      (seed, index): BankInboxItem => ({
        ...base,
        id: `bank-${index + 1}`,
        posted_at: at(index),
        operation: { ...seed, rule: 'demo', rules_version: 1, balance: null },
        text: { title: BANK.name, text: seed.merchant ?? '', big_text: '' },
      }),
    ),
    { ...base, id: 'bank-4', posted_at: at(READ.length), operation: null, text: UNREAD },
  ]
  return READ.length + 1
}

const maskOf = (item: BankInboxItem) => item.operation?.mask ?? ''
const accountOf = (item: BankInboxItem) =>
  store.cards.find((card) => card.bank === item.bank && card.mask === maskOf(item))?.store_id ?? null

/** Like `recorded` in Rust: the only operation of the same account, sum and direction, at most a day apart. */
function recordedOf(item: BankInboxItem): Transaction | null {
  const { operation } = item
  const storeId = accountOf(item)
  if (!operation || !storeId || item.state !== 'pending') return null
  const sign = ['income', 'refund', 'transfer_in'].includes(operation.kind) ? 1 : -1
  const day = (iso: string) => Math.floor(Date.parse(iso) / (24 * 60 * MINUTE))
  const fitting = mockTransactions.filter(
    (tx) =>
      Math.abs(day(txMeta(tx).timestamp) - day(item.posted_at)) <= 1 &&
      !store.items.some((other) => other.tx_id === txId(tx)) &&
      txLegs(tx).some(
        (leg) =>
          leg.store_id === storeId &&
          leg.asset.symbol === operation.currency &&
          Number(leg.amount) === sign * Number(operation.amount),
      ),
  )
  return fitting.length === 1 ? (fitting[0] ?? null) : null
}

/** Like `settle` in Rust: the item is closed and the card's account learnt. */
function settle(id: unknown, tx: Transaction): boolean {
  const item = store.items.find((entry) => entry.id === id && entry.state === 'pending')
  if (!item) return false
  const incoming = item.operation ? ['income', 'refund', 'transfer_in'].includes(item.operation.kind) : false
  const legs = txLegs(tx)
  const leg =
    legs.find((entry) => (incoming ? Number(entry.amount) > 0 : Number(entry.amount) < 0)) ??
    (item.operation ? undefined : legs[0])
  if (!accountOf(item) && leg) store.cards.push({ bank: item.bank, mask: maskOf(item), store_id: leg.store_id })
  Object.assign(item, { state: 'booked', text: null, tx_id: txId(tx) })
  return true
}

/** A device no bank was ever switched on. */
export function resetMockBankPush() {
  store.settings = { banks: [], review_notice: true }
  store.sources = []
  granted = false
  delivered = false
  store.items = []
  store.cards = []
}

export const bankPushCommands: MockCommands = {
  ...bankRulesCommands(store),
  bank_push_state: () =>
    resolve<BankPushState>({
      supported: mockBankPhone.value,
      granted,
      connected: granted,
      waiting: 0,
      dropped: 0,
      last_capture: store.items[0]?.posted_at ?? null,
      banks: [BANK, ...store.sources.filter((source) => source.id !== BANK.id)].map(({ id, name }) => {
        const rules = store.sources.find((source) => source.id === id)?.rules ?? []
        const own = id !== BANK.id
        return { id, name, on: store.settings.banks.includes(id), reads: !own || rules.length > 0, own, rules }
      }),
      review_notice: store.settings.review_notice,
    }),
  set_bank_push: ({ body }) => {
    store.settings = body as unknown as BankPushSettings
    return resolve(null)
  },
  open_bank_push_settings: () => {
    granted = true
    return resolve(null)
  },
  collect_bank_push: () => resolve({ added: deliver() }),
  list_bank_inbox: () =>
    resolve<BankInboxOutput>({
      entries: store.items.map((item) => ({
        item,
        bank_name: store.sources.find((source) => source.id === item.bank && item.bank !== BANK.id)?.name ?? BANK.name,
        store_id: accountOf(item),
        categories: item.operation?.merchant === 'Example Store' ? ['groceries'] : [],
        recorded: recordedOf(item),
      })),
      cards: store.cards,
    }),
  confirm_bank_item: async ({ body }) => {
    const input = body as unknown as ConfirmBankItemInput
    if (!store.items.some((item) => item.id === input.id && item.state === 'pending'))
      return missing('bank notification')
    const tx = (await transactionsCommands.add_transaction({
      cmd: 'add_transaction',
      args: { input: input.transaction },
      body: undefined,
    })) as Transaction
    settle(input.id, tx)
    return tx
  },
  attach_bank_item: ({ body }) => {
    const input = body as unknown as AttachBankItemInput
    const tx = mockTransactions.find((entry) => txId(entry) === input.tx_id)
    return tx && settle(input.id, tx) ? resolve(null) : missing('bank notification')
  },
  ignore_bank_item: ({ body }) => {
    const item = store.items.find((entry) => entry.id === body?.id)
    if (!item) return missing('bank notification')
    Object.assign(item, { state: 'ignored', text: null })
    return resolve(null)
  },
  reopen_bank_item: ({ body }) => {
    const input = body as unknown as ReopenBankItemInput
    const item = store.items.find((entry) => entry.id === input.id)
    if (!item) return missing('bank notification')
    Object.assign(item, { state: 'pending', text: input.text, tx_id: null })
    return resolve(null)
  },
  set_bank_card: ({ body }) => {
    const input = body as unknown as SetBankCardInput
    store.cards = store.cards.filter((card) => card.bank !== input.bank || card.mask !== input.mask)
    if (input.store_id) store.cards.push({ bank: input.bank, mask: input.mask, store_id: input.store_id })
    return resolve(null)
  },
  wipe_bank_push: () => {
    store.items = []
    store.cards = []
    return resolve(null)
  },
}
