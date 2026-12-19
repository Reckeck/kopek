import { mount } from '@vue/test-utils'
import { Camera, Hash } from 'lucide-vue-next'
import { describe, expect, it } from 'vitest'
import { defineComponent, h, ref } from 'vue'

import { ChoiceCard, ChoiceCards } from '.'

describe('ChoiceCard alone', () => {
  it('is a button that shows icon, title and description and emits click', async () => {
    const wrapper = mount(ChoiceCard, { props: { title: 'QR', description: 'Point the camera', icon: Camera } })
    expect(wrapper.element.tagName).toBe('BUTTON')
    expect(wrapper.attributes('type')).toBe('button')
    expect(wrapper.find('svg').exists()).toBe(true)
    expect(wrapper.text()).toContain('QR')
    expect(wrapper.text()).toContain('Point the camera')
    await wrapper.trigger('click')
    expect(wrapper.emitted('click')).toHaveLength(1)
  })

  it('takes an illustration in the icon slot instead of the icon prop', () => {
    const wrapper = mount(ChoiceCard, { props: { title: 'QR' }, slots: { icon: '<img alt="" src="x.svg">' } })
    expect(wrapper.find('img').exists()).toBe(true)
  })

  it('marks the selected card with aria-pressed', () => {
    const wrapper = mount(ChoiceCard, { props: { title: 'QR', selected: true } })
    expect(wrapper.attributes('aria-pressed')).toBe('true')
  })

  it('disabled: does not emit, and the reason replaces the description and is linked to the button', async () => {
    const wrapper = mount(ChoiceCard, {
      props: { title: 'QR', description: 'Scan', disabled: true, disabledReason: 'This device has no camera' },
    })
    await wrapper.trigger('click')
    expect(wrapper.emitted('click')).toBeUndefined()
    expect(wrapper.text()).toContain('This device has no camera')
    expect(wrapper.text()).not.toContain('Scan')
    const describedBy = wrapper.attributes('aria-describedby')
    expect(describedBy).toBeTruthy()
    expect(wrapper.find(`#${describedBy}`).text()).toBe('This device has no camera')
  })
})

function mountGroup(extra: { disabledSecond?: boolean } = {}) {
  const chosen = ref<string | null>(null)
  const Host = defineComponent({
    setup: () => () =>
      h(
        ChoiceCards,
        {
          modelValue: chosen.value,
          'onUpdate:modelValue': (value: string | null) => (chosen.value = value),
          label: 'Way',
        },
        () => [
          h(ChoiceCard, { value: 'qr', title: 'QR', icon: Camera }),
          h(ChoiceCard, { value: 'code', title: 'Code', icon: Hash, disabled: extra.disabledSecond }),
        ],
      ),
  })
  return { wrapper: mount(Host, { attachTo: document.body }), chosen }
}

describe('ChoiceCards', () => {
  it('is a labelled radio group of radio cards', () => {
    const { wrapper } = mountGroup()
    expect(wrapper.find('[role="radiogroup"]').attributes('aria-label')).toBe('Way')
    expect(wrapper.findAll('[role="radio"]')).toHaveLength(2)
    wrapper.unmount()
  })

  it('picking a card sets the group value and checks it', async () => {
    const { wrapper, chosen } = mountGroup()
    await wrapper.findAll('[role="radio"]')[1].trigger('click')
    expect(chosen.value).toBe('code')
    expect(wrapper.findAll('[role="radio"]')[1].attributes('aria-checked')).toBe('true')
    expect(wrapper.findAll('[role="radio"]')[0].attributes('aria-checked')).toBe('false')
    wrapper.unmount()
  })

  it('a disabled card cannot be picked', async () => {
    const { wrapper, chosen } = mountGroup({ disabledSecond: true })
    await wrapper.findAll('[role="radio"]')[1].trigger('click')
    expect(chosen.value).toBeNull()
    wrapper.unmount()
  })

  it('stacks on a narrow width: the tracks are fluid with a minimum, not fixed columns', () => {
    const { wrapper } = mountGroup()
    expect(wrapper.find('[data-slot="choice-cards"]').classes().join(' ')).toContain('minmax(min(100%,9rem),1fr)')
    wrapper.unmount()
  })
})

describe('ChoiceCards stacked and the title slot', () => {
  it('stacked puts the cards one under another', () => {
    const wrapper = mount(ChoiceCards, { props: { stacked: true, label: 'Way' } })
    expect(wrapper.classes()).toContain('grid-cols-1')
    expect(wrapper.classes().join(' ')).not.toContain('minmax')
  })

  it('the title slot replaces the title text', () => {
    const wrapper = mount(ChoiceCard, { props: { title: 'Plain' }, slots: { title: '<b data-rich>Rich</b>' } })
    expect(wrapper.find('[data-rich]').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('Plain')
  })
})

describe('ChoiceCard option variant', () => {
  it('is left-aligned with a radio dot, and keeps the title and the line', () => {
    const wrapper = mount(ChoiceCard, {
      props: { title: 'Simple', description: 'Spending', variant: 'option', selected: true },
    })
    expect(wrapper.classes()).toContain('text-left')
    expect(wrapper.find('[data-choice-marker]').exists()).toBe(true)
    expect(wrapper.text()).toContain('Simple')
    expect(wrapper.text()).toContain('Spending')
  })

  it('the tile has no dot', () => {
    expect(
      mount(ChoiceCard, { props: { title: 'QR' } })
        .find('[data-choice-marker]')
        .exists(),
    ).toBe(false)
  })
})
