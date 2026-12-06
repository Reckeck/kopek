import { type App, expect, test } from '../harness/app'

const ROUTE = `return document.querySelector('#app')?.__vue_app__?.config.globalProperties.$route`

/** A real right click (the browser sends `contextmenu`) in the middle of the first element matching `selector`. */
async function rightClick(app: App, selector: string) {
  const [left, top] = await app.page.eval<
    [number, number]
  >(`const el = document.querySelector(${JSON.stringify(selector)})
    el.scrollIntoView({ block: 'center' })
    const rect = el.getBoundingClientRect()
    return [Math.round(rect.left + Math.min(rect.width / 2, 160)), Math.round(rect.top + rect.height / 2)]`)
  await app.page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: left, y: top })
  for (const type of ['mousePressed', 'mouseReleased']) {
    await app.page.send('Input.dispatchMouseEvent', {
      type,
      x: left,
      y: top,
      button: 'right',
      buttons: 2,
      clickCount: 1,
    })
  }
}

// Owner, 27.11: every row that stands for an entity opens its menu on a right click, with its card's actions.
test('a right click on a Home account lists its actions without opening it, and «Operations» filters by it', async ({
  app,
}) => {
  await app.unlock()
  await app.at('/', { width: 1280 })
  await app.waitFor(
    `return document.querySelector('[data-home-card="accounts"] [data-store-row]') !== null`,
    'an account row',
  )
  await rightClick(app, '[data-home-card="accounts"] [data-store-row]')
  await app.waitFor(`return document.querySelector('[data-context-menu]') !== null`, 'the account menu')
  expect(await app.text('[data-context-menu]')).toContain('Open wallet')
  // The right click does not click the row: Home stays.
  expect(await app.page.eval<string>(`${ROUTE}.name`)).toBe('dashboard')

  await app.clickText('[data-context-menu] [role="menuitem"]', '^Operations$')
  await app.waitFor(`${ROUTE}.name === 'money-operations'`, 'the operations list')
  expect(
    await app.page.eval<number>(`return Object.keys(${ROUTE.replace('return ', '')}.query).length`),
  ).toBeGreaterThan(0)
})

test('a right click on a Home operation offers the operations row menu', async ({ app }) => {
  await app.unlock()
  await app.at('/', { width: 1280 })
  await app.waitFor(
    `return document.querySelector('[data-home-card="recent"] [data-tx-open]') !== null`,
    'a recent operation',
  )
  await rightClick(app, '[data-home-card="recent"] [data-tx-open]')
  await app.waitFor(`return document.querySelector('[data-context-menu]') !== null`, 'the operation menu')
  const text = await app.text('[data-context-menu]')
  expect(text).toContain('Quick glance')
  expect(text).toContain('Delete')
  // No card opened under the menu.
  expect(await app.exists('[data-tx-card-actions]')).toBe(false)
})

// Owner, 27.11: a reminder is deleted from its menu too (the row's own button is hover-only), after a question.
test('«Delete» in a reminder row’s menu asks first and removes the reminder', async ({ app }) => {
  await app.unlock()
  await app.at('/money/regular?view=reminders', { width: 1280 })
  await app.waitFor(`return document.querySelector('[data-reminder-row]') !== null`, 'a reminder row')
  const before = await app.page.eval<number>(`return document.querySelectorAll('[data-reminder-row]').length`)
  await rightClick(app, '[data-reminder-row]')
  await app.waitFor(`return document.querySelector('[data-context-menu]') !== null`, 'the reminder menu')
  await app.clickText('[data-context-menu] [role="menuitem"]', '^Delete$')
  await app.waitFor(`return document.querySelector('[data-overlay="entity-delete"]') !== null`, 'the question')
  // Asking deletes nothing.
  expect(await app.page.eval<number>(`return document.querySelectorAll('[data-reminder-row]').length`)).toBe(before)
  await app.clickText('[data-overlay="entity-delete"] button', '^Delete$')
  await app.waitFor(
    `return document.querySelectorAll('[data-reminder-row]').length === ${before - 1}`,
    'the reminder gone',
  )
})
