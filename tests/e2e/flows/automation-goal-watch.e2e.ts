import { type App, expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const PANEL = '[data-goal="watch"]'

async function pickFirstStore(app: App) {
  await app.click(`${PANEL} [data-goal-watch-store]`)
  await app.waitFor(`return document.querySelectorAll('[data-tree-row]:not([disabled])').length > 0`, 'the accounts')
  await app.page.eval(`document.querySelector('[data-tree-row]:not([disabled])').click(); return true`)
  await app.waitFor(`return document.querySelector('[data-tree-row]') === null`, 'the list to close')
}

// Q116 step B: «Следить» — a balance line saved as the rule scheme, a price alert opened in the same form.
test('«Следить» goal form: a balance below a line, read back; a price alert edits in place (Q116)', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/automations?new=watch', { width: 1280 })
  await app.waitFor(`return document.querySelector('${PANEL}[data-watch="balance"]') !== null`, 'the balance form')

  await app.click(`${PANEL} [data-goal-save]`)
  await app.waitFor(
    `return document.querySelector('${PANEL} [aria-invalid="true"]') !== null`,
    'the missing fields marked',
  )
  await pickFirstStore(app)
  await app.type('#goal-watch-threshold', '5000')
  const name = await app.page.eval<string>(`return document.querySelector('${PANEL} [data-goal-name]').placeholder`)
  expect(name).toMatch(/^Остаток .+ < /)
  await app.click(`${PANEL} [data-goal-save]`)
  await app.waitFor(
    `${CALL} return (await call('list_workflows')).some((item) => item.name === ${JSON.stringify(name)})`,
    'the scheme saved',
  )
  const id = await app.page.eval<string>(
    `${CALL} return (await call('list_workflows')).find((item) => item.name === ${JSON.stringify(name)}).id`,
  )
  await app.at(`/automations?edit=${id}&kind=scheme`, { width: 1280 })
  await app.waitFor(
    `return document.querySelector('${PANEL}[data-watch="balance"] #goal-watch-threshold') !== null`,
    'the same form',
  )
  expect(await app.page.eval<string>(`return document.querySelector('#goal-watch-threshold').value`)).toContain('5')

  const alert = await app.page.eval<string>(`${CALL}
    const saved = await call('create_price_alert', { input: { asset: { symbol: 'BTC', name: 'Bitcoin', coingecko_id: 'bitcoin', chain: 'bitcoin', contract: null }, condition: 'above', price: '120000', currency: 'usd', active: true, repeats: false } })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return saved.id`)
  await app.at(`/automations?edit=${alert}&kind=alert`, { width: 1280 })
  await app.waitFor(
    `return document.querySelector('${PANEL}[data-watch="price"] #goal-watch-price') !== null`,
    'the price form',
  )
  await app.waitFor(`return /120/.test(document.querySelector('#goal-watch-price').value)`, 'the stored level')
  expect(await app.exists(`${PANEL} [data-goal-watch-mode]`)).toBe(false)
})
