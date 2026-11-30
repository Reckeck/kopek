import { describe, expect, it } from 'vitest'

import { usnIncomeBoard } from './board'
import { exampleTaxYear } from './settings'

describe('mock УСН «Доходы» board', () => {
  it('gives the board «Tax board» numbers for the example year', () => {
    const incomes = [
      { date: '2026-02-10', amount: 360000 },
      { date: '2026-05-10', amount: 420000 },
      { date: '2026-08-10', amount: 400000 },
      { date: '2026-11-10', amount: 320000 },
    ]
    const board = usnIncomeBoard(2026, exampleTaxYear(), incomes, [
      { kind: 'usn_advance', year: 2026, part: 3, amount: 13410 },
    ])
    expect(board.tax).toBe('90000')
    expect(board.payable).toBe('32610')
    expect(board.left).toBe('19200')
    expect(board.extra_contribution).toBe('12000')
    expect(board.total).toBe('102000')
    expect(board.periods.map((period) => period.due)).toEqual(['0', '0', '13410', '19200'])
    expect(board.periods.map((period) => period.due_date)).toEqual([
      '2026-04-28',
      '2026-07-28',
      '2026-10-28',
      '2027-04-28',
    ])
  })
})
