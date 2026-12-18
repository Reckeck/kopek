import { type App, expect, test } from '../harness/app'
import { URL_OF } from '../harness/in-page'

/**
 * Levels and modules are chosen with the vault (spec app-levels D5): the create wizard's step «Что нужно» writes the
 * level and the modules to the new vault, and Settings › «Уровень и модули» changes them with one tap (D3).
 */
const VAULT = `const vault = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('vault');`
const AUTOMATIONS_ROW = '[data-mandatory-automations]'

async function lock(app: App) {
  await app.page.eval(`${VAULT} await vault.lock(); return true`)
  await app.waitFor(`return document.querySelector('[data-unlock-title]') !== null`, 'the unlock screen')
}

/** On a phone «Создать» is in the sheet of other vaults; on a desktop it is a link under the card. */
async function openCreate(app: App, width: 1280 | 390) {
  if (width === 1280) await app.click('[data-unlock-create]')
  else {
    await app.click('[data-unlock-other]')
    await app.waitFor(`return document.querySelector('[data-unlock-sheet-create]') !== null`, 'the sheet')
    await app.click('[data-unlock-sheet-create]')
  }
  await app.waitFor(`return document.querySelector('#create-path') !== null`, 'the create wizard')
}

async function vaultSettings(app: App) {
  return app.page.eval<
    Pick<Settings, 'ui_level' | 'business_module_off' | 'property_module_off' | 'crypto_module_off'>
  >(`
    ${URL_OF}
    const { useSettingsStore } = await import(urlOf('shared/store/settings.ts'))
    const { ui_level, business_module_off, property_module_off, crypto_module_off } = useSettingsStore().vault
    return { ui_level, business_module_off, property_module_off, crypto_module_off }`)
}

async function paletteHas(app: App, query: string, title: RegExp): Promise<boolean> {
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
  return titles.some((entry) => title.test(entry))
}

for (const width of [1280, 390] as const) {
  test(`a new simple vault with Business on, then Settings switches it to advanced, ${width}px`, async ({ app }) => {
    await app.unlock({ locale: 'en' })
    await app.at('/', { width })
    await lock(app)
    await openCreate(app, width)

    await app.type('#create-path', '/tmp/levels.wallet')
    await app.type('#create-password-new', 'secret')
    await app.type('#create-password-repeat', 'secret')
    await app.waitFor(
      `if (document.querySelector('[data-vault-needs]')) return true
       document.querySelector('button[form="create-form"]')?.click()
       return false`,
      'the step «What you need»',
    )
    expect(
      await app.page.eval<string>(`return document.querySelector('[data-level-card="simple"]').dataset.state`),
    ).toBe('checked')
    for (const id of ['crypto', 'business', 'property']) {
      expect(await app.page.eval<string>(`return document.querySelector('#vault-module-${id}').dataset.state`)).toBe(
        'unchecked',
      )
    }
    await app.screenshot(`levels-setup-${width}-1-wizard-default`)
    await app.click('#vault-module-business')
    await app.waitFor(
      `return document.querySelector('#vault-module-business').dataset.state === 'checked'`,
      'Business on',
    )
    await app.click('#vault-module-crypto')
    await app.waitFor(
      `return document.querySelector('[data-vault-crypto-note]') !== null`,
      'the crypto protection note',
    )
    await app.click('#vault-module-crypto')
    await app.screenshot(`levels-setup-${width}-2-wizard-business`)
    await app.click('button[form="create-form"]')
    await app.waitFor(
      `return document.querySelector('[data-unlock-title]') === null && location.pathname === '/'`,
      'the new vault opened',
    )

    try {
      expect(await vaultSettings(app)).toEqual({
        ui_level: 'simple',
        business_module_off: false,
        property_module_off: true,
        crypto_module_off: true,
      })
      await app.at('/', { width })
      if (width === 1280)
        await app.waitFor(
          `return document.querySelector('[data-sidebar="sidebar"] a[href="/"]') !== null`,
          'the sidebar',
        )
      await app.at('/money', { width })
      await app.waitFor(
        `return document.querySelector('[data-month-block="mandatory"]') !== null`,
        'the mandatory payments',
      )
      expect(await app.exists(AUTOMATIONS_ROW)).toBe(false)
      expect(await paletteHas(app, 'Taxes', /^taxes$/i)).toBe(true)
      expect(await paletteHas(app, 'Automations', /^automations$/i)).toBe(false)

      await app.at('/settings?section=modules', { width })
      await app.waitFor(
        `return document.querySelector('[data-level-card="advanced"]') !== null`,
        'Settings › Level and modules',
      )
      expect(
        await app.page.eval<string>(`return document.querySelector('[data-level-card="simple"]').dataset.state`),
      ).toBe('checked')
      expect(
        await app.page.eval<string>(`return document.querySelector('#settings-module-business').dataset.state`),
      ).toBe('checked')
      await app.screenshot(`levels-setup-${width}-3-settings-simple`)
      await app.click('[data-level-card="advanced"]')
      await app.waitFor(
        `return document.querySelector('[data-level-card="advanced"]').dataset.state === 'checked'`,
        'Advanced chosen',
      )
      expect((await vaultSettings(app)).ui_level).toBe('advanced')
      await app.screenshot(`levels-setup-${width}-4-settings-advanced`)
      await app.at('/money', { width })
      await app.waitFor(
        `return document.querySelector('${AUTOMATIONS_ROW}') !== null`,
        'Automations appear under the mandatory payments',
      )
      expect(await paletteHas(app, 'Automations', /^automations$/i)).toBe(true)
    } finally {
      await app.page.eval(`
        ${URL_OF}
        const { useSettingsStore } = await import(urlOf('shared/store/settings.ts'))
        await useSettingsStore().updateVault({ ui_level: 'advanced', business_module_off: false, property_module_off: false, crypto_module_off: false })
        return true`)
    }
  })
}
