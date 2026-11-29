import { expect, test } from '../harness/app'

// Q46: the categories table starts with its parents closed; the search finds a subcategory and shows its parent with
// the match marked; the address keeps `?q=`.
test('the search finds a subcategory and shows its parent open', async ({ app }) => {
  await app.unlock()
  await app.at('/money/categories')
  await app.waitFor(`return document.querySelector('[data-category-row="groceries"]') !== null`, 'the parent row')
  expect(await app.exists('[data-category-row="water"]')).toBe(false)
  // Other files move categories in the shared mock; the list is compared with itself, not with fixed rows.
  const rowCount = `return document.querySelectorAll('[data-category-row]').length`
  const before = await app.page.eval<number>(rowCount)

  await app.type('[data-categories-toolbar] input', 'вод')
  await app.waitFor(
    `return document.querySelector('[data-category-row="water"][data-category-depth="1"]') !== null`,
    'the subcategory under its parent',
  )
  await app.waitFor(
    `return document.querySelector('[data-category-row="water"] [data-category-hit]') !== null`,
    'the match marked',
  )
  expect(await app.exists('[data-category-row="groceries"]')).toBe(true)
  expect(await app.page.eval<number>(rowCount)).toBeLessThan(before)
  await app.waitFor(
    `return new URLSearchParams(location.search || location.hash.split('?')[1]).get('q') === 'вод'`,
    '?q= in the address',
  )

  await app.type('[data-categories-toolbar] input', '')
  await app.waitFor(`${rowCount} === ${before}`, 'the whole list again')
  expect(await app.exists('[data-category-row="water"]')).toBe(false)
})
