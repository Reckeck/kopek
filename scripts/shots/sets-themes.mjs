// `mise run shots -- themes [--theme <id|all>]`: one theme on desktop and phone (TS2). Not a gate.
// Each shot waits for the screen to settle first; the theme itself comes from --theme (see shots.mjs).

/** The editor shot mounts a host element; every shot starts without it. */
const CLEAR_HOST = `document.querySelectorAll('[data-shot-host]').forEach((node) => node.remove()); return true`
const SETTLE = [{ eval: CLEAR_HOST }, { wait: 1000 }]
/** The theme picker sits in the appearance block of the general settings. */
const PICKER = `
  const picker = document.querySelector('[data-theme-id]')
  picker?.scrollIntoView({ block: 'center' })
  await new Promise((done) => setTimeout(done, 400)); return true`
/** A transaction card is the dialog: it shows the amount, the wallet and the status in the theme's colours. */
const OPEN_DIALOG = `document.querySelector('[data-tx-open]')?.click(); await new Promise((done) => setTimeout(done, 900)); return true`


/** Two sample themes for the import and editor shots: a dark and a light built-in, copied as CSS text. */
const SAMPLE = { dark: 'dracula', light: 'nord-snow-storm' }
/** Page code: a theme's CSS text built from a built-in one with some tokens replaced or removed (`null` removes). */
const sampleCss = (id, changes) => `
  const { getTheme } = await import('/src/shared/lib/theme/registry.ts')
  const { serializeTheme } = await import('/src/shared/lib/theme/import/serialize.ts')
  const base = getTheme('${id}')
  const tokens = { ...base.tokens }
  for (const [token, value] of Object.entries(${JSON.stringify(changes)})) {
    if (value === null) delete tokens[token]; else tokens[token] = value
  }
  return serializeTheme({ name: 'Sample ${id}', mode: base.mode, tokens }, '1.0.0')`
/** Serve a sample theme at a fake https address, as the URL import reads it from the mock. */
const SERVE = (id, changes) => `
  const css = (async () => { ${sampleCss(id, changes)} })()
  const { setMockThemeUrl } = await import('/src/shared/api/mock/themes.ts')
  setMockThemeUrl('https://themes.example/sample.css', await css)
  return true`
/** The import dialog fed by URL: open it, switch to the address tab, fetch the served sample. */
const importFlow = (id, changes) => [
  ...SETTLE,
  { phone: [{ click: { text: 'Приложение' } }, { wait: 800 }] },
  { eval: SERVE(id, changes) },
  { click: { text: 'Импортировать тему' } },
  { wait: 600 },
  { click: { text: 'По ссылке' } },
  { fill: ['[data-theme-import-url]', 'https://themes.example/sample.css'] },
  { click: { text: 'Загрузить' } },
  { wait: 900 },
]
/** The editor is not reachable from Settings yet: mount it in a full-screen host inside the running app. */
const editorOf = (id) => `
  document.querySelectorAll('[data-shot-host]').forEach((node) => node.remove())
  const vue = await import('/@id/vue')
  const { ThemeEditor } = await import('/src/features/theme-editor/index.ts')
  const { getTheme } = await import('/src/shared/lib/theme/registry.ts')
  const app = document.querySelector('#app').__vue_app__
  const host = document.createElement('div')
  host.dataset.shotHost = ''
  host.style.cssText = 'position:fixed;inset:0;z-index:100000;overflow:auto;padding:16px;background:var(--background);color:var(--foreground)'
  document.body.append(host)
  const vnode = vue.h(ThemeEditor, { base: getTheme('${id}') })
  vnode.appContext = app._context
  vue.render(vnode, host)
  await new Promise((done) => setTimeout(done, 900))
  return true`

export const themes = [
  { name: 'home', route: '/', steps: SETTLE },
  // The operations list carries income, expense and transfer rows in the year scenario. The app has no in-transit
  // amount UI (spec: no new in-transit UI), so the in-transit colour is covered by the contrast pairs, not by a shot.
  { name: 'money', route: '/transactions', steps: SETTLE },
  { name: 'chart', route: '/money', steps: [{ wait: 1500 }] },
  { name: 'settings', route: 'settings:general', steps: [...SETTLE, { phone: [{ click: { text: 'Приложение' } }, { wait: 800 }] }, { eval: PICKER }] },
  { name: 'dialog', route: '/transactions', steps: [...SETTLE, { eval: OPEN_DIALOG }] },
  // W2: import by address with a broken file (errors block Save), then a low-contrast one (needs «Use anyway»).
  {
    name: 'import-errors',
    route: 'settings:general',
    steps: importFlow(SAMPLE.dark, { '--primary': 'red', '--card': null, '--ring': 'url(javascript:alert(1))' }),
  },
  {
    name: 'import-contrast',
    route: 'settings:general',
    steps: [
      ...importFlow(SAMPLE.light, { '--primary-foreground': '#fafafa', '--primary': '#f0f0f0' }),
      { click: { text: 'Сохранить' } },
      { wait: 600 },
    ],
  },
  // The editor with its live preview, from a dark and a light sample theme.
  { name: 'editor-dark', route: 'settings:general', steps: [...SETTLE, { eval: editorOf(SAMPLE.dark) }] },
  { name: 'editor-light', route: 'settings:general', steps: [...SETTLE, { eval: editorOf(SAMPLE.light) }] },
]
