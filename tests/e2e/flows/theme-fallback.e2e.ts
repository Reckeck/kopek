import { expect, test } from '../harness/app'

/**
 * A custom theme whose stored text is corrupt must not stop the app (CF2): Default of the stored mode shows and one
 * notice names the theme. The mock keeps its themes in the page, so the corrupt one is stored after unlock and the
 * startup fallback (the same composable App.vue runs once settings load) is mounted again in the running app.
 */
test('theme: a corrupt stored custom theme starts the app on Default with the notice', async ({ app }) => {
  await app.unlock()
  await app.page.eval(`
    const root = document.querySelector('#app').__vue_app__
    const vue = await import('/@id/vue')
    const { themesCommands } = await import('/src/shared/api/mock/themes.ts')
    const { mockAppSettings } = await import('/src/shared/api/mock/vault-data.ts')
    const { loadCustomThemes } = await import('/src/entities/custom-theme/index.ts')
    const { useThemeFallback } = await import('/src/shared/lib/theme/use-theme.ts')
    const entry = await themesCommands.theme_save({
      cmd: 'theme_save',
      body: { text: 'not css {{', name: 'Broken', mode: 'dark', source: 'file', url: null, fetchedAt: null, contrastWarning: false },
    })
    Object.assign(mockAppSettings, { theme: 'dark', theme_id: entry.id, theme_light_id: null, theme_dark_id: null })
    // The composable starts when settings first arrive, as at launch: clear them, mount, then load.
    const settings = root.config.globalProperties.$pinia._s.get('settings')
    settings.app = null
    const probe = vue.defineComponent({
      setup() {
        useThemeFallback(loadCustomThemes)
        return () => vue.h('div', { 'data-shot-host': '' })
      },
    })
    const vnode = vue.h(probe)
    vnode.appContext = root._context
    vue.render(vnode, document.createElement('div'))
    await settings.loadApp()
    return true`)
  await app.waitFor(
    `return /Theme "Broken" could not be loaded/.test(document.body.textContent)`,
    'the notice naming the broken theme',
  )
  await app.waitFor(
    `const settings = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('settings')
     return !settings.themeId`,
    'the stored theme id to be cleared',
  )
  expect(await app.page.eval<string>(`return document.documentElement.getAttribute('data-theme')`)).toBe('dark')
  expect(await app.exists('[data-tour="quick-add"]')).toBe(true)
})
