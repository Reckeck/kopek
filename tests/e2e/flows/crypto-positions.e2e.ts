import { expect, test } from '../harness/app'

test('the DeFi positions screen lists the open positions with their worth', async ({ app }) => {
  await app.unlock()
  await app.cryptoModule(true)
  await app.at('/crypto/positions')
  await app.waitFor(`return document.querySelector('[data-position-row]') !== null`, 'a position row')
  expect(await app.exists('[data-route-placeholder]')).toBe(false)
  expect(await app.exists('[data-positions-total]')).toBe(true)
  expect(await app.exists('[data-position-flow]')).toBe(true)
})

test('the closed positions stay hidden until the switch is on', async ({ app }) => {
  await app.unlock()
  await app.cryptoModule(true)
  await app.at('/crypto/positions')
  await app.waitFor(`return document.querySelector('[data-position-row]') !== null`, 'a position row')
  expect(await app.exists('[data-position-closed]')).toBe(false)
  await app.click('[data-show-closed]')
  await app.waitFor(`return document.querySelector('[data-position-closed]') !== null`, 'the closed position to appear')
})

// The investments page became Capital's «Вложения» (Q33); the DeFi positions are reached from the crypto class.
test('Capital leads from the crypto class to the coins and DeFi', async ({ app }) => {
  await app.unlock()
  await app.cryptoModule(true)
  await app.at('/capital?open=crypto')
  await app.waitFor(`return document.querySelector('[data-capital-crypto-row]') !== null`, 'the coins and DeFi row')
  await app.click('[data-capital-crypto-row]')
  await app.waitFor(`return location.pathname === '/crypto'`, 'the crypto screen')
})
