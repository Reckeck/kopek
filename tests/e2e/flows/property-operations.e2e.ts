import { expect, test } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const REFRESH = `const { queryClient } = await import('/src/app/providers/query/index.ts'); await queryClient.invalidateQueries();`

// Utilities redesign U1: a bill paid from a wallet is an operation of the home, so the home's page lists it and
// «Все ›» opens the journal on the property (an «Объект» chip), not on one wallet.
test('a utility bill paid from a wallet shows in the property operations and in the journal on the property', async ({
  app,
}) => {
  await app.unlock({ locale: 'ru' })
  const { propertyId, walletId } = await app.page.eval<{ propertyId: string; walletId: string }>(`${CALL}
    const { previousPeriodOf, shiftPeriod } = await import('/src/shared/lib/utility-period.ts')
    const stores = await call('list_stores')
    const property = stores.find((entry) => entry.kind === 'property' && !entry.parent_id)
    const wallet = stores.find((entry) => entry.kind !== 'property' && !entry.archived && !entry.parent_id)
    const item = await call('create_utility_item', { input: {
      name: 'U1 вода', active: true, kind: { static: { amount: '42' } },
      currency: 'usd', property_id: property.id, store_id: null, category: 'utilities',
    } })
    await call('pay_utility_bill', { input: { property_id: property.id, period: shiftPeriod(previousPeriodOf(new Date()), -1),
      store_id: wallet.id, timestamp: null,
      lines: [{ item_id: item.id, amount: '42', reading: null, reading_day: null, zone_readings: [] }] } })
    ${REFRESH}
    return { propertyId: property.id, walletId: wallet.id }`)

  await app.at(`/stores/${propertyId}`, { width: 1280 })
  await app.waitFor(
    `return document.querySelector('[data-account-card="operations"] [data-feed-rows]')?.textContent.includes('−42')`,
    'the property operations',
  )
  expect(await app.text('[data-account-card="operations"] [data-feed-rows]')).toContain('ЖКХ')

  // The feed leaves the page only through «⋯ → Открыть в журнале» (budget rework, W1).
  const menu = '[data-account-card="operations"] [data-feed-head] button[aria-haspopup="menu"]'
  await app.waitFor(`return document.querySelector(${JSON.stringify(menu)}) !== null`, 'the feed menu')
  const [left, top] = await app.page.eval<[number, number]>(
    `const el = document.querySelector(${JSON.stringify(menu)}); el.scrollIntoView({ block: 'center' });
     const rect = el.getBoundingClientRect(); return [Math.round(rect.left + rect.width / 2), Math.round(rect.top + rect.height / 2)]`,
  )
  await app.page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: left, y: top })
  for (const type of ['mousePressed', 'mouseReleased'])
    await app.page.send('Input.dispatchMouseEvent', { type, x: left, y: top, button: 'left', clickCount: 1 })
  await app.clickText('[role="menuitem"]', '(Открыть в журнале|Open in the journal)')
  await app.waitFor(`return location.pathname === '/money/operations'`, 'the journal')
  expect(await app.page.eval<string>(`return location.search`)).toContain(`property=${propertyId}`)
  expect(await app.page.eval<string>(`return location.search`)).not.toContain(`store=${walletId}`)
  await app.waitFor(
    `return [...document.querySelectorAll('[data-tx-row]')].some((row) => row.textContent.includes('−42'))`,
    'the bill in the journal',
  )
  await app.waitFor(`return document.querySelector('[data-filter-chip]')?.textContent.includes('Объект')`, 'the chip')
})
