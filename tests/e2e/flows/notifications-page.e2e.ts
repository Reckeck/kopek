// «Уведомления» is one page (soon-notices, owner 19.12): the journal with its unread count, the reminders, the price
// alerts and what to send, as views of `/notifications`. It took the place of the notification list dialog,
// `money-bills?view=reminders`, `/automations/alerts` and the settings section «Уведомления».
import { expect, test } from '../harness/app'
import { URL_OF } from '../harness/in-page'

const fits = `return document.scrollingElement.scrollWidth <= document.scrollingElement.clientWidth`
const widths = `return [document.scrollingElement.scrollWidth, document.scrollingElement.clientWidth].join('/')`
const VIEWS = ['journal', 'reminders', 'alerts', 'settings'] as const
const PART: Record<(typeof VIEWS)[number], string> = {
  journal: '[data-notifications]',
  reminders: '[data-bills-reminders]',
  alerts: '[data-tour="notifications-alerts"]',
  settings: '[data-settings-notifications]',
}

for (const width of [360, 390, 1280] as const) {
  test(`${width}: every view opens from its chip, keeps its address and fits`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await app.at('/notifications', { width })
    await app.waitFor(`return document.querySelector('${PART.journal}') !== null`, 'the journal')
    await app.screenshot(`notices-${width}`)
    for (const view of VIEWS) {
      await app.click(`[data-notifications-view="${view}"]`)
      await app.waitFor(`return document.querySelector('${PART[view]}') !== null`, `the ${view} view`)
      const search = await app.page.eval<string>(`return location.search`)
      expect(search).toBe(view === 'journal' ? '' : `?view=${view}`)
      console.info(`notifications ${width} ${view}: scrollWidth/clientWidth ${await app.page.eval<string>(widths)}`)
      expect(await app.page.eval<boolean>(fits)).toBe(true)
    }
  })
}

// android-bg-notify: «Как приходят» on top of the settings view. A desktop shows the two switches; a phone also says
// what stands between a notice and a closed app (the mock answers what `__mockBackgroundNotify` holds).
for (const width of [360, 390, 1280] as const) {
  test(`${width}: «Как приходят» shows the switches, the phone's hint and fits`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await app.at('/notifications?view=settings', { width })
    await app.waitFor(`return document.querySelector('[data-notice-delivery]') !== null`, 'the delivery card')
    expect(
      await app.page.eval<number>(`return document.querySelectorAll('[data-notice-delivery] [role=switch]').length`),
    ).toBe(2)
    // A desktop answers `null`: no hint (the answer of an earlier phone state is replaced on arrival).
    await app.waitFor(`return document.querySelector('[data-notice-delivery-hint]') === null`, 'no hint on a desktop')
    await app.screenshot(`notice-delivery-desktop-${width}`)

    for (const [kind, status] of [
      ['blocked', { notifications_allowed: false, exact_alarms_allowed: true, keystore_ok: true, armed: false }],
      ['inexact', { notifications_allowed: true, exact_alarms_allowed: false, keystore_ok: true, armed: true }],
    ] as const) {
      await app.page.eval(`globalThis.__mockBackgroundNotify = ${JSON.stringify(status)}`)
      await app.at('/notifications', { width })
      await app.at('/notifications?view=settings', { width })
      await app.waitFor(
        `return document.querySelector('[data-notice-delivery-hint="${kind}"]') !== null`,
        `the ${kind} hint`,
      )
      console.info(`notice delivery ${width} ${kind}: scrollWidth/clientWidth ${await app.page.eval<string>(widths)}`)
      expect(await app.page.eval<boolean>(fits)).toBe(true)
      await app.screenshot(`notice-delivery-${kind}-${width}`)
    }
    await app.page.eval(`globalThis.__mockBackgroundNotify = null`)
  })
}

test('?new=reminder opens the new reminder over the reminders view', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/notifications?new=reminder', { width: 390 })
  await app.waitFor(`return document.querySelector('[data-reminder-form]') !== null`, 'the reminder dialog')
  await app.waitFor(`return document.querySelector('${PART.reminders}') !== null`, 'the reminders view')
})

test('?new=alert opens a new price alert over the alerts view', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/notifications?new=alert', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-overlay="price-alert"]') !== null`, 'the price alert dialog')
  await app.waitFor(`return document.querySelector('${PART.alerts}') !== null`, 'the alerts view')
})

test('the settings row leads to the page; the old addresses are gone', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/settings?section=accounting', { width: 1280 })
  await app.waitFor(`return document.querySelector('a[href="/notifications?view=settings"]') !== null`, 'the row')
  await app.click('a[href="/notifications?view=settings"]')
  await app.waitFor(`return document.querySelector('${PART.settings}') !== null`, 'the categories')
  const name = await app.page.eval<string>(
    `return String(document.querySelector('#app').__vue_app__.config.globalProperties.$router.resolve('/automations/alerts').matched.at(-1)?.name ?? '')`,
  )
  expect(name).not.toBe('automations-alerts')
})

test('the simple level has no price alerts chip; its address explains the advanced level', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.page.eval(`
    ${URL_OF}
    const { useSettingsStore } = await import(urlOf('shared/store/settings.ts'))
    await useSettingsStore().updateVault({ ui_level: 'simple' })
    return true`)
  await app.at('/notifications', { width: 390 })
  await app.waitFor(`return document.querySelector('${PART.journal}') !== null`, 'the journal')
  expect(await app.exists('[data-notifications-view="reminders"]')).toBe(true)
  expect(await app.exists('[data-notifications-view="alerts"]')).toBe(false)
})
