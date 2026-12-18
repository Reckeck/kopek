import { describe, expect, it } from 'vitest'

import { capitalFigures, isEntrepreneur, taxDue } from './review-capital'

const deadline = (date: string, amount: string, paid: string): TaxDeadline => ({
  kind: 'usn_advance',
  date,
  amount,
  paid,
})

const settings = (enabled: boolean, regime: TaxRegime) => ({ enabled, regime })

describe('isEntrepreneur', () => {
  it('needs the business module and tax settings with a regime', () => {
    expect(isEntrepreneur(true, settings(true, 'usn_income'))).toBe(true)
    expect(isEntrepreneur(false, settings(true, 'usn_income'))).toBe(false)
    expect(isEntrepreneur(true, settings(false, 'usn_income'))).toBe(false)
    expect(isEntrepreneur(true, settings(true, 'none'))).toBe(false)
    expect(isEntrepreneur(true, undefined)).toBe(false)
  })
})

describe('taxDue', () => {
  it('is the unpaid rest of the nearest deadline from the period on', () => {
    const due = taxDue(
      [
        deadline('2026-01-28', '5000', '0'),
        deadline('2026-04-28', '18000', '3000'),
        deadline('2026-04-28', '2000', '0'),
        deadline('2026-07-28', '9000', '0'),
      ],
      '2026-02-01',
    )
    expect(due).toEqual({ amount: 17000, date: '2026-04-28' })
  })

  it('skips deadlines paid in full', () => {
    const due = taxDue([deadline('2026-04-28', '18000', '18000'), deadline('2026-07-28', '9000', '1000')], '2026-04-01')
    expect(due).toEqual({ amount: 8000, date: '2026-07-28' })
  })

  it('is nothing when every deadline is paid or past', () => {
    expect(taxDue([deadline('2026-01-28', '5000', '0'), deadline('2026-04-28', '1', '1')], '2026-02-01')).toBeNull()
    expect(taxDue([], '2026-02-01')).toBeNull()
  })
})

describe('capitalFigures', () => {
  it('reads the amounts as numbers and keeps a missing percent missing', () => {
    const capital: CapitalChange = {
      currency: 'RUB',
      at_start: '2140000',
      at_end: '2610000',
      change: '470000',
      change_pct: '21.96',
    }
    expect(capitalFigures(capital)).toEqual({
      currency: 'RUB',
      start: 2140000,
      end: 2610000,
      change: 470000,
      pct: 21.96,
    })
    expect(capitalFigures({ ...capital, at_start: '0', change_pct: null }).pct).toBeNull()
  })
})
