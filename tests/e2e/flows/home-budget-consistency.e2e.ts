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
  expect(href).toContain('/money/upcoming')
  expect(href).toContain(`property=${home.id}`)
  expect(href).toContain('bill=2026-12')
  await app.page.eval(`${homeTodo}.click(); return true`)
  await app.waitFor(
    `return location.pathname === '/money/upcoming' && location.search.includes('bill=2026-12')`,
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

test('Home’s first widget tells the story of the Budget month headline', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const flow = await app.page.eval<{ left: string; perDay: string | null; paceDelta: string | null }>(`${CALL}
    const flow = await call('get_month_flow', { month: '2026-12', basis: 'period' })
    return { left: flow.free.left, perDay: flow.free.per_day, paceDelta: flow.free.pace_delta }`)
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
  const money = (value: number) => digits(Math.round(Math.abs(value)).toLocaleString('ru-RU'))
  const left = Number(flow.left)
  const over = left < 0
  let tone = 'pace'
  if (over) tone = 'short'
  else if (Number(flow.paceDelta ?? 0) < 0) tone = 'tight'
  const figure = over ? '0' : money(Number(flow.perDay ?? flow.left))

  await app.at('/money', { width: 1280 })
  await app.waitFor(`return Boolean(document.querySelector('[data-month-hero] [data-hero-figure]'))`, 'the headline')
  const kind = await app.page.eval<string>(`return document.querySelector('[data-month-hero]').dataset.heroKind`)
  expect(kind).toBe(over ? 'over' : 'perDay')
  const budgetFigure = digits(await app.text('[data-month-hero] [data-hero-figure]'))
  expect(budgetFigure).toBe(over ? money(left) : figure)
  if (!over) expect(digits(await app.text('[data-month-hero] [data-hero-total]'))).toBe(money(left))

  await app.at('/', { width: 1280 })
  await app.waitFor(`return Boolean(document.querySelector('[data-home-tile="today"] [data-home-total]'))`, 'the tile')
  expect(
    await app.page.eval<string>(`return document.querySelector('[data-home-tile="today"]').dataset.heroTone`),
  ).toBe(tone)
  expect(digits(await app.text('[data-home-today-figure]'))).toBe(figure)
  const tileLine = await app.text('[data-home-tile="today"] [data-home-total]')
  expect(tileLine).not.toContain('−')
  expect(digits(tileLine)).toContain(money(left))
  expect(tileLine).toContain(over ? 'перерасход' : '31 декабря')

  await app.at('/', { width: 390 })
  await app.waitFor(`return Boolean(document.querySelector('[data-home-hero] [data-home-total]'))`, 'the phone hero')
  expect(await app.page.eval<string>(`return document.querySelector('[data-home-hero]').dataset.heroTone`)).toBe(tone)
  expect(digits(await app.text('[data-home-hero-figure]'))).toBe(figure)
  const hero = await app.text('[data-home-hero]')
  expect(hero).not.toContain('−')
  expect(hero).toContain(over ? 'перерасход' : 'в темпе')
  const phoneLine = await app.text('[data-home-hero] [data-home-total]')
  expect(phoneLine).toContain('31 декабря')
  expect(digits(phoneLine)).toContain(money(left))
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
  for (const route of ['/', '/money', '/money/upcoming?view=utilities']) {
    expect(await sideways(app, route), route).toEqual([])
  }
})

test('Home’s first widget asks for income when the month has none to plan from', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const pool = await app.page.eval<string | null>(`${CALL}
    for (const automation of await call('list_automations')) await call('delete_automation', { id: automation.id })
    const flow = await call('get_month_flow', { month: '2026-12', basis: 'period' })
    const ids = flow.groups.find((group) => group.kind === 'income').rows.flatMap((row) => row.tx_ids ?? [])
    if (ids.length > 0) await call('delete_transactions', { ids })
    const after = await call('get_month_flow', { month: '2026-12', basis: 'period' })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return after.free.pool`)
  expect(pool).toBeNull()

  await app.at('/', { width: 390 })
  await app.waitFor(`return Boolean(document.querySelector('[data-home-hero] [data-home-set-income]'))`, 'the ask')
  expect(await app.page.eval<string>(`return document.querySelector('[data-home-hero]').dataset.heroTone`)).toBe('none')
  expect(await app.text('[data-home-hero-no-income]')).toBe('Доход на месяц не задан')
  expect(
    await app.page.eval<string>(`return document.querySelector('[data-home-set-income]').getAttribute('href')`),
  ).toContain('new=salary')
  expect(await fitsWidth(app)).toBe(true)

  await app.at('/', { width: 1280 })
  await app.waitFor(
    `return Boolean(document.querySelector('[data-home-tile="today"] [data-home-set-income]'))`,
    'the tile',
  )
  expect(
    await app.page.eval<string>(`return document.querySelector('[data-home-tile="today"]').dataset.heroTone`),
  ).toBe('none')
})
