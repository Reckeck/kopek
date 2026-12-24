import { expect, test, type App } from '../harness/app'
import { fitsWidth } from '../harness/review'

/**
 * The UI sweep of 24.12: places where one screen told two stories. Each test pins the one story and that the page
 * keeps its width at 390, 360 and 1280.
 */
const WIDTHS = [390, 360, 1280] as const

async function fitsEveryWidth(app: App, route: string, ready: string) {
  for (const width of WIDTHS) {
    await app.at(route, { width: width === 1280 ? 1280 : 390 })
    if (width === 360) await app.page.viewport(360, 800, true)
    await app.waitFor(`return document.querySelector('${ready}') !== null`, `${route} at ${width}`)
    expect(await fitsWidth(app), `${route} scrolls sideways at ${width}`).toBe(true)
  }
}

test('the sync history hero takes the last sync from the journal it lists', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/settings?section=sync-history', { width: 390, theme: 'light' })
  const hero = `(document.querySelector('[data-settings-sync-history] p.text-3xl')?.textContent.trim() ?? '')`
  await app.waitFor(
    `return ${hero}.length > 0 && !${hero}.includes('Ещё не синхронизировалось')`,
    'the hero tells the last sync of the journal',
  )
  await app.screenshot('sweep-after-390-light-sync-history')
  await fitsEveryWidth(app, '/settings?section=sync-history', '[data-settings-sync-history]')
})

test('an overdue bill has its amount on Home and reads as overdue in «Нужно сделать»', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/', { width: 1280 })
  const overdue = '[data-home-todo-overdue]'
  await app.waitFor(`return document.querySelector('${overdue}') !== null`, 'the overdue bill in «Нужно сделать»')
  expect(await app.text(overdue)).toContain('просрочен')
  expect(await app.text(overdue)).toMatch(/\d/)
  const next = await app.text('[data-home-tile="next"] .figure')
  expect(next, 'the next payment has a figure, not a dash').toMatch(/\d/)
  await app.at('/', { width: 390, theme: 'light' })
  await app.waitFor(`return document.querySelector('${overdue}') !== null`, 'the overdue bill at 390')
  await app.screenshot('sweep-after-390-light-home')
  await fitsEveryWidth(app, '/', overdue)
})

test('the basis note says how much more or less in one sentence', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/money', { width: 390, theme: 'light' })
  await app.waitFor(`return document.querySelector('[data-basis-text]') !== null`, 'the basis note')
  const text = await app.text('[data-basis-text]')
  expect(text).not.toContain('−')
  expect(text).not.toContain('против')
  expect(text).toMatch(/(больше|меньше)/)
  expect(text).toContain('чем по ')
  await app.screenshot('sweep-after-390-light-money')
  await fitsEveryWidth(app, '/money', '[data-basis-text]')
})

test('an ended event with open debts is «не рассчитались», under «Ждут расчёта»', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/money/together', { width: 390, theme: 'light' })
  await app.waitFor(`return document.querySelector('[data-events-row="mock-event-skewers"]') !== null`, 'the events')
  const group = await app.page.eval<string>(
    `return document.querySelector('[data-events-row="mock-event-skewers"]').closest('[data-events-group]').dataset.eventsGroup`,
  )
  expect(group).toBe('unsettled')
  expect(await app.text('[data-events-group="unsettled"] h3')).toBe('Ждут расчёта')
  await app.screenshot('sweep-after-390-light-together')
  await fitsEveryWidth(app, '/money/together', '[data-events-page]')

  await app.at('/money/together/mock-event-skewers', { width: 390, theme: 'light' })
  await app.waitFor(
    `return /не рассчитались/.test(document.querySelector('[data-event-hero]')?.textContent ?? '')`,
    'the hero status',
  )
  expect(await app.text('[data-event-hero]')).not.toContain('идёт')
  await app.screenshot('sweep-after-390-light-event')
  await fitsEveryWidth(app, '/money/together/mock-event-skewers', '[data-event-hero]')
})

test('the vault level and quick entry agree on a device without quick entry', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/settings?section=vault', { width: 390, theme: 'light' })
  await app.waitFor(`return document.querySelector('[data-settings-value-wrap]') !== null`, 'the quick entry row')
  expect(await app.text('[data-tour="settings-levels"]')).toContain('быстрый вход недоступен на этом устройстве')
  const cut = await app.page.eval<boolean>(
    `const value = document.querySelector('[data-settings-value-wrap]'); return value.scrollWidth > value.clientWidth`,
  )
  expect(cut, 'the quick entry value is not cut').toBe(false)
  await app.screenshot('sweep-after-390-light-vault')
  await fitsEveryWidth(app, '/settings?section=vault', '[data-settings-value-wrap]')
})
