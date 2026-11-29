import { expect, test } from '../harness/app'

const recentAuto = '[data-home-card="recent"] [data-tx-auto]'

/** The salary automation books today's payout, as the scheduler would: it becomes the newest operation. */
const paySalary = `const urlOf = (name) => performance.getEntriesByType('resource').map((entry) => entry.name).reverse().find((url) => url.includes(name)) ?? '/src/' + name
  const { call } = await import(urlOf('shared/api/ipc.ts'))
  const { queryClient } = await import(urlOf('app/providers/query/index.ts'))
  const salary = (await call('list_automations')).find((entry) => entry.name === 'Зарплата')
  await call('run_automation', { id: salary.id })
  await queryClient.resetQueries()
  return true`

// Owner Q111 (29.11): «Отмечай операции, созданные автоматизацией» — in every list, in the card and in the filter.
test('a salary the automation booked is marked on Home and in its card, which leads to the automation', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/')
  await app.page.eval(paySalary)
  await app.waitFor(`return document.querySelector('${recentAuto}') !== null`, 'an «авто» row in «Недавние операции»')
  expect(await app.text(recentAuto)).toBe('авто')

  await app.page.eval(
    `document.querySelector('${recentAuto}').closest(':has([data-tx-open])').querySelector('[data-tx-open]').click(); return true`,
  )
  await app.waitFor(
    `return document.querySelector('[data-tx-card-origin]')?.textContent.includes('Создано автоматизацией «Зарплата»')`,
    'the card line «Создано автоматизацией «Зарплата»»',
  )
  expect(await app.text('[data-tx-card-origin]')).toMatch(/· за \d+ \S+/)

  await app.click('[data-tx-card-origin]')
  await app.waitFor(
    `return new URL(location.href).searchParams.get('open')?.includes('automation:')`,
    'the automation card open',
  )
})

test('«Только созданные автоматически» lists only what automations made, «Только внесённые вручную» none of it', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/transactions?manual=1')
  await app.waitFor(
    `return document.body.textContent.includes('· Вручную') && document.querySelectorAll('[data-tx-row]').length > 0`,
    'the rows entered by hand',
  )
  expect(await app.page.eval<number>(`return document.querySelectorAll('[data-tx-origin]').length`)).toBe(0)

  await app.at('/transactions?auto=1')
  await app.waitFor(
    `return document.body.textContent.includes('· Создано автоматически') && document.querySelectorAll('[data-tx-auto]').length > 0`,
    'the automation rows',
  )
  const rows = `return [...document.querySelectorAll('[data-tx-row]')].map((row) => row.querySelector('[data-tx-auto]') !== null)`
  const auto = await app.page.eval<boolean[]>(rows)
  expect(auto.length).toBeGreaterThan(0)
  expect(auto.every(Boolean)).toBe(true)
})
