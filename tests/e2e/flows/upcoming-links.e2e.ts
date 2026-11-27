import { expect, test } from '../harness/app'

const ROUTE = `return document.querySelector('#app')?.__vue_app__?.config.globalProperties.$route`
const ROW = (kind: string) => `[data-home-card="upcoming"] [data-upcoming-kind="${kind}"]`

// Owner, 27.11 (Q19): a Home «Ближайшие 7 дней» row opens what planned it.
test('an automation row opens its regular payment, a reminder row its card', async ({ app }) => {
  await app.unlock()
  await app.at('/', { width: 1280 })
  await app.waitFor(`return document.querySelector('${ROW('automation')}') !== null`, 'an automation row')
  await app.click(ROW('automation'))
  await app.waitFor(
    `${ROUTE}.name === 'money-regular' && !!${ROUTE.replace('return ', '')}.query.edit`,
    'the regular payment',
  )

  await app.at('/', { width: 1280 })
  await app.waitFor(`return document.querySelector('${ROW('reminder')}') !== null`, 'a reminder row')
  await app.click(ROW('reminder'))
  await app.waitFor(
    `return String(${ROUTE.replace('return ', '')}.query.open ?? '').startsWith('reminder:')`,
    'the reminder card',
  )
})

test('an unconfirmed run row opens the journal and a row has a right-click menu', async ({ app }) => {
  await app.unlock()
  await app.at('/', { width: 1280 })
  await app.waitFor(`return document.querySelector('${ROW('automation')}') !== null`, 'an automation row')
  const kinds = await app.page.eval<string[]>(
    `return [...document.querySelectorAll('[data-home-card="upcoming"] [data-upcoming-kind]')].map((row) => row.dataset.upcomingKind)`,
  )
  if (kinds.includes('unconfirmed_run')) {
    await app.click(ROW('unconfirmed_run'))
    await app.waitFor(`${ROUTE}.name === 'automations-journal'`, 'the journal')
  }
  await app.at('/', { width: 1280 })
  await app.waitFor(`return document.querySelector('${ROW('automation')}') !== null`, 'an automation row')
  const [left, top] = await app.page.eval<[number, number]>(
    `const rect = document.querySelector('${ROW('automation')}').getBoundingClientRect()
    return [Math.round(rect.left + 40), Math.round(rect.top + rect.height / 2)]`,
  )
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
  await app.waitFor(`return document.querySelector('[data-context-menu]') !== null`, 'the row menu')
  expect(await app.text('[data-context-menu]')).toContain('Open')
})
