// T84 (spec redesign-b B3): a category's «Период по умолчанию» is set in its editor, the preview says what it gives
// today, and quick add in the category fills «За что» with it.
import { afterEach } from 'vitest'

import { connect, expect, test, type App } from '../harness/app'
import { URL_OF } from '../harness/in-page'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const EDITOR = '[data-overlay="category-edit"]'
const QUICK = '[data-overlay="quick-add"]'
const OPEN = `${URL_OF}
  const { openQuickAdd } = await import(urlOf('shared/lib/quick-add.ts'));`

const salaryRule = (app: App) =>
  app.page.eval<string>(
    `${CALL} return JSON.stringify((await call('list_categories')).find((entry) => entry.key === 'salary')?.period_rule ?? null)`,
  )

afterEach(async () => {
  const app = await connect()
  try {
    await app.page.eval(`${CALL}
      const { quickAddOpen } = await import('/src/shared/lib/quick-add.ts'); quickAddOpen.value = false
      await call('update_category', { input: { key: 'salary', name: null, group: 'income', essential: null, passive: null, clear_period_rule: true } })
      return true`)
  } finally {
    await app.close()
  }
})

test('«за прошлый месяц» on a category previews today’s period and fills quick add’s chip', async ({ app }) => {
  await app.unlock()
  await app.at('/money/categories?category=salary', { width: 1280 })
  await app.click('[data-category-edit]')
  await app.waitFor(
    `return document.querySelector('${EDITOR} [data-period-rule-choice]') !== null`,
    'the period rule row',
  )
  expect(await app.text(`${EDITOR} [data-period-rule-preview]`)).not.toContain('Today')

  await app.click(`${EDITOR} [data-period-rule-choice]`)
  await app.clickText('[data-overlay="option-picker"] button', '^for last month')
  await app.waitFor(
    `return /Today this is: for \\w{3}/.test(document.querySelector('${EDITOR} [data-period-rule-preview]')?.textContent ?? '')`,
    'the preview of today’s period',
  )
  await app.click(`button[form="category-edit"]`)
  await app.waitFor(`return document.querySelector('${EDITOR}') === null`, 'the editor to close')
  expect(JSON.parse(await salaryRule(app))).toBe('prev_month')

  await app.page.eval(`${OPEN}
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries({ queryKey: ['categories'] })
    openQuickAdd({ kind: 'topup', category: 'salary', amount: '120000', note: 'T84 salary', timestamp: '2026-11-05T10:00:00Z' })
    return true`)
  await app.waitFor(
    `return (document.querySelector('${QUICK} [data-period-chip]')?.textContent ?? '').replace(/\\s+/g, ' ').includes('for Oct')`,
    'the chip filled by the category’s rule',
  )
})
