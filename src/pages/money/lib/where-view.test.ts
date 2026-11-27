import { describe, expect, it } from 'vitest'

import { whereView } from './where-view'

const row = (kind: WhereKind, value: string, items: WhereItem[] = []): WhereRow => ({
  kind,
  value,
  count: items.length,
  items,
  partial: false,
})
const report = (rows: WhereRow[], income: string, left: string) =>
  ({ meta: { currency: 'rub', months: ['2026-11'] }, income, rows, left }) as unknown as WhereReport

describe('whereView', () => {
  it('reads the board: spent, moved, lent, lost and left, the bar in four parts', () => {
    const view = whereView(
      report(
        [row('spending', '63200'), row('moved', '35000'), row('lent', '10000'), row('losses', '1734')],
        '150000',
        '40066',
      ),
    )
    expect(view?.lines.map((line) => line.key)).toEqual(['spending', 'moved', 'lent', 'losses', 'left'])
    expect(view?.segments.map((segment) => segment.key)).toEqual(['spending', 'moved', 'other', 'left'])
    expect(view?.segments.reduce((sum, segment) => sum + segment.share, 0)).toBeCloseTo(100)
    expect(view?.segments[2]?.value).toBe(11734)
  })

  it('adds investments only when there were some and keeps a negative rest off the bar', () => {
    const view = whereView(report([row('spending', '900'), row('invested', '300')], '1000', '-200'))
    expect(view?.lines.map((line) => line.key)).toContain('invested')
    expect(view?.segments.map((segment) => segment.key)).toEqual(['spending', 'moved'])
    expect(whereView(null)).toBeNull()
  })
})
