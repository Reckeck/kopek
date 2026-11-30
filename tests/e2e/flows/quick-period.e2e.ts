// T79 (spec redesign-b v3.1): «За что» of quick add — the category's rule fills the chip, the period is saved with the
// money date kept, «Изменить» changes it with a preset and «×» removes it.
import { afterEach } from 'vitest'

import { connect, expect, test, type App } from '../harness/app'

const DIALOG = '[data-overlay="quick-add"]'
const CHIP = `${DIALOG} [data-period-chip]`
const DEMO = `const urlOf = (name) => performance.getEntriesByType('resource').map((entry) => entry.name).reverse().find((url) => url.includes(name)) ?? '/src/' + name
  const { mockTransactions } = await import(urlOf('shared/api/mock/demo.ts'));`
const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const OPEN = `const { openQuickAdd } = await import(urlOf('shared/lib/quick-add.ts'));`
const storedPeriod = (note: string) =>
  `${DEMO} const tx = mockTransactions.find((entry) => entry.topup?.meta.comment === '${note}');
  return tx ? JSON.stringify({ period: tx.topup.meta.period ?? null, day: tx.topup.meta.timestamp.slice(0, 10) }) : ''`

async function setRule(app: App, rule: string) {
  await app.page.eval(`${CALL}
    await call('update_category', { input: { key: 'salary', name: null, group: 'income', essential: null, passive: null, ${rule} } })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries({ queryKey: ['categories'] })
    return true`)
}

async function openSalary(app: App, note: string) {
  await app.page.eval(`${DEMO} ${OPEN}
    openQuickAdd({ kind: 'topup', category: 'salary', amount: '120000', note: '${note}', timestamp: '2026-11-05T10:00:00Z' })
    return true`)
  await app.waitFor(`return document.querySelector('${CHIP}') !== null`, 'the period chip')
}

async function openEdit(app: App, note: string) {
  await app.page.eval(`${DEMO} ${OPEN}
    const { txEditRequest } = await import(urlOf('features/transaction-create/lib/quick-request.ts'))
    openQuickAdd(txEditRequest(mockTransactions.find((entry) => entry.topup?.meta.comment === '${note}')))
    return true`)
  await app.waitFor(
    `return document.querySelector('${DIALOG} [data-quick-edit] [data-period-chip]') !== null`,
    'the period line',
  )
}

/** The chip says `ru` or, in the English UI, `en`. */
const chipText = (ru: string, en: string) =>
  `const text = document.querySelector('${CHIP}')?.textContent.replace(/\\s+/g, ' ') ?? ''; return text.includes('${ru}') || text.includes('${en}')`
const closed = (app: App) =>
  app.waitFor(`return document.querySelector('${DIALOG}') === null`, 'the quick add to close')

afterEach(async () => {
  const app = await connect()
  try {
    await app.page.eval(
      `const { quickAddOpen } = await import('/src/shared/lib/quick-add.ts'); quickAddOpen.value = false; return true`,
    )
    await setRule(app, 'clear_period_rule: true')
  } finally {
    await app.close()
  }
})

test('a salary of 5 Nov takes 16–31 Oct from its rule, then is edited and cleared', async ({ app }) => {
  await app.unlock()
  await app.at('/', { width: 1280 })
  await setRule(app, `period_rule: 'prev_half_second'`)
  await openSalary(app, 'T79 salary')
  await app.waitFor(chipText('за 16–31 окт', 'for Oct 16–31'), 'the chip filled by the rule')

  await app.click('[data-quick-add-submit]')
  await closed(app)
  expect(JSON.parse(await app.page.eval<string>(storedPeriod('T79 salary')))).toEqual({
    period: { kind: 'half', start: '2026-10-16', end: '2026-10-31' },
    day: '2026-11-05',
  })

  // «Изменить»: the line shows the stored period; the preset «за прошлый месяц» makes it October.
  await openEdit(app, 'T79 salary')
  await app.waitFor(chipText('за 16–31 окт', 'for Oct 16–31'), 'the stored period on the line')
  await app.click(CHIP)
  await app.waitFor(`return document.querySelector('[data-period-preset="prev_month"]') !== null`, 'the presets')
  await app.click('[data-period-preset="prev_month"]')
  await app.waitFor(chipText('за окт', 'for Oct'), 'the picked month')
  await app.click('[data-quick-add-submit]')
  await closed(app)
  expect(JSON.parse(await app.page.eval<string>(storedPeriod('T79 salary'))).period).toEqual({
    kind: 'month',
    start: '2026-10-01',
    end: '2026-10-31',
  })

  // «×» removes it: the operation counts in the month of its date again.
  await openEdit(app, 'T79 salary')
  await app.click(`${DIALOG} [data-period-remove]`)
  await app.waitFor(chipText('Период', 'Period'), 'the empty chip')
  await app.click('[data-quick-add-submit]')
  await closed(app)
  expect(JSON.parse(await app.page.eval<string>(storedPeriod('T79 salary'))).period).toBeNull()
})

test('«×» on a new salary saves it without the rule’s period; a transfer has no chip', async ({ app }) => {
  await app.unlock()
  await app.at('/', { width: 1280 })
  await setRule(app, `period_rule: 'prev_month'`)
  await openSalary(app, 'T79 none')
  await app.waitFor(chipText('за окт', 'for Oct'), 'the chip filled by the rule')
  await app.click(`${DIALOG} [data-period-remove]`)
  await app.waitFor(chipText('Период', 'Period'), 'the empty chip')
  await app.click('[data-quick-add-submit]')
  await closed(app)
  expect(JSON.parse(await app.page.eval<string>(storedPeriod('T79 none'))).period).toBeNull()

  await app.page.eval(`${DEMO} ${OPEN} openQuickAdd({ kind: 'transfer' }); return true`)
  await app.waitFor(`return document.querySelector('${DIALOG} #quick-to-store') !== null`, 'the transfer form')
  expect(await app.exists(CHIP)).toBe(false)
})
