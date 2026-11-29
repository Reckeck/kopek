import { mount } from '@vue/test-utils'
import { Wallet } from 'lucide-vue-next'
import { describe, expect, it } from 'vitest'

import IconBadge from './IconBadge.vue'

describe('IconBadge', () => {
  it('draws the glyph on the sunken circle by default', () => {
    const wrapper = mount(IconBadge, { props: { icon: Wallet } })
    expect(wrapper.classes()).toContain('bg-muted')
    expect(wrapper.classes()).toContain('size-10')
    expect(wrapper.find('svg').attributes('stroke-width')).toBe('1.75')
  })

  it('uses the soft positive tone for income', () => {
    const wrapper = mount(IconBadge, { props: { icon: Wallet, tone: 'positive', size: 'sm' } })
    expect(wrapper.classes()).toContain('bg-success-soft')
    expect(wrapper.classes()).toContain('size-8')
    expect(wrapper.find('svg').classes()).toContain('size-4')
  })
})

describe('IconBadge colour', () => {
  it('wears an account colour as a tint and stays neutral without one', () => {
    const tinted = mount(IconBadge, { props: { icon: Wallet, color: '#2F6FDB' } })
    expect(tinted.classes()).toContain('store-badge')
    expect(tinted.classes()).not.toContain('bg-muted')
    expect(tinted.attributes('style')).toContain('--store-color: #2f6fdb')
    const plain = mount(IconBadge, { props: { icon: Wallet, color: '' } })
    expect(plain.classes()).toContain('bg-muted')
    expect(plain.attributes('style')).toBeUndefined()
  })
})
