import { describe, expect, it } from 'vitest'

import { MAX_PART_ROWS, emptyPart, fillLastPart, partsProblem, partsRest } from './income-parts'

const part = (storeId: string, amount: string) => ({ storeId, amount })

describe('an income in parts (B9, S1)', () => {
  it('100 000 + 20 000 on 120 000 is whole; 100 000 + 19 999 leaves 1', () => {
    expect(partsProblem('120000', [part('a', '100000'), part('b', '20000')])).toBeNull()
    expect(partsProblem('120000', [part('a', '100000'), part('b', '19999')])).toBe('sum')
    expect(partsRest('120000', [part('a', '100000'), part('b', '19999')])).toBe('1')
  })

  it('one part is refused, an account and a positive sum are wanted', () => {
    expect(partsProblem('100', [part('a', '100')])).toBe('count')
    expect(partsProblem('100', [part('a', '50'), part('', '50')])).toBe('store')
    expect(partsProblem('100', [part('a', '100'), part('b', '0')])).toBe('amount')
  })

  it(`at most ${MAX_PART_ROWS} rows: the limit passes, one more is refused`, () => {
    const rows = (count: number) => Array.from({ length: count }, (_none, index) => part(`s${index}`, '1'))
    expect(partsProblem(String(MAX_PART_ROWS), rows(MAX_PART_ROWS))).toBeNull()
    expect(partsProblem(String(MAX_PART_ROWS + 1), rows(MAX_PART_ROWS + 1))).toBe('tooMany')
  })

  it('«Остаток → счёт» fills the last row', () => {
    expect(fillLastPart('120000', [part('a', '100000'), emptyPart()])[1].amount).toBe('20000')
  })
})
