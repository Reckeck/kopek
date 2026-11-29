import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import ButtonRow from './ButtonRow.vue'

const slots = { default: '<button>One</button><button>Two</button><button>Three</button>' }

describe('ButtonRow', () => {
  it('renders the data-button-row marker and equal columns', () => {
    const wrapper = mount(ButtonRow, { slots })
    expect(wrapper.attributes('data-button-row')).toBeDefined()
    expect(wrapper.attributes('data-button-row-stack')).toBeUndefined()
    expect(wrapper.classes()).toContain('auto-cols-fr')
    expect(wrapper.findAll('button')).toHaveLength(3)
  })

  it('stack sets the attribute and makes the first button span both columns', () => {
    const wrapper = mount(ButtonRow, { props: { stack: true }, slots })
    expect(wrapper.attributes('data-button-row-stack')).toBeDefined()
    expect(wrapper.attributes('data-button-row')).toBeDefined()
    expect(wrapper.classes()).toContain('grid-cols-2')
    expect(wrapper.classes().some((name) => name.includes(':first-child]:col-span-2'))).toBe(true)
  })

  it('merges a custom class', () => {
    expect(mount(ButtonRow, { props: { class: 'gap-3' }, slots }).classes()).toContain('gap-3')
  })
})
