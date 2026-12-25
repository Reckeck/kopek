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

// Walk-fixes T2: at the end of a page the last block ends above the «+», so it never covers a last row's amount.
test('the last block of a page ends above the phone «+»', async ({ app }) => {
  await app.unlock({ locale: 'ru' })
  for (const route of ['/money/upcoming', '/money/operations', '/capital']) {
    await app.at(route, { width: 390 })
    await app.waitFor(`return document.querySelector('[data-bottom-fab]') !== null`, 'the «+»')
    await app.waitFor(
      `${SCROLLER}.scrollTop = ${SCROLLER}.scrollHeight
      const body = ${SCROLLER}.firstElementChild
      let bottom = 0
      for (const el of body.querySelectorAll('*')) { const box = el.getBoundingClientRect(); if (box.height > 0 && box.bottom > bottom) bottom = box.bottom }
      return ${SCROLLER}.scrollTop > 0 && bottom <= document.querySelector('[data-bottom-fab]').getBoundingClientRect().top`,
      `the end of ${route} clear of the «+»`,
    )
  }
})
