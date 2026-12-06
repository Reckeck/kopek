import { test } from '../harness/app'

const SCROLLER = `document.querySelector('[data-page-scroller]')`
const FAB_OPACITY = `getComputedStyle(document.querySelector('[data-bottom-fab]')).opacity`

test('the phone «+» fades out while the page scrolls down and returns on a scroll up', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  await app.at('/money/operations', { width: 390 })
  await app.waitFor(`return document.querySelector('[data-bottom-fab]') !== null`, 'the «+»')
  await app.waitFor(`return ${SCROLLER}.scrollHeight > ${SCROLLER}.clientHeight + 300`, 'a page long enough to scroll')
  await app.waitFor(`${SCROLLER}.scrollTop = 300; return ${FAB_OPACITY} === '0'`, 'the «+» hidden after scrolling down')
  await app.waitFor(
    `return document.querySelector('[data-bottom-fab]').getAttribute('tabindex') === '-1'`,
    'the hidden «+» out of the tab order',
  )
  await app.waitFor(`${SCROLLER}.scrollTop = 150; return ${FAB_OPACITY} === '1'`, 'the «+» back after scrolling up')
})
