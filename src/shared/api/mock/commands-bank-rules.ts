/**
 * Commands: the user's own apps and rules for notifications (`commands::bank_rules` in Rust). The guess and the reading
 * are a rough copy of `kopek-bankpush`: enough for the demo texts, not for every wording.
 */

import { resolve } from './core'
import type { MockCommands } from './core'

/** What the bank commands lend: the apps with their rules and the waiting items. */
export interface MockBankStore {
  sources: BankSource[]
  settings: BankPushSettings
  items: BankInboxItem[]
  cards: BankCard[]
  /** A notification an app sends the moment it is added. */
  greet(source: BankSource): void
}

const APPS: BankApp[] = [
  { package: 'com.example.wallet', name: 'Пример Банк', notifies: true },
  { package: 'com.example.calendar', name: 'Календарь', notifies: false },
  { package: 'com.example.market', name: 'Маркет', notifies: false },
  { package: 'com.example.chat', name: 'Чат', notifies: true },
]

const NUMBER = '\\d{1,3}(?:\\s\\d{3})+(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?'
const CURRENCY = '[₽$€]|руб\\.|[A-Z]{3}(?![A-Za-z])'
const CODES: Record<string, string> = { '₽': 'RUB', $: 'USD', '€': 'EUR', 'руб.': 'RUB' }
const WORDING: Record<BankField, string> = {
  amount: `(?<amount>${NUMBER})`,
  currency: `(?<currency>${CURRENCY})`,
  merchant: '(?<merchant>.+?)',
  mask: '(?<mask>\\d{2,6})',
  balance: `(?<balance>${NUMBER})`,
  any: '.*?',
}
const OWN_WORDS = /^(?:покупк|оплат|карт|остат|баланс|доступн|поступлен|перевод|скидк)/i

const cut = (text: string): BankPiece[] =>
  [...text.matchAll(new RegExp(`\\s+|${NUMBER}|${CURRENCY}|\\p{L}+|.`, 'gsu'))].map(([piece]) => ({
    text: piece,
    field: null,
  }))

function guess(pieces: BankPiece[]): boolean {
  let found = false
  pieces.forEach((piece, index) => {
    const currency = pieces.slice(index + 1, index + 3).find((next) => new RegExp(`^(?:${CURRENCY})$`).test(next.text))
    const before = pieces.slice(Math.max(0, index - 3), index).map((other) => other.text)
    if (!/\d/.test(piece.text)) return
    if (before.includes('*')) piece.field = 'mask'
    else if (currency && before.some((word) => /^(?:остат|доступн|баланс)/i.test(word))) piece.field = 'balance'
    else if (currency && !found) {
      piece.field = 'amount'
      currency.field = 'currency'
      found = true
    }
  })
  const ends = pieces.flatMap((piece, index) => (/^[.,]$/.test(piece.text) ? [index] : []))
  let start = 0
  for (const end of [...ends, pieces.length]) {
    const part = pieces.slice(start, end)
    start = end + 1
    if (!part.some((piece) => /\p{L}/u.test(piece.text))) continue
    if (part.some((piece) => piece.field || /\d/.test(piece.text) || OWN_WORDS.test(piece.text))) continue
    for (const piece of part.slice(part[0]?.text.trim() ? 0 : 1)) piece.field = 'merchant'
    break
  }
  return found
}

function template(pieces: BankPiece[]): string {
  return pieces
    .map((piece, index) => {
      if (!piece.field) return piece.text
      return pieces[index - 1]?.field === piece.field ? '' : `{${piece.field}}`
    })
    .join('')
    .trim()
}

const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')
const matcher = (source: string) =>
  new RegExp(
    `^${source
      .split(/(\{\w+\})/)
      .map((part) => (part in names ? WORDING[names[part] as BankField] : literal(part)))
      .join('')}$`,
    's',
  )
const names = Object.fromEntries(Object.keys(WORDING).map((name) => [`{${name}}`, name]))

/** What a rule reads in a text: an operation, `null` for a rule that skips it, `undefined` when it does not fit. */
export function mockRead(rule: BankRule, text: BankText): BankOperation | null | undefined {
  const body = matcher(rule.text).exec(text.big_text || text.text)
  const title = rule.title ? matcher(rule.title).exec(text.title) : true
  if (!body || !title) return undefined
  if (rule.kind === 'ignore') return null
  const found = { ...body.groups, ...(title === true ? {} : title.groups) }
  return {
    rule: rule.id,
    rules_version: 1,
    kind: rule.kind,
    amount: (found.amount ?? '').replace(/\s/g, '').replace(',', '.'),
    currency: found.currency ? (CODES[found.currency] ?? found.currency) : (rule.currency ?? 'RUB'),
    merchant: found.merchant ?? null,
    mask: found.mask ?? null,
    balance: null,
  }
}

function preview(draft: BankRuleDraft, text: BankText, waiting: BankInboxItem[]): BankRulePreview {
  const marks = [...draft.title, ...draft.text].map((piece) => piece.field)
  const problem = (found: BankRuleProblem): BankRulePreview => ({
    problem: found,
    rule: null,
    operation: null,
    fits: 0,
  })
  const moves = draft.kind !== 'ignore'
  if (moves && !marks.includes('amount')) return problem('no_amount')
  if (moves && !marks.includes('currency') && !draft.currency) return problem('no_currency')
  const rule: BankRule = {
    id: '',
    kind: draft.kind,
    title: template(draft.title) || null,
    text: template(draft.text),
    currency: moves && !marks.includes('currency') ? draft.currency : null,
  }
  if (!/\p{L}/u.test(`${rule.title ?? ''}${rule.text}`.replace(/\{\w+\}/g, ''))) return problem('no_words')
  const operation = mockRead(rule, text)
  if (operation === undefined) return problem('unread')
  const fits = waiting.filter((item) => item.text && mockRead(rule, item.text) !== undefined).length
  return { problem: null, rule, operation, fits }
}

export function bankRulesCommands(store: MockBankStore): MockCommands {
  const waiting = (bank: string) => store.items.filter((item) => item.bank === bank && item.state === 'pending')
  /** Like `reread` in Rust: the waiting texts of an app by its rules now. */
  function reread(source: BankSource) {
    for (const item of waiting(source.id)) {
      const { text } = item
      if (!text) continue
      const read = source.rules.map((rule) => mockRead(rule, text)).find((found) => found !== undefined)
      if (read === null) store.items.splice(store.items.indexOf(item), 1)
      else item.operation = read ?? null
    }
  }
  const sourceOf = (id: unknown): BankSource => {
    const known = store.sources.find((source) => source.id === id)
    if (known) return known
    const made = { id: String(id), name: String(id), rules: [] }
    store.sources.push(made)
    return made
  }
  return {
    list_bank_apps: () => resolve(APPS),
    add_bank_app: ({ body }) => {
      const app = body as unknown as AddBankAppInput
      const source = sourceOf(app.package)
      source.name = app.name
      store.settings.banks = [...new Set([...store.settings.banks, source.id])]
      store.greet(source)
      return resolve(source.id)
    },
    remove_bank_app: ({ body }) => {
      const id = body?.bank
      store.sources.splice(0, store.sources.length, ...store.sources.filter((source) => source.id !== id))
      store.settings.banks = store.settings.banks.filter((bank) => bank !== id)
      for (const item of waiting(String(id))) store.items.splice(store.items.indexOf(item), 1)
      return resolve(null)
    },
    suggest_bank_rule: ({ body }) => {
      const { bank, text } = body as unknown as SuggestBankRuleInput
      const title = cut(text.title)
      const pieces = cut(text.big_text || text.text)
      const sum = guess(pieces)
      if (text.title === sourceOf(bank).name) for (const piece of title) piece.field = null
      return resolve<BankRuleDraft>({ kind: sum ? 'expense' : 'ignore', title, text: pieces, currency: null })
    },
    preview_bank_rule: ({ body }) => {
      const input = body as unknown as PreviewBankRuleInput
      return resolve(preview(input.draft, input.text, waiting(input.bank)))
    },
    save_bank_rule: ({ body }) => {
      const { bank, rule } = body as unknown as SaveBankRuleInput
      const source = sourceOf(bank)
      source.rules.unshift({ ...rule, id: rule.id || `rule-${Date.now()}` })
      reread(source)
      return resolve(null)
    },
    delete_bank_rule: ({ body }) => {
      const { bank, rule_id } = body as unknown as DeleteBankRuleInput
      const source = sourceOf(bank)
      source.rules = source.rules.filter((rule) => rule.id !== rule_id)
      reread(source)
      return resolve(null)
    },
  }
}
