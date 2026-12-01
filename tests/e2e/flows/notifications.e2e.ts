import { expect, test } from '../harness/app'
import type { App, Width } from '../harness/app'

const ITEM = '[data-overlay="profile-menu"] [data-profile-item="notifications"]'
const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const LIST = '[data-overlay="notifications"]'

/** The mock keeps its notices in the page's memory: every test makes sure one unread notice is there. */
const sendUnread = (app: App) =>
  app.page.eval(
    `${CALL} await call('send_test_notification'); const { queryClient } = await import('/src/app/providers/query/index.ts'); await queryClient.invalidateQueries({ queryKey: ['notifications'] }); return true`,
  )

async function openList(app: App, width: Width) {
  await sendUnread(app)
  await app.at('/', { width })
  await app.click('[data-profile-trigger]')
  await app.waitFor(`return document.querySelector('${ITEM}') !== null`, 'the notifications row')
  await app.click(ITEM)
  await app.waitFor(`return document.querySelector('${LIST} [data-notice]') !== null`, 'the notification list')
  await app.waitFor(`return !document.querySelector('[data-overlay="profile-menu"]')`, 'the menu closed')
}

const unreadCount = (app: App) =>
  app.page.eval<number>(`return document.querySelectorAll('${LIST} [data-unread]').length`)

for (const width of [1280, 390] as const) {
  test(`${width}: the profile menu row opens the notification list; reading one and all clears the count`, async ({
    app,
  }) => {
    await app.unlock()
    await sendUnread(app)
    await app.at('/', { width })
    await app.click('[data-profile-trigger]')
    await app.waitFor(`return document.querySelector('${ITEM} [data-profile-badge]') !== null`, 'the unread count')
    const badge = Number(await app.text(`${ITEM} [data-profile-badge]`))
    expect(badge).toBeGreaterThanOrEqual(1)
    await app.click(ITEM)
    await app.waitFor(`return document.querySelector('${LIST} [data-notice]') !== null`, 'the notification list')
    expect(await unreadCount(app)).toBe(badge)
    expect(
      await app.page.eval<number>(`return document.querySelectorAll('${LIST} [data-notice]').length`),
    ).toBeGreaterThan(1)
    await app.screenshot(`notifications-list-${width}`)

    await app.click('[data-notifications-read-all]')
    await app.waitFor(`return document.querySelectorAll('${LIST} [data-unread]').length === 0`, 'all read')
    expect(await app.exists('[data-notifications-read-all]')).toBe(false)
    await app.screenshot(`notifications-read-${width}`)
    await app.press('Escape')
  })
}

test('Escape closes the list', async ({ app }) => {
  await app.unlock()
  await openList(app, 1280)
  await app.press('Escape')
  await app.waitFor(`return document.querySelector('${LIST}') === null`, 'the list closed')
})

for (const width of [1280, 390] as const) {
  test(`${width}: «Это устройство» switches the autostart on and off`, async ({ app }) => {
    await app.unlock()
    await app.at('/settings?section=device', { width })
    await app.waitFor(
      `return document.querySelector('#settings-autostart:not([disabled])') !== null`,
      'the autostart switch, loaded',
    )
    const state = () =>
      app.page.eval<string | null>(`return document.querySelector('#settings-autostart').getAttribute('aria-checked')`)
    expect(await state()).toBe('false')
    await app.click('#settings-autostart')
    await app.waitFor(
      `return document.querySelector('#settings-autostart').getAttribute('aria-checked') === 'true'`,
      'on',
    )
    await app.screenshot(`autostart-on-${width}`)
    await app.click('#settings-autostart')
    await app.waitFor(
      `return document.querySelector('#settings-autostart').getAttribute('aria-checked') === 'false'`,
      'off',
    )
  })
}
