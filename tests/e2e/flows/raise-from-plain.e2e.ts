// «Переход на уровень 3» from Settings: a plain vault (level 1) has no current secret, so the form asks only for the
// new password; a PIN vault (level 2) asks for the current PIN under its own label.
import { expect, test } from '../harness/app'
import type { App } from '../harness/app'
import { URL_OF } from '../harness/in-page'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const NEW_PASSWORD = 'correct horse battery staple 42'

async function setPassword(app: App, password: string | null) {
  await app.page.eval(`
    ${URL_OF}
    const data = await import(urlOf('shared/api/mock/vault-data.ts'))
    const state = await import(urlOf('shared/api/mock/commands-security-state.ts'))
    data.mockPassword.value = ${JSON.stringify(password)}
    state.mockSecurityLevel.value = null
    document.querySelector('#app').__vue_app__._context.provides.VUE_QUERY_CLIENT.invalidateQueries()
    return true`)
}

const level = (app: App) => app.page.eval<string>(`${CALL} return (await call('security_state')).level`)

async function openRaise(app: App) {
  await app.at('/settings?section=security&raise=1')
  await app.waitFor(`return document.querySelector('[data-settings-raise]') !== null`, 'the raise form')
}

test('a plain vault moves to level 3 with only the new password', async ({ app }) => {
  await app.unlock()
  await setPassword(app, null)
  expect(await level(app)).toBe('ledger')
  await openRaise(app)
  expect(await app.exists('#settings-raise-current')).toBe(false)
  await app.type('#settings-raise-new', NEW_PASSWORD)
  await app.type('#settings-raise-repeat', NEW_PASSWORD)
  await app.click('[data-settings-raise] button[type="submit"]')
  await app.waitFor(`${CALL} return (await call('security_state')).level === 'crypto'`, 'level 3')
  await setPassword(app, 'secret')
})

test('a PIN vault asks for the current PIN by name', async ({ app }) => {
  await app.unlock()
  await setPassword(app, '123456')
  expect(await level(app)).toBe('pin')
  await openRaise(app)
  expect(await app.text('label[for="settings-raise-current"]')).toContain('Current PIN')
  await setPassword(app, 'secret')
})
