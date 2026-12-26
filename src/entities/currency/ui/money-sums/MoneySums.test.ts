import { VueQueryPlugin } from '@tanstack/vue-query'
import { mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { describe, expect, it } from 'vitest'

import MoneySums from './MoneySums.vue'

describe('MoneySums', () => {
  it('keeps the fraction a row would show and drops it only from a whole sum', () => {
    const wrapper = mount(MoneySums, {
      global: { plugins: [createPinia(), VueQueryPlugin] },
      props: {
        sums: [
          { currency: 'usd', amount: 157.5 },
          { currency: 'eur', amount: 0.3 },
        ],
      },
    })
    const text = wrapper.text()
    expect(text).toMatch(/157[.,]50/)
    expect(text).toMatch(/0[.,]30/)
    const whole = mount(MoneySums, {
      props: { sums: [{ currency: 'usd', amount: 158 }] },
      global: { plugins: [createPinia(), VueQueryPlugin] },
    })
    expect(whole.text()).toContain('158')
    expect(whole.text()).not.toMatch(/158[.,]/)
  })
})
