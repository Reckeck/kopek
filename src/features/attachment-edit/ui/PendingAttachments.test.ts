import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'

import type { PendingAttachment } from '../lib/pending-attachment'
import PendingAttachments from './PendingAttachments.vue'

/** The picker under a parent that owns the list, as in the forms. */
function render(pages: boolean) {
  const list = ref<PendingAttachment[]>([])
  const wrapper = mount(
    defineComponent(
      () => () =>
        h(PendingAttachments, {
          pages,
          modelValue: list.value,
          'onUpdate:modelValue': (next: PendingAttachment[]) => (list.value = next),
        }),
    ),
  )
  const pick = async (...names: string[]) => {
    const input = wrapper.find('[data-pending-input]')
    Object.defineProperty(input.element, 'files', {
      configurable: true,
      value: names.map((name) => new File(['body'], name)),
    })
    await input.trigger('change')
  }
  return { list, wrapper, pick }
}
const names = (list: PendingAttachment[]) => list.map((item) => (item.kind === 'file' ? item.name : item.url))

describe('PendingAttachments', () => {
  it('keeps every file picked at once, and the ones picked before', async () => {
    const { list, pick } = render(false)
    await pick('one.png', 'two.png')
    await vi.waitFor(() => expect(names(list.value)).toEqual(['one.png', 'two.png']))
    await pick('three.pdf')
    await vi.waitFor(() => expect(names(list.value)).toEqual(['one.png', 'two.png', 'three.pdf']))
  })

  it('pages are files only: no link button', () => {
    expect(render(true).wrapper.findAll('button')).toHaveLength(1)
    expect(render(false).wrapper.findAll('button')).toHaveLength(2)
  })
})
