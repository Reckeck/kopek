import { expect, test } from '../harness/app'

const LIST = `const { call } = await import('/src/shared/api/ipc.ts'); const rules = await call('list_categorization_rules');`
const ORDER = `${LIST} const order = [...rules].sort((left, right) => left.order - right.order).map((rule) => rule.pattern);`

// Q47: a category's rules live in the category's panel — add, edit, reorder, switch off and delete; there is no
// separate «Rules» tab any more.
test('a category’s rules are added, edited, reordered, switched and deleted in its panel', async ({ app }) => {
  await app.unlock()
  await app.at('/money/categories?category=groceries')
  await app.waitFor(`return document.querySelector('[data-category-rules]') !== null`, 'the rules in the panel')
  expect(await app.exists('[data-categories-tab]')).toBe(false)

  const addRule = async (text: string) => {
    await app.click('[data-category-rule-add]')
    await app.waitFor(`return document.querySelector('#rule-edit-pattern') !== null`, 'the rule editor')
    await app.type('#rule-edit-pattern', text)
    await app.click('button[form="rule-edit"]')
    await app.waitFor(
      `${LIST} return rules.some((rule) => rule.pattern === ${JSON.stringify(text)} && rule.category === 'groceries')`,
      `«${text}» saved`,
    )
    await app.waitFor(`return document.querySelector('#rule-edit-pattern') === null`, 'the editor closed')
  }
  const rowOf = (text: string) =>
    `[...document.querySelectorAll('[data-category-rule]')].find((row) => row.textContent.includes(${JSON.stringify(`«${text}»`)}))`
  const inRow = async (text: string, selector: string) => {
    await app.waitFor(
      `return Boolean(${rowOf(text)}?.querySelector(${JSON.stringify(selector)}))`,
      `${selector} of «${text}»`,
    )
    await app.page.eval(`${rowOf(text)}.querySelector(${JSON.stringify(selector)}).click(); return true`)
  }

  await addRule('zzz-first')
  await addRule('zzz-second')
  await app.waitFor(
    `${ORDER} return order.indexOf('zzz-first') < order.indexOf('zzz-second')`,
    'the new rules in the order added',
  )

  // Order: «Up» moves the second rule one place up in the global order.
  await inRow('zzz-second', '[data-rule-action="up"]')
  await app.waitFor(`${ORDER} return order.indexOf('zzz-second') < order.indexOf('zzz-first')`, 'the second moved up')

  // Edit: the row opens the editor with the rule; the new text is saved.
  await inRow('zzz-first', '[data-rule-edit]')
  await app.waitFor(
    `return document.querySelector('#rule-edit-pattern')?.value === 'zzz-first'`,
    'the editor of the rule',
  )
  await app.type('#rule-edit-pattern', 'zzz-renamed')
  await app.click('button[form="rule-edit"]')
  await app.waitFor(`${LIST} return rules.some((rule) => rule.pattern === 'zzz-renamed')`, 'the renamed rule')
  await app.waitFor(`return document.querySelector('#rule-edit-pattern') === null`, 'the editor closed')

  // On/off: the switch turns the rule off and marks the row.
  await inRow('zzz-renamed', '[data-rule-active]')
  await app.waitFor(
    `${LIST} return rules.some((rule) => rule.pattern === 'zzz-renamed' && !rule.active)`,
    'the rule switched off',
  )

  // Delete: «⋯ › Delete».
  await inRow('zzz-renamed', 'button[aria-label="Rule actions"]')
  await app.clickText('[role="menuitem"]', '^Delete$')
  await app.waitFor(`${LIST} return !rules.some((rule) => rule.pattern === 'zzz-renamed')`, 'the rule deleted')
  await app.waitFor(`return ${rowOf('zzz-renamed')} === undefined`, 'the row gone')
})

// The table's «Rules» column shows each category's rule texts as chips and hides from the columns menu.
test('the categories table shows rule chips in a column that hides', async ({ app }) => {
  await app.unlock()
  await app.at('/money/categories')
  await app.waitFor(`return document.querySelector('[data-category-rule-chips]') !== null`, 'the rules column')
  await app.waitFor(
    `return [...document.querySelectorAll('[data-category-rule-chips] span.truncate')].length > 0`,
    'a rule text as a chip',
  )
  await app.click('[data-columns-menu]')
  await app.waitFor(`return document.querySelector('[data-column-toggle="rules"]') !== null`, 'the columns menu')
  await app.click('[data-column-toggle="rules"]')
  await app.waitFor(`return document.querySelector('[data-category-rule-chips]') === null`, 'the rules column hidden')
  await app.click('[data-column-toggle="rules"]')
  await app.waitFor(
    `return document.querySelector('[data-category-rule-chips]') !== null`,
    'the rules column shown again',
  )
})
