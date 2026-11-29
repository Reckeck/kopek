import { describe, expect, it } from 'vitest'
import { nextTick, ref } from 'vue'

import { useFormValidation } from './use-form-validation'

describe('useFormValidation resetOn', () => {
  it('keeps the messages of a closing dialog and clears them on the next opening', async () => {
    const open = ref(true)
    const form = useFormValidation(() => ({ name: 'required' }), { resetOn: open })
    form.submit(() => undefined)
    expect(form.error('name')).toBe('required')
    open.value = false
    await nextTick()
    expect(form.error('name')).toBe('required')
    open.value = true
    await nextTick()
    expect(form.error('name')).toBeUndefined()
  })

  it('with several sources a closing one keeps the messages, another change resets', async () => {
    const open = ref(true)
    const step = ref(1)
    const form = useFormValidation(() => ({ name: 'required' }), { resetOn: [open, step] })
    form.submit(() => undefined)
    open.value = false
    await nextTick()
    expect(form.error('name')).toBe('required')
    step.value = 2
    await nextTick()
    expect(form.error('name')).toBeUndefined()
  })
})
