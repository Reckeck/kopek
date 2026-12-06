import { type App, expect, test } from '../harness/app'

const ROUTER = `document.querySelector('#app').__vue_app__.config.globalProperties.$router`
const WIDTHS = [1280, 390] as const
const STORED_RATE = `const { call } = await import('/src/shared/api/ipc.ts'); return Number((await call('get_settings')).savings_rate)`

async function openPlan(app: App, width: (typeof WIDTHS)[number]) {
  await app.unlock({ locale: 'en' })
  await app.at('/money', { width })
  await app.page.eval(`await ${ROUTER}.push('/money?sheet=plan'); return true`)
  await app.waitFor(
    `return document.querySelector('[data-overlay="budget-plan"] [data-plan-preview]') !== null`,
    'the preview',
  )
  if (width === 390) await app.click('[data-plan-summary]')
  await app.waitFor(`return document.querySelector('[data-plan-chart-plot] canvas') !== null`, 'the projection chart')
}

const afterRow = (key: string) =>
  `return document.querySelector('[data-plan-after-row="${key}"]')?.textContent.replace(/\\s+/g, ' ').trim() ?? ''`

for (const width of WIDTHS) {
  test(`a changed share shows was → will be and is stored only by Apply at ${width}`, async ({ app }) => {
    await openPlan(app, width)
    const stored = await app.page.eval<number>(STORED_RATE)
    expect(await app.exists('[data-plan-preview][data-changed]')).toBe(false)
    expect(await app.exists('[data-plan-after-hint]')).toBe(true)
    const before = await app.page.eval<string>(afterRow('put_aside'))

    // The mock keeps what an earlier test applied: the new share is one the vault does not have.
    const share = stored === 0.25 ? 40 : 25
    await app.type('[data-savings-share]', String(share))
    await app.waitFor(
      `return document.querySelector('[data-plan-preview][data-changed]') !== null`,
      'the draft previewed',
    )
    await app.waitFor(
      `return document.querySelector('[data-plan-after-row="put_aside"][data-changed]') !== null`,
      'put aside changed',
    )
    expect(await app.page.eval<string>(afterRow('put_aside'))).not.toBe(before)
    expect(await app.exists('[data-plan-after-row="per_day"][data-changed]')).toBe(true)
    expect(await app.exists('[data-plan-after-row="fixed"][data-changed]')).toBe(false)
    expect(await app.exists('[data-plan-low]')).toBe(true)
    expect(await app.page.eval<number>(STORED_RATE), 'a draft stores nothing').toBe(stored)

    await app.click('[data-overlay="budget-plan"] [data-form-dialog-submit]')
    await app.waitFor(`return document.querySelector('[data-overlay="budget-plan"]') === null`, 'the dialog closed')
    expect(await app.page.eval<number>(STORED_RATE)).toBe(share / 100)
  })
}

test('Cancel drops the draft, and a wrong share is named under its field on Apply', async ({ app }) => {
  await openPlan(app, 1280)
  const stored = await app.page.eval<number>(STORED_RATE)
  await app.type('[data-savings-share]', '140')
  await app.click('[data-overlay="budget-plan"] [data-form-dialog-submit]')
  await app.waitFor(
    `return document.querySelector('[data-overlay="budget-plan"] [data-invalid]') !== null`,
    'the field error',
  )
  expect(await app.exists('[data-overlay="budget-plan"]')).toBe(true)
  expect(await app.page.eval<number>(STORED_RATE)).toBe(stored)

  await app.type('[data-savings-share]', stored === 0.3 ? '35' : '30')
  await app.waitFor(
    `return document.querySelector('[data-plan-preview][data-changed]') !== null`,
    'the draft previewed',
  )
  await app.clickText('[data-overlay="budget-plan"] footer button', 'Cancel')
  await app.waitFor(`return document.querySelector('[data-overlay="budget-plan"]') === null`, 'the dialog closed')
  expect(await app.page.eval<number>(STORED_RATE)).toBe(stored)

  await app.page.eval(`await ${ROUTER}.push('/money?sheet=plan'); return true`)
  await app.waitFor(`return document.querySelector('[data-savings-share]') !== null`, 'the plan again')
  expect(Number(await app.value('[data-savings-share]'))).toBeCloseTo(stored * 100)
})

test('the account picker narrows the projection to one account', async ({ app }) => {
  await openPlan(app, 1280)
  const low = `return document.querySelector('[data-plan-low]').textContent.replace(/\\s+/g, ' ').trim()`
  const whole = await app.page.eval<string>(low)
  await app.click('#plan-account')
  await app.waitFor(`return document.querySelectorAll('[data-tree-row]').length > 1`, 'the accounts')
  await app.page.eval(
    `[...document.querySelectorAll('[data-tree-row]')].find((row) => /Наличные/.test(row.textContent)).click(); return true`,
  )
  await app.waitFor(
    `return document.querySelector('[data-plan-low]').textContent.replace(/\\s+/g, ' ').trim() !== ${JSON.stringify(whole)}`,
    'another lowest point',
  )
})
