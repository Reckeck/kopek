import { type App, expect, test, type Width } from '../harness/app'
import { makeCard } from '../harness/foreign-card'
import { URL_OF } from '../harness/in-page'

// card-fx D12: an account the crypto module reads takes no hand-made entry (core V16); a bank and an exchange kept by hand do.
const ADDRESS = '0x52908400098527886E0F7030069857D2E4169EE7'
const DIALOG = '[data-overlay="quick-add"]'

async function followedStore(app: App): Promise<string> {
  return app.page.eval<string>(
    `${URL_OF}
     const { call } = await import(urlOf('shared/api/ipc.ts'))
     const { queryClient } = await import(urlOf('app/providers/query/index.ts'))
     let known = await call('crypto_list_accounts')
     if (!known.some((account) => account.address === '${ADDRESS.toLowerCase()}')) {
       await call('crypto_connect_address', { input: { address: '${ADDRESS}', chain: 'ethereum', name: 'Followed' } })
       known = await call('crypto_list_accounts')
     }
     await queryClient.resetQueries()
     return known.find((account) => account.address === '${ADDRESS.toLowerCase()}').store_id`,
  )
}

async function bankStore(app: App): Promise<string> {
  return app.page.eval<string>(
    `const { mockStores } = await import('/src/shared/api/mock/demo.ts')
     return mockStores.find((store) => store.kind === 'bank' && !store.archived && !store.parent_id && !store.group_only).id`,
  )
}

const has = (app: App, selector: string) =>
  app.page.eval<boolean>(`return document.querySelector('${selector}') !== null`)

async function openAccount(app: App, id: string, width: Width) {
  await app.at(`/stores/${id}`, { width })
  await app.waitFor(`return document.querySelector('[data-account-actions]') !== null`, 'the account page')
}

/** The wallet names Quick add offers in its picker. */
async function offered(app: App, width: Width): Promise<string> {
  await app.at('/', { width })
  await app.click('[data-tour="quick-add"]')
  await app.waitFor(`return document.querySelector('${DIALOG} #quick-store') !== null`, 'the quick add form')
  await app.click(`${DIALOG} #quick-store`)
  await app.waitFor(`return document.querySelector('[data-tree-row]') !== null`, 'the wallet list')
  return app.page.eval<string>(
    `return [...document.querySelectorAll('[data-tree-row]')].map((node) => node.textContent).join('|')`,
  )
}

for (const width of [390, 1280] as const) {
  test(`a followed account: no hand-made entry, ${width}px`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await app.cryptoModule(true)
    const followed = await followedStore(app)
    const exchange = await makeCard(app)
    const bank = await bankStore(app)

    await openAccount(app, followed, width)
    expect(await has(app, '[data-account-operation]')).toBe(false)
    expect(await has(app, '[data-account-reconcile]')).toBe(false)
    expect(await has(app, '[data-account-cashback]')).toBe(false)
    expect(await has(app, '[data-foreign-spend-add]')).toBe(false)
    await app.screenshot(`cnm-followed-${width}`)

    for (const id of [bank, exchange]) {
      await openAccount(app, id, width)
      expect(await has(app, '[data-account-operation]')).toBe(true)
      expect(await has(app, '[data-account-reconcile]')).toBe(true)
      expect(await has(app, '[data-account-cashback]')).toBe(true)
    }
    await openAccount(app, exchange, width)
    expect(await has(app, '[data-foreign-spend-add]')).toBe(true)
    await app.screenshot(`cnm-manual-${width}`)

    const names = await offered(app, width)
    expect(names).toContain('Bybit Card')
    expect(names).not.toContain('Followed')
    await app.screenshot(`cnm-quick-add-${width}`)
  })
}
