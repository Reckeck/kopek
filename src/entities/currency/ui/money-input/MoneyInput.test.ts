import { VueQueryPlugin } from '@tanstack/vue-query'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'

import { CurrencyPicker } from '../currency-picker'
import MoneyInput from './MoneyInput.vue'
import { currencyLabel } from './currency-label'

function setup(props: Record<string, unknown> = {}) {
  const wrapper = mount(MoneyInput, {
    props: {
      amount: '',
      currency: 'RUB',
      'onUpdate:amount': (next: string) => wrapper.setProps({ amount: next }),
      'onUpdate:currency': (next: string) => wrapper.setProps({ currency: next }),
      ...props,
    },
    global: { plugins: [VueQueryPlugin] },
    attachTo: document.body,
  })
  const input = wrapper.find('input')
  const button = () => wrapper.find('[data-money-currency]')
  return { wrapper, input, button }
}

describe('MoneyInput', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('types the amount on the left and shows the currency on the right of the same field', async () => {
    const { wrapper, input, button } = setup()
    await input.setValue('1234,5')
    await nextTick()
    expect(wrapper.props('amount')).toBe('1234.5')
    expect(button().text()).toContain(currencyLabel('RUB'))
    expect(button().element.tagName).toBe('BUTTON')
  })

  it('takes an expression and makes its result the amount on Enter', async () => {
    const { wrapper, input } = setup()
    await input.setValue('1200+350')
    await input.trigger('keydown', { key: 'Enter' })
    await nextTick()
    expect(wrapper.props('amount')).toBe('1550')
  })

  it('changes the currency without touching the amount, keeping the form case', async () => {
    const { wrapper, input, button } = setup()
    await input.setValue('350')
    wrapper.findComponent(CurrencyPicker).vm.$emit('update:modelValue', 'thb')
    await nextTick()
    expect(wrapper.props('currency')).toBe('THB')
    expect(wrapper.props('amount')).toBe('350')
    expect(button().text()).toContain(currencyLabel('THB'))
  })

  it('offers only the given currencies and is static with one', () => {
    const many = setup({ currencies: ['rub', 'thb'] })
    expect(many.wrapper.findComponent(CurrencyPicker).props('only')).toEqual(['rub', 'thb'])
    const one = setup({ currencies: ['rub'] })
    expect(one.wrapper.findComponent(CurrencyPicker).exists()).toBe(false)
    expect(one.button().element.tagName).toBe('SPAN')
    expect(one.button().attributes('data-money-currency-fixed')).toBeDefined()
    const fixed = setup({ fixed: true })
    expect(fixed.wrapper.findComponent(CurrencyPicker).exists()).toBe(false)
  })

  it('keeps one width for the currency whatever it is, so the amount never moves', async () => {
    const { wrapper, button } = setup({ size: 'box' })
    const before = button()
      .classes()
      .filter((name) => name.startsWith('min-w-'))
    await wrapper.setProps({ currency: 'USDT' })
    const after = button()
      .classes()
      .filter((name) => name.startsWith('min-w-'))
    expect(before).toEqual(['min-w-26'])
    expect(after).toEqual(before)
  })

  it('says its error under the field, links it to the amount and turns the field red', async () => {
    const { wrapper, input } = setup({ error: 'Enter an amount' })
    const message = wrapper.find('[data-money-error]')
    expect(message.text()).toBe('Enter an amount')
    expect(message.attributes('role')).toBe('alert')
    expect(input.attributes('aria-invalid')).toBe('true')
    expect(input.attributes('aria-describedby')).toBe(message.attributes('id'))
    await wrapper.setProps({ error: undefined })
    expect(wrapper.find('[data-money-error]').exists()).toBe(false)
    expect(input.attributes('aria-invalid')).toBeUndefined()
    expect(input.attributes('aria-describedby')).toBeUndefined()
  })

  it('takes a message with markup in the error slot', () => {
    const wrapper = mount(MoneyInput, {
      props: { amount: '', currency: 'RUB' },
      slots: { error: '<b>Too much</b>' },
      global: { plugins: [VueQueryPlugin] },
    })
    expect(wrapper.find('[data-money-error] b').text()).toBe('Too much')
  })

  it('hands the codes that cannot be picked, with their reasons, to the picker', () => {
    const unavailable = { USD: 'Not in the card' }
    const { wrapper } = setup({ currencies: ['rub', 'usd'], unavailable })
    expect(wrapper.findComponent(CurrencyPicker).props('unavailable')).toEqual(unavailable)
  })

  it('reads the symbol when the currency has one, else the code', () => {
    expect(currencyLabel('usdt')).toBe('USDT')
    expect(currencyLabel('')).toBe('')
  })
})
