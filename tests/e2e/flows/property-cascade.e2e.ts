// Owner 13.12: a property's rent and utility items stayed behind when it was archived (invisible on «Коммунальные»,
// still holding its delete) and did not come back when it was restored. Now they follow the property.
import { expect, test, type App } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const REFRESH = `const { queryClient } = await import('/src/app/providers/query/index.ts'); await queryClient.invalidateQueries();`

interface Setup {
  home: string
  items: string[]
}

async function prepare(app: App, tag: string): Promise<Setup> {
  return app.page.eval<Setup>(`${CALL}
    const input = (name, kind, extra = {}) => ({ name, kind, color: '', note: '', parent_id: null, sub_type: null, binding: null,
      purpose: null, liability: null, contact_id: null, custody: null, property: null, secured_by: null,
      provider: null, margin: null, opening: null, card: null, ...extra })
    const home = await call('create_store', { input: input('PC Комната ${tag}', 'property', { property: { category: 'flat',
      address: '', area: null, purchased_at: null, purchase_price: null, currency: 'rub', rented: true } }) })
    const item = (name, kind) => call('create_utility_item', { input: { name, active: true, kind, currency: 'rub',
      property_id: home.id, store_id: null, category: 'utilities' } })
    const rent = await item('PC Аренда ${tag}', { housing: { amount: '25000', due_day: 5, deposit: null, deposit_settled: false } })
    const water = await item('PC Вода ${tag}', { static: { amount: '600' } })
    ${REFRESH}
    return { home: home.id, items: [rent.id, water.id] }`)
}

const activeItems = (app: App, setup: Setup) =>
  app.page.eval<boolean[]>(`${CALL}
    const items = await call('list_utility_items')
    return ${JSON.stringify(setup.items)}.map((id) => items.find((item) => item.id === id)?.active ?? null)`)

test('archive and restore take the items along, and «Коммунальные» shows them in both states', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const setup = await prepare(app, 'arc')
  await app.page.eval(
    `${CALL} await call('archive_store', { id: ${JSON.stringify(setup.home)}, archived: true }); ${REFRESH} return true`,
  )
  expect(await activeItems(app, setup)).toEqual([false, false])

  await app.at('/money/upcoming?view=utilities', { width: 390, theme: 'dark' })
  await app.waitFor(`return document.querySelector('[data-utilities-archived]') !== null`, 'the archived block')
  expect(await app.text('[data-utilities-archived]')).toContain('PC Комната arc')
  expect(await app.text('[data-utilities-page]')).not.toContain('Коммунальных счетов пока нет')

  await app.clickText('[data-utilities-archived-home]', 'PC Комната arc')
  await app.waitFor(`return location.pathname === '/stores/${setup.home}'`, 'the property page')
  await app.waitFor(`return document.querySelector('[data-account-restore]') !== null`, 'the restore button')
  await app.click('[data-account-restore]')
  await app.waitFor(`return document.querySelector('[data-account-restore]') === null`, 'restored')
  expect(await activeItems(app, setup)).toEqual([true, true])

  await app.at('/money/upcoming?view=utilities', { width: 390, theme: 'dark' })
  await app.waitFor(`return document.querySelector('[data-utility-bill-card]') !== null`, 'the bill card')
  expect(await app.exists('[data-utilities-archived]')).toBe(false)
  await app.screenshot('property-cascade-utilities-restored-390-dark')
})

test('a property with only its own items deletes with them, and the payments stay', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const setup = await prepare(app, 'del')
  await app.at(`/stores/${setup.home}`, { width: 390, theme: 'dark' })
  await app.waitFor(`return document.querySelector('[data-account-delete]') !== null`, 'the delete row')
  await app.page.eval(
    `document.querySelector('[data-account-delete]').scrollIntoView({ block: 'center' }); return true`,
  )
  await app.click('[data-account-delete]')
  await app.waitFor(`return document.querySelector('[data-store-links-going]') !== null`, 'the items going with it')
  expect(await app.text('[data-store-links-going]')).toContain('Удалятся вместе с ним')
  expect(await app.text('[data-store-links-going]')).toContain('PC Аренда del')
  expect(await app.text('[data-store-links-going]')).toContain('PC Вода del')
  expect(await app.text('[data-store-links-own]')).toContain('платежи останутся обычными операциями')
  expect(await app.exists('[data-store-links]')).toBe(false)
  await app.screenshot('property-cascade-delete-dialog-390-dark')

  await app.click('[data-confirm-action]')
  await app.waitFor(`return location.pathname !== '/stores/${setup.home}'`, 'left the deleted property')
  expect(await activeItems(app, setup)).toEqual([null, null])
})
