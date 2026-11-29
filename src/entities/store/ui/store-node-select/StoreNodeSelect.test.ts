import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

const phone = ref(false)
vi.mock('@/shared/lib/phone', () => ({ useIsPhone: () => phone }))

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

async function open(props: { modelValue?: string; emptyLabel?: string; multiple?: boolean; nodes?: StoreTreeNode[] }) {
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

  it('adds a second part under the wallets and shows its pick on the trigger (Q77)', async () => {
    const wrapper = mount(StoreNodeSelect, {
      props: {
        nodes: NODES,
        modelValue: '',
        variant: 'plate',
        walletsTitle: 'Mine',
        sectionTitle: 'People',
        other: { name: 'Oleg', icon: { render: () => null }, note: 'Person' },
      },
      slots: { section: '<p data-extra>extra</p>' },
      attachTo: document.body,
    })
    mounted.push(wrapper)
    expect(wrapper.find('button').text()).toContain('Oleg')
    expect(wrapper.find('button').text()).toContain('Person')
    await wrapper.find('button').trigger('click')
    await flushPromises()
    const titles = [...document.body.querySelectorAll('[data-picker-section]')].map((title) =>
      title.textContent?.trim(),
    )
    expect(titles).toEqual(['Mine', 'People'])
    expect(document.body.querySelector('[data-extra]')).not.toBeNull()
  })

  it('puts the prefix before a chip’s picked wallet, not before its empty label (Q107)', async () => {
    const props = { nodes: NODES, variant: 'chip' as const, prefix: 'Account:', emptyLabel: 'Any account' }
    const picked = mount(StoreNodeSelect, { props: { ...props, modelValue: 'child' } })
    const empty = mount(StoreNodeSelect, { props: { ...props, modelValue: '' } })
    mounted.push(picked, empty)
    expect(picked.find('button').text()).toContain('Account: Card')
    expect(empty.find('button').text().trim()).toBe('Any account')
  })

  describe.each([
    ['desktop', false],
    ['phone', true],
  ])('a parent with children on a %s', (_name, isPhone) => {
    const SUBS = [
      node('bybit', 'Bybit', ['Bybit']),
      node('futures', 'Futures', ['Bybit', 'Futures']),
      node('earn', 'Earn', ['Bybit', 'Earn']),
      node('funding', 'Funding', ['Bybit', 'Funding']),
    ]
    /** The same list as the goal dialog's: the parent and its children, plus a repeat of each child (a flattened tree). */
    const REPEATED = [...SUBS, ...SUBS.slice(1)]
    const keys = () =>
      rows()
        .filter((row) => row.dataset.treeKey)
        .map((row) => row.dataset.treeKey)

    beforeEach(() => {
      phone.value = isPhone
    })

    it.each([
      ['single', false],
      ['multiple', true],
    ])('lists every child once in %s mode', async (_mode, multiple) => {
      await open({ nodes: SUBS, multiple })
      expect(keys()).toHaveLength(4)
      expect(new Set(keys()).size).toBe(4)
    })

    it.each([
      ['single', false],
      ['multiple', true],
    ])('lists every child once in %s mode when the list repeats them', async (_mode, multiple) => {
      await open({ nodes: REPEATED, multiple })
      expect(keys()).toHaveLength(4)
    })
  })
})
