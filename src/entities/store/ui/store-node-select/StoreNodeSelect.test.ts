import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import StoreNodeSelect from './StoreNodeSelect.vue'

const node = (id: string, name: string, path: string[]) =>
  ({
    store: { id, name, kind: 'bank', color: '', archived: false, purpose: 'everyday', binding: 'none' },
    path,
    children: [],
    balances: [],
    subtree_base: '0',
  }) as unknown as StoreTreeNode

const NODES = [node('root', 'Bank', ['Bank']), node('child', 'Card', ['Bank', 'Card'])]

/** Unmounted before the body is cleared: wiping the DOM under a live teleport made a later unmount throw. */
const mounted: { unmount: () => void }[] = []

async function open(props: { modelValue: string; emptyLabel?: string }) {
  const wrapper = mount(StoreNodeSelect, { props: { nodes: NODES, ...props }, attachTo: document.body })
  mounted.push(wrapper)
  await wrapper.find('button').trigger('click')
  await flushPromises()
  return wrapper
}

const rows = () => [...document.body.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')]

describe('StoreNodeSelect', () => {
  beforeEach(() => setActivePinia(createPinia()))
  afterEach(async () => {
    for (const wrapper of mounted.splice(0)) wrapper.unmount()
    await flushPromises()
    document.body.innerHTML = ''
  })

  it('lists a sub-account the caller passes', async () => {
    await open({ modelValue: '' })
    const text = rows().map((row) => row.textContent)
    expect(text.some((line) => line?.includes('Card'))).toBe(true)
  })

  it('clears an optional pick through the empty row', async () => {
    const wrapper = await open({ modelValue: 'child', emptyLabel: 'Nothing' })
    const clear = rows().find((row) => row.textContent?.trim() === 'Nothing')
    expect(clear).toBeDefined()
    clear?.click()
    await flushPromises()
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([''])
  })

  it('shows a sub-account by its own name under its parent and folds it away', async () => {
    await open({ modelValue: '' })
    const names = () => rows().map((row) => row.textContent?.trim() ?? '')
    expect(names().some((line) => line.startsWith('Card'))).toBe(true)
    expect(names().some((line) => line.includes('Bank · Card'))).toBe(false)
    rows()
      .find((row) => row.hasAttribute('data-tree-fold'))
      ?.click()
    await flushPromises()
    expect(names().some((line) => line.startsWith('Card'))).toBe(false)
  })

  it('folds an open parent with ← on the keyboard', async () => {
    await open({ modelValue: '' })
    const parent = rows().find((row) => row.dataset.treeOpen === 'true')
    parent?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
    await flushPromises()
    expect(rows().find((row) => row.dataset.treeKey === parent?.dataset.treeKey)?.dataset.treeOpen).toBe('false')
  })
})
