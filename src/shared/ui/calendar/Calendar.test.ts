import { CalendarDate } from '@internationalized/date'
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import Calendar from './Calendar.vue'

describe('Calendar', () => {
  // Owner, 29.11: the picker opened on today's month whatever day was picked.
  it("opens on the picked day's month", () => {
    const wrapper = mount(Calendar, { props: { modelValue: new CalendarDate(2025, 3, 14), locale: 'en' } })
    const days = wrapper
      .findAll('[data-reka-calendar-cell-trigger]:not([data-outside-view])')
      .map((cell) => cell.text())
    expect(days).toHaveLength(31)
    expect(wrapper.find('[data-selected]').text()).toBe('14')
  })
})
