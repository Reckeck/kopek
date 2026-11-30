import { type App, expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const PANEL = '[data-goal="setAside"]'

async function pickStore(app: App, trigger: string, index: number) {
  await app.click(`${PANEL} ${trigger}`)
  await app.waitFor(
    `return document.querySelectorAll('[data-tree-row]:not([disabled])').length > ${index}`,
    'the accounts',
  )
  await app.page.eval(
    `[...document.querySelectorAll('[data-tree-row]:not([disabled])')][${index}].click(); return true`,
  )
  await app.waitFor(`return document.querySelector('[data-tree-row]') === null`, 'the list to close')
}

// Q116 step B: «Откладывать с каждого дохода» saves the rule editor's scheme with «B % от A» and reads it back.
test('«Откладывать» goal form: 10% of an income to another account, read back in the same form (Q116)', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/automations?new=setAside', { width: 1280 })
  await app.waitFor(`return document.querySelector('${PANEL} [data-goal-from]') !== null`, 'the set-aside form')

  await app.click(`${PANEL} [data-goal-save]`)
  await app.waitFor(
    `return document.querySelector('${PANEL} [aria-invalid="true"]') !== null`,
    'the missing accounts marked',
  )

  await pickStore(app, '[data-goal-from]', 0)
  await pickStore(app, '[data-goal-target] [data-goal-to]', 1)
  const name = await app.page.eval<string>(`return document.querySelector('${PANEL} [data-goal-name]').placeholder`)
  expect(name).toMatch(/^10% с дохода → /)
  await app.click(`${PANEL} [data-goal-save]`)
  await app.waitFor(
    `${CALL} return (await call('list_workflows')).some((item) => item.name === ${JSON.stringify(name)})`,
    'the scheme saved',
  )
  const graph = await app.page.eval<string>(
    `${CALL} return (await call('list_workflows')).find((item) => item.name === ${JSON.stringify(name)}).graph`,
  )
  expect(graph).toContain('"op":"percent"')
  const id = await app.page.eval<string>(
    `${CALL} return (await call('list_workflows')).find((item) => item.name === ${JSON.stringify(name)}).id`,
  )

  await app.at(`/automations?edit=${id}&kind=scheme`, { width: 1280 })
  await app.waitFor(
    `return document.querySelector('${PANEL} [data-goal-share]') !== null`,
    'the same form for the scheme',
  )
  expect(await app.page.eval<string>(`return document.querySelector('${PANEL} [data-goal-share]').value`)).toBe('10')
})
