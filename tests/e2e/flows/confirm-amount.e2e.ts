// «Записать?» with the sum changed before booking (board «Run confirmation», owner 01.12): «Сумма ›» opens the field,
// «Да, записать» books the typed sum, «Отменить» in the toast removes the booking.
import { expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const overlays = `return [...document.querySelectorAll('[data-overlay]')].map((el) => el.dataset.overlay)`

test('«Записать?»: «Сумма ›» changes the sum, «Отменить» takes the booking back', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const id = await app.page.eval<string>(`${CALL}
    const { mockStores } = await import('/src/shared/api/mock/demo.ts')
    const { defaultPayout, salaryInput } = await import('/src/features/automation-edit/lib/salary-plan.ts')
    const card = mockStores.find((store) => store.kind === 'bank')
    const draft = { ...defaultPayout('salary', 'Зарплата SUM', 'rub'), category: 'salary', storeId: card.id, amount: '90000', varies: false }
    const made = await call('create_automation', { input: salaryInput(draft) })
    const from = new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1).toISOString()
    const missed = await call('missed_workflow_occurrences', { input: { id: made.id, from } })
    await call('catch_up_workflow', { input: { id: made.id, ats: [missed[0].at] } })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return made.id`)
  const booked = () =>
    app.page.eval<string[]>(`const { mockTransactions } = await import('/src/shared/api/mock/demo.ts')
      return mockTransactions.filter((tx) => tx.topup?.meta.origin?.workflow?.workflow_id === ${JSON.stringify(id)}).map((tx) => tx.topup.amount)`)
  await app.at('/automations/journal', { width: 390 })
  const row = `[...document.querySelectorAll('[data-journal-confirm]')].find((el) => el.textContent.includes('Зарплата SUM'))`
  await app.waitFor(`return Boolean(${row})`, 'the question in the journal')
  await app.page.eval(`${row}.click(); return true`)
  await app.waitFor(`${overlays}.includes('automation-confirm')`, 'the «Записать?» dialog')
  expect(await app.exists('#automation-confirm-amount')).toBe(false)
  await app.click('[data-automation-confirm-edit]')
  await app.waitFor(`return document.querySelector('#automation-confirm-amount') !== null`, 'the sum field')
  await app.type('#automation-confirm-amount', '85000')
  await app.screenshot('confirm-amount-390')
  await app.click('[data-automation-yes]')
  await app.waitFor(`return !(${overlays.replace('return ', '')}).includes('automation-confirm')`, 'the dialog closes')
  await app.waitFor(
    `const { mockTransactions } = await import('/src/shared/api/mock/demo.ts')
    return mockTransactions.some((tx) => tx.topup?.meta.origin?.workflow?.workflow_id === ${JSON.stringify(id)})`,
    'the booking',
  )
  expect(await booked()).toEqual(['85000'])
  await app.clickText('[data-sonner-toast] button', '^(Отменить|Undo)$')
  await app.waitFor(
    `const { mockTransactions } = await import('/src/shared/api/mock/demo.ts')
    return !mockTransactions.some((tx) => tx.topup?.meta.origin?.workflow?.workflow_id === ${JSON.stringify(id)})`,
    'the booking taken back',
  )
})
