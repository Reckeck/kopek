/** Commands: the interest terms and report of a savings account, deposit or ПДС (the core's `money::interest`). */

import { resolve } from './core'
import type { MockCommands } from './core'
import { interestCheckCommands, mockLastInterest } from './deposit-interest'
import { mockStores } from './demo'
import { mockOwnPositions } from './tree'

const DAY = /^\d{4}-\d{2}-\d{2}$/
const invalid = (message: string) => Promise.reject({ code: 'INVALID_INPUT', message })
const isoDay = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

/** `grow` of the core: the balance after `days` at `rate` % by the capitalization. */
function grow(balance: number, rate: number, days: number, capitalization: Capitalization): number {
  const yearly = rate / 100
  const span = Math.max(0, days)
  if (capitalization === 'daily') return balance * (1 + yearly / 365) ** span
  if (capitalization === 'monthly') return balance * (1 + yearly / 12) ** ((12 * span) / 365)
  return balance * (1 + yearly * (span / 365))
}

/** `plan_deposit_terms` of the core: only a bank's savings, deposit or ПДС; rates 0…100 %, days `YYYY-MM-DD`. */
function planTerms(store: Store, terms: DepositTerms | null): DepositTerms | null | string {
  if (store.kind !== 'bank' || !['savings', 'deposit', 'pds'].includes(store.sub_type ?? ''))
    return 'interest terms belong to a savings account, deposit or ПДС'
  if (!terms) return null
  for (const period of terms.rates) {
    if (!DAY.test(period.from)) return `rate date ${period.from}: expected YYYY-MM-DD`
    const rate = Number(period.rate)
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) return 'a rate is between 0 and 100 %'
  }
  const rates = [...terms.rates]
    .sort((left, right) => left.from.localeCompare(right.from))
    .filter((period, index, all) => index === 0 || all[index - 1].from !== period.from)
  if (terms.opened_at && !DAY.test(terms.opened_at)) return `opened ${terms.opened_at}: expected YYYY-MM-DD`
  if (terms.topup_months != null && terms.term_months != null && terms.topup_months > terms.term_months)
    return 'the top-up window is longer than the term'
  if (terms.pds && store.sub_type !== 'pds') return 'co-financing terms belong to a ПДС account'
  if (terms.pds && !DAY.test(terms.pds.first_contribution_at)) return 'first contribution: expected YYYY-MM-DD'
  const day = terms.interest_day
  if (day && typeof day === 'object' && !(day.day >= 1 && day.day <= 31)) return 'the interest day is 1–31'
  // Q110: the check of the last booked interest is the core's own; what a form sends is ignored.
  const { interest_check: _sent, ...rest } = terms
  const kept = store.deposit?.interest_check
  return { ...rest, rates, ...(kept ? { interest_check: kept } : {}) }
}

function pdsReport(pds: PdsTerms, balance: number, today: Date): PdsReport {
  const ratio = pds.income_bracket === 'low' ? 1 : pds.income_bracket === 'mid' ? 2 : 4
  const cofinancing = Math.min(36000, balance / ratio)
  return {
    year: today.getFullYear(),
    contributions: String(balance),
    cofinancing: cofinancing.toFixed(2),
    to_full_cofinancing: Math.max(0, (36000 - cofinancing) * ratio).toFixed(2),
    ratio,
    cofinancing_due: `${today.getFullYear() + 1}-08-31`,
    ends_at: `${Number(pds.first_contribution_at.slice(0, 4)) + 10}${pds.first_contribution_at.slice(4)}`,
    deduction: (Math.min(balance, 400000) * 0.13).toFixed(2),
  }
}

export const depositCommands: MockCommands = {
  ...interestCheckCommands,
  set_deposit_terms: ({ body }) => {
    const input = body as SetDepositTermsInput
    const store = mockStores.find((entry) => entry.id === input.store_id)
    if (!store) return Promise.reject({ code: 'MISSING', message: `store ${input.store_id}` })
    const planned = planTerms(store, input.terms)
    if (typeof planned === 'string') return invalid(planned)
    store.deposit = planned ?? undefined
    return resolve(store)
  },
  get_deposit_report: ({ args }) => {
    const id = String(args?.storeId)
    const store = mockStores.find((entry) => entry.id === id)
    if (!store) return Promise.reject({ code: 'MISSING', message: `store ${id}` })
    const terms = store.deposit
    const today = new Date()
    const todayRaw = isoDay(today)
    const current = terms?.rates.filter((period) => period.from <= todayRaw).at(-1) ?? null
    const rate = current ? Number(current.rate) : null
    const binding = store.binding
    const asset = typeof binding === 'object' && binding && 'asset' in binding ? binding.asset.symbol : 'RUB'
    const balance = mockOwnPositions(id)
      .filter((position) => position.asset.symbol.toUpperCase() === asset.toUpperCase())
      .reduce((sum, position) => sum + Number(position.quantity), 0)
    const capitalization = terms?.capitalization ?? 'monthly'
    const daily = rate ? (balance * rate) / 100 / 365 : 0
    const dayOfYear = Math.floor((today.getTime() - new Date(today.getFullYear(), 0, 1).getTime()) / 86400000) + 1
    let matures: Date | null = null
    if (terms?.opened_at && terms.term_months) {
      matures = new Date(`${terms.opened_at}T00:00:00`)
      matures.setMonth(matures.getMonth() + terms.term_months)
    }
    const left = matures ? Math.round((matures.getTime() - today.getTime()) / 86400000) : 0
    return resolve({
      store_id: id,
      currency: asset.toLowerCase(),
      balance: String(balance),
      rate: current?.rate ?? null,
      rate_since: current?.from ?? null,
      accrued_month: (daily * today.getDate()).toFixed(2),
      accrued_year: (daily * dayOfYear).toFixed(2),
      posted_year: '0',
      projected_year: rate === null ? '0' : (grow(balance, rate, 365, capitalization) - balance).toFixed(2),
      matures_at: matures ? isoDay(matures) : null,
      at_maturity: matures && left > 0 && rate !== null ? grow(balance, rate, left, capitalization).toFixed(2) : null,
      pds: terms?.pds ? pdsReport(terms.pds, balance, today) : null,
      last_interest: mockLastInterest(store),
    } satisfies DepositReport)
  },
}
