// Owner request (02.12): «Операция» on an account page opens Quick add on that account (kind left to it); the phone
// shows the «+» on an account page too.
import { afterEach } from 'vitest'

import { connect, expect, test, type App } from '../harness/app'

const DIALOG = '[data-overlay="quick-add"]'
const RUB = `{ symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }`

afterEach(async () => {
  const app = await connect()
  try {
    await app.page.eval(
      `const { quickAddOpen } = await import('/src/shared/lib/quick-add.ts'); quickAddOpen.value = false; return true`,
    )
  } finally {
    await app.close()
  }
})

async function twoAccounts(app: App, name: string): Promise<string> {
  return app.page.eval<string>(`const { call } = await import('/src/shared/api/ipc.ts');
    const make = (name) => call('create_store', { input: { kind: 'bank', color: '', note: '', name, opening: { asset: ${RUB}, amount: '500' } } })
    await make('Другой ' + '${name}')
    const store = await make('${name}')
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return store.id`)
}

const NAME_PHONE = 'Точка телефон'
const NAME_DESKTOP = 'Точка десктоп'

const dialogText = (app: App) => app.text(DIALOG)

test('phone: the «+» is on an account page and opens Quick add on that account', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const id = await twoAccounts(app, NAME_PHONE)
  await app.at(`/stores/${id}`, { width: 390 })
  await app.waitFor(`return document.querySelector('[data-bottom-fab]') !== null`, 'the «+» on the account page')
  await app.click('[data-bottom-fab]')
  await app.waitFor(`return document.querySelector('${DIALOG}') !== null`, 'Quick add')
  expect(await dialogText(app)).toContain(NAME_PHONE)
  await app.screenshot('account-operation-fab-390')
})

test('desktop: «Операция» opens Quick add on that account, the kind not forced', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  const id = await twoAccounts(app, NAME_DESKTOP)
  await app.at(`/stores/${id}`, { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-account-operation]') !== null`, 'the «Операция» chip')
  expect(await app.text('[data-account-operation]')).toMatch(/Операция/)
  await app.click('[data-account-operation]')
  await app.waitFor(`return document.querySelector('${DIALOG}') !== null`, 'Quick add')
  expect(await dialogText(app)).toContain(NAME_DESKTOP)
  expect(await dialogText(app)).not.toMatch(/Откуда/)
})
