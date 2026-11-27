import { describe, expect, it } from 'vitest'

import { noticeRoute } from './notice-link'

describe('noticeRoute', () => {
  it('reads a route name, an id and a view', () => {
    expect(noticeRoute('automations')).toEqual({ name: 'automations' })
    expect(noticeRoute('wallet:s1')).toEqual({ name: 'wallet', params: { id: 's1' } })
    expect(noticeRoute('money-regular?view=reminders')).toEqual({ name: 'money-regular', query: { view: 'reminders' } })
    expect(noticeRoute('settings?section=sources')).toEqual({ name: 'settings', query: { section: 'sources' } })
  })

  it('keeps a path; no link leads nowhere', () => {
    expect(noticeRoute('/?settings=accounting&section=inflation')).toBe('/?settings=accounting&section=inflation')
    expect(noticeRoute(null)).toBeNull()
  })
})
