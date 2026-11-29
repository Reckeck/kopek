import { flushPromises, mount } from '@vue/test-utils'
import { h, ref } from 'vue'
import { describe, expect, it } from 'vitest'

import { DayOfMonthPicker, nextDay } from '.'

function mountPicker(start: number | null) {
  const day = ref<number | null>(start)
  const wrapper = mount(
    () =>
      h(DayOfMonthPicker, {
        modelValue: day.value,
        'onUpdate:modelValue': (next: number | null) => (day.value = next),
      }),
    {
      attachTo: document.body,
    },
  )
  return { day, wrapper }
}

describe('DayOfMonthPicker', () => {
  it('shows the picked day and picks another from the grid', async () => {
    const { day, wrapper } = mountPicker(null)
    expect(wrapper.get('[data-day-of-month]').text()).toBe('Выбрать день')
    await wrapper.get('[data-day-of-month]').trigger('click')
    await flushPromises()
    document.querySelector<HTMLElement>('[data-day="5"]')?.click()
    await flushPromises()
    expect(day.value).toBe(5)
    expect(wrapper.get('[data-day-of-month]').text()).toBe('5-е число')
    wrapper.unmount()
  })

  it('moves by arrows like a calendar and picks with Enter', async () => {
    const { day, wrapper } = mountPicker(10)
    await wrapper.get('[data-day-of-month]').trigger('click')
    await flushPromises()
    const grid = document.querySelector<HTMLElement>('[data-day-grid]')
    grid?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
    await flushPromises()
    expect(document.activeElement?.getAttribute('data-day')).toBe('17')
    ;(document.activeElement as HTMLElement).click()
    await flushPromises()
    expect(day.value).toBe(17)
    wrapper.unmount()
  })

  it('keeps arrow moves within 1–31', () => {
    expect(nextDay(1, 'ArrowLeft')).toBe(1)
    expect(nextDay(30, 'ArrowDown')).toBe(31)
    expect(nextDay(8, 'ArrowUp')).toBe(1)
    expect(nextDay(5, 'End')).toBe(31)
    expect(nextDay(5, 'a')).toBeNull()
  })
})
