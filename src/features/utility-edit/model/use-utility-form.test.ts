import { flushPromises } from '@vue/test-utils'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { createPinia } from 'pinia'
import { createApp, defineComponent, h, ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { call } from '@/shared/api/ipc'
import { i18n } from '@/shared/config/i18n'

import { unitIssue } from '../lib/utility-fields'
import { type UtilityForm, provideUtilityForm } from './use-utility-form'

const PROPERTY = {
  id: 'flat',
  name: 'Аренда 502',
  kind: 'property',
  parent_id: null,
  archived: false,
  currency: 'thb',
  property: null,
}
const CASH = {
  id: 'cash',
  name: 'Cash',
  kind: 'cash',
  parent_id: null,
  archived: false,
  currency: 'thb',
  property: null,
}
const node = (store: object) => ({ store, children: [], depth: 0 })

function answer(cmd: string): unknown {
  if (cmd === 'get_store_tree') return [node(PROPERTY), node(CASH)]
  if (cmd === 'list_utility_items') return []
  if (cmd === 'preview_utility_formula') return { amount: '4500', issue: null }
  return null
}

/** The sheet's form as a page opened at `?item=new` mounts it: already open (Q89). */
async function mountOpen(): Promise<UtilityForm> {
  let state: UtilityForm | undefined
  const app = createApp(
    defineComponent({
      setup() {
        state = provideUtilityForm({ item: null, propertyId: 'flat' }, ref(true))
        return () => h('div')
      },
    }),
  )
  app.use(createPinia())
  app.use(i18n)
  app.use(VueQueryPlugin, { queryClient: new QueryClient() })
  app.mount(document.createElement('div'))
  await flushPromises()
  if (!state) throw new Error('not mounted')
  return state
}

describe('utility item form', () => {
  beforeEach(() => {
    vi.mocked(call).mockReset()
    vi.mocked(call).mockImplementation(async (cmd: string) => answer(cmd) as never)
  })

  it('fills itself when it mounts open: the property and its currency are set', async () => {
    const form = await mountOpen()
    expect(form.propertyId.value).toBe('flat')
    expect(form.currency.value).toBe('thb')
  })

  it('saves a meter priced by a formula with the tariff left at 0', async () => {
    const form = await mountOpen()
    form.name.value = 'Электричество'
    form.unit.value = 'кВт·ч'
    form.meterMode.value = 'formula'
    form.formula.value = '(показание - предыдущее) * 4.5 * 10'
    form.tariff.value = ''
    await flushPromises()
    const saved = vi.fn()
    expect(form.form.submit(saved)).toBe(true)
    expect(saved).toHaveBeenCalled()
    expect(form.currentInput()).toMatchObject({
      currency: 'thb',
      property_id: 'flat',
      kind: { metered: { tariff: '0' } },
    })
  })

  it('refuses a bare number as the unit with a hint about the tariff', async () => {
    const form = await mountOpen()
    form.name.value = 'Свет'
    form.unit.value = '157.50'
    form.tariff.value = '6'
    expect(form.form.submit(vi.fn())).toBe(false)
    expect(form.form.error('unit')).toBe('Единица — например, кВт·ч; цену укажите в «Тариф»')
  })

  it('takes the paying wallet currency first', async () => {
    vi.mocked(call).mockImplementation(
      async (cmd: string) =>
        (cmd === 'get_store_tree' ? [node(PROPERTY), node({ ...CASH, currency: 'usd' })] : answer(cmd)) as never,
    )
    const form = await mountOpen()
    form.storeId.value = 'cash'
    await flushPromises()
    expect(form.currency.value).toBe('usd')
  })
})

describe('unitIssue', () => {
  it('flags only bare numbers', () => {
    for (const unit of ['157.50', '6,5', ' 42 ']) expect(unitIssue(unit)).toBe(true)
    for (const unit of ['кВт·ч', 'м³', 'ед.', '', 'm3']) expect(unitIssue(unit)).toBe(false)
  })
})
