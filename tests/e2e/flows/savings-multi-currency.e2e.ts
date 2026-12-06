import { type App, expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const REFRESH = `const { queryClient } = await import('/src/app/providers/query/index.ts'); await queryClient.invalidateQueries();`
const fiat = (symbol: string) =>
  `{ symbol: '${symbol}', name: '${symbol}', coingecko_id: null, chain: 'fiat', contract: null, quote: '${symbol}' }`

interface Seed {
  goal: string
  wise: string
  bangkok: string
}

/** A dollar account, a baht account and one pot that saves in both. */
async function seed(app: App, tag: string): Promise<Seed> {
  return app.page.eval<Seed>(`${CALL}
    const store = (name, asset, amount) =>
      call('create_store', { input: { kind: 'bank', color: '', note: '', name, opening: { asset, amount } } })
    const wise = await store('${tag} Wise USD', ${fiat('USD')}, '3000')
    const bangkok = await store('${tag} Bangkok Bank', ${fiat('THB')}, '80000')
    const goal = await call('create_goal', { input: {
      name: '${tag} Таиланд', active: true, target_amount: '2000', currency: 'usd',
      starts_at: new Date().toISOString(), deadline: '2027-03-01T00:00:00Z', priority: 3, monthly_commitment: null,
      scope: { store_ids: [wise.id], include_children: true }, scenario_id: null, expected_return: null,
      parts: [{ currency: 'usd', target_amount: '2000' }, { currency: 'thb', target_amount: '50000' }],
    } })
    ${REFRESH}
    return { goal: goal.id, wise: wise.id, bangkok: bangkok.id }`)
}

const part = (goal: string, currency: string) => `${CALL}
  const pot = (await call('list_savings')).pots.find((entry) => entry.key === 'goal:${goal}')
  const part = pot.balances.find((entry) => entry.currency === '${currency}')`

const TOP_UP = '[data-overlay="goal-top-up"]'

async function openTopUp(app: App, pot: string) {
  await app.click(`${pot} [data-pot-top-up]`)
  await app.waitFor(`return document.querySelector('${TOP_UP} #goal-top-up-currency') !== null`, 'the top-up form')
}
async function pickBaht(app: App) {
  await app.click(`${TOP_UP} #goal-top-up-currency`)
  await app.waitFor(`return document.querySelector('[role="option"]') !== null`, "the pot's currencies")
  await app.clickText('[role="option"]', 'THB')
  await app.waitFor(
    `return /THB/i.test(document.querySelector('${TOP_UP} #goal-top-up-currency').textContent)`,
    'baht picked',
  )
}
async function send(app: App, amount: string) {
  await app.type(`${TOP_UP} #goal-top-up-amount`, amount)
  await app.click(`${TOP_UP} button[type="submit"]`)
  await app.waitFor(`return document.querySelector('${TOP_UP}') === null`, 'the form closed')
}

// Budget rework W5: one pot saves in dollars and in baht, each on its own account and with its own percent.
test('a pot saves in two currencies: topped up and given back per currency, each with its own percent', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/money', { width: 1280 })
  const made = await seed(app, 'W5a')
  const pot = `[data-pot="goal:${made.goal}"]`

  await app.click('[data-bar="goals"]')
  await app.waitFor(`return document.querySelector('${pot} [data-pot-line="thb"]') !== null`, 'the pot by currency')
  expect(await app.exists(`${pot} [data-pot-line="usd"]`)).toBe(true)

  // Dollars: the pot's own account is offered at once.
  await openTopUp(app, pot)
  await send(app, '820')
  await app.waitFor(`${part(made.goal, 'usd')}; return Number(part.saved) === 820`, '820 $ in the pot')

  // Baht: another currency, kept on another account.
  await openTopUp(app, pot)
  await pickBaht(app)
  await app.click(`${TOP_UP} #goal-top-up-account`)
  await app.waitFor(`return document.querySelector('[data-tree-row]') !== null`, 'the accounts')
  await app.clickText('[data-tree-row]', 'W5a Bangkok Bank')
  await send(app, '21000')
  await app.waitFor(`${part(made.goal, 'thb')}; return Number(part.saved) === 21000`, '21 000 ฿ in the pot')

  const state = await app.page.eval<{ usd: number; thb: number; place: string }>(
    `${part(made.goal, 'usd')}
     const baht = pot.balances.find((entry) => entry.currency === 'thb')
     return { usd: Number(part.pct), thb: Number(baht.pct), place: baht.places[0].store_id }`,
  )
  expect(state).toEqual({ usd: 41, thb: 42, place: made.bangkok })
  await app.waitFor(
    `return /21.000/.test(document.querySelector('${pot} [data-pot-line="thb"]').textContent)`,
    'the baht line of the row',
  )

  // «Вернуть» takes from the currency picked; its account is the one the baht are kept on.
  await openTopUp(app, pot)
  await app.page.eval(
    `const tab = [...document.querySelectorAll('${TOP_UP} [data-goal-money-way] button')].find((el) => /Вернуть/.test(el.textContent))
     tab.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })); tab.focus(); return true`,
  )
  await app.waitFor(
    `return /Вернуть/.test(document.querySelector('${TOP_UP} button[type="submit"]').textContent)`,
    '«Вернуть» picked',
  )
  await pickBaht(app)
  await send(app, '1000')
  await app.waitFor(`${part(made.goal, 'thb')}; return Number(part.saved) === 20000`, '1 000 ฿ given back')
  expect(await app.page.eval<number>(`${part(made.goal, 'usd')}; return Number(part.saved)`)).toBe(820)
})

test('the pot form adds a currency with «+ Валюта» and asks for its sum', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/money', { width: 1280 })
  const made = await seed(app, 'W5b')
  const pot = `[data-pot="goal:${made.goal}"]`
  await app.click('[data-bar="goals"]')
  await app.waitFor(`return document.querySelector('${pot} [data-pot-edit]') !== null`, 'the pot')
  await app.click(`${pot} [data-pot-edit]`)
  await app.waitFor(
    `return document.querySelectorAll('[data-overlay="goal"] [data-goal-part]').length === 1`,
    'the baht part',
  )
  await app.click('[data-goal-part-add]')
  await app.waitFor(`return document.querySelectorAll('[data-goal-part]').length === 2`, 'a new currency row')
  await app.click('[data-overlay="goal"] [data-wizard-save]')
  await app.waitFor(
    `return document.querySelector('[data-goal-parts] [data-invalid]') !== null`,
    'the blank currency refused under the field',
  )
  await app.page.eval(`[...document.querySelectorAll('[data-goal-part-remove]')].at(-1).click(); return true`)
  await app.waitFor(`return document.querySelectorAll('[data-goal-part]').length === 1`, 'the row removed')
  await app.click('[data-overlay="goal"] [data-wizard-save]')
  await app.waitFor(`return document.querySelector('[data-overlay="goal"]') === null`, 'the pot saved')
  const parts = await app.page.eval<string[]>(
    `${CALL} return (await call('list_goals')).find((goal) => goal.id === '${made.goal}').parts.map((item) => item.currency)`,
  )
  expect(parts).toEqual(['usd', 'thb'])
})

test('the plan gives a pot its share of the put-aside and stores the rule on «Применить»', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/money', { width: 1280 })
  const made = await seed(app, 'W5c')
  const key = `goal:${made.goal}`
  await app.click('[data-bar="plan"]')
  await app.waitFor(`return document.querySelector('[data-plan-pot="${key}"]') !== null`, "the pot's rule line")
  await app.type(`[data-plan-pot="${key}"] input`, '50')
  await app.waitFor(`return document.querySelector('[data-plan-goal-pot="${key}"]') !== null`, 'what the pot gets')
  await app.click('[data-overlay="budget-plan"] button[type="submit"]')
  await app.waitFor(`return document.querySelector('[data-overlay="budget-plan"]') === null`, 'the plan applied')
  const line = await app.page.eval<{ share: string | null; planned: number; aside: number }>(
    `${CALL} const list = await call('list_savings')
     const pot = list.pots.find((entry) => entry.key === '${key}')
     return { share: list.rule.pots.find((entry) => entry.pot === '${key}')?.share ?? null, planned: Number(pot.month_planned), aside: Number(list.put_aside) }`,
  )
  expect(line.share).toBe('50')
  expect(line.planned).toBeCloseTo(line.aside / 2, 0)
})
