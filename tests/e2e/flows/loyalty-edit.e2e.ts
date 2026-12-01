// A bonus account's settings have «Программа лояльности»: its points, their worth and unit are changed in a form and
// saved with set_loyalty_info; a symbol another programme already has is refused under the field.
import { test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`

for (const width of [1280, 390] as const) {
  test(`the loyalty programme is edited at ${width}`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await app.at('/', { width })
    const symbol = `E2E${width}`
    const id = await app.page.eval<string>(`${CALL}
      const store = await call('create_loyalty_program', { input: { name: 'Программа ${width}', color: '#db2777', contact_id: null, info: {
        points_symbol: ${JSON.stringify(symbol)}, point_value: '1', currency: 'rub', expires_at: null, expiring_points: null,
        login: null, source_store_ids: [], unit: 'points' } } })
      return store.id`)
    await app.at(`/stores/${id}?view=settings`, { width })
    await app.waitFor(
      `return document.querySelector('[data-tour="account-settings-loyalty"]') !== null`,
      'the programme card',
    )
    await app.clickText('[data-tour="account-settings-loyalty"] button', 'Цена')
    await app.waitFor(`return document.querySelector('[data-loyalty-form]') !== null`, 'the form')
    await app.screenshot(`loyalty-edit-${width}`)
    await app.type('#loyalty-value', '2.5')
    await app.click('[data-loyalty-save]')
    await app.waitFor(
      `${CALL} return (await call('get_store_overview', { storeId: ${JSON.stringify(id)} })).store.loyalty.point_value === '2.5'`,
      'the worth is saved',
    )
  })
}
