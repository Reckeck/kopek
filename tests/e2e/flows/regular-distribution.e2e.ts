// T89 (spec redesign-b B10, B11, B14, BQ11): a regular income «Куда раскладывать» — 20 000 of 100 000 to a card is saved
// as the rule of a new operation template the repeat links, the next payout shows it; «Шаблоны операций ›» opens the
// templates, where the linked one is listed.
import { type App, expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const RUB = `{ symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }`
const PANEL = '[data-goal="regular"]'
const RULE = `${PANEL} [data-regular-distribution]`

async function pickRow(app: App, trigger: string, name: string) {
  await app.click(trigger)
  const row = `[...document.querySelectorAll('[data-tree-row]:not([disabled])')].find((node) => node.textContent.includes('${name}'))`
  await app.waitFor(`return Boolean(${row})`, `the account ${name}`)
  await app.page.eval(`${row}.click(); return true`)
  await app.waitFor(`return document.querySelector('[data-tree-row]') === null`, 'the list to close')
}

test('«Куда раскладывать» of a regular income: saved into a linked template, the next payout and the templates link', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  await app.page.eval(`${CALL}
    const bank = (name) => call('create_store', { input: { kind: 'bank', color: '', note: '', name, opening: { asset: ${RUB}, amount: '1' } } })
    await bank('T89r Salary card')
    await bank('T89r Card')
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return true`)
  await app.at('/automations?new=regular', { width: 1280 })
  await app.waitFor(`return document.querySelector('${PANEL} [data-goal-kind]') !== null`, 'the regular form')
  await app.click(`${PANEL} [data-goal-kind] [data-kind="topup"]`)
  await app.waitFor(`return document.querySelector('${RULE}') !== null`, 'the rule section')
  await app.type('#goal-regular-amount', '100000')
  await app.click(`${PANEL} [data-category-strip] button`)
  await pickRow(app, `${PANEL} [data-goal-store]`, 'T89r Salary card')
  const name = await app.page.eval<string>(`return document.querySelector('${PANEL} [data-goal-name]').placeholder`)
  await app.click(`${PANEL} [data-goal-save]`)
  await app.waitFor(
    `${CALL} return (await call('list_automations')).some((item) => item.name === ${JSON.stringify(name)})`,
    'the repeat saved',
  )
  const id = await app.page.eval<string>(
    `${CALL} return (await call('list_automations')).find((item) => item.name === ${JSON.stringify(name)}).id`,
  )

  await app.at(`/automations?edit=${id}&kind=repeat`, { width: 1280 })
  await app.waitFor(`return document.querySelector('${RULE} #income-split-store-0') !== null`, 'the rule rows')
  await pickRow(app, `${RULE} #income-split-store-0`, 'T89r Card')
  await app.type(`${RULE} #income-split-amount-0`, '20000')
  await app.waitFor(
    `return /80 000/.test(document.querySelector('${RULE} [data-income-split-left]')?.textContent?.replace(/\\s+/g, ' ') ?? '')`,
    'the live remainder',
  )
  await app.click(`${RULE} [data-regular-distribution-save]`)
  await app.waitFor(
    `${CALL} const automation = (await call('list_automations')).find((item) => item.id === '${id}')
     const template = automation.operation_template_id && (await call('list_operation_templates')).find((item) => item.id === automation.operation_template_id)
     return template?.distribution?.rows[0]?.kind.sum?.amount === '20000'`,
    'the rule in the linked template',
  )
  await app.waitFor(
    `return /20 000/.test(document.querySelector('${RULE} [data-regular-next]')?.textContent?.replace(/\\s+/g, ' ') ?? '')`,
    'the next payout',
  )

  // «Шаблоны операций ›» (BQ11): the templates, the linked one among them.
  await app.click(`${PANEL} [data-goal-templates]`)
  await app.waitFor(
    `return document.querySelector('[data-overlay="quick-templates"] [data-template-row=${JSON.stringify(JSON.stringify(name)).slice(1, -1)}]') !== null`,
    'the linked template in the list',
  )
  expect(
    await app.page.eval<boolean>(
      `return document.querySelector('[data-overlay="quick-templates"] [data-template-new]') !== null`,
    ),
  ).toBe(true)
})
