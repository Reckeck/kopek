import { expect, test, type App } from '../harness/app'

const RUB = `{ symbol: 'RUB', name: 'RUB', coingecko_id: null, chain: 'fiat', contract: null, quote: 'RUB' }`
const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`

/** A bank with a card and a «cushion» sub-account; the cushion is archived, with `archiveAll` the card too. */
async function bankWithArchived(
  app: App,
  name: string,
  archiveAll = false,
): Promise<{ bank: string; cushion: string }> {
  return app.page.eval(`${CALL}
    const bank = await call('create_store', { input: { kind: 'bank', color: '', note: '', name: '${name}' } })
    const sub = (title, type) => call('create_store', { input: { kind: 'bank', color: '', note: '', name: title, parent_id: bank.id, sub_type: type, binding: { asset: ${RUB} } } })
    const card = await sub('${name} card', 'card')
    const cushion = await sub('${name} cushion', 'savings')
    await call('archive_store', { id: cushion.id, archived: true })
    if (${archiveAll}) await call('archive_store', { id: card.id, archived: true })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return { bank: bank.id, cushion: cushion.id }`)
}

const CARD = `document.querySelector('[data-account-card="sub-accounts"]')`
const rowOf = (name: string) =>
  `[...${CARD}.querySelectorAll('a[data-entity]')].find((row) => row.textContent.includes('${name}'))`

test('Q132: an archived sub-account reads archived on its parent, on «Капитал» and on its own page', async ({
  app,
}) => {
  await app.unlock()
  const ids = await bankWithArchived(app, 'Q132 bank')

  // The parent: the live card in the list, the archived cushion folded under «Archive · 1», muted and marked.
  await app.at(`/stores/${ids.bank}`, { width: 1280 })
  await app.waitFor(`return ${CARD}?.textContent.includes('Q132 bank card')`, 'the sub-accounts card')
  expect(await app.page.eval(`return !!${rowOf('Q132 bank cushion')}`)).toBe(false)
  expect(await app.text('[data-sub-archive]')).toContain('Archive · 1')
  await app.click('[data-sub-archive]')
  await app.waitFor(`return !!${rowOf('Q132 bank cushion')}`, 'the archived sub-account')
  const cushion = await app.page.eval<{ archived: boolean; text: string }>(
    `const row = ${rowOf('Q132 bank cushion')}; return { archived: row.hasAttribute('data-sub-archived'), text: row.textContent }`,
  )
  expect(cushion.archived).toBe(true)
  expect(cushion.text).toContain('archived')

  // «Капитал»: the archived sub-account is out of the tree and out of its parent's count.
  await app.at('/capital?open=everyday', { width: 1280 })
  await app.waitFor(
    `return [...document.querySelectorAll('[data-store-row]')].some((row) => row.textContent.includes('Q132 bank card'))`,
    'the bank on «Капитал»',
  )
  const capital = await app.page.eval<string>(
    `return [...document.querySelectorAll('[data-store-row]')].filter((row) => row.textContent.includes('Q132')).map((row) => row.textContent).join(' | ')`,
  )
  expect(capital).not.toContain('cushion')
  expect(capital).toContain('Sub-accounts: 1')

  // Its own page: «The account is archived» with «Restore from archive»; the danger card no longer offers to archive.
  await app.at(`/stores/${ids.cushion}`, { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-account-archived]') !== null`, 'the archived notice')
  await app.click('[data-account-restore]')
  await app.waitFor(`return document.querySelector('[data-account-archived]') === null`, 'the account restored')
})

test('Q132: a parent whose sub-accounts are all archived lists them with a note; archiving it archives them', async ({
  app,
}) => {
  await app.unlock()
  const ids = await bankWithArchived(app, 'Q132 all', true)
  await app.at(`/stores/${ids.bank}`, { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-sub-all-archived]') !== null`, 'the all-archived note')
  expect(await app.page.eval(`return ${CARD}.querySelectorAll('a[data-sub-archived]').length`)).toBe(2)
  await app.screenshot('q132-all-archived')

  const children = await app.page.eval<boolean[]>(`${CALL}
    await call('archive_store', { id: '${ids.bank}', archived: true })
    const overview = await call('get_store_overview', { storeId: '${ids.bank}', includeChildren: true })
    return [overview.store.archived, ...overview.children.map((child) => child.store.archived)]`)
  expect(children).toEqual([true, true, true])
})
