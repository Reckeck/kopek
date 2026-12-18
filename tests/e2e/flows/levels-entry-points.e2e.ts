import { afterEach } from 'vitest'

import { type App, connect, expect, test } from '../harness/app'
import { reveal } from '../harness/review'
import { URL_OF } from '../harness/in-page'

/**
 * In-page entry points by level and module (spec app-levels D2, D7): at the simple level with the modules off Home has no
 * forecast, no month pace tile and no taxes block, the calculator saves no scenarios, a picked operation cannot start a
 * chain, the budget settings list no envelopes and no sub-account is offered; an envelope the vault already has keeps
 * its part (D2); the advanced level brings every entry back.
 */
const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const RUB = `{ symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }`

afterEach(async () => {
  const app = await connect()
  try {
    await app.page.eval(`
      ${URL_OF}
      const { calculatorOpen } = await import(urlOf('shared/lib/tools.ts'))
      calculatorOpen.value = false
      const { mockEnvelopes } = await import(urlOf('shared/api/mock/catalog.ts'))
      mockEnvelopes.length = 0
      const { useSettingsStore } = await import(urlOf('shared/store/settings.ts'))
      await useSettingsStore().updateVault({ ui_level: 'advanced', business_module_off: false, property_module_off: false })
      return true`)
  } finally {
    await app.close()
  }
})

async function setLevel(app: App, level: 'simple' | 'advanced') {
  await app.page.eval(`
    ${URL_OF}
    const { useSettingsStore } = await import(urlOf('shared/store/settings.ts'))
    await useSettingsStore().updateVault(${JSON.stringify({ ui_level: level, business_module_off: level === 'simple', property_module_off: level === 'simple' })})
    return true`)
}

const present = (app: App, selector: string) =>
  app.page.eval<boolean>(`return document.querySelector('${selector}') !== null`)

async function setUpTaxes(app: App) {
  await app.page.eval(`${CALL}
    await call('update_tax_settings', { input: { enabled: true, regime: 'usn_income',
      reserve: { enabled: true, percent: '6', extra_percent: '1', extra_threshold: '300000' } } })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return true`)
}

/** «Копилки» opened from the plan: the «Без цели» button (envelopes) follows the level. */
async function openPots(app: App) {
  await app.click('[data-plan-pots-open]')
  await app.waitFor(
    `return document.querySelector('[data-overlay="budget-goals"] [data-pot-new]') !== null`,
    '«Копилки»',
  )
}
async function closePots(app: App) {
  await app.press('Escape')
  await app.waitFor(`return document.querySelector('[data-overlay="budget-goals"]') === null`, '«Копилки» closed')
}

async function openPlan(app: App) {
  await app.page.eval(
    `await document.querySelector('#app').__vue_app__.config.globalProperties.$router.push('/money?sheet=plan'); return true`,
  )
  await app.waitFor(
    `return document.querySelector('[data-budget-plan] [data-plan-set-aside]') !== null`,
    'the plan sheet',
  )
}

test('Home: no forecast, pace tile or taxes block at the simple level; the advanced level brings them back', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  await setUpTaxes(app)
  await app.at('/', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-home-card="forecast"]') !== null`, 'the forecast')
  await app.waitFor(`return document.querySelector('[data-home-card="taxes"]') !== null`, 'the taxes block')
  expect(await present(app, '[data-home-tile="low"]')).toBe(true)

  await setLevel(app, 'simple')
  await app.waitFor(`return document.querySelector('[data-home-card="forecast"]') === null`, 'no forecast')
  expect(await present(app, '[data-home-card="taxes"]')).toBe(false)
  expect(await present(app, '[data-home-tile="low"]')).toBe(false)
  expect(await present(app, '[data-home-tile="today"]')).toBe(true)
  expect(await present(app, '[data-home-tile="next"]')).toBe(true)
  const layoutRows = await app.page.eval<string[]>(
    `return [...document.querySelectorAll('[data-home-block]')].map((block) => block.dataset.homeBlock)`,
  )
  expect(layoutRows).not.toContain('forecast')
  expect(layoutRows).not.toContain('taxes')

  await setLevel(app, 'advanced')
  await app.waitFor(`return document.querySelector('[data-home-card="forecast"]') !== null`, 'the forecast again')
  await app.waitFor(`return document.querySelector('[data-home-card="taxes"]') !== null`, 'the taxes again')
})

test('Budget and calculator: no envelopes, scenarios or sub-accounts at the simple level; an existing envelope stays', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  await setUpTaxes(app)
  await setLevel(app, 'simple')

  await app.at('/money/review', { width: 1280 })
  await reveal(app, '[data-review-capital] [data-review-capital-figures]', 'the review capital')
  expect(await present(app, '[data-review-taxes-board]')).toBe(false)
  await app.at('/money', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-bar="plan"]') !== null`, 'the budget head')
  await openPlan(app)
  expect(await present(app, '[data-savings-share]')).toBe(true)
  expect(await present(app, '[data-plan-carry]')).toBe(false)
  await openPots(app)
  expect(await present(app, '[data-pot-plain]')).toBe(false)
  await closePots(app)
  await app.press('Escape')

  await app.page.eval(`${URL_OF}
    const { openCalculator } = await import(urlOf('shared/lib/tools.ts'))
    openCalculator()
    return true`)
  await app.waitFor(`return document.querySelector('[data-calculator]') !== null`, 'the calculator')
  expect(await present(app, '[data-calc-saved]')).toBe(false)
  expect(await present(app, '[data-calc-goal]')).toBe(true)
  await app.page.eval(`${URL_OF}
    const { calculatorOpen } = await import(urlOf('shared/lib/tools.ts'))
    calculatorOpen.value = false
    return true`)
  await app.waitFor(`return document.querySelector('[data-calculator]') === null`, 'the calculator closed')

  await app.page.eval(`${URL_OF} ${CALL}
    const { mockStores } = await import(urlOf('shared/api/mock/demo.ts'))
    const card = mockStores.find((store) => store.name === 'Карта RUB')
    await call('create_envelope', { input: { store_id: card.id, name: 'Отпуск', asset: ${RUB}, target: null, goal_id: null } })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return true`)
  await app.at('/money', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-bar="plan"]') !== null`, 'the budget head')
  await openPlan(app)
  await openPots(app)
  await app.waitFor(
    `return document.querySelector('[data-pot-plain]') !== null`,
    'the pot button of an existing envelope',
  )
  await closePots(app)
  await app.press('Escape')

  await setLevel(app, 'advanced')
  await app.at('/money/review', { width: 1280 })
  await reveal(app, '[data-review-taxes-board]', 'the taxes entry again')
  await app.at('/money', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-bar="plan"]') !== null`, 'the budget head again')
  await openPlan(app)
  expect(await present(app, '[data-plan-carry]')).toBe(true)
})

test('Operations: a picked row cannot start a chain at the simple level', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await setLevel(app, 'simple')
  await app.at('/money/operations', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-tx-select]') !== null`, 'a row to pick')
  await app.click('[data-tx-select]')
  await app.waitFor(`return document.querySelector('[data-tx-bulk]') !== null`, 'the bulk bar')
  expect(await present(app, '[data-tx-bulk-export]')).toBe(true)
  expect(await present(app, '[data-tx-bulk-chain]')).toBe(false)

  await setLevel(app, 'advanced')
  await app.waitFor(`return document.querySelector('[data-tx-bulk-chain]') !== null`, 'the chain button again')
})
