// Settings › Вид › Тема: the row opens the sheet with the palettes; picking another one changes the page's theme.
import { expect, test } from '../harness/app'

const BACKGROUND = `return getComputedStyle(document.documentElement).getPropertyValue('--background').trim().toLowerCase()`

for (const width of [1280, 390] as const) {
  test(`a palette is picked in Settings, Appearance, Theme at ${width}`, async ({ app }) => {
    await app.unlock({ locale: 'ru' })
    await app.at('/settings?section=appearance', { width })
    await app.waitFor(`return document.querySelector('[data-tour="settings-theme"]') !== null`, 'the theme row')
    await app.click('[data-tour="settings-theme"]')
    await app.waitFor(`return document.querySelector('[data-settings-theme] [data-theme-id]') !== null`, 'the palettes')
    await app.click('[data-settings-theme] [data-theme-id="dracula"]')
    await app.waitFor(
      `return document.querySelector('[data-settings-theme] [data-theme-id="dracula"]')?.getAttribute('aria-checked') === 'true'`,
      'dracula picked',
    )
    await app.waitFor(`${BACKGROUND.replace('return ', 'return (')}) === '#282a36'`, 'dracula applied')
    const before = await app.page.eval<string>(BACKGROUND)
    await app.click('[data-settings-theme] [data-theme-id="nord"]')
    await app.waitFor(
      `${BACKGROUND.replace('return ', 'return (')}) !== ${JSON.stringify(before)}`,
      'another palette applied',
    )
    expect(await app.page.eval<string>(BACKGROUND)).not.toBe(before)
    await app.screenshot(`theme-entry-${width}`)
  })
}
