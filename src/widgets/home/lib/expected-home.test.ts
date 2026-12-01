import { describe, expect, it } from 'vitest'

import { expectedThisWeek, expectedTodos } from './expected-home'

const view = (id: string, earliest: string, latest: string, patch: Partial<ExpectedView> = {}) =>
  ({ id, earliest, latest, state: 'planned', overdue: latest < '2026-12-10', ...patch }) as ExpectedView

describe('expected on Home', () => {
  it('asks about the items whose window opened, overdue first, and leaves the rest to the week', () => {
    const items = [
      view('open', '2026-12-08', '2026-12-20'),
      view('late', '2026-11-20', '2026-12-01'),
      view('soon', '2026-12-12', '2026-12-12'),
      view('far', '2026-12-30', '2026-12-30'),
      view('done', '2026-11-20', '2026-12-01', { state: 'arrived' }),
    ]
    expect(expectedTodos(items, '2026-12-10').map((item) => item.id)).toEqual(['late', 'open'])
    expect(expectedThisWeek(items, '2026-12-10', '2026-12-17').map((item) => item.id)).toEqual(['soon'])
  })
})
