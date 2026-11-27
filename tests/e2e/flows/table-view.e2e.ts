import { expect, test } from '../harness/app'

/** The biggest section («No group»): the order of its rows changes with the sort. */
const UNGROUPED = '[data-contacts-section=""]'
const SORT_IN_URL = (value: string | null) =>
  `return new URLSearchParams(location.search || location.hash.split('?')[1] || '').get('sort') === ${JSON.stringify(value)}`

// A desktop table hides and sorts its columns: the menu in the header ticks a column off (kept in the browser), a click
// on a header sorts ascending, then descending, then off, and `?sort=col:dir` carries it.
test('the contacts table hides a column and sorts by a header click', async ({ app }) => {
  await app.unlock()
  await app.at('/contacts?view=contacts&show=all')
  await app.waitFor(`return document.querySelector('[data-contacts-row]') !== null`, 'the contacts table')

  // Hide «Country»: its header and cells go, the menu stays open and the choice is stored.
  expect(await app.exists('[data-contacts-cell="country"]')).toBe(true)
  await app.click('[data-columns-menu]')
  await app.waitFor(`return document.querySelector('[data-column-toggle="country"]') !== null`, 'the columns menu')
  expect(await app.exists('[data-column-toggle="contact"][data-disabled]')).toBe(true)
  await app.click('[data-column-toggle="country"]')
  await app.waitFor(
    `return document.querySelector('[data-contacts-cell="country"]') === null`,
    'the country column hidden',
  )
  expect(await app.exists('[data-column-toggle="country"]')).toBe(true)
  await app.waitFor(`return localStorage.getItem('table-view.contacts.hidden') === '["country"]'`, 'the stored choice')
  await app.press('Escape')

  // Sort by «Debt»: ascending, then descending (another first row), then off.
  const debt = '[data-sort-head] [aria-label="Sort by Debt"]'
  await app.click(debt)
  await app.waitFor(SORT_IN_URL('debt:asc'), 'debt:asc in the URL')
  const ascending = await app.text(UNGROUPED)
  await app.click(debt)
  await app.waitFor(SORT_IN_URL('debt:desc'), 'debt:desc in the URL')
  expect(await app.exists('[data-sort-dir="desc"]')).toBe(true)
  expect(await app.text(UNGROUPED)).not.toBe(ascending)
  await app.click(debt)
  await app.waitFor(SORT_IN_URL(null), 'the sort off')
  expect(await app.exists('[data-sort-dir]')).toBe(false)
})
