import { type App, expect, test } from '../harness/app'

/**
 * The QR paths of `pair-device.e2e.ts`'s sibling (qr-pairing T13), on the mock: a vault-transfer receiver (the QR
 * and the typed code inside «Receive from another device»), a transfer sender that scans (confirmation with the vault
 * password, no list, no typing) and a camera refused for a sync join, which ends with the typed code.
 * The camera is scripted through `globalThis.__mockCamera`; the shown code is `482913`.
 */
const SYNC = '/settings?section=sync'
const there = (selector: string) => `return document.querySelector('${selector}') !== null`
const gone = (selector: string) => `return document.querySelector('${selector}') === null`
const camera = (app: App, script: { permission?: string; scanned?: string }) =>
  app.page.eval(`globalThis.__mockCamera = ${JSON.stringify(script)}; return true`)

async function openSync(app: App, width: 1280 | 390) {
  await app.unlock()
  await app.at(SYNC, { width })
  await app.waitFor(there('[data-settings-transfer]'), 'the transfer card')
}

for (const width of [1280, 390] as const) {
  test(`receive a vault: the QR and the code are shown together, a request is accepted, ${width}px`, async ({
    app,
  }) => {
    await openSync(app, width)
    await app.click('[data-transfer-receive-open]')
    await app.waitFor(there('[data-transfer-qr] [data-tour="pair-qr-show"] img'), 'the QR in the receive dialog')
    expect(await app.text('[data-tour="pair-qr-code"]')).toContain('482 913')
    expect(await app.exists('[data-transfer-name]')).toBe(true)
    await app.screenshot(`pair-qr-${width}-1-receive`)

    await app.waitFor(there('[data-transfer-request]'), 'the sender asking')
    await app.click('[data-transfer-accept]')
    await app.waitFor(there('[data-transfer-open]'), 'the received vault', 20000)
  })

  test(`send a vault by scanning: confirmation with the password, then connected, ${width}px`, async ({ app }) => {
    await openSync(app, width)
    await camera(app, { scanned: 'kopek-pair:1:t:00112233445566778899aabbccddeeff:abcdefghijklmnopqrstuvwxyz' })
    await app.click('[data-transfer-send-open]')
    await app.waitFor(there('[data-transfer-scan-open]'), 'the scan button')
    await app.click('[data-transfer-scan-open]')
    await app.waitFor(there('[data-pair-allow]'), 'the camera question')
    await app.click('[data-pair-allow]')
    await app.waitFor(there('[data-camera-layer] [data-camera-cancel]'), 'the camera layer with Cancel')
    // The browser has no camera behind the page: a picture stands in for it, so the shot shows what is see-through.
    await app.page.eval(
      `document.documentElement.style.setProperty('background', 'linear-gradient(45deg, teal, orange)', 'important')`,
    )
    await app.page.eval(`return new Promise((done) => setTimeout(done, 650))`)
    await app.screenshot(`pair-qr-${width}-1-camera`)
    await app.page.eval(`document.documentElement.style.removeProperty('background')`)
    await app.waitFor(there('#pair-qr-password'), 'the confirmation with the password')
    expect(await app.exists('html[data-camera]')).toBe(false)
    expect(await app.text('[data-tour="pair-qr-join"]')).toContain('ab12 cd34')
    await app.screenshot(`pair-qr-${width}-2-send-confirm`)

    // A wrong vault password is refused and the scan can be started again.
    await app.type('#pair-qr-password', 'wrong')
    await app.click('[data-tour="pair-qr-join"] button[type="submit"]')
    await app.waitFor(there('[data-pair-retry]'), 'the refusal')
    await app.click('[data-pair-retry]')
    await app.waitFor(there('#pair-qr-password'), 'the confirmation again', 20000)
    await app.type('#pair-qr-password', 'secret')
    await app.click('[data-tour="pair-qr-join"] button[type="submit"]')
    await app.waitFor(there('[data-transfer-scan-open]'), 'the scan closed after the connect')
    expect(await app.exists('[data-pair-retry]')).toBe(false)
  })

  test(`camera refused: the join falls back to the typed code, ${width}px`, async ({ app }) => {
    await app.unlock()
    await app.at(SYNC, { width })
    await camera(app, { permission: 'denied' })
    await app.waitFor(there('[data-tour="settings-sync-devices"] button'), 'the devices card')
    await app.click('[data-tour="settings-sync-devices"] button')
    await app.waitFor(there('[data-settings-add-device] button'), 'the dialog')
    if (!(await app.exists('[data-pair-device]'))) await app.click('[data-settings-add-device] button')
    await app.waitFor(there('[data-pair-device][data-side="choose"]'), 'the choice')
    await app.click('[data-pair-join]')
    await app.waitFor(there('[data-pair-qr]'), 'the two cards')
    await app.click('[data-pair-qr]')
    await app.waitFor(there('[data-pair-allow]'), 'the camera question')
    await app.click('[data-pair-allow]')
    await app.waitFor(`return document.body.innerText.includes('Camera access')`, 'the refusal text')
    expect(await app.exists('[data-pair-code]')).toBe(true)
    await app.screenshot(`pair-qr-${width}-3-camera-denied`)

    await app.click('[data-pair-code]')
    await app.waitFor(there('#pair-qr-code'), 'the code field')
    await app.type('#pair-qr-code', '482913')
    await app.click('[data-tour="pair-qr-code-entry"] button[type="submit"]')
    await app.waitFor(gone('[data-settings-add-device]'), 'the dialog to close')
    await app.waitFor(`return document.body.innerText.includes('Pixel 8')`, 'the paired device')
  })
}
