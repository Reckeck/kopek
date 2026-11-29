import { expect, test } from '../harness/app'

/**
 * Owner Q66: «Изменить» on a saved automation opens its form already filled — the very first frame the field
 * exists shows the saved value, never the defaults first. `selector`'s value is caught by a MutationObserver
 * the moment the field is added, before any later watcher could fill it.
 */
const catchFirstValue = (selector: string) => `window.__firstValue = undefined
  const seen = () => {
    const field = document.querySelector(${JSON.stringify(selector)})
    if (field && window.__firstValue === undefined) window.__firstValue = field.value
  }
  window.__firstObserver?.disconnect()
  window.__firstObserver = new MutationObserver(seen)
  window.__firstObserver.observe(document.body, { childList: true, subtree: true })
  return true`

/** The demo vault's salary (a repeat the mock books every month): its id, name and amount. */
const salary = `const { call } = await import('/src/shared/api/ipc.ts')
  const found = (await call('list_automations')).find((entry) => entry.preset === 'salary')
  return [found.id, found.name, found.template.topup.amount]`

const push = (to: string) =>
  `document.querySelector('#app').__vue_app__.config.globalProperties.$router.push(${to}); return true`

test('«Изменить» on a salary opens «Регулярный платёж» with the saved values at once', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/automations')
  const [id, , amount] = await app.page.eval<[string, string, string]>(salary)
  // The card's «Изменить» comes here with the automations already read: «Автоматизации» reads them.
  await app.page.eval(catchFirstValue('#goal-regular-amount'))
  await app.page.eval(push(`{ name: 'automations', query: { edit: ${JSON.stringify(id)}, kind: 'repeat' } }`))
  await app.waitFor(`return document.querySelector('#goal-regular-amount') !== null`, 'the regular payment form')
  expect((await app.page.eval<string>('return window.__firstValue')).replace(/\s/g, '')).toBe(amount)
})

test('«Изменить» on a repeat over the journal opens its form with the saved name at once', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/automations/journal')
  const [id, name] = await app.page.eval<[string, string, string]>(salary)
  await app.page.eval(catchFirstValue('#automation-name'))
  await app.page.eval(push(`{ query: { edit: ${JSON.stringify(id)} } }`))
  await app.waitFor(`return document.querySelector('#automation-name') !== null`, 'the automation form')
  expect(await app.page.eval<string>('return window.__firstValue')).toBe(name)
})
