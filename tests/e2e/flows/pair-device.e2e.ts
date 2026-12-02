import { type App, expect, test } from '../harness/app'

/**
 * Settings › Sync › «Добавить устройство» (qr-pairing T12) on the mock: the choice, the shown QR with its code, the
 * typed-code join, a wrong code that leaves the window open, and the backend's `pair-qr-state` on the show side
 * (`__mockPairQrState`, the code is `482913`).
 */
const SYNC = '/settings?section=sync'
const ADD = '[data-tour="settings-sync-devices"] button'
const gone = (selector: string) => `return document.querySelector('${selector}') === null`
const there = (selector: string) => `return document.querySelector('${selector}') !== null`
const noScrollX = (app: App) =>
  app.page.eval<boolean>(`return document.documentElement.scrollWidth <= document.documentElement.clientWidth`)
const pushState = (app: App, state: string, code: string | null = null) =>
  app.page.eval(`globalThis.__mockPairQrState(${JSON.stringify(state)}, ${JSON.stringify(code)}); return true`)

async function openChoice(app: App, width: 1280 | 390) {
  await app.unlock()
  await app.at(SYNC, { width })
  await app.waitFor(there(ADD), 'the devices card')
  await app.click(ADD)
  // Sync is off in a fresh mock: turn it on, the choice follows.
  await app.waitFor(there('[data-settings-add-device] button'), 'the dialog')
  if (!(await app.exists('[data-pair-device]'))) await app.click('[data-settings-add-device] button')
  await app.waitFor(there('[data-pair-device][data-side="choose"]'), 'the choice')
}

for (const width of [1280, 390] as const) {
  test(`add a device: show a code, the other device refuses twice then pairs, ${width}px`, async ({ app }) => {
    await openChoice(app, width)
    await app.screenshot(`pair-device-${width}-1-choice`)
    await app.click('[data-pair-show]')
    await app.waitFor(there('[data-tour="pair-qr-show"] img'), 'the QR')
    expect(await app.text('[data-tour="pair-qr-code"]')).toContain('482 913')
    expect(await noScrollX(app)).toBe(true)
    await app.screenshot(`pair-device-${width}-2-show`)

    // A refused try keeps the QR and the code and says the tries left.
    await pushState(app, 'failed', 'SYNC_BAD_CODE')
    await app.waitFor(there('[data-pair-wrong]'), 'the inline error')
    expect(await app.text('[data-pair-wrong]')).toContain('2')
    expect(await app.exists('[data-tour="pair-qr-show"] img')).toBe(true)

    await pushState(app, 'peer-connected')
    await app.waitFor(`return document.body.innerText.includes('connecting')`, 'the connecting state')
    await pushState(app, 'done')
    await app.waitFor(gone('[data-settings-add-device]'), 'the dialog to close')
    await app.waitFor(`return document.body.innerText.includes('Pixel 8')`, 'the paired device in the list')
  })

  test(`add a device: connect with a typed code, a wrong code stays in the window, ${width}px`, async ({ app }) => {
    await openChoice(app, width)
    await app.click('[data-pair-join]')
    await app.waitFor(there('[data-pair-code]'), 'the two cards')
    await app.click('[data-pair-code]')
    await app.waitFor(there('#pair-qr-code'), 'the code field')
    await app.screenshot(`pair-device-${width}-3-code-entry`)

    await app.type('#pair-qr-code', '111111')
    await app.click('[data-tour="pair-qr-code-entry"] button[type="submit"]')
    await app.waitFor(
      `return document.querySelector('[data-tour="pair-qr-join"] [role="alert"]') !== null`,
      'the wrong code',
    )
    expect(await app.exists('[data-settings-add-device]')).toBe(true)
    await app.screenshot(`pair-device-${width}-4-wrong-code`)

    await app.click('[data-pair-retry]')
    await app.waitFor(there('#pair-qr-code'), 'the field again')
    await app.type('#pair-qr-code', '482913')
    await app.click('[data-tour="pair-qr-code-entry"] button[type="submit"]')
    await app.waitFor(gone('[data-settings-add-device]'), 'the dialog to close')
    await app.waitFor(`return document.body.innerText.includes('Pixel 8')`, 'the paired device')
  })
}

test('add a device: an expired window is final at once', async ({ app }) => {
  await openChoice(app, 1280)
  await app.click('[data-pair-show]')
  await app.waitFor(there('[data-tour="pair-qr-show"] img'), 'the QR')
  await pushState(app, 'failed', 'SYNC_QR_EXPIRED')
  await app.waitFor(`return document.body.innerText.includes('The code expired')`, 'the expiry')
  expect(await app.exists('[data-tour="pair-qr-show"] img')).toBe(false)
})
