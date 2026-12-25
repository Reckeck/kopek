import { expect, test } from '../harness/app'
import type { App } from '../harness/app'

const ITEM = '[data-overlay="profile-menu"] [data-profile-item="notifications"]'
const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const LIST = '[data-notifications-page]'

/** The mock keeps its notices in the page's memory: every test makes sure one unread notice is there. */
const sendUnread = (app: App) =>
  app.page.eval(
    `${CALL} await call('send_test_notification'); const { queryClient } = await import('/src/app/providers/query/index.ts'); await queryClient.invalidateQueries({ queryKey: ['notifications'] }); return true`,
  )

const unreadCount = (app: App) =>
  app.page.eval<number>(`return document.querySelectorAll('${LIST} [data-unread]').length`)

for (const width of [1280, 390] as const) {
  test(`${width}: the profile menu row opens the notifications page; reading all clears the count`, async ({ app }) => {
    await app.unlock()
    await sendUnread(app)
    await app.at('/', { width })
    await app.click('[data-profile-trigger]')
    await app.waitFor(`return document.querySelector('${ITEM} [data-profile-badge]') !== null`, 'the unread count')
    const badge = Number(await app.text(`${ITEM} [data-profile-badge]`))
    expect(badge).toBeGreaterThanOrEqual(1)
    await app.click(ITEM)
    await app.waitFor(`return location.pathname === '/notifications'`, 'the page')
    await app.waitFor(`return document.querySelector('${LIST} [data-notice]') !== null`, 'the journal')
    expect(await app.exists('[data-overlay="profile-menu"]')).toBe(false)
    expect(await unreadCount(app)).toBe(badge)
    expect(Number(await app.text('[data-notifications-unread]'))).toBe(badge)

    await app.click('[data-notifications-read-all]')
    await app.waitFor(`return document.querySelectorAll('${LIST} [data-unread]').length === 0`, 'all read')
    expect(await app.exists('[data-notifications-read-all]')).toBe(false)
    expect(await app.exists('[data-notifications-unread]')).toBe(false)
  })
}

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
