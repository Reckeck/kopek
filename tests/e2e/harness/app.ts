// Fixtures for e2e tests: the app on the in-memory mock, driven through CDP.
//
//   import { test, expect } from '../harness/app'
//   test('...', async ({ app }) => { await app.unlock(); await app.at('/'); ... })
//
// Waiting is by state (`waitFor`), never by sleeping. Animations are off.
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { inject, test as base } from 'vitest'

import { attach, type Page } from './cdp.mjs'
import { MODULE_LOG, URL_OF } from './in-page'

export { expect } from 'vitest'

const ROOT = new URL('../../..', import.meta.url).pathname
export const SCREENSHOTS = join(ROOT, '.cache/e2e')

const VIEWPORTS = { 1280: [1280, 720, false], 390: [390, 844, true], 360: [360, 800, true] } as const
export type Width = keyof typeof VIEWPORTS

const NO_MOTION = `(() => {
  const css = '*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;transition-duration:0s!important;transition-delay:0s!important;scroll-behavior:auto!important}'
  const put = () => { const el = document.createElement('style'); el.textContent = css; document.documentElement.append(el) }
  if (document.documentElement) put(); else document.addEventListener('DOMContentLoaded', put)
})()`

/** View transitions and the transitions built on the motion tokens: off in every browser check (styles.css, `motionAllowed`). */
const MOTION_OFF = `(() => {
  const put = () => { document.documentElement.dataset.motion = 'off' }
  if (document.documentElement) put(); else document.addEventListener('DOMContentLoaded', put)
})()`

const APP = `const app = document.querySelector('#app').__vue_app__; const gp = app.config.globalProperties;`

export interface App {
  page: Page
  /** Open the app and unlock the mock vault (password `secret`). Safe to call again; sets `locale` (default English) each time. */
  unlock(options?: { locale?: 'ru' | 'en' }): Promise<void>
  /** Go to a route (after `unlock`) and wait until it is the current one and has drawn. */
  at(route: string, options?: { width?: Width; theme?: 'dark' | 'light' }): Promise<void>
  viewport(width: Width): Promise<void>
  /** Resolves when `code` (a function body run in the page) returns a truthy value; fails with `what` after `timeout` ms. */
  waitFor(code: string, what: string, timeout?: number): Promise<void>
  click(selector: string): Promise<void>
  exists(selector: string): Promise<boolean>
  /** Click the first element matching `selector` whose text matches the regular expression `pattern` (case-insensitive). */
  clickText(selector: string, pattern: string): Promise<void>
  /** Focus a field, replace its content with `text` the way a keyboard does (real input events). */
  type(selector: string, text: string): Promise<void>
  /** A key press on the focused element (`Enter`, `Escape`, `Tab`…). */
  press(key: string): Promise<void>
  /**
   * With a calendar open: page to the month of `day` (`YYYY-MM-DD`) and wait for its cell. A step is made once the
   * month on screen has changed, never twice from one month: a slow render must not be paged over.
   */
  calendarTo(day: string): Promise<void>
  /** Trimmed text of the first element matching `selector` (empty when there is none). */
  text(selector: string): Promise<string>
  /** `value` of the first matching field. */
  value(selector: string): Promise<string>
  screenshot(name: string): Promise<string>
  /**
   * The crypto module shows only at protection level 3 (owner, Q17): `true` sets the mock vault's level to 3 (after
   * `unlock`), `false` back to the password's. The `app` fixture puts it back after a test that turned it on.
   */
  cryptoModule(on: boolean): Promise<void>
}

/** The language every test starts in; `unlock({ locale })` switches it for one test. */
const DEFAULT_LOCALE = 'en'

/** What the `app` fixture does between tests, beyond the `App` a test drives. */
interface Between {
  /** Load the app afresh for a new flow file; the `unlock` that follows goes on with this document. */
  open(): Promise<void>
  resetLocale(): Promise<void>
  leaveScreen(): Promise<void>
}

function describeApp(page: Page, env: { url: string }): App & Between {
  const waitFor: App['waitFor'] = async (code, what, timeout = 15000) => {
    const ok = await page.eval<boolean>(`
      const deadline = Date.now() + ${timeout}
      const check = async () => { ${code} }
      while (Date.now() < deadline) {
        if (await check()) return true
        await new Promise((done) => requestAnimationFrame(() => setTimeout(done, 30)))
      }
      return false`)
    if (!ok) throw new Error(`timed out after ${timeout} ms waiting for: ${what}`)
  }
  const calendarTo: App['calendarTo'] = (day) =>
    waitFor(
      `const cell = '[data-slot="calendar-cell-trigger"][data-value="${day}"]:not([data-outside-view])'
      if (document.querySelector(cell)) return true
      const shown = document.querySelector('[data-slot="calendar-cell-trigger"]:not([data-outside-view])')?.dataset.value?.slice(0, 7)
      if (!shown || window.__calendarPagedFrom === shown) return false
      window.__calendarPagedFrom = shown
      document.querySelector('[data-slot="calendar-' + ('${day.slice(0, 7)}' > shown ? 'next' : 'prev') + '-button"]')?.click()
      return false`,
      `the calendar to show ${day}`,
    ).finally(() => page.eval(`delete window.__calendarPagedFrom; return true`).catch(() => {}))
  const mounted = () =>
    waitFor(`return Boolean(document.querySelector('#app')?.__vue_app__)`, 'the app to mount', 30000)

  const unlockOnce = async (locale: string) => {
    await mounted()
    await page.eval(`${APP}
      // Tours and What's new pop over the views: mark them all seen first.
      const { TOURS } = await import('/src/shared/lib/tour/tours.ts')
      const { WHATS_NEW } = await import('/src/shared/config/whats-new.ts')
      const settings = gp.$pinia._s.get('settings')
      await settings.loadApp()
      await settings.updateApp({ completed_tours: Object.keys(TOURS), seen_whats_new: WHATS_NEW.map((entry) => entry.id) })
      await gp.$pinia._s.get('vault').unlock('/tmp/mock.wallet', 'secret')
      const { setLocalePreference } = await import('/src/shared/lib/locale.ts')
      await setLocalePreference('${locale}')
      await gp.$router.push('/')
      return true`)
    await waitFor(
      `${APP} return gp.$route.path === '/' && document.querySelector('[data-tour="quick-add"]') !== null`,
      'the home screen after unlock',
    )
  }

  const isUnlocked = () =>
    page
      .eval<boolean>(
        `const root = document.querySelector('#app')?.__vue_app__; return Boolean(root) && root.config.globalProperties.$pinia._s.get('vault')?.status?.unlocked === true`,
      )
      .catch(() => false)

  /** The UI language of a session already open: a test gets the one it asks for, whatever an earlier test chose. */
  const setLocale = (locale: string) =>
    page.eval(
      `const { setLocalePreference } = await import('/src/shared/lib/locale.ts'); await setLocalePreference('${locale}'); return true`,
    )

  // A second navigation while the first document still loads aborts its imports: on a slow runner that was an uncaught
  // «Failed to fetch dynamically imported module» of the abandoned page, charged to the test.
  let opened = false
  const open = async () => {
    await page.goto(env.url)
    opened = true
  }

  const unlock: App['unlock'] = async ({ locale = DEFAULT_LOCALE } = {}) => {
    if (await isUnlocked()) {
      await setLocale(locale)
      return
    }
    if (!opened) await page.goto(env.url)
    opened = false
    for (let attempt = 1; ; attempt++) {
      try {
        await unlockOnce(locale)
        return
      } catch (error) {
        // A cold Vite start pre-bundles dependencies and reloads the page once; a page that failed to load (Chromium's
        // own error page, a module that did not arrive) is opened again.
        if (attempt === 3) throw error
        await page.goto(env.url)
      }
    }
  }

  const viewport: App['viewport'] = async (width) => {
    const [viewWidth, viewHeight, touch] = VIEWPORTS[width]
    await page.viewport(viewWidth, viewHeight, touch)
  }

  const cryptoModule: App['cryptoModule'] = async (on) => {
    // The module instances the app runs (after a hot update their URL carries a `?t=`).
    await page.eval(`
      ${URL_OF}
      const state = await import(urlOf('shared/api/mock/commands-security-state.ts'))
      state.mockSecurityLevel.value = ${on ? "'crypto'" : 'null'}
      const { queryClient } = await import(urlOf('app/providers/query/index.ts'))
      // Reset, not invalidate: an inactive cached level would show first on the next screen and fool a waitFor.
      await queryClient.resetQueries({ queryKey: ['security-state'] })
      return true`)
  }

  return {
    page,
    open,
    unlock,
    resetLocale: async () => {
      if (await isUnlocked()) await setLocale(DEFAULT_LOCALE)
    },
    /**
     * Order independence: the screen a test ends on goes away with its open dialogs, half-filled forms and steps, so
     * the next test's `at()` of the same route mounts it afresh (a «Новый счёт» left on its property step by one test
     * was what the next one found on «Капитал»). From Home the way goes through Operations, so Home mounts anew too.
     */
    leaveScreen: async () => {
      if (!(await isUnlocked())) return
      await page.eval(`${APP}
        if (gp.$route.path === '/') await gp.$router.push('/money/operations')
        await gp.$router.push('/')
        return true`)
      await waitFor(`${APP} return gp.$route.fullPath === '/'`, 'Home between tests')
    },
    viewport,
    waitFor,
    calendarTo,
    cryptoModule,
    async at(route, { width = 1280, theme } = {}) {
      if (!(await isUnlocked())) await unlock()
      await viewport(width)
      if (theme) {
        await page.eval(`${APP} await gp.$pinia._s.get('settings').updateApp({ theme: '${theme}' }); return true`)
      }
      await page.eval(`${APP} await gp.$router.push(${JSON.stringify(route)}); return true`)
      const path = route.split('?')[0]
      await waitFor(`${APP} return gp.$route.path === ${JSON.stringify(path)}`, `route ${route}`)
      await page.eval(
        `await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))); return true`,
      )
    },
    async click(selector) {
      await waitFor(`return document.querySelector(${JSON.stringify(selector)}) !== null`, `${selector} to exist`)
      await page.eval(`document.querySelector(${JSON.stringify(selector)}).click(); return true`)
    },
    async clickText(selector, pattern) {
      const find = `[...document.querySelectorAll(${JSON.stringify(selector)})].find((el) => new RegExp(${JSON.stringify(pattern)}, 'i').test(el.textContent.trim()))`
      // Found and clicked in one step: a row re-rendered between a wait and a separate click is gone by then.
      await waitFor(
        `const found = ${find}; found?.click(); return Boolean(found)`,
        `${selector} with text /${pattern}/ to exist`,
      )
    },
    async type(selector, text) {
      await waitFor(`return document.querySelector(${JSON.stringify(selector)}) !== null`, `${selector} to exist`)
      await page.eval(
        `const el = document.querySelector(${JSON.stringify(selector)}); el.focus(); el.select?.(); return true`,
      )
      await page.send('Input.dispatchKeyEvent', {
        type: 'keyDown',
        key: 'Delete',
        code: 'Delete',
        windowsVirtualKeyCode: 46,
      })
      await page.send('Input.dispatchKeyEvent', {
        type: 'keyUp',
        key: 'Delete',
        code: 'Delete',
        windowsVirtualKeyCode: 46,
      })
      await page.send('Input.insertText', { text })
    },
    async press(key) {
      const codes: Record<string, number> = { Enter: 13, Escape: 27, Tab: 9 }
      const params = { key, code: key, windowsVirtualKeyCode: codes[key] ?? 0 }
      await page.send('Input.dispatchKeyEvent', { type: 'keyDown', ...params })
      await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...params })
    },
    text: (selector) =>
      page.eval<string>(
        `return (document.querySelector(${JSON.stringify(selector)})?.textContent ?? '').replace(/\\s+/g, ' ').trim()`,
      ),
    value: (selector) => page.eval<string>(`return document.querySelector(${JSON.stringify(selector)})?.value ?? ''`),
    exists: (selector) => page.eval<boolean>(`return document.querySelector(${JSON.stringify(selector)}) !== null`),
    async screenshot(name) {
      mkdirSync(SCREENSHOTS, { recursive: true })
      const path = join(SCREENSHOTS, `${name}.png`)
      await page.shot(path)
      return path
    },
  }
}

export interface ConnectOptions {
  /**
   * Switch CSS animations and transitions off (default). Layout checks measure motion and keep them; view
   * transitions and the token-based transitions (`data-motion="off"`) are off in both.
   */
  animations?: boolean
}

/**
 * Attach to the shared browser. The connection holds the emulation (viewport, touch), so a file that
 * needs it across tests (layout, links) connects once; the `app` fixture connects per test.
 */
export async function connect({
  animations = false,
}: ConnectOptions = {}): Promise<App & Between & { close(): Promise<void> }> {
  const env = inject('e2e')
  const page = await attach(env.debugPort)
  let identifier: string | null = null
  // Every module URL the page loads, for `urlOf` (see `in-page.ts`); a file's first test starts on a new document.
  const logged = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: MODULE_LOG })
  await page.eval(`${MODULE_LOG}; return true`).catch(() => {})
  const still = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: MOTION_OFF })
  await page.eval(`${MOTION_OFF}; return true`).catch(() => {})
  if (!animations) {
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
    const { result } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: NO_MOTION })
    identifier = result.identifier
    // The page already loaded in an earlier test keeps its style: put it in there too.
    await page.eval(`${NO_MOTION}; return true`).catch(() => {})
  }
  const app = describeApp(page, env)
  return {
    ...app,
    async close() {
      await page
        .send('Page.removeScriptToEvaluateOnNewDocument', { identifier: logged.result.identifier })
        .catch(() => {})
      await page
        .send('Page.removeScriptToEvaluateOnNewDocument', { identifier: still.result.identifier })
        .catch(() => {})
      if (identifier) {
        await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier }).catch(() => {})
        await page.send('Emulation.setEmulatedMedia', { features: [] }).catch(() => {})
      }
      await page.close()
    },
  }
}

/** The flow file the shared page last ran; a new file starts on a fresh demo vault. */
let lastFile: string | null = null

export const test = base.extend<{ app: App }>({
  app: async ({ task }, use) => {
    const app = await connect()
    // Order independence: the demo vault lives in the page's memory, so every flow FILE starts from a reload — what
    // one file created (accounts, chains, questions, a «Q96 blue» account dated today) never shapes another's screens.
    // Tests inside one file may build on each other, so they share it.
    const file = task.file?.filepath ?? task.file?.name ?? null
    if (file !== lastFile) {
      lastFile = file
      await app.open()
    }
    // Order independence: a language an earlier test switched to does not leak into this one.
    await app.resetLocale()
    let cryptoOn = false
    const fixture: App = {
      ...app,
      cryptoModule: async (on) => {
        cryptoOn = on
        await app.cryptoModule(on)
      },
    }
    try {
      await use(fixture)
      // The test body has finished; its failure (if any) is on the task already.
      if (task.result?.state === 'fail' || task.result?.errors?.length) {
        const file = task.name.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '')
        const path = await app.screenshot(`FAILED-${file}`).catch(() => null)
        const where = await app.page.eval<string>(`return location.href`).catch(() => 'no answer')
        if (path) console.error(`e2e: screenshot of the failure: ${path} (page: ${where})`)
      }
      const diagnostics = app.page.takeDiagnostics()
      if (diagnostics.length) {
        throw new Error(
          `the page reported ${diagnostics.length} Vue warning(s) / uncaught error(s):\n${diagnostics.join('\n')}\nnavigations and failed requests:\n${app.page.networkTrail().join('\n')}`,
        )
      }
    } finally {
      if (cryptoOn) await app.cryptoModule(false).catch(() => {})
      await app.leaveScreen().catch(() => {})
      await app.close()
    }
  },
})
