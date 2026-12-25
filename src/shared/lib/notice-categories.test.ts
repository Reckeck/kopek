import { describe, expect, it } from 'vitest'

import { fullConfig, NOTICE_GROUPS, rowEnabled, switchRow } from './notice-categories'

const cfg = (category: NoticeCategory, enabled: boolean) => ({ category, enabled }) as NoticeCategoryCfg

describe('notification rows', () => {
  const deposits = NOTICE_GROUPS[1].rows[2]

  it('is on when any of its categories is', () => {
    expect(rowEnabled(deposits, [cfg('deposit', false), cfg('loyalty', true)])).toBe(true)
    expect(rowEnabled(deposits, [cfg('deposit', false), cfg('loyalty', false)])).toBe(false)
  })

  it('switches all of its categories and nothing else', () => {
    const next = switchRow(deposits, [cfg('deposit', false), cfg('loyalty', false), cfg('debt', false)], true)
    expect(next.map((entry) => entry.enabled)).toEqual([true, true, false])
  })

  it('names every backend category once', () => {
    const all = NOTICE_GROUPS.flatMap((group) => group.rows.flatMap((row) => row.categories))
    expect(new Set(all).size).toBe(all.length)
    expect(all).toHaveLength(19)
  })
})

describe('fullConfig', () => {
  it('fills a missing category with its defaults, on', () => {
    const all = fullConfig([cfg('debt', false)])
    expect(all).toHaveLength(19)
    expect(all.find((entry) => entry.category === 'debt')?.enabled).toBe(false)
    expect(all.find((entry) => entry.category === 'deposit')).toEqual({
      category: 'deposit',
      enabled: true,
      lead_days: 7,
      auto_reminders: true,
    })
  })
})
