import { expect, test } from '../harness/app'

const HELP = '[data-overlay="help"]'

/** Q52: Ctrl K › «help» opens the help; `?` opens it too; the palette explains the search itself. */
for (const width of [1280, 390] as const) {
  test(`help from the palette at ${width}`, async ({ app }) => {
    await app.unlock({ locale: 'en' })
    await app.at('/', { width })
    await app.click('[data-command-palette-trigger]')
    await app.waitFor(`return document.querySelector('[data-command-palette]') !== null`, 'the palette')
    // Empty query: the how-to line and the Help command are there.
    expect(await app.exists('[data-palette-howto]')).toBe(true)
    expect(await app.exists('[data-palette-help]')).toBe(true)
    await app.page.eval(`document.querySelector('[data-command-palette] input').focus(); return true`)
    await app.page.send('Input.insertText', { text: 'help' })
    await app.waitFor(`return document.querySelector('[data-palette-help]') !== null`, 'help found')
    // The row itself, not Enter: «help» also finds the category «Family help», listed first once categories load.
    await app.click('[data-palette-help]')
    await app.waitFor(`return document.querySelector('${HELP}') !== null`, 'the help dialog')
    expect(await app.text('[data-help-search]')).toContain('How to search')
    expect(await app.exists('[data-help-whats-new]')).toBe(true)
    expect(await app.exists('[data-help-tour]')).toBe(true)
    if (width > 700) expect(await app.text('[data-help-keys]')).toContain('Ctrl')
  })
}

test('the ? key opens the help outside a field, not inside one', async ({ app }) => {
  await app.unlock({ locale: 'en' })
  await app.at('/', { width: 1280 })
  await app.page.eval(
    `window.dispatchEvent(new KeyboardEvent('keydown', { key: '?', shiftKey: true, bubbles: true })); return true`,
  )
  await app.waitFor(`return document.querySelector('${HELP}') !== null`, 'the help on ?')
  await app.press('Escape')
  await app.waitFor(`return document.querySelector('${HELP}') === null`, 'the help closed')
  await app.at('/money/operations', { width: 1280 })
  await app.page.eval(
    `const field = document.createElement('input'); field.id = 'q52'; document.body.append(field); field.focus()
     field.dispatchEvent(new KeyboardEvent('keydown', { key: '?', bubbles: true })); return true`,
  )
  expect(await app.exists(HELP)).toBe(false)
})

test("«What's new» from the help opens the news", async ({ app }) => {
  await app.unlock({ locale: 'en' })
  await app.at('/', { width: 1280 })
  await app.page.eval(
    `window.dispatchEvent(new KeyboardEvent('keydown', { key: '?', shiftKey: true, bubbles: true })); return true`,
  )
  await app.waitFor(`return document.querySelector('${HELP}') !== null`, 'the help')
  await app.click('[data-help-whats-new]')
  await app.waitFor(`return document.querySelector('[data-settings-whats-new]') !== null`, 'the news dialog')
})
