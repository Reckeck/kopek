// The vault password in Settings (restored after T72): «Убрать пароль» asks the current password and says a wrong one
// under its field; «Задать пароль» checks the new one on save; both rows follow the vault's status and the level.
import { expect, test } from '../harness/app'
import type { App } from '../harness/app'
import { URL_OF } from '../harness/in-page'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`
const VAULT = `const vault = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('vault');`

/** The mock vault with the password `secret` and no external copy: other scenarios may have changed it. */
const PROTECTED = `
  ${URL_OF}
  ${VAULT}
  const data = await import(urlOf('shared/api/mock/vault-data.ts'))
  const files = await import(urlOf('shared/api/mock/commands-vault-files.ts'))
  data.mockPassword.value = 'secret'
  data.mockInfo.encrypted = true
  data.mockStatus.value = { ...data.mockStatus.value, encrypted: true }
  files.mockLink.value = null
  await vault.refreshStatus()
  document.querySelector('#app').__vue_app__._context.provides.VUE_QUERY_CLIENT.invalidateQueries()
  return true`

const level = (app: App) => app.page.eval<string>(`${CALL} return (await call('security_state')).level`)

for (const width of [1280, 390] as const) {
  test(`password: remove, wrong current, set, ${width}px`, async ({ app }) => {
    await app.unlock()
    await app.page.eval(PROTECTED)
    await app.at('/settings?section=security', { width })
    await app.waitFor(`return document.querySelector('[data-password-remove]') !== null`, 'the remove row')
    expect(await app.exists('[data-password-set]')).toBe(false)
    expect(await app.exists('[data-password-change]')).toBe(true)
    await app.screenshot(`vault-password-${width}-1-protected`)

    // A wrong current password is said under its field, the sheet stays.
    await app.click('[data-password-remove]')
    await app.waitFor(`return document.querySelector('#settings-password-remove-current') !== null`, 'the remove sheet')
    expect(await app.text('[data-remove-warning]')).toMatch(/Anyone who gets it can read it/)
    await app.type('#settings-password-remove-current', 'nope')
    await app.click('#settings-password-remove-form button[type="submit"]')
    await app.waitFor(
      `return /Wrong password/.test(document.querySelector('#settings-password-remove-form')?.textContent ?? '')`,
      'the wrong password under the field',
    )
    expect(await level(app)).toBe('pin')
    await app.screenshot(`vault-password-${width}-2-wrong`)

    // The right one takes the password off: the rows and the level follow.
    await app.type('#settings-password-remove-current', 'secret')
    await app.click('#settings-password-remove-form button[type="submit"]')
    await app.waitFor(`return document.querySelector('[data-password-set]') !== null`, 'the set row')
    expect(await app.exists('[data-password-remove]')).toBe(false)
    expect(await app.exists('[data-password-change]')).toBe(false)
    expect(await level(app)).toBe('ledger')
    expect(await app.page.eval<boolean>(`${VAULT} return vault.encrypted === false`)).toBe(true)
    await app.screenshot(`vault-password-${width}-3-plain`)

    // A new password is checked on save, then set; the vault is protected again.
    await app.click('[data-password-set]')
    await app.waitFor(`return document.querySelector('#settings-password-set-new') !== null`, 'the set sheet')
    await app.type('#settings-password-set-new', 'abc')
    await app.type('#settings-password-set-repeat', 'abd')
    await app.click('#settings-password-set-form button[type="submit"]')
    await app.waitFor(
      `return /digits only/.test(document.querySelector('#settings-password-set-form')?.textContent ?? '')`,
      'the format error',
    )
    await app.screenshot(`vault-password-${width}-4-set-error`)
    await app.type('#settings-password-set-new', '123456')
    await app.type('#settings-password-set-repeat', '123457')
    await app.click('#settings-password-set-form button[type="submit"]')
    await app.waitFor(
      `return /do not match/.test(document.querySelector('#settings-password-set-form')?.textContent ?? '')`,
      'the mismatch',
    )
    await app.type('#settings-password-set-repeat', '123456')
    await app.click('#settings-password-set-form button[type="submit"]')
    await app.waitFor(`return document.querySelector('[data-password-remove]') !== null`, 'the protected rows')
    expect(await app.exists('[data-password-set]')).toBe(false)
    expect(await level(app)).toBe('pin')
    expect(await app.page.eval<boolean>(`${VAULT} return vault.encrypted === true`)).toBe(true)
    await app.screenshot(`vault-password-${width}-5-protected-again`)
    await app.page.eval(PROTECTED)
  })
}
