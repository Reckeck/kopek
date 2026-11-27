import { expect, test } from '../harness/app'

/**
 * Crypto is a module (owner, Q17): below protection level 3 its screens lead to the explain screen and Capital has
 * no crypto cards; at level 3 Settings › «Модули» switches it off and on, and the data comes back with it.
 */
test('below level 3 a crypto screen explains the module and offers the raise', async ({ app }) => {
  await app.unlock()
  // An earlier file may have left the page at level 3 (`?biometric`): the password's level.
  await app.cryptoModule(false)
  await app.at('/crypto/module?from=/crypto/positions')
  await app.page.eval(
    `document.querySelector('#app').__vue_app__.config.globalProperties.$router.push('/crypto/positions'); return true`,
  )
  await app.waitFor(`return location.pathname === '/crypto/module'`, 'the explain screen instead of the positions')
  await app.waitFor(`return document.querySelector('[data-crypto-module-action]') !== null`, 'the raise link')
  expect(await app.text('[data-crypto-module-action]')).toMatch(/raise/i)
  await app.click('[data-crypto-module-action]')
  await app.waitFor(`return document.querySelector('[data-settings-modules]') !== null`, 'Settings › Modules')
})

test('at level 3 the module switch hides the crypto screens and shows them again', async ({ app }) => {
  await app.unlock()
  await app.cryptoModule(true)
  await app.at('/settings?section=modules')
  await app.waitFor(`return document.querySelector('#settings-module-crypto') !== null`, 'the module switch')
  expect(
    await app.page.eval<string>(`return document.querySelector('#settings-module-crypto').getAttribute('data-state')`),
  ).toBe('checked')
  await app.click('#settings-module-crypto')
  await app.waitFor(
    `return document.querySelector('#settings-module-crypto')?.getAttribute('data-state') === 'unchecked'`,
    'the module off',
  )
  await app.page.eval(
    `document.querySelector('#app').__vue_app__.config.globalProperties.$router.push('/crypto'); return true`,
  )
  await app.waitFor(`return location.pathname === '/crypto/module'`, 'the explain screen while the module is off')
  await app.click('[data-crypto-module-action]')
  await app.waitFor(`return location.pathname === '/crypto'`, 'back to «Крипто» once the module is on')
})
