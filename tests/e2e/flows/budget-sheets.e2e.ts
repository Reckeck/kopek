import { expect, test } from '../harness/app'

const ROUTER = `document.querySelector('#app').__vue_app__.config.globalProperties.$router`
const WIDTHS = [1280, 390] as const

const openSheet = (kind: string) => `await ${ROUTER}.push('/money?sheet=${kind}'); return true`

/** Every limit of the demo vault deleted, so every spending category is offered a limit. */
const dropLimits = `const { call } = await import('/src/shared/api/ipc.ts')
  for (const budget of await call('list_budgets')) await call('delete_budget', { id: budget.id })
  const { queryClient } = await import('/src/app/providers/query/index.ts')
  await queryClient.invalidateQueries()
  return true`

for (const width of WIDTHS) {
  test(`the limits sheet opens with the total, the limits and the fill buttons at ${width}`, async ({ app }) => {
    await app.unlock({ locale: 'en' })
    await app.at('/money', { width })
    await app.page.eval(openSheet('limits'))
    await app.waitFor(
      `return document.querySelector('[data-overlay="budget-limits"] [data-limit-row]') !== null`,
      'a limit row',
    )
    expect(await app.exists('[data-limits-total] [data-limit-total-amount]')).toBe(true)
    await app.waitFor(`return document.querySelector('[data-no-limit-row]') !== null`, 'a category without a limit')
    expect(await app.exists('[data-limits-fill="last"]')).toBe(true)
    expect(await app.exists('[data-limits-fill="average"]')).toBe(true)
  })

  test(`the plan dialog shows the sections and what the plan gives at ${width}`, async ({ app }) => {
    await app.unlock({ locale: 'en' })
    await app.at('/money', { width })
    await app.page.eval(openSheet('plan'))
    await app.waitFor(
      `return document.querySelector('[data-overlay="budget-plan"] [data-plan-set-aside]') !== null`,
      'the plan',
    )
    await app.waitFor(`return document.querySelector('[data-plan-preview]') !== null`, 'what the plan gives')
    expect(await app.exists('[data-savings-share]')).toBe(true)
  })

  test(`«Копилки» lists the pots with their currencies and actions at ${width}`, async ({ app }) => {
    await app.unlock({ locale: 'en' })
    await app.at('/money', { width })
    await app.page.eval(openSheet('goals'))
    await app.waitFor(`return document.querySelectorAll('[data-pot]').length >= 1`, 'the pots')
    const kinds = await app.page.eval<string[]>(
      `return [...document.querySelectorAll('[data-pot]')].map((row) => row.dataset.potKind)`,
    )
    expect(kinds.every((kind) => ['fund', 'goal', 'envelope'].includes(kind))).toBe(true)
    expect(kinds).toContain('goal')
    expect(await app.exists('[data-pot-kind="goal"] [data-pot-line]')).toBe(true)
    expect(await app.exists('[data-pot-kind="goal"] [data-pot-top-up]')).toBe(true)
    expect(await app.exists('[data-pots-total]')).toBe(true)
    expect(await app.exists('[data-pot-new]')).toBe(true)
  })

  test(`the plan dialog splits the put-aside between the pots at ${width}`, async ({ app }) => {
    await app.unlock({ locale: 'en' })
    await app.at('/money', { width })
    await app.page.eval(openSheet('plan'))
    await app.waitFor(`return document.querySelector('[data-plan-pots] [data-plan-pot]') !== null`, 'the rule lines')
    expect(await app.exists('[data-plan-pots-open]')).toBe(true)
    await app.click('[data-plan-pots-open]')
    await app.waitFor(
      `return document.querySelector('[data-overlay="budget-goals"] [data-pot]') !== null`,
      '«Копилки» over the plan',
    )
  })
}

test('a limit sum is edited in its row and saved when the field is left', async ({ app }) => {
  await app.unlock({ locale: 'en' })
  await app.at('/money')
  await app.page.eval(openSheet('limits'))
  await app.waitFor(`return document.querySelector('[data-limit-row] [data-limit-amount]') !== null`, 'a limit amount')
  const id = await app.page.eval<string>(`return document.querySelector('[data-limit-row]').dataset.focusRow`)
  await app.type('[data-limit-row] [data-limit-amount]', '12345')
  await app.press('Tab')
  await app.waitFor(
    `const { call } = await import('/src/shared/api/ipc.ts')
     const budgets = await call('list_budgets')
     return budgets.some((budget) => Number(budget.limit) === 12345)`,
    `the limit of ${id} saved`,
  )
})

test('«Set N» on a category without a limit creates its monthly limit', async ({ app }) => {
  await app.unlock({ locale: 'en' })
  await app.page.eval(dropLimits)
  await app.at('/money')
  await app.page.eval(openSheet('limits'))
  await app.waitFor(`return document.querySelector('[data-no-limit-row] [data-limit-set]') !== null`, 'a «Set» button')
  await app.click('[data-no-limit-row] [data-limit-set]')
  await app.waitFor(
    `const { call } = await import('/src/shared/api/ipc.ts')
     const budgets = await call('list_budgets')
     return budgets.length === 1 && budgets[0].period === 'month'`,
    'one monthly limit created',
  )
  await app.waitFor(`return document.querySelector('[data-limit-row]') !== null`, 'the limit row')
})
