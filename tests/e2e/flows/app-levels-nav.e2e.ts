import { expect, test } from '../harness/app'
import type { App } from '../harness/app'
import { URL_OF } from '../harness/in-page'

/**
 * The advanced level and the modules are one list each (spec app-levels D2, D6, D7): at the simple level with the
 * modules off, «Автоматизации» leave the Budget bar and the palette, «Налоги» leave the palette, an old address opens the
 * explain screen, and the switch brings the area back.
 */
const ROUTE_NAME = `return document.querySelector('#app').__vue_app__.config.globalProperties.$route.name`
const AUTOMATIONS_ROW = '[data-mandatory-automations]'

async function setLevel(
  app: App,
  patch: { ui_level: 'simple' | 'advanced'; business_module_off: boolean; property_module_off: boolean },
) {
  await app.page.eval(`
    ${URL_OF}
    const { useSettingsStore } = await import(urlOf('shared/store/settings.ts'))
    await useSettingsStore().updateVault(${JSON.stringify(patch)})
    return true`)
}

/** The titles of the palette's page rows for a query (a category named «Taxes» is data and stays). */
async function paletteTitles(app: App, query: string): Promise<string[]> {
  await app.click('[data-command-palette-trigger]')
  await app.waitFor(`return document.querySelector('[data-command-palette]') !== null`, 'the palette')
  await app.page.eval(`document.querySelector('[data-command-palette] input').focus(); return true`)
  await app.page.send('Input.insertText', { text: query })
  await app.waitFor(
    `const palette = document.querySelector('[data-command-palette]')
     return palette.querySelector('[data-palette-row]') !== null || /Nothing found/.test(palette.textContent)`,
    'the rows or «Nothing found»',
  )
  const titles = await app.page.eval<string[]>(
    `return [...document.querySelectorAll('[data-command-palette] [data-palette-page] [data-palette-row-title]')].map((row) => row.textContent.trim())`,
  )
  await app.press('Escape')
  await app.waitFor(`return document.querySelector('[data-command-palette]') === null`, 'the palette closed')
  return titles
}

test('a simple vault with the modules off hides their entries, explains an old link and the switch brings it back', async ({
  app,
}) => {
  await app.unlock({ locale: 'en' })
  await app.at('/money', { width: 1280 })
  await app.waitFor(
    `return document.querySelector('${AUTOMATIONS_ROW}') !== null`,
    'Automations under the mandatory payments at the advanced level',
  )
  expect((await paletteTitles(app, 'Automations')).some((title) => /^automations$/i.test(title))).toBe(true)
  expect((await paletteTitles(app, 'Taxes')).some((title) => /^taxes$/i.test(title))).toBe(true)

  try {
    await setLevel(app, { ui_level: 'simple', business_module_off: true, property_module_off: true })
    await app.waitFor(
      `return document.querySelector('${AUTOMATIONS_ROW}') === null`,
      'no Automations under the mandatory payments',
    )
    expect((await paletteTitles(app, 'Automations')).some((title) => /^automations$/i.test(title))).toBe(false)
    expect((await paletteTitles(app, 'Taxes')).some((title) => /^taxes$/i.test(title))).toBe(false)

    await app.page.eval(
      `document.querySelector('#app').__vue_app__.config.globalProperties.$router.push('/automations'); return true`,
    )
    await app.waitFor(`return document.querySelector('[data-area-off]') !== null`, 'the explain screen')
    expect(await app.page.eval<string>(ROUTE_NAME)).toBe('area-off')
    await app.click('[data-area-off-action]')
    await app.waitFor(`${ROUTE_NAME} === 'automations'`, 'back on Automations once the level is advanced')
    await app.at('/money', { width: 1280 })
    await app.waitFor(
      `return document.querySelector('${AUTOMATIONS_ROW}') !== null`,
      'Automations is back under the mandatory payments',
    )
    expect((await paletteTitles(app, 'Automations')).some((title) => /^automations$/i.test(title))).toBe(true)
  } finally {
    await setLevel(app, { ui_level: 'advanced', business_module_off: false, property_module_off: false })
  }
})
