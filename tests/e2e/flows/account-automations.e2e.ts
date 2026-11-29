import { expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const rowNames = (scope: string) =>
  `return [...document.querySelectorAll('${scope} [data-mine-row]')].map((row) => row.querySelector('a span span')?.textContent.trim())`

// Q103 (owner, 29.11): an account lists its own automations in place, one of its sub-account named by it; «Все
// автоматизации ›» opens the automations page filtered by that account, and clearing the filter shows all again.
test('an account lists its automations and «Все автоматизации ›» filters the page by it (Q103)', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const accountId = await app.page.eval<string>(`${CALL}
    const { defaultPayout, salaryInput } = await import('/src/features/automation-edit/lib/salary-plan.ts')
    const base = { kind: 'bank', color: '#16a34a', note: '', purpose: 'everyday' }
    const account = await call('create_store', { input: { ...base, name: 'Банк Q103', parent_id: null } })
    const sub = await call('create_store', { input: { ...base, name: 'Копилка Q103', parent_id: account.id } })
    for (const [store, name] of [[account, 'Зарплата Q103'], [sub, 'Аванс Q103']]) {
      const draft = { ...defaultPayout('salary', name, 'rub'), category: 'salary', storeId: store.id, amount: '1000' }
      await call('create_automation', { input: salaryInput(draft) })
    }
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return account.id`)

  await app.at(`/stores/${accountId}`, { width: 1280 })
  await app.waitFor(
    `return document.querySelectorAll('[data-account-automations] [data-mine-row]').length === 2`,
    'the two rows',
  )
  const names = await app.page.eval<string[]>(rowNames('[data-account-automations]'))
  expect(names.sort()).toEqual(['Аванс Q103', 'Зарплата Q103'])
  const via = await app.page.eval<string[]>(
    `return [...document.querySelectorAll('[data-account-automations] [data-mine-via]')].map((el) => el.textContent.trim())`,
  )
  expect(via).toEqual(['Копилка Q103'])
  expect(await app.exists('[data-account-automations-create]')).toBe(false)

  await app.click('[data-account-automations-all]')
  await app.waitFor(
    `return location.pathname === '/automations' && location.search.includes('account=')`,
    'the filtered page',
  )
  await app.waitFor(
    `return document.querySelectorAll('[data-automations-list] [data-mine-row], [data-mine-page] [data-mine-row]').length === 2`,
    'two rows',
  )
  const filtered = await app.page.eval<string[]>(rowNames('[data-mine-page]'))
  expect(filtered.sort()).toEqual(['Аванс Q103', 'Зарплата Q103'])
  const chip = await app.page.eval<string>(
    `return document.querySelector('[data-mine-account-filter] button')?.textContent.trim() ?? ''`,
  )
  expect(chip).toContain('Банк Q103')

  await app.click('[data-mine-account-filter] button')
  await app.waitFor(`return document.querySelector('[data-overlay="store-select"]') !== null`, 'the account picker')
  await app.page.eval(
    `[...document.querySelectorAll('[data-overlay="store-select"] button')].find((el) => el.textContent.includes('Все счета')).click(); return true`,
  )
  await app.waitFor(`return !location.search.includes('account=')`, 'the filter cleared')
  const all = await app.page.eval<number>(`${CALL} return (await call('list_my_automations')).length`)
  await app.waitFor(
    `return document.querySelectorAll('[data-mine-page] [data-mine-row]').length === ${all}`,
    'every automation',
  )
})

test('an account without automations offers «Создать для этого счёта» with it as the source (Q103)', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  const accountId = await app.page.eval<string>(`${CALL}
    const input = { name: 'Пустой Q103', kind: 'bank', color: '#16a34a', note: '', parent_id: null, purpose: 'savings' }
    const store = await call('create_store', { input })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return store.id`)
  await app.at(`/stores/${accountId}`, { width: 390 })
  await app.waitFor(`return document.querySelector('[data-account-automations-create]') !== null`, 'the empty card')
  await app.click('[data-account-automations-create]')
  await app.waitFor(
    `return location.pathname === '/automations' && location.search.includes('store=')`,
    'the wizard address',
  )
  await app.waitFor(`return document.querySelector('[data-overlay="automation-wizard"]') !== null`, 'the wizard')
  await app.click('[data-wizard-next]')
  await app.waitFor(
    `return document.querySelector('#automation-wizard-store')?.textContent.includes('Пустой Q103')`,
    'the wizard on this account',
  )
})
