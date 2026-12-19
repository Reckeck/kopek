import { type App, expect, test } from '../harness/app'
import { fitsWidth } from '../harness/review'

// A home's bill (walk 19.12): one due date for a month on the Bills card and on the home's page — the core's
// `due_at` for the utilities, the rent's own day for the rent — «просрочено» on both once it has passed, no rent owed
// for months before the rent began, one way into the month sheet, no «Показания» or «История ›» without a meter and
// no «Оплатить ЖКХ» reminder under the home's own bill card.
const CALL = "const { call } = await import('/src/shared/api/ipc.ts');"
const REFRESH =
  "const { queryClient } = await import('/src/app/providers/query/index.ts'); await queryClient.invalidateQueries();"

interface Home {
  id: string
  name: string
  previous: string
  current: string
  dueLabel: string
}

async function rentedHome(
  app: App,
  tag: string,
  options: { dueDay: number; contractMonthsAgo: number | null; water: boolean },
): Promise<Home> {
  return app.page.eval<Home>(`${CALL}
    const { currentPeriodOf, previousPeriodOf, shiftPeriod } = await import('/src/shared/lib/utility-period.ts')
    const { formatDayMonth } = await import('/src/shared/lib/format.ts')
    const today = new Date()
    const current = currentPeriodOf(today)
    const previous = previousPeriodOf(today)
    const contractFrom = ${options.contractMonthsAgo === null ? 'null' : `shiftPeriod(current, -${options.contractMonthsAgo}) + '-01'`}
    const name = 'Due home ${tag}'
    const { store } = await call('create_rented_home', { input: {
      store: { name, kind: 'property', color: '', note: '', parent_id: null, sub_type: null, binding: null, purpose: null,
        liability: null, contact_id: null, custody: null, secured_by: null, provider: null, margin: null, opening: null,
        card: null, property: { category: 'flat', address: '', area: null, purchased_at: null, purchase_price: null,
        currency: 'rub', rented: true, utilities_pay_day: ${options.dueDay} } },
      rent: { name: 'Аренда', active: true, currency: 'rub', store_id: null, category: 'rent',
        kind: { housing: { amount: '45000', deposit: null, due_day: ${options.dueDay}, automation_id: null, deposit_settled: false,
        contract_from: contractFrom, contract_to: null } } },
    } })
    if (${options.water}) await call('create_utility_item', { input: { name: 'Вода ${tag}', active: true, currency: 'rub',
      property_id: store.id, store_id: null, category: 'utilities', kind: { static: { amount: '600' } } } })
    ${REFRESH}
    return { id: store.id, name, previous, current, dueLabel: formatDayMonth(previous + '-${String(options.dueDay).padStart(2, '0')}T12:00') }`)
}

const dayOfMonth = () => new Date().getDate()

test('a rent owes nothing before it began: a home added today opens on this month with one rent line', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  const dueDay = 31
  const home = await rentedHome(app, 'new', { dueDay, contractMonthsAgo: null, water: false })
  const previous = await app.page.eval<number>(`${CALL}
    return (await call('get_utility_bill', { propertyId: '${home.id}', period: '${home.previous}' })).lines.length`)
  expect(previous).toBe(0)

  await app.at(`/stores/${home.id}`, { width: 390 })
  await app.waitFor(`return document.querySelector('[data-rent-month-row]') !== null`, 'the rent line')
  expect(await app.text('[data-month-chips] [aria-pressed="true"]')).not.toBe('')
  expect(
    await app.page.eval<string>(
      `return document.querySelector('[data-month-chips] [aria-pressed="true"]').dataset.monthChip`,
    ),
  ).toBe(home.current)
  if (dayOfMonth() <= dueDay) expect(await app.exists('[data-utility-row][data-overdue]')).toBe(false)

  expect(await app.exists('[data-utility-open-month]')).toBe(false)
  expect(await app.exists('[data-utility-totals]')).toBe(false)
  expect(await app.exists('[data-utility-history-open]')).toBe(false)

  const hits = await app.page.eval<Record<string, number>>(`
    const span = (selector) => {
      const element = document.querySelector(selector)
      const box = element.getBoundingClientRect()
      const inset = Number.parseFloat(getComputedStyle(element, '::after').top) || 0
      return Math.round(box.height - 2 * inset)
    }
    return { item: span('[data-utility-item]'), add: span('[data-utility-add]') }`)
  expect(hits.item).toBeGreaterThanOrEqual(38)
  expect(hits.add).toBeGreaterThanOrEqual(38)

  await app.viewport(1280)
  await app.click('[data-rent-month-row] [data-rent-menu] button')
  await app.waitFor(`return document.querySelectorAll('[role="menuitem"]').length > 0`, 'the rent menu')
  const items = await app.page.eval<string[]>(
    `return [...document.querySelectorAll('[role="menuitem"]')].map((item) => item.textContent.trim())`,
  )
  expect(items).toEqual(['Переезд'])
  await app.press('Escape')

  await app.at(`/stores/${home.id}?history=1`, { width: 390 })
  await app.waitFor(`return document.querySelector('[data-utility-history-empty]') !== null`, 'the empty history')
})

test('a rent added after its pay day is not overdue and its first payment is next month', async ({ app }) => {
  if (dayOfMonth() === 1) return
  await app.unlock({ locale: 'ru' })
  const home = await rentedHome(app, 'after', { dueDay: dayOfMonth() - 1, contractMonthsAgo: null, water: false })
  const periods = await app.page.eval<{ current: number; next: number }>(`${CALL}
    const { shiftPeriod } = await import('/src/shared/lib/utility-period.ts')
    const lines = async (period) => (await call('get_utility_bill', { propertyId: '${home.id}', period })).lines.length
    return { current: await lines('${home.current}'), next: await lines(shiftPeriod('${home.current}', 1)) }`)
  expect(periods.current).toBe(0)
  expect(periods.next).toBe(1)

  await app.at('/money/bills', { width: 1280 })
  await app.waitFor(`return document.body.textContent.includes('${home.name}')`, 'the home on the Bills page')
  const overdue = await app.page.eval<boolean>(
    `return [...document.querySelectorAll('[data-utility-bill-card]')].some((node) => node.textContent.includes('${home.name}') && node.querySelector('[data-overdue]') !== null)`,
  )
  expect(overdue).toBe(false)
})

test('a past due bill reads «просрочено» with the same date on the Bills card and the home page', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const home = await rentedHome(app, 'late', { dueDay: 5, contractMonthsAgo: 3, water: true })

  await app.at('/money/bills', { width: 1280 })
  const card = `[data-utility-bill-card]:has([data-utility-bill-note])`
  await app.waitFor(
    `return [...document.querySelectorAll('${card}')].some((node) => node.textContent.includes('${home.name}') && node.querySelector('[data-utility-bill-due]'))`,
    'the home bill card with its due date',
  )
  const bills = await app.page.eval<{ due: string; overdue: boolean; readings: boolean; reminder: boolean }>(`
    const node = [...document.querySelectorAll('${card}')].find((item) => item.textContent.includes('${home.name}'))
    const due = node.querySelector('[data-utility-bill-due]')
    return { due: due?.textContent.trim() ?? '', overdue: due?.hasAttribute('data-overdue') ?? false,
      readings: node.querySelector('[data-utility-readings]') !== null,
      reminder: document.querySelector('[data-bills-reminders]').textContent.includes('Оплатить ЖКХ: ${home.name}') }`)
  expect(bills.due).toBe(`просрочен с ${home.dueLabel}`)
  expect(bills.overdue).toBe(true)
  expect(bills.readings).toBe(false)
  expect(bills.reminder).toBe(false)
  const reminders = await app.page.eval<string[]>(
    `${CALL} return (await call('list_reminders')).map((row) => row.text)`,
  )
  expect(reminders).toContain(`Оплатить ЖКХ: ${home.name}, 5-го`)

  await app.at(`/stores/${home.id}`, { width: 1280 })
  await app.waitFor(
    `return document.querySelectorAll('[data-utility-row][data-overdue]').length === 2`,
    'two overdue lines',
  )
  expect(
    await app.page.eval<string>(
      `return document.querySelector('[data-month-chips] [aria-pressed="true"]').dataset.monthChip`,
    ),
  ).toBe(home.previous)
  const rent = await app.text('[data-rent-month-row] [data-utility-status]')
  expect(rent).toContain('просрочено')
  expect(rent).toContain(`до ${home.dueLabel}`)
  expect(await app.text('[data-utility-row]:not([data-rent-month-row]) [data-utility-status]')).toContain('просрочено')
  expect(await app.exists('[data-utility-totals]')).toBe(true)
})

test('the bill pages fit 360, 390 and 1440 without sideways scroll', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const home = await rentedHome(app, 'fit', { dueDay: 5, contractMonthsAgo: 2, water: true })
  for (const [width, height, touch] of [
    [360, 780, true],
    [390, 844, true],
    [1440, 900, false],
  ] as const) {
    for (const route of ['/money/bills', `/stores/${home.id}`]) {
      await app.at(route, { width: touch ? 390 : 1280 })
      await app.page.viewport(width, height, touch)
      await app.waitFor(
        `return document.querySelector('[data-utility-bill-card], [data-utility-month-block]') !== null`,
        'the bill',
      )
      expect(await fitsWidth(app), `${route} at ${width}`).toBe(true)
    }
  }
})
