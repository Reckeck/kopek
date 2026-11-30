import { test } from '../harness/app'

/** A check on the mock's category `key` (`found` in `code`). */
const CATEGORY_HAS = (key: string, code: string) =>
  `const { call } = await import('/src/shared/api/ipc.ts'); const found = (await call('list_categories')).find((entry) => entry.key === '${key}'); return ${code}`

// «Категории и правила» with subcategories (boards 523587, 522956, 523170): a parent opens to its level, «Добавить
// подкатегорию» creates one inside it, «Переместить в…» puts a category under another one.
test('a parent opens to its subcategories and takes a new one', async ({ app }) => {
  await app.unlock()
  await app.at('/money/categories')
  await app.waitFor(
    `return document.querySelector('[data-category-row="groceries"] [data-category-toggle]') !== null`,
    'the parent toggle',
  )
  await app.click('[data-category-row="groceries"] [data-category-toggle]')
  await app.waitFor(
    `return document.querySelector('[data-category-row="water"][data-category-depth="1"]') !== null`,
    'the subcategory row',
  )

  await app.click('[data-category-add-child]')
  await app.waitFor(
    `return document.querySelector('[data-category-edit-parent]') !== null`,
    'the editor with its parent',
  )
  await app.type('#category-edit-name', 'Чай')
  await app.click('button[form="category-edit"]')
  await app.waitFor(
    `const { call } = await import('/src/shared/api/ipc.ts'); return (await call('list_categories')).some((entry) => entry.name === 'Чай' && entry.parent === 'groceries')`,
    'the new subcategory inside «Продукты»',
  )
})

test('«Переместить в…» puts a category inside another one', async ({ app }) => {
  await app.unlock()
  await app.at('/money/categories?category=taxi')
  await app.waitFor(`return document.querySelector('[data-category-parent]') !== null`, 'the «Внутри категории» row')
  await app.click('[data-category-parent]')
  await app.waitFor(`return document.querySelector('[data-category-move-to="transport"]') !== null`, 'the move list')
  await app.click('[data-category-move-to="transport"]')
  await app.click('[data-category-move-confirm]')
  await app.waitFor(CATEGORY_HAS('taxi', `found?.parent === 'transport'`), 'taxi inside transport')
  // The vault answers before the dialog's close lands: wait for it to go rather than sample it once.
  await app.waitFor(`return document.querySelector('[data-category-move]') === null`, 'the move dialog closed')
})
