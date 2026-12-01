import { type App, expect, test } from '../harness/app'

const ADDRESS = '0x7a3F000000000000000000000000000000009bC1'

/**
 * Settings › «Источники данных» hosts what the crypto module lost with the old UI: connecting a public address
 * (watch-only), refreshing and removing it, the nodes of each network with a test and a reset, and the wipe behind a
 * typed word. At 1280 and 390 px; the screenshots go to `.cache/e2e/`.
 */
async function openSources(app: App, width: 1280 | 390) {
  await app.at('/settings?section=sources', { width })
  await app.waitFor(
    `return document.querySelector('[data-settings-crypto-addresses]') !== null`,
    'the addresses section',
  )
}

for (const width of [1280, 390] as const) {
  test(`a public address is connected, refreshed and removed (${width})`, async ({ app }) => {
    await app.unlock()
    await app.cryptoModule(true)
    await openSources(app, width)
    await app.screenshot(`crypto-addresses-${width}-empty`)

    await app.click('[data-crypto-connect]')
    await app.waitFor(`return document.querySelector('#crypto-address') !== null`, 'the connect dialog')
    // A seed phrase is refused on the spot and nothing of it is kept.
    await app.type('#crypto-address', 'witch collapse practice feed shame open despair creek road again ice least')
    await app.waitFor(`return document.querySelector('[data-crypto-secret-refused]') !== null`, 'the secret refusal')
    expect(await app.value('#crypto-address')).toBe('')
    // An invalid address is said under the field on save.
    await app.type('#crypto-address', '0x123')
    await app.click('[data-form-dialog-submit]')
    await app.waitFor(
      `return document.querySelector('#crypto-address')?.closest('[data-slot=form-field], div')?.textContent.includes('0x and 40')`,
      'the address error',
    )
    await app.screenshot(`crypto-addresses-${width}-connect-error`)
    await app.type('#crypto-address', ADDRESS)
    await app.click('[data-form-dialog-submit]')
    await app.waitFor(`return document.querySelector('[data-address-account]') !== null`, 'the connected address')
    expect(await app.text('[data-address-account]')).toContain('Ethereum')
    await app.screenshot(`crypto-addresses-${width}-connected`)

    if (width === 1280) {
      await app.click('[data-address-account] button[aria-haspopup="menu"]')
      await app.clickText('[role="menuitem"]', 'Refresh now')
      await app.click('[data-address-account] button[aria-haspopup="menu"]')
      await app.clickText('[role="menuitem"]', 'Remove the address')
      await app.waitFor(`return document.querySelector('[data-confirm-action]') !== null`, 'the remove confirmation')
      await app.screenshot(`crypto-addresses-${width}-remove`)
      await app.click('[data-confirm-action]')
      await app.waitFor(`return document.querySelector('[data-address-account]') === null`, 'the address gone')
    }
  })

  test(`the RPC of a network is checked, saved and reset (${width})`, async ({ app }) => {
    await app.unlock()
    await app.cryptoModule(true)
    await openSources(app, width)
    await app.waitFor(`return document.querySelector('[data-network="ethereum"]') !== null`, 'the network rows')
    await app.screenshot(`crypto-networks-${width}-list`)
    await app.click('[data-network="ethereum"]')
    await app.waitFor(`return document.querySelector('#crypto-network-rpc') !== null`, 'the node editor')
    await app.type('#crypto-network-rpc', 'http://node.example.org')
    await app.click('[data-form-dialog-submit]')
    await app.waitFor(
      `return document.querySelector('#crypto-network-rpc')?.closest('[data-slot=form-field], div')?.textContent.includes('https')`,
      'the address error',
    )
    await app.screenshot(`crypto-networks-${width}-error`)
    await app.type('#crypto-network-rpc', 'https://node.example.org')
    await app.click('[data-form-dialog-submit]')
    await app.waitFor(`return document.querySelector('#crypto-network-rpc') === null`, 'the editor closed after save')
    await app.waitFor(
      `return document.querySelector('[data-network="ethereum"]')?.textContent.includes('Own node')`,
      'the own node mark',
    )
    await app.click('[data-network="ethereum"]')
    await app.waitFor(`return document.querySelector('[data-network-reset]') !== null`, 'the editor again')
    await app.click('[data-network-test-rpc]')
    await app.click('[data-network-reset]')
    await app.waitFor(`return document.querySelector('#crypto-network-rpc') === null`, 'the editor closed after reset')
    await app.waitFor(
      `return document.querySelector('[data-network="ethereum"]')?.textContent.includes('Preset')`,
      'the preset mark',
    )
  })

  test(`the wipe asks for the word before it removes anything (${width})`, async ({ app }) => {
    await app.unlock()
    await app.cryptoModule(true)
    await openSources(app, width)
    await app.click('[data-crypto-wipe-open]')
    await app.waitFor(`return document.querySelector('#crypto-wipe-word') !== null`, 'the wipe confirmation')
    await app.screenshot(`crypto-wipe-${width}-ask`)
    await app.click('[data-form-dialog-submit]')
    await app.waitFor(
      `return document.querySelector('#crypto-wipe-word')?.closest('[data-slot=form-field], div')?.textContent.includes('WIPE')`,
      'the word error',
    )
    expect(await app.exists('#crypto-wipe-word')).toBe(true)
    await app.type('#crypto-wipe-word', 'wipe')
    await app.click('[data-form-dialog-submit]')
    await app.waitFor(`return document.querySelector('#crypto-wipe-word') === null`, 'the dialog closed after the wipe')
  })
}
