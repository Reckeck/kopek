import { expect, test } from '../harness/app'
import { CALL, EDITOR_MENU, pickMenuItem } from './ops-extras.helpers'

const CARD = `mockStores.find((store) => store.name === 'Карта RUB') ?? mockStores.find((store) => store.sub_type === 'card') ?? mockStores.find((store) => store.kind === 'bank')`

/** How many operations an automation has booked (the demo's ledger). */
const bookedBy = (id: string) => `const { mockTransactions } = await import('/src/shared/api/mock/demo.ts')
  return mockTransactions.filter((tx) => Object.values(tx).some((part) => part?.meta?.origin?.workflow?.workflow_id === ${JSON.stringify(id)})).length`

// Piece 1 of the lost features: «Запустить сейчас» of a repeat books its operation at once (`run_automation`).
for (const width of [1280, 390] as const) {
  test(`a repeat's «Запустить сейчас» books its operation at ${width}`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    const id = await app.page.eval<string>(`${CALL}
      const { mockStores } = await import('/src/shared/api/mock/demo.ts')
      const { defaultPayout, salaryInput } = await import('/src/features/automation-edit/lib/salary-plan.ts')
      const card = ${CARD}
      const draft = { ...defaultPayout('salary', 'Зарплата сейчас', 'rub'), category: 'salary', storeId: card.id, amount: '90000' }
      const made = (await call('create_automation', { input: salaryInput(draft) })).id
      const { queryClient } = await import('/src/app/providers/query/index.ts')
      await queryClient.invalidateQueries()
      return made`)
    const before = await app.page.eval<number>(bookedBy(id))
    await app.at(`/automations?edit=${id}&kind=repeat`, { width })
    await app.waitFor(`return document.querySelector('[data-automation-editor="edit"]') !== null`, 'the editor')
    await pickMenuItem(app, EDITOR_MENU, '^Запустить сейчас')
    await app.waitFor(`${bookedBy(id).replace('return ', 'return (')}) === ${before + 1}`, 'the operation booked')
    expect(await app.page.eval<number>(bookedBy(id))).toBe(before + 1)
    if (width > 390) await app.waitFor(`return document.body.textContent.includes('Операция создана')`, 'the toast')
    await app.screenshot(`ops-extras-run-now-${width}`)
  })
}
