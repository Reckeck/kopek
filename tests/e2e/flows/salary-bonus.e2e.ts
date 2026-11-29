import { expect, test } from '../harness/app'

const quarterly = `const { call } = await import('/src/shared/api/ipc.ts')
  return (await call('list_automations')).filter((entry) => 'quarterly' in entry.schedule).map((entry) => [entry.name, entry.schedule.quarterly.month, entry.schedule.quarterly.day, entry.preset, entry.for_month_offset])`

// Owner Q65: «Зарплата» has a switch «Премия раз в квартал», off at first; on, it adds a payout of its own that comes once a quarter.
test('«Премия раз в квартал» in «Зарплата» makes a quarterly salary automation of its own', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/automations?new=salary')
  await app.waitFor(`return document.querySelector('#salary-bonus') !== null`, 'the salary form with the bonus switch')
  const before = (await app.page.eval<unknown[]>(quarterly)).length
  expect(await app.exists('#salary-2-name')).toBe(false)

  await app.click('#salary-bonus')
  await app.waitFor(`return document.querySelector('#salary-2-name') !== null`, 'the bonus card')
  expect(await app.value('#salary-2-name')).toBe('Премия')
  // Q86 (owner 29.11): the month of the quarter starts empty and is required; the save stays active (rule 13).
  expect(await app.text('[data-salary-payout="salary-2"]')).not.toMatch(/Первый — янв, апр, июл, окт/)
  await app.type('#salary-0-amount', '90000')
  await app.type('#salary-2-amount', '50000')
  await app.click('#salary-form [type="submit"], [form="salary-form"]')
  await app.waitFor(
    `return document.querySelector('[data-salary-payout="salary-2"]')?.textContent.includes('Выберите месяцы выплаты')`,
    'the error under «Месяц квартала»',
  )
  await app.waitFor(`return document.activeElement?.id === 'salary-2-quarter'`, 'the focus on «Месяц квартала»')
  expect(await app.exists('#salary-form')).toBe(true)
  await app.click('#salary-2-quarter')
  await app.waitFor(
    `return document.querySelector('[data-overlay="option-picker"] button') !== null`,
    'the months of the quarter',
  )
  await app.clickText('[data-overlay="option-picker"] button', 'Второй — фев, май, авг, ноя')
  await app.waitFor(
    `return !document.querySelector('[data-salary-payout="salary-2"]')?.textContent.includes('Выберите месяцы выплаты')`,
    'the error gone',
  )
  await app.click('#salary-form [type="submit"], [form="salary-form"]')
  await app.waitFor(`return document.querySelector('#salary-form') === null`, 'the form closed')

  await app.waitFor(
    `${quarterly.replace('return (', 'const found = (')}; return found.length === ${before + 1}`,
    'the bonus automation',
  )
  const made = (await app.page.eval<[string, number, number, string, number][]>(quarterly)).find(
    (entry) => entry[0] === 'Премия',
  )
  expect(made).toEqual(['Премия', 2, 15, 'salary', -1])
})
