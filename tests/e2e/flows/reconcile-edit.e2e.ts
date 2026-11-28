import { expect, test } from '../harness/app'

/** The page code that lists the vault's corrections, then runs `then` on them (`all`). */
const withCorrections = (then: string) => `const { call } = await import('/src/shared/api/ipc.ts')
  const all = (await call('list_transactions', {})).filter((tx) => 'adjustment' in tx)
  ${then}`

// Owner Q60: a reconcile written as a correction is edited in place with «Изменить сверку», not added a second time.
test('«Изменить сверку» replaces the correction with the new amount', async ({ app }) => {
  await app.unlock()
  await app.at('/capital?open=everyday')
  await app.waitFor(`return document.querySelector('[data-store-row]') !== null`, 'an account row')
  await app.click('[data-store-row]')
  await app.waitFor(`return document.querySelector('[data-account-reconcile]') !== null`, 'the account page')
  const before = await app.page.eval<number>(withCorrections('return all.length'))

  await app.click('[data-account-reconcile]')
  await app.waitFor(`return document.querySelector('#reconcile-amount') !== null`, 'the reconcile dialog')
  await app.type('#reconcile-amount', '123456')
  await app.click('#reconcile-way-adjust')
  await app.click('#reconcile [type="submit"]')
  await app.waitFor(`return document.querySelector('#reconcile') === null`, 'the dialog closed')
  await app.waitFor(withCorrections(`return all.length === ${before + 1}`), 'the correction')

  // Its card: «Изменить сверку» opens the reconcile dialog on the balance the correction set.
  await app.page.eval(
    withCorrections(`const { openTxDetails } = await import('/src/shared/lib/tx-details.ts')
      openTxDetails(all[all.length - 1]); return true`),
  )
  await app.waitFor(`return document.querySelector('[data-tx-card-edit]') !== null`, 'the operation card')
  expect(await app.text('[data-tx-card-edit]')).toMatch(/Edit reconcile/)
  await app.click('[data-tx-card-edit]')
  await app.waitFor(`return document.querySelector('[data-reconcile-date]') !== null`, 'the reconcile edit')
  expect(await app.exists('#reconcile-way-adjust')).toBe(false)
  await app.waitFor(
    `return document.querySelector('#reconcile-amount')?.value.replace(/\\s/g, '') === '123456'`,
    'the balance after it',
  )
  await app.type('#reconcile-amount', '100000')
  await app.click('#reconcile [type="submit"]')
  await app.waitFor(`return document.querySelector('#reconcile') === null`, 'the dialog closed')

  // One correction, with the new amount: the old one is replaced, not joined by a second.
  await app.waitFor(
    withCorrections(
      `return all.length === ${before + 1} && all.some((tx) => tx.adjustment.lines[0]?.after === '100000')`,
    ),
    'the new amount',
  )
})
