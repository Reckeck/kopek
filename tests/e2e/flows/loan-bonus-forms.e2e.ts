// accounts-rework W6: «Новый счёт» makes a loan with its debt and terms and a bonus programme as a programme. A mortgage
// shows «Условия» on its page, sits in «Долги» on «Капитал» and its payment is in the month's plan; a programme's page
// has «Программа»; a save with an empty required field says so under the field.
import { type App, expect, test } from '../harness/app'

/** Whether the account page shows a «Группа» settings row. */
const GROUP_ROW = `return [...document.querySelectorAll('span, div, p')].some((node) => node.children.length === 0 && node.textContent.trim() === 'Группа')`

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const REFRESH = `const { queryClient } = await import('/src/app/providers/query/index.ts'); await queryClient.invalidateQueries();`
const shown = (selector: string) => `return document.querySelector(${JSON.stringify(selector)}) !== null`

interface SavedStore {
  id: string
  kind: string
  currency?: string
  secured_by: string | null
  liability: { kind: string; rate: string | null; due_day: number | null; monthly_payment: string | null } | null
  loyalty: { points_symbol: string; point_value: string; unit: string } | null
}

const storeNamed = (app: App, name: string) =>
  app.page.eval<SavedStore | null>(
    `${CALL} return (await call('list_stores')).find((store) => store.name === ${JSON.stringify(name)}) ?? null`,
  )

async function openKind(app: App, width: 1280 | 390, kind: 'loan' | 'loyalty') {
  await app.at('/capital', { width })
  await app.click('[data-new-account]')
  await app.click(`[data-new-account-kind="${kind}"]`)
}

for (const width of [1280, 390] as const) {
  test(`a mortgage is made with its debt, terms and pledged flat (${width})`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    const flat = `W6 квартира ${width}`
    const name = `W6 ипотека ${width}`
    const flatId = await app.page.eval<string>(`${CALL}
      const store = await call('create_store', { input: { name: ${JSON.stringify(flat)}, kind: 'property', color: '', note: '' } })
      ${REFRESH}
      return store.id`)
    const before = await app.page.eval<{ liabilities: string }>(`${CALL} return call('get_net_worth')`)

    await openKind(app, width, 'loan')
    await app.waitFor(shown('[data-new-loan-form]'), 'the loan form')
    await app.screenshot(`w6-loan-form-${width}`)
    // A mortgage asks its flat in the open, not under «Дополнительно».
    expect(await app.exists('[data-loan-more] [data-loan-pledge]')).toBe(false)
    expect(await app.exists('[data-new-loan-form] [data-loan-pledge]')).toBe(true)

    await app.type('#new-loan-name', name)
    await app.type('#new-loan-amount', '3000000')
    await app.type('#new-loan-rate', '12')
    await app.type('#new-loan-payment', '45000')
    await app.click('#new-loan-day')
    await app.click('[data-day-grid] [data-day="10"]')
    await app.click('#new-loan-pledge')
    await app.clickText('[data-tree-row]', flat)
    await app.waitFor(
      `return document.querySelector('#new-loan-pledge')?.textContent.includes(${JSON.stringify(flat)})`,
      'the flat is picked',
    )
    await app.screenshot(`w6-loan-form-filled-${width}`)
    await app.click('[data-new-account-save]')
    await app.waitFor(`return location.pathname.startsWith('/stores/')`, 'the new loan page')

    const loan = await storeNamed(app, name)
    expect(loan?.kind).toBe('liability')
    expect(loan?.secured_by).toBe(flatId)
    expect(loan?.liability).toMatchObject({ kind: 'mortgage', rate: '12', due_day: 10, monthly_payment: '45000' })

    // The debt is a debt: the page's sum is below zero and the net worth owes that much more.
    await app.waitFor(shown('[data-account-balance]'), 'the balance')
    expect(await app.text('[data-account-balance]')).toMatch(/[−-]\s?3\s?000\s?000/)
    const after = await app.page.eval<{ liabilities: string; liabilities_by_kind: { kind: string }[] }>(
      `${CALL} return call('get_net_worth')`,
    )
    expect(Number(after.liabilities)).toBeGreaterThan(Number(before.liabilities))
    expect(after.liabilities_by_kind.map((share) => share.kind)).toContain('mortgage')
    // The header names the loan's kind, and a debt has no «Группа» row (neither «Повседневные» nor «Вложения»).
    expect(await app.page.eval<string>('return document.body.innerText')).toContain('· Ипотека')
    expect(await app.page.eval<boolean>(GROUP_ROW)).toBe(false)
    await app.screenshot(`w6-loan-page-${width}`)

    // «Условия»: every term in its row, and the one editor behind them.
    await app.at(`/stores/${loan?.id}?view=settings`, { width })
    await app.waitFor(shown('[data-loan-terms-card]'), '«Условия»')
    const terms = await app.text('[data-loan-terms-card]')
    for (const part of ['Ипотека', '12 %', '10-е число', flat]) expect(terms).toContain(part)
    expect(await app.text('[data-loan-row="payment"]')).toMatch(/45\s?000/)
    await app.screenshot(`w6-loan-terms-${width}`)
    await app.click('[data-loan-row="rate"]')
    await app.waitFor(shown('#loan-terms-rate'), 'the terms editor')
    expect(await app.value('#loan-terms-rate')).toBe('12')
    await app.screenshot(`w6-loan-terms-edit-${width}`)
    await app.type('#loan-terms-rate', '11.5')
    await app.click('[data-overlay="loan-terms"] button[type="submit"]')
    await app.waitFor(
      `${CALL} return (await call('list_stores')).find((store) => store.id === '${loan?.id}').liability.rate === '11.5'`,
      'the rate is saved',
    )
    expect((await storeNamed(app, name))?.secured_by).toBe(flatId)

    // «Капитал»: under «Долги», not among the everyday money.
    await app.at('/capital', { width })
    await app.waitFor(shown('[data-capital-class="debts"]'), '«Долги»')
    expect(await app.text('[data-capital-class="debts"]')).toContain(name)
    expect(await app.text('[data-capital-class="everyday"]')).not.toContain(name)
    await app.screenshot(`w6-capital-debts-${width}`)

    // The month's plan: the payment on the 10th, as money going out.
    const due = await app.page.eval<{ date: string; amount: string } | null>(`${CALL}
      const items = await call('get_upcoming', { days: 62 })
      return items.find((item) => item.kind === 'loan_payment' && item.source_id === '${loan?.id}') ?? null`)
    expect(due?.amount).toBe('-45000')
    expect(due?.date.slice(8)).toBe('10')
    const flow = await app.page.eval<string[]>(`${CALL}
      const flow = await call('get_month_flow', { month: '${due?.date.slice(0, 7)}', basis: 'period' })
      return flow.groups.flatMap((group) => group.rows).filter((row) => row.planned).map((row) => row.name ?? row.title ?? row.key)`)
    expect(flow.join('|')).toContain(name)
    if (due?.date.slice(0, 7) === new Date().toISOString().slice(0, 7)) {
      await app.at('/money', { width })
      await app.waitFor(shown('[data-month-flow] [data-flow-group="fixed"]'), 'the month')
      await app.click('[data-flow-group="fixed"] [data-flow-toggle]')
      await app.waitFor(
        `return document.querySelector('[data-flow-group="fixed"]').textContent.includes(${JSON.stringify(name)})`,
        'the payment in the plan',
      )
      await app.screenshot(`w6-loan-plan-${width}`)
    }
  })

  test(`a bonus programme is made as a programme, an empty form says what is missing (${width})`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    const name = `Мили${width} W6`
    await openKind(app, width, 'loyalty')
    await app.waitFor(shown('[data-new-loyalty-form]'), 'the programme form')
    await app.screenshot(`w6-loyalty-form-${width}`)

    // Save with nothing typed: the messages sit under the name and the points' name, the button stays active.
    await app.click('[data-new-account-save]')
    await app.waitFor(shown('[data-new-loyalty-form] [data-invalid="true"]'), 'the required fields')
    expect(
      await app.page.eval<boolean>(
        `return document.querySelector('#new-loyalty-name').getAttribute('aria-invalid') === 'true'`,
      ),
    ).toBe(true)
    expect(await app.page.eval<boolean>(`return document.querySelector('[data-new-account-save]').disabled`)).toBe(
      false,
    )
    expect(await app.page.eval<string>(`return location.pathname`)).toBe('/capital')
    await app.screenshot(`w6-loyalty-errors-${width}`)

    await app.type('#new-loyalty-name', name)
    // The points' name is made from the programme's.
    await app.waitFor(
      `return document.querySelector('#new-loyalty-symbol').value === 'МИЛИ${width}'`,
      'the suggested ticker',
    )
    await app.click('[data-loyalty-unit="miles"]')
    await app.type('#new-loyalty-points', '12000')
    await app.type('#new-loyalty-value', '0.5')
    await app.screenshot(`w6-loyalty-form-filled-${width}`)
    await app.click('[data-new-account-save]')
    await app.waitFor(`return location.pathname.startsWith('/stores/')`, 'the programme page')

    const programme = await storeNamed(app, name)
    expect(programme?.kind).toBe('loyalty')
    expect(programme?.loyalty).toMatchObject({ points_symbol: `МИЛИ${width}`, point_value: '0.5', unit: 'miles' })
    const points = await app.page.eval<{ symbol: string; quantity: string }[]>(`${CALL}
      const overview = await call('get_store_overview', { storeId: '${programme?.id}' })
      return overview.positions.map((position) => ({ symbol: position.asset.symbol, quantity: position.quantity }))`)
    expect(points).toEqual([{ symbol: `МИЛИ${width}`, quantity: '12000' }])

    await app.at(`/stores/${programme?.id}?view=settings`, { width })
    await app.waitFor(shown('[data-tour="account-settings-loyalty"]'), '«Программа»')
    expect(await app.text('[data-tour="account-settings-loyalty"]')).toContain(`МИЛИ${width}`)
    expect(await app.page.eval<boolean>(GROUP_ROW)).toBe(false)
    await app.screenshot(`w6-loyalty-page-${width}`)

    // Not capital, yet reachable from «Капитал»: the line leads to «Операции → Бонусы», where programmes live.
    await app.at('/capital', { width })
    await app.click('[data-capital-bonuses] a')
    await app.waitFor(`return location.search.includes('view=bonuses')`, 'the bonuses view')
    await app.waitFor(`return document.body.textContent.includes(${JSON.stringify(name)})`, 'the programme in the list')
  })
}
