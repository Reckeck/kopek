/** «Налоги и отчётность» in the mock (redesign v3.5, ADR 07): `crates/usecases/src/usecases/taxes/settings.rs`. */

import { resolve } from '../core'
import type { MockCommands } from '../core'
import { fail } from '../planning/state'

/** The built-in values (ADR 07, decision 2; confirmed by the owner 2026-12-01), as `TaxYear::built_in`. */
export function builtInTaxYear(): TaxYear {
  return {
    usn_income_rate: '6',
    usn_expense_rate: '15',
    usn_minimum_rate: '1',
    npd_individual_rate: '4',
    npd_company_rate: '6',
    npd_income_limit: '2400000',
    npd_due_day: 28,
    fixed_contributions: '57390',
    fixed_due: { month: 12, day: 28, next_year: false },
    extra_rate: '1',
    extra_threshold: '300000',
    extra_cap: '321818',
    extra_due: { month: 7, day: 1, next_year: true },
    advance_day: 28,
    declaration_due: { month: 4, day: 25, next_year: true },
    tax_due: { month: 4, day: 28, next_year: true },
    reduce_by_contributions: true,
    extra_reduces_same_year: false,
    foreign_report_due: { month: 6, day: 1, next_year: true },
  }
}

export function defaultTaxSettings(): TaxSettings {
  return {
    enabled: false,
    regime: 'none',
    years: {},
    reserve: { enabled: false, percent: '6', extra_percent: '1', extra_threshold: '300000' },
    remind: false,
    personal: { deposits: false, crypto: false, deductions: false, foreign_accounts: false, crypto_method: 'fifo' },
    country: 'RU',
    requisites: {
      name: '',
      full_name: '',
      inn: '',
      ogrnip: '',
      address: '',
      bank: { bank: '', bik: '', account: '', corr_account: '' },
    },
  }
}

export const mockTaxes = { settings: defaultTaxSettings() }

const today = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

export function taxSettingsView(settings: TaxSettings, year: number): TaxSettingsView {
  const own = settings.years[year]
  return { settings: structuredClone(settings), year, values: own ?? builtInTaxYear() }
}

const percent = (name: string, raw: string | null | undefined) => {
  const value = Number(raw)
  if (raw == null || Number.isNaN(value) || value < 0 || value > 100) fail(`${name} must be a percent from 0 to 100`)
}
const digits = (name: string, raw: string, lengths: number[]) => {
  const value = raw.trim()
  if (value && !(/^\d+$/.test(value) && lengths.includes(value.length)))
    fail(`${name} must be ${lengths.join(' or ')} digits`)
}
const realDate = (name: string, date: TaxDate) => {
  const probe = new Date(2024, date.month - 1, date.day)
  if (probe.getMonth() !== date.month - 1 || probe.getDate() !== date.day) fail(`${name} is not a date`)
}

function checked(input: UpdateTaxSettingsInput) {
  if (input.year) {
    const { values } = input.year
    for (const key of [
      'usn_income_rate',
      'usn_expense_rate',
      'usn_minimum_rate',
      'npd_individual_rate',
      'npd_company_rate',
      'extra_rate',
    ] as const)
      percent(key, values[key])
    for (const key of ['fixed_due', 'extra_due', 'declaration_due', 'tax_due', 'foreign_report_due'] as const)
      realDate(key, values[key])
    for (const key of ['npd_income_limit', 'fixed_contributions', 'extra_threshold'] as const)
      if (!(Number(values[key]) >= 0)) fail(`${key} must be zero or more`)
  }
  if (input.reserve) {
    percent('reserve percent', input.reserve.percent)
    percent('reserve extra_percent', input.reserve.extra_percent)
  }
  if (
    input.npd_deduction_left != null &&
    !(Number(input.npd_deduction_left) >= 0 && Number(input.npd_deduction_left) <= 10000)
  )
    fail('npd_deduction_left must be from 0 to 10000')
  if (input.personal?.crypto_rate != null) percent('crypto_rate', input.personal.crypto_rate)
  if (input.requisites) {
    digits('inn', input.requisites.inn, [10, 12])
    digits('ogrnip', input.requisites.ogrnip, [15])
  }
}

export const taxCommands: MockCommands = {
  get_tax_settings: ({ args }) =>
    resolve(taxSettingsView(mockTaxes.settings, Number(args?.year ?? new Date().getFullYear()))),
  update_tax_settings: ({ body }) => {
    const input = body as UpdateTaxSettingsInput
    checked(input)
    const next = structuredClone(mockTaxes.settings)
    for (const key of ['enabled', 'regime', 'reserve', 'remind', 'personal', 'requisites'] as const)
      if (input[key] !== undefined) Object.assign(next, { [key]: structuredClone(input[key]) })
    // A field the caller leaves out reads its default, as the core's `#[serde(default)]` does.
    if (input.personal)
      next.personal = { ...structuredClone(input.personal), crypto_method: input.personal.crypto_method ?? 'fifo' }
    if (input.npd_deduction_left != null) next.npd_deduction_left = input.npd_deduction_left
    if (input.year)
      next.years[input.year.year] = { ...input.year.values, checked_on: input.year.confirm ? today() : undefined }
    mockTaxes.settings = next
    return resolve(taxSettingsView(next, input.year?.year ?? new Date().getFullYear()))
  },
}
