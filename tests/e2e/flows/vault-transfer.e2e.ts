import { type App, expect, test } from '../harness/app'
import { URL_OF } from '../harness/in-page'

/**
 * Handing the vault to a new device (docs/sync/transfer.md): the receiving side on the unlock screen, the sending side in
 * Settings › Sync, on the mock's scripted device («Тихий Банан» asks to send; «Сочный Апельсин» is nearby, password
 * `secret`, code `482913`).
 */
const VAULT = `const vault = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('vault');`
const SYNC = '/settings?section=sync'

const phase = (name: string, root = 'receive') =>
  `return document.querySelector('[data-transfer-${root}][data-phase="${name}"]') !== null`
const noScrollX = (app: App) =>
  app.page.eval<boolean>(`return document.documentElement.scrollWidth <= document.documentElement.clientWidth`)

async function lock(app: App) {
  await app.page.eval(`${VAULT} await vault.lock(); return true`)
  await app.waitFor(`return document.querySelector('[data-unlock-title]') !== null`, 'the unlock screen')
}

/** On a phone «Получить» is in the sheet of other vaults; on a desktop it is a link under the card. */
async function openReceive(app: App, width: 1280 | 390) {
  if (width === 1280) await app.click('[data-unlock-receive]')
  else {
    await app.click('[data-unlock-other]')
    await app.waitFor(`return document.querySelector('[data-unlock-sheet-receive]') !== null`, 'the sheet')
    await app.click('[data-unlock-sheet-receive]')
  }
  await app.waitFor(phase('waiting'), 'the receiving window')
}

for (const width of [1280, 390] as const) {
  test(`receiving: a code, progress, then Open asks the password, ${width}px`, async ({ app }) => {
    await app.unlock()
    await app.at('/', { width })
    await lock(app)
    await openReceive(app, width)
    expect(await app.text('[data-transfer-name]')).toBe('Тихий Банан')
    await app.screenshot(`vault-transfer-${width}-receive-1-waiting`)

    await app.waitFor(phase('request'), 'the request of the sender')
    expect(await app.text('[data-transfer-request]')).toContain('Laptop')
    await app.screenshot(`vault-transfer-${width}-receive-2-request`)
    await app.click('[data-transfer-accept]')

    await app.waitFor(phase('code'), 'the code')
    expect(await app.text('[data-transfer-code]')).toBe('482 913')
    await app.screenshot(`vault-transfer-${width}-receive-3-code`)

    await app.waitFor(phase('transferring'), 'the progress')
    await app.waitFor(phase('done'), 'the end of the transfer', 20000)
    expect(await noScrollX(app)).toBe(true)
    await app.screenshot(`vault-transfer-${width}-receive-4-done`)

    // The received vault has a password: Open leaves it to the unlock sheet.
    await app.click('[data-transfer-open]')
    await app.waitFor(
      `return document.querySelector('#unlock-form') !== null`,
      'the password sheet of the received vault',
    )
    await app.type('#unlock-form input[type="password"]', 'secret')
    await app.click('#unlock-form button[type="submit"], button[form="unlock-form"]')
    await app.waitFor(`${VAULT} return vault.locked === false`, 'the received vault to open')
  })
}

test('receiving: declining the request goes back to waiting with a reason', async ({ app }) => {
  await app.unlock()
  await app.at('/', { width: 1280 })
  await lock(app)
  await openReceive(app, 1280)
  await app.waitFor(phase('request'), 'the request')
  await app.click('[data-transfer-decline]')
  await app.waitFor(`return document.querySelector('[data-transfer-error]') !== null`, 'the reason')
  expect(await app.text('[data-transfer-error]')).not.toBe('')
  await app.click('[data-transfer-cancel]')
  await app.waitFor(`return document.querySelector('[data-transfer-receive]') === null`, 'the dialog to close')
})

test('receiving: Cancel closes the window', async ({ app }) => {
  await app.unlock()
  await app.at('/', { width: 1280 })
  await lock(app)
  await openReceive(app, 1280)
  await app.click('[data-transfer-cancel]')
  await app.waitFor(`return document.querySelector('[data-transfer-receive]') === null`, 'the dialog to close')
})

for (const width of [1280, 390] as const) {
  test(`sending: device, password, code, progress, done, ${width}px`, async ({ app }) => {
    await app.unlock()
    await app.at(SYNC, { width })
    await app.waitFor(`return document.querySelector('[data-transfer-send-open]') !== null`, 'the transfer card')
    await app.screenshot(`vault-transfer-${width}-send-0-card`)
    await app.click('[data-transfer-send-open]')
    await app.waitFor(`return document.querySelector('[data-transfer-device]') !== null`, 'the device nearby')
    await app.screenshot(`vault-transfer-${width}-send-1-pick`)

    // Nothing picked, no password: the form says what is missing.
    await app.click('[data-transfer-submit]')
    await app.waitFor(
      `return document.querySelector('[data-transfer-pick] [data-invalid], [data-transfer-pick] .text-destructive') !== null`,
      'the hints',
    )

    await app.click('[data-transfer-device]')
    await app.type('#transfer-password', 'wrong')
    await app.click('[data-transfer-submit]')
    await app.waitFor(`return document.body.innerText.includes('Wrong password')`, 'the wrong password')
    await app.screenshot(`vault-transfer-${width}-send-2-wrong-password`)

    await app.type('#transfer-password', 'secret')
    await app.click('[data-transfer-submit]')
    await app.waitFor(phase('waiting', 'send'), 'the wait for Accept')
    await app.waitFor(phase('code', 'send'), 'the code step')

    // A wrong code: the field empties and the tries left are said.
    await app.type('#transfer-code', '111111')
    await app.click('[data-transfer-confirm]')
    await app.waitFor(`return document.body.innerText.includes('tries left: 2')`, 'the wrong code')
    expect(await app.value('#transfer-code')).toBe('')
    await app.screenshot(`vault-transfer-${width}-send-3-wrong-code`)

    await app.type('#transfer-code', '482913')
    await app.click('[data-transfer-confirm]')
    await app.waitFor(phase('transferring', 'send'), 'the progress')
    await app.screenshot(`vault-transfer-${width}-send-4-progress`)
    await app.waitFor(phase('done', 'send'), 'the end of the transfer', 20000)
    expect(await noScrollX(app)).toBe(true)
    await app.screenshot(`vault-transfer-${width}-send-5-done`)
    await app.click('[data-transfer-close]')
    await app.waitFor(`return document.querySelector('[data-transfer-send]') === null`, 'the dialog to close')
  })
}

test('sending: three wrong codes end the request, Try again starts over', async ({ app }) => {
  await app.unlock()
  await app.at(SYNC, { width: 1280 })
  await app.click('[data-transfer-send-open]')
  await app.waitFor(`return document.querySelector('[data-transfer-device]') !== null`, 'the device')
  await app.click('[data-transfer-device]')
  await app.type('#transfer-password', 'secret')
  await app.click('[data-transfer-submit]')
  await app.waitFor(phase('code', 'send'), 'the code step')
  for (const left of [2, 1]) {
    await app.type('#transfer-code', '111111')
    await app.click('[data-transfer-confirm]')
    await app.waitFor(`return document.body.innerText.includes('tries left: ${left}')`, 'the wrong code')
  }
  await app.type('#transfer-code', '111111')
  await app.click('[data-transfer-confirm]')
  await app.waitFor(phase('failed', 'send'), 'the failure')
  expect(await app.text('[data-transfer-error]')).not.toBe('')
  await app.screenshot('vault-transfer-1280-send-6-failed')
  await app.click('[data-transfer-again]')
  await app.waitFor(phase('idle', 'send'), 'the pick step again')
  await app.click('[data-transfer-cancel]')
  await app.waitFor(`return document.querySelector('[data-transfer-send]') === null`, 'the dialog to close')
})

test('sending: Cancel in the middle closes the dialog and stops the session', async ({ app }) => {
  await app.unlock()
  await app.at(SYNC, { width: 1280 })
  await app.click('[data-transfer-send-open]')
  await app.waitFor(`return document.querySelector('[data-transfer-device]') !== null`, 'the device')
  await app.click('[data-transfer-device]')
  await app.type('#transfer-password', 'secret')
  await app.click('[data-transfer-submit]')
  await app.waitFor(phase('code', 'send'), 'the code step')
  await app.click('[data-transfer-cancel]')
  await app.waitFor(`return document.querySelector('[data-transfer-send]') === null`, 'the dialog to close')
  // Opening again starts at the device list, not in the old session.
  await app.click('[data-transfer-send-open]')
  await app.waitFor(phase('idle', 'send'), 'a fresh pick step')
  await app.click('[data-transfer-cancel]')
})

/** What the "device" offers for the fingerprint confirmation; the cached security state is dropped so the dialog re-reads it. */
const setDevice = (state: string) => `
  ${URL_OF}
  const biometric = await import(urlOf('shared/api/mock/commands-security-biometric.ts'))
  biometric.mockBiometric.set(${JSON.stringify(state)})
  document.querySelector('#app').__vue_app__._context.provides.VUE_QUERY_CLIENT.invalidateQueries()
  return true`
const FINGERPRINT = '[data-transfer-pick] [data-biometric-confirm] button'

async function openSend(app: App, device: string) {
  await app.unlock()
  await app.at(SYNC, { width: 1280 })
  await app.page.eval(setDevice(device))
  await app.click('[data-transfer-send-open]')
  await app.waitFor(`return document.querySelector('[data-transfer-device]') !== null`, 'the device nearby')
}

test('sending: a fingerprint stands in for the password', async ({ app }) => {
  await openSend(app, 'enabled')
  await app.waitFor(`return document.querySelector('${FINGERPRINT}') !== null`, 'the fingerprint button')
  // No device picked: the form says so, and the fingerprint does not send anything.
  await app.click(FINGERPRINT)
  await app.waitFor(
    `return document.querySelector('[data-transfer-pick] [data-invalid], [data-transfer-pick] .text-destructive') !== null`,
    'the missing device',
  )
  expect(await app.exists('[data-transfer-send][data-phase="waiting"]')).toBe(false)
  expect(
    await app.exists('#transfer-password + [role="alert"], [data-transfer-pick] [data-invalid] #transfer-password'),
  ).toBe(false)
  await app.click('[data-transfer-device]')
  await app.click(FINGERPRINT)
  await app.waitFor(phase('code', 'send'), 'the code step without a typed password')
  await app.click('[data-transfer-cancel]')
  await app.page.eval(setDevice('unavailable'))
})

test('sending: with the 7-day window closed there is no fingerprint button, only the password', async ({ app }) => {
  await openSend(app, 'expired')
  await app.waitFor(`return document.querySelector('#transfer-password') !== null`, 'the password field')
  expect(await app.exists(FINGERPRINT)).toBe(false)
  await app.click('[data-transfer-cancel]')
  await app.page.eval(setDevice('unavailable'))
})

test('sending: a device without biometrics shows no fingerprint button', async ({ app }) => {
  await openSend(app, 'unavailable')
  await app.waitFor(`return document.querySelector('#transfer-password') !== null`, 'the password field')
  expect(await app.exists(FINGERPRINT)).toBe(false)
  await app.click('[data-transfer-cancel]')
})
