import { flushPromises, mount } from '@vue/test-utils'
import { h, ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { FormField } from '@/shared/ui/form-field'
import { TooltipProvider } from '@/shared/ui/tooltip'

import { PropertyInfo } from '.'

const coarse = ref(false)
vi.mock('@/shared/lib/phone', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useCoarsePointer: () => coarse,
}))

const TEXT = 'В чём считается расход: кВт·ч, м³, Гкал'
const mounted: { unmount(): void }[] = []
function mountInfo(info?: string) {
  const wrapper = mount(TooltipProvider, {
    slots: { default: () => [h(PropertyInfo, { label: 'Единица', for: 'unit', required: true, info })] },
    attachTo: document.body,
  })
  mounted.push(wrapper)
  return wrapper
}

describe('PropertyInfo', () => {
  afterEach(() => {
    for (const wrapper of mounted.splice(0)) wrapper.unmount()
    coarse.value = false
  })

  it('shows the label, and the ⓘ only when `info` is given', () => {
    const plain = mountInfo()
    expect(plain.get('label').text()).toContain('Единица')
    expect(plain.find('[data-field-info]').exists()).toBe(false)
    expect(mountInfo(TEXT).find('button[data-field-info]').exists()).toBe(true)
  })

  it('opens its bubble on keyboard focus, linked by aria-describedby', async () => {
    const button = mountInfo(TEXT).get('button[data-field-info]')
    await button.trigger('focus')
    await flushPromises()
    const id = button.attributes('aria-describedby')
    expect(id).toBeTruthy()
    expect(document.getElementById(id ?? '')?.textContent).toContain(TEXT)
  })

  it('opens as a popover on a tap on a touch screen', async () => {
    coarse.value = true
    const button = mountInfo(TEXT).get('button[data-field-info]')
    expect(document.getElementById(button.attributes('aria-describedby') ?? '')?.textContent).toBe(TEXT)
    await button.trigger('click')
    await flushPromises()
    expect(document.querySelector('[data-overlay="field-info"]')?.textContent).toContain(TEXT)
  })

  it('stands in for the FormField label when `info` is given', () => {
    const field = mount(TooltipProvider, {
      slots: {
        default: () => [h(FormField, { label: 'Единица', for: 'unit', info: TEXT }, () => h('input', { id: 'unit' }))],
      },
    })
    expect(field.find('[data-property-info] button[data-field-info]').exists()).toBe(true)
    expect(field.get('input').attributes('aria-describedby')).toBeUndefined()
  })
})
