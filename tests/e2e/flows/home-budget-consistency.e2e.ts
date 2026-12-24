import { expect, test, type App } from '../harness/app'
import { fitsWidth, reveal } from '../harness/review'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`

const homeTodo = `[...document.querySelectorAll('[data-home-todo]')].find((node) => node.getAttribute('href')?.includes('bill='))`

async function billHome(app: App): Promise<{ id: string; name: string }> {
  return app.page.eval(`${CALL}
    const stores = await call('list_stores')
    const home = stores.find((store) => store.property?.utilities_pay_day === 10 && !store.archived)
    return { id: home.id, name: home.name }`)
}

async function rentedHome(app: App): Promise<{ id: string; name: string }> {
  return app.page.eval(`${CALL}
    const property = { category: 'flat', address: '', area: null, purchased_at: null, purchase_price: null, currency: 'rub', rented: true }
    const home = await call('create_store', { input: { kind: 'property', color: '', note: '', name: 'Съёмная D5', parent_id: null, property } })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return { id: home.id, name: home.name }`)
}

async function sideways(app: App, route: string): Promise<number[]> {
  const wide: number[] = []
  for (const [width, height, touch] of [
    [360, 780, true],
    [390, 844, true],
    [1440, 900, false],
  ] as const) {
    await app.at(route, { width: touch ? 390 : 1280 })
    await app.page.viewport(width, height, touch)
    await app.waitFor('return document.querySelector("main")?.textContent.length > 0', `${route} at ${width}`)
    if (!(await fitsWidth(app))) wide.push(width)
  }
  return wide
}

test('the overdue utility to-do opens the bill sheet of its home and month', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const home = await billHome(app)
  await app.at('/', { width: 1280 })
  await app.waitFor(
    `document.querySelector('[data-home-todo-more]')?.click(); return Boolean(${homeTodo})`,
    'the bill to-do',
  )
  const href = await app.page.eval<string>(`return ${homeTodo}.getAttribute('href')`)
  expect(href).toContain('/money/bills')
  expect(href).toContain(`property=${home.id}`)
  expect(href).toContain('bill=2026-12')
  await app.page.eval(`${homeTodo}.click(); return true`)
  await app.waitFor(
    `return location.pathname === '/money/bills' && location.search.includes('bill=2026-12')`,
    'the bills page',
  )
  await app.waitFor(`return Boolean(document.querySelector('[role="dialog"]'))`, 'the month sheet')
})

test('«Ближайший платёж» names the overdue bill', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const home = await billHome(app)
  await app.at('/', { width: 1280 })
  await app.waitFor(
    `return document.querySelector('[data-home-next-line]')?.textContent.includes('${home.name}')`,
    'the next payment',
  )
  const line = await app.text('[data-home-next-line]')
  expect(line).toContain('просрочен')
})

test('Home and Budget show one daily figure from the month flow', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const flow = await app.page.eval<{ perDay: string; left: string; currency: string }>(`${CALL}
    const flow = await call('get_month_flow', { month: '2026-12', basis: 'period' })
    return { perDay: flow.free.per_day, left: flow.free.left, currency: flow.currency }`)
  const daily = await app.page.eval<{ income: string; fixed: string; savings: string }>(`${CALL}
    const daily = await call('get_daily_budget')
    return { income: daily.income, fixed: daily.fixed, savings: daily.savings_plan }`)
  const groups = await app.page.eval<Record<string, string>>(`${CALL}
    const flow = await call('get_month_flow', { month: '2026-12', basis: 'period' })
    return Object.fromEntries(flow.groups.map((group) => [group.kind, group.planned]))`)
  expect(Number(daily.income)).toBeCloseTo(Number(groups.income), 1)
  expect(Number(daily.fixed)).toBeCloseTo(Number(groups.fixed), 1)
  expect(Number(daily.savings)).toBeCloseTo(Number(groups.put_aside), 1)

  const digits = (text: string) => text.replace(/[^\d]/g, '')
  const expected = digits(Math.round(Number(flow.perDay)).toLocaleString('ru-RU'))
  await app.at('/', { width: 1280 })
  await app.waitFor(`return Boolean(document.querySelector('[data-home-per-day]'))`, 'the Home daily line')
  const homeLine = await app.text('[data-home-per-day]')
  expect(homeLine).toContain('31 декабря')
  expect(digits(homeLine)).toContain(expected)
  await app.at('/', { width: 390 })
  await app.waitFor(
    `return Boolean(document.querySelector('[data-home-hero] [data-home-per-day]'))`,
    'the phone daily line',
  )
  const phoneLine = await app.text('[data-home-hero] [data-home-per-day]')
  expect(phoneLine).toContain('31 декабря')
  expect(digits(phoneLine)).toContain(expected)
  await app.at('/money', { width: 1280 })
  const overspent = Number(flow.left) < 0
  const kind = overspent ? 'over' : 'perDay'
  await app.waitFor(
    `return Boolean(document.querySelector('[data-month-hero][data-hero-kind="${kind}"]'))`,
    `the Budget ${kind} hero`,
  )
  const figure = await app.text('[data-month-hero] [data-hero-figure]')
  const budgetExpected = overspent ? digits(Math.round(-Number(flow.left)).toLocaleString('ru-RU')) : expected
  expect(digits(figure)).toBe(budgetExpected)
})

test('unpaid utility bills and rent count as mandatory spending ahead', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const home = await billHome(app)
  const fixed = await app.page.eval<{ rows: { key: string; planned: string; status: string }[] }>(`${CALL}
    const flow = await call('get_month_flow', { month: '2026-12', basis: 'period' })
    return flow.groups.find((group) => group.kind === 'fixed')`)
  const bill = fixed.rows.find((row) => row.key === `utility:${home.id}:2026-12`)
  expect(bill).toBeTruthy()
  expect(bill?.status).toBe('overdue')
  const rate = await app.page.eval<number>(`${CALL}
    const bill = await call('get_utility_bill', { propertyId: '${home.id}', period: '2026-12' })
    return bill.lines.reduce((sum, line) => sum + Number(line.amount ?? line.estimate ?? 0) - Number(line.paid), 0)`)
  expect(Number(bill?.planned)).toBeGreaterThan(0)
  expect(Number(bill?.planned)).toBeLessThan(rate)
  await app.at('/money', { width: 1280 })
  await reveal(app, '[data-month-mandatory]', 'the mandatory block')
  const block = await app.text('[data-month-mandatory]')
  expect(block).toContain(home.name)
  expect(block).not.toMatch(/впереди\s*0\s*\$/)
})

test('a rented home is not an account of «Счета»', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const home = await rentedHome(app)
  for (const width of [1280, 390] as const) {
    await app.at('/', { width })
    await app.waitFor(
      `return Boolean(document.querySelector('[data-home-card="accounts"] a'))`,
      `the accounts at ${width}`,
    )
    const card = await app.text('[data-home-card="accounts"]')
    expect(card).not.toContain(home.name)
  }
})

test('Home, Budget and bills do not scroll sideways at 360, 390 and 1440', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  for (const route of ['/', '/money', '/money/bills?view=utilities']) {
    expect(await sideways(app, route), route).toEqual([])
  }
})
